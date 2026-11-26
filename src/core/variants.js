import postcss from "postcss";
import { declaration } from "./css-edit.js";
import { NAME } from "./format.js";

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

// Whether a top-level node belongs to `block`: a rule of its, or a @media holding only those.
const own = (block) => (n) => {
  if (n.type === "rule") return n.selectors.every((s) => slotOf(block, s));
  return n.type === "atrule" && n.name === "media" && n.nodes.length > 0 && n.nodes.every((r) => r.type === "rule" && r.selectors.every((s) => slotOf(block, s)));
};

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
    const found = this.body.nodes.find((n) => n.type === "atrule" && n.name === "media" && norm(n.params) === norm(m) && own(this.block)(n));
    if (found || !make) return found;
    const at = postcss.atRule({ name: "media", params: m, nodes: [], raws: { before: `\n\n${this.at}`, between: " ", after: `\n${this.at}` } });
    const last = this.body.nodes.findLast(own(this.block));
    last ? this.body.insertAfter(last, at) : this.body.append(at);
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
      const first = this.body.nodes.find((n) => n.type === "atrule" && own(this.block)(n));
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

// The @media params a component's rules use, in the sheet's order.
const mediasOf = (sheet) => sheet.body.nodes.filter((n) => n.type === "atrule" && n.name === "media" && own(sheet.block)(n)).map((n) => n.params);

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
  for (const m of sheet.body.nodes.filter((n) => n.type === "atrule" && n.name === "media" && own(block)(n))) each(m, m.params);
  if (!copies.some((c) => !c.media && c.selector === selectorOf(block, { variant: to }))) copies.unshift({ media: "", selector: selectorOf(block, { variant: to }), decls: [] });
  for (const c of copies) {
    sheet.rule(c.selector, c.media, true);
    for (const [p, v] of c.decls) sheet.set(c.selector, c.media, p, v);
  }
  return sheet.toString();
}

// The widths of the @media (max-width: Npx) that hold `block`'s rules (its Device values, D30), narrowest first.
export function widthsOf(css, block) {
  const sheet = new Sheet(css, block);
  return mediasOf(sheet).map((m) => m.match(/^\(max-width: (\d+)px\)$/)?.[1]).filter(Boolean).map(Number).sort((a, b) => a - b);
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
