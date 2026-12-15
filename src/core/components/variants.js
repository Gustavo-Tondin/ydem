import postcss from "postcss";
import { declaration } from "../document/index.js";
import { NAME } from "../check/index.js";
import { parseRange } from "../format/index.js";

// A component's rules by slot (D16, D23, D30; docs/formato.md › Componentes): a slot is
// {variant, state, part, media}, its selector `.c` / `.c--v` / `.c__p` / `.c--v .c__p`, a state
// (`:hover`, `.is-open`) right after the component's class, the whole inside a @media for a
// Device value. Variations are siblings (none is the main one): what they all have the same sits
// in the base (`.c`, `.c__p`), what differs in each `.c--v`. A property is in the base or in the
// variations, never both, so the order of the rules never decides between them.

const norm = (s) => s.replace(/\s+/g, " ").trim();
const bodyOf = (root) => root.nodes.find((n) => n.type === "atrule" && n.name === "layer" && n.nodes) ?? root;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The selector of a slot.
export function selectorOf(block, { variant = "", state = "", part = block } = {}) {
  const head = `.${block}${variant ? `--${variant}` : ""}${state}`;
  if (part === block) return head;
  return variant || state ? `${head} .${part}` : `.${part}`;
}

// A selector of component `block` read back as a slot, null when it is none of the forms above.
export function slotOf(block, selector) {
  const b = esc(block);
  const m = norm(selector).match(new RegExp(`^\\.${b}(?:--(${NAME}))?((?::[a-z-]+|\\.is-${NAME})*)(?: \\.(${b}__${NAME}))?$`));
  if (m) return { variant: m[1] ?? "", state: m[2], part: m[3] ?? block };
  const p = norm(selector).match(new RegExp(`^\\.(${b}__${NAME})$`));
  return p ? { variant: "", state: "", part: p[1] } : null;
}

// Whether a top-level node belongs to `block`: a rule of its, or a @media holding some (components
// with the same range share one @media).
const own = (block) => (n) => {
  if (n.type === "rule") return n.selectors.every((s) => slotOf(block, s));
  return n.type === "atrule" && n.name === "media" && n.nodes.some((r) => r.type === "rule" && r.selectors.every((s) => slotOf(block, s)));
};
const isMedia = (n) => n.type === "atrule" && n.name === "media";
// Where a range's @media goes: by its top, widest first, and at one top the range with a floor
// before the one without. Not a range of a component: null.
const order = (cond) => {
  const r = parseRange(cond);
  return r?.hi ? [-r.hi[0], r.lo ? 0 : 1] : null;
};
const before = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);

// The sheet held parsed while a write goes through it.
class Sheet {
  constructor(css, block) {
    this.root = postcss.parse(css);
    this.body = bodyOf(this.root);
    this.block = block;
    const first = this.body.nodes.find((n) => n.type !== "comment");
    this.at = first?.raws.before.match(/[^\S\n]*$/)[0] ?? (this.body === this.root ? "" : "    ");
    const ref = this.body.nodes.flatMap((n) => (n.type === "rule" ? n.nodes : [])).find((n) => n.type === "decl");
    this.step = ref?.raws.before.match(/[^\S\n]*$/)[0].slice(this.at.length) || "    ";
    this.between = ref?.raws.between ?? ": ";
  }
  toString() {
    return this.root.toString();
  }
  media(m, make) {
    const found = this.body.nodes.find((n) => isMedia(n) && norm(n.params) === norm(m));
    if (found || !make) return found;
    const at = postcss.atRule({ name: "media", params: m, nodes: [], raws: { before: `\n\n${this.at}`, between: " ", after: `\n${this.at}` } });
    const key = order(m), medias = this.body.nodes.filter(isMedia);
    const next = key && medias.find((n) => order(n.params) && before(key, order(n.params)));
    next ? this.body.insertBefore(next, at) : medias.length ? this.body.insertAfter(medias.at(-1), at) : this.body.append(at);
    return at;
  }
  rule(selector, media, make) {
    const box = media ? this.media(media, make) : this.body;
    if (!box) return undefined;
    const found = box.nodes.findLast((n) => n.type === "rule" && norm(n.selector) === norm(selector));
    if (found || !make) return found;
    const at = media ? this.at + this.step : this.at;
    const rule = postcss.rule({ selector, raws: { before: `${box.nodes.length ? "\n" : ""}\n${at}`, between: " ", after: `\n${at}`, semicolon: true } });
    if (media) box.append(rule);
    else {
      // After the block's last rule, before its @media (a width wins over the base by order).
      const last = this.body.nodes.findLast((n) => n.type === "rule" && own(this.block)(n));
      const first = this.body.nodes.find(isMedia);
      last ? this.body.insertAfter(last, rule) : first ? (this.body.insertBefore(first, rule), ([rule.raws.before, first.raws.before] = [first.raws.before, rule.raws.before])) : this.body.append(rule);
    }
    return rule;
  }
  get(selector, media, prop) {
    return this.rule(selector, media, false)?.nodes.findLast((d) => d.type === "decl" && d.prop === prop)?.value;
  }
  set(selector, media, prop, value) {
    const v = declaration(prop, value).value;
    const rule = this.rule(selector, media, true);
    const old = rule.nodes.findLast((d) => d.type === "decl" && d.prop === prop);
    if (old) return void (old.value = v);
    const at = media ? this.at + this.step : this.at;
    rule.append(postcss.decl({ prop, value: v, raws: { before: `\n${at}${this.step}`, between: this.between } }));
  }
  // `prop` off; a rule left empty goes unless it is one a class needs (`.c`, `.c--v`, `.c__p`).
  drop(selector, media, prop) {
    const rule = this.rule(selector, media, false);
    if (!rule) return;
    for (const d of rule.nodes.filter((d) => d.type === "decl" && d.prop === prop)) {
      const next = d.next();
      if (next && d.raws.before.split("\n").length > next.raws.before.split("\n").length) next.raws.before = d.raws.before;
      d.remove();
    }
    const slot = slotOf(this.block, selector);
    // `.c:hover` stays too: it is what says the component has that state (D23).
    const kept = !media && ((!slot.state && (slot.part === this.block || !slot.variant)) || (slot.part === this.block && !slot.variant));
    if (rule.nodes.some((n) => n.type === "decl") || kept) return;
    const box = rule.parent;
    if (!rule.prev() && rule.next()) rule.next().raws.before = rule.raws.before;
    rule.remove();
    if (box.type === "atrule" && !box.nodes.length) box.remove();
  }
}

// The variations that hold `part` ({name, parts}: the rows of the component, `parts` their keys).
const holding = (variants, part) => variants.filter((v) => v.parts.includes(part)).map((v) => v.name);

// One property of one slot made right across the variations: `force` {variant: value | undefined}
// what the written ones end with; the others keep what they show. All the same → the base;
// else each variation its own. A width's (`media`) goes to the base only when the property is
// not split outside it (a `.c--v .c__p` would beat a `.c__p` in the @media by specificity).
function settle(sheet, { block, variants, part, prop, state = "", media = "", force = {} }) {
  const names = holding(variants, part);
  if (!names.length) return;
  const base = selectorOf(block, { state, part });
  const sel = (v) => selectorOf(block, { variant: v, state, part });
  if (names.includes("")) {
    // A component with an unnamed variation (its base is that one): each written where it is.
    for (const [v, value] of Object.entries(force)) value === undefined ? sheet.drop(sel(v), media, prop) : sheet.set(sel(v), media, prop, value);
    return;
  }
  const eff = names.map((v) => (v in force ? force[v] : sheet.get(sel(v), media, prop) ?? sheet.get(base, media, prop)));
  const split = media && names.some((v) => sheet.get(selectorOf(block, { variant: v, state, part }), "", prop) !== undefined);
  if (eff.every((e) => e === eff[0]) && !split) {
    eff[0] === undefined ? sheet.drop(base, media, prop) : sheet.set(base, media, prop, eff[0]);
    for (const v of names) sheet.drop(sel(v), media, prop);
    return;
  }
  sheet.drop(base, media, prop);
  names.forEach((v, i) => (eff[i] === undefined ? sheet.drop(sel(v), media, prop) : sheet.set(sel(v), media, prop, eff[i])));
}

// The @media params that hold rules of the component, in the sheet's order.
const mediasOf = (sheet) => sheet.body.nodes.filter((n) => isMedia(n) && own(sheet.block)(n)).map((n) => n.params);

// Writes `prop: value` ("" takes it off) for `part` of `block` in the variations `targets` (one:
// that variation; all of them: Multi-edit, D16), in `state` and `media` → the sheet's text. The
// widths of the same state follow (a split outside splits them too).
export function writeVariants(css, { block, variants, targets, part = block, prop, value, state = "", media = "" }) {
  const sheet = new Sheet(css, block);
  const v = String(value ?? "").trim() || undefined;
  if (v !== undefined) declaration(prop, v);
  const force = Object.fromEntries(targets.map((t) => [t, v]));
  settle(sheet, { block, variants, part, prop, state, media, force });
  if (!media) for (const m of mediasOf(sheet)) settle(sheet, { block, variants, part, prop, state, media: m });
  return sheet.toString();
}

// What `part` shows in variation `variant` (state, media): [{name, value, mine}] (`mine`: the
// variation's own, not the common one), and with `all` each property's value per variation
// ({prop: [{variant, value}]}, Mixed when they differ).
export function readVariant(css, { block, variants, variant = "", part = block, state = "", media = "" }) {
  const sheet = new Sheet(css, block);
  const base = sheet.rule(selectorOf(block, { state, part }), media, false);
  const vr = variant && sheet.rule(selectorOf(block, { variant, state, part }), media, false);
  const list = (r) => (r ? r.nodes.filter((d) => d.type === "decl") : []);
  const out = new Map();
  for (const d of list(base)) out.set(d.prop, { name: d.prop, value: d.value, mine: !!variant && holding(variants, part).includes("") });
  for (const d of list(vr)) out.set(d.prop, { name: d.prop, value: d.value, mine: true });
  const names = holding(variants, part);
  const all = {};
  for (const prop of new Set([...out.keys(), ...names.flatMap((n) => list(n && sheet.rule(selectorOf(block, { variant: n, state, part }), media, false)).map((d) => d.prop))]))
    all[prop] = names.map((n) => ({ variant: n, value: (n ? sheet.get(selectorOf(block, { variant: n, state, part }), media, prop) : undefined) ?? sheet.get(selectorOf(block, { state, part }), media, prop) }));
  return { decls: [...out.values()], all };
}

// The rules of variation `from` copied as variation `to` (New variant, Duplicate): each rule
// with `.c--from` written again with `.c--to`, right after the block's rules (a @media's in it).
export function copyVariant(css, { block, from, to }) {
  const sheet = new Sheet(css, block);
  const copies = [];
  const each = (box, media) => box.nodes.forEach((n) => {
    if (n.type !== "rule") return;
    const s = slotOf(block, n.selector);
    if (s?.variant === from) copies.push({ media, selector: selectorOf(block, { ...s, variant: to }), decls: n.nodes.filter((d) => d.type === "decl").map((d) => [d.prop, d.value]) });
  });
  each(sheet.body, "");
  for (const m of sheet.body.nodes.filter((n) => isMedia(n) && own(block)(n))) each(m, m.params);
  if (!copies.some((c) => !c.media && c.selector === selectorOf(block, { variant: to }))) copies.unshift({ media: "", selector: selectorOf(block, { variant: to }), decls: [] });
  for (const c of copies) {
    sheet.rule(c.selector, c.media, true);
    for (const [p, v] of c.decls) sheet.set(c.selector, c.media, p, v);
  }
  return sheet.toString();
}

// The @media conditions that hold `block`'s rules (its Device values, D30), narrowest first.
export function conditionsOf(css, block) {
  return mediasOf(new Sheet(css, block)).filter((m) => parseRange(m)?.hi).sort((a, b) => parseRange(a).hi[0] - parseRange(b).hi[0]);
}

// The tops of those ranges: the widths the component's rules are written at.
export const widthsOf = (css, block) => conditionsOf(css, block).map((m) => parseRange(m).hi[0]);

// The range of the value at top `w` in the component's list `widths` (its Device widths and the
// tops of its rules): (width <= w) for the narrowest, else (floor < width <= w).
export function rangeOf(widths, w) {
  const floor = [...new Set(widths)].filter((x) => x < w).sort((a, b) => a - b).at(-1);
  return floor == null ? `(width <= ${w}px)` : `(${floor}px < width <= ${w}px)`;
}

// The component's rules moved to the ranges its list `widths` (a Device's) gives them (a Device
// value added or taken off): a @media left empty goes. With `was` (the list before), a value taken
// off drops its rules and a value added gets a copy of the rules of the range that held it (C3b:
// nothing changes on screen); without it the list is `widths` plus the tops of the rules.
export function rerange(css, block, widths, was) {
  const sheet = new Sheet(css, block), list = was ? widths : [...widths, ...widthsOf(css, block)];
  const mine = (from) => from.nodes.filter((n) => n.type === "rule" && n.selectors.every((s) => slotOf(block, s)));
  const gone = (was ?? []).filter((w) => !widths.includes(w));
  for (const m of mediasOf(sheet)) {
    const top = parseRange(m)?.hi?.[0], to = top == null ? m : rangeOf(list, top);
    const from = sheet.media(m);
    if (gone.includes(top)) mine(from).forEach((r) => r.remove());
    else if (norm(to) !== norm(m))
      for (const r of mine(from)) {
        const box = sheet.media(to, true), last = r.prev() ? null : r.next();
        if (last) last.raws.before = r.raws.before;
        r.remove();
        box.append(r);
        r.raws.before = `${box.nodes.length > 1 ? "\n" : ""}\n${sheet.at + sheet.step}`;
      }
    if (!from.nodes.length) from.remove();
  }
  // A value added: the range that held it (up to the next value above) is copied into its own.
  for (const w of widths.filter((x) => was && !was.includes(x))) {
    const up = Math.min(...was.filter((x) => x > w)), src = sheet.media(rangeOf(list, up));
    if (!src) continue;
    for (const r of mine(src)) {
      const box = sheet.media(rangeOf(list, w), true), copy = r.clone();
      copy.raws.before = `${box.nodes.length ? "\n" : ""}\n${sheet.at + sheet.step}`;
      box.append(copy);
    }
  }
  return sheet.toString();
}

// The states of `block` (D23): ":hover", ".is-open"…, as its rules have them, in order.
export function statesOf(css, block) {
  const sheet = new Sheet(css, block);
  const out = [];
  sheet.root.walkRules((r) => r.selectors.forEach((sel) => {
    const st = slotOf(block, sel)?.state;
    if (st && !out.includes(st)) out.push(st);
  }));
  return out;
}

// State `state` added to `block` (its empty `.c:hover { }`, the mark that it has one), or taken
// off with every rule of it (`on` false) → the sheet's text.
export function setState(css, { block, state, on = true }) {
  const sheet = new Sheet(css, block);
  if (on) {
    sheet.rule(selectorOf(block, { state }), "", true);
    return sheet.toString();
  }
  const gone = [];
  sheet.root.walkRules((r) => void (slotOf(block, r.selector)?.state === state && gone.push(r))); // a false return would stop the walk
  for (const r of gone) {
    const box = r.parent;
    if (!r.prev() && r.next()) r.next().raws.before = r.raws.before;
    r.remove();
    if (box.type === "atrule" && box.name === "media" && !box.nodes.length) box.remove();
  }
  return sheet.toString();
}
