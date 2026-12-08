import { untrack } from "svelte";
import { holdsStyle, offsets } from "../core/layout.js";
import { shiftPath } from "../core/selectors.js";
import { KINDS, SECTIONS, sectionOf } from "../core/style-kinds.js";
import { NONE, inRange, ownAt, parse, scopeText, setOwn, valueAt } from "../core/width-value.js";
import { mark } from "./breakpoint.js";
import { refusal } from "./refusal.js";
import { inInstance, isComponent, stateOf } from "./library.svelte.js";

// Reading and writing of the style panel: one `Style` per selected element, shared by the panel's pieces.
// One target, the element (docs/formato.md): its own CSS is the <style>@scope that is its first
// child (`own`, from the file), written at the width of the frame it was clicked in.

// A variable shows by its name, var(--x) as x (D3); `isName(x)` says whether x is a variable here,
// so x typed is written as var(--x) and auto stays auto (D7). --x typed is var(--x) always.
// A layer with no name, when the panel first touches it, is named by its type (D5): `named` for edit-html; a component's element keeps the component's name.
export const namedOf = (sel) => (!sel.node.name && sel.node.type && !isComponent(sel.node.classes) ? { named: sel.node.type } : {});
export const shown = (v) => v.replace(/^var\(--([\w-]+)\)$/, "$1");
export const variable = (v) => /^var\(--[\w-]+\)$/.test(v);
export const css = (t, isName = () => false) => (/^--[\w-]+$/.test(t) ? `var(${t})` : /^[a-z_][\w-]*$/i.test(t) && isName(t) ? `var(--${t})` : t);
// Computed value as a hint, px dropped and rounded: "96", "0 0 16".
export const round = (c) => c?.replace(/(-?[\d.]+)px/g, (_, n) => Math.round(n)) ?? "";
export const hint = (c, v) => (v && c !== v ? round(c) : ""); // beside a value; an empty field shows the computed one anyway
// Top-level words of a value: "clamp(1rem, 2vw, 3rem) 2rem" → 2 parts.
export const parts = (v) => v.match(/(?:[^\s(]+|\((?:[^()]|\([^()]*\))*\))+/g) ?? [];
export const isVar = (name) => name.startsWith("--");
// A mode's name as the UI shows it (D20): "escuro" → "Escuro"; the unnamed default, "Default".
export const modeName = (m) => (m ? m[0].toUpperCase() + m.slice(1).replace(/-/g, " ") : "Default");
// A Style in one line, as its list rows show it: "Georgia · 600 · 1.25rem · 1.2".
export const summary = (st) => st.decls.map((d) => shown(d.value)).join(" · ");
export const clean = (m) => m.replace(/^Error invoking remote method '[^']+': (Error: )?/, "");
// Gap's Auto, Around and Evenly (D3): the spread of a flex's children, as Figma's Auto spacing.
export const SPREAD = { "space-between": "Auto", "space-around": "Around", "space-evenly": "Evenly" };
// Border properties other than `border`: with one of them declared the Border section shows each as text.
export const SIDES = ["border-top", "border-right", "border-bottom", "border-left", "border-width", "border-style", "border-color"];
// The width whose value `text` shows at `width`: its own (a branch whose range holds it) or the
// source's, as no breakpoint inherits from another (null for a foreign value).
export function giver(text, width, source) {
  const v = parse(text);
  return v.foreign ? null : v.at.some(([c]) => inRange(c, width)) ? width : source;
}
const WINS = ["wins", "partly"];
// Changes shown on several Styles ([[o, changes]]): one element picked in several frames (C4) shows
// them all, each at its width, on the decls the one before it left.
const showAll = (list) => Map.groupBy(list, ([o]) => `${o.selected.page}|${o.selected.path.join()}`).forEach((g) => g.reduce((d, [o, c]) => o.show(c, d), undefined));
const from = (g) => (g.inherited ? `inherited from ${g.from || "an ancestor"}` : `from ${g.selector}`);

export class Style {
  rules = $state(null); // inspect of the selection ({count, groups, html, own}) + `for` (its `el`)
  failed = $state(null); // {prop, message} of the last write that did not go through
  busy = $state(""); // the property whose font is being copied into the project
  #asked = 0;
  #props;
  #rest;

  // `props`: () => the panel's props ({selected, source, spec, tokens, previewOwn,
  // onrules, onpaths}); `spec` the page's breakpoints {widths, source, sense}. `rest`: () => the Styles of the other selected elements, when there are
  // several: what this one writes goes to each of them too, in one batch (`write`).
  constructor(props, rest = () => []) {
    this.#props = props;
    this.#rest = rest;
    // Read again for another element and after each change the frame applies.
    $effect(() => {
      if (!this.#key) return void (this.rules = null);
      const call = ++this.#asked;
      const [{ page, width, selector, path, node }, of] = untrack(() => [this.selected, this.el]); // the key already holds them
      window.bridge.inspect({ page, width, selector, path: [...path], el: { tag: node.tag, classes: [...node.classes] }, state: untrack(() => stateOf(this.selected)) })
        .then((r) => call === this.#asked && (this.rules = { ...r, for: of }), (e) => call === this.#asked && ((this.rules = null), console.warn(e.message)));
    });
    $effect(() => props().onrules(this.ready ? this.rules : null));
  }

  get selected() {
    return this.#props().selected;
  }
  get source() {
    return this.#props().source;
  }
  get spec() {
    return this.#props().spec ?? { widths: [this.source], source: this.source, sense: null };
  }
  // x is a variable: a token of the project, or one the element sees (a component's --card-pad).
  #names = $derived(new Set((this.#props().tokens ?? []).map((t) => t.name)));
  css = (t) => css(t, (x) => this.#names.has(`--${x}`) || !!this.selected?.value(`--${x}`));
  el = $derived(this.selected && `${this.selected.page}|${this.selected.width}|${this.selected.selector}`);
  #key = $derived(this.el && `${this.el}|${this.selected.version}|${this.source}|${stateOf(this.selected)}`);
  ready = $derived(!!this.el && this.rules?.for === this.el);
  own = $derived(this.ready ? (this.rules.own ?? { error: "the element's CSS could not be read" }) : null);
  // An element that takes no <style> (<img>, <input>…, anything in SVG or MathML): its style="", no value per width. One that
  // takes it writes at the frame's width even with a style="" (the main moves that into the <style>).
  attr = $derived(!!this.own && !holdsStyle(this.selected.node.tag, this.selected.node.html));
  // The frame is the width (D18); off the source it writes that width's own value (D15).
  width = $derived(this.selected?.width ?? 0);
  off = $derived(!!this.selected && this.width !== this.source);
  at = $derived(this.attr ? this.source : this.width); // the width a write goes to
  mark = $derived(mark(this.width, this.spec));
  // An instance or a part of one (D6): its own values are overrides, each with ↺ at any width.
  instance = $derived(inInstance(this.selected));
  get can() { return this.ready && !this.own.error; } // a write can go to the element
  // This width's own values (the chip), off the source.
  overrides = $derived(this.off && this.can && !this.attr ? this.own.decls.filter((d) => !parse(d.value).foreign && ownAt(d.value, this.width, { source: this.source })) : []);

  // A property as the panel shows it: `tag` "here" (its own value at this width), "source" (its
  // own, from the source: no breakpoint gives another one its value), "class" (a rule of a sheet), "inherited" (an
  // ancestor) or "none"; `note` says where from. var(--x) shows as --x.
  prop(name) {
    const own = this.own?.decls?.find((d) => d.name === name);
    const t = own?.value;
    // A component's variation (D16): what all of them have the same is grey, its own black.
    const shared = t && own.mine === false && this.own.variants?.length > 1 && valueAt(t, this.width);
    if (shared) return { tag: "class", value: shared, note: "the same in every variant" };
    if (t) {
      const v = valueAt(t, this.width) ?? "";
      if (this.attr || ownAt(t, this.width, { source: this.source })) return { tag: "here", value: v, note: this.off && !this.attr ? (v ? `set at ${this.mark}` : `none of its own at ${this.mark}`) : "set here" };
      if (v) return { tag: "source", value: v, note: "from the source" };
    }
    for (const g of this.ready ? this.rules.groups : []) {
      const mine = !g.inherited && g.origin !== "rule"; // in `own` already
      const d = !mine && g.decls.find((d) => d.name === name && WINS.includes(d.status));
      if (d) return { tag: g.inherited ? "inherited" : "class", value: d.value, note: from(g) };
      // A shorthand that sets it (`font` for `font-size`): the field stays empty (the hint shows
      // the computed value), the note says where it comes from.
      const s = g.decls.find((d) => d.name !== name && d.longhands?.includes(name) && WINS.includes(d.status) && !d.lost.some((l) => l.longhands.includes(name)));
      if (s) return { tag: mine ? "source" : g.inherited ? "inherited" : "class", value: "", note: `${mine ? "from this element" : from(g)} (${s.name})` };
    }
    return { tag: "none", value: "", note: "no value" };
  }

  // Variables of the element's components (`--btn-bg`, declared by a class rule on it) and its own
  // ones: each a property of the element as any other.
  vars = $derived.by(() => {
    if (!this.ready) return { blocks: [], list: [] };
    const rules = this.rules.groups.filter((g) => !g.inherited && g.origin === "rule" && /^\.[\w-]+$/.test(g.selector) && g.decls.some((d) => isVar(d.name)));
    const names = new Set([...rules.flatMap((g) => g.decls.map((d) => d.name)), ...(this.own.decls ?? []).map((d) => d.name)].filter(isVar));
    const list = [...names].map((name) => {
      const p = this.prop(name);
      const resolved = this.selected.value(name);
      return { name, ...p, swatch: CSS.supports("color", resolved) && resolved, number: /^-?\d*\.?\d+[a-z%]*$/.test(p.value) };
    });
    return { blocks: rules.map((g) => g.selector), list };
  });
  // Each field's property (SECTIONS), the sides a move writes, and whatever else the element declares (Other).
  p = $derived({ ...Object.fromEntries([...new Set([...Object.values(SECTIONS).flat(), "margin", "inset", "right", "bottom", ...(this.own?.decls ?? []).map((d) => d.name)])].map((n) => [n, this.prop(n)])),
    ...Object.fromEntries(this.vars.list.map((v) => [v.name, v])) });
  // Other (K2): what the element's own CSS gives at this width that no field shows, in the file's order.
  other = $derived((this.own?.decls ?? []).filter((d) => sectionOf(d.name, this.p[d.name].value) === "Other" && this.p[d.name].value).map((d) => ({ name: d.name, ...this.p[d.name] })));
  // ↕ ↔ only for one or two plain words: a var() may hold several.
  pad = $derived(parts(this.p.padding.value));
  split = $derived(this.pad.length <= 2 && !this.p.padding.value.includes("var("));
  flex = $derived(/flex|grid/.test(this.selected?.computed.display ?? ""));

  // With several selected: whether a property is not the same in all of them, as each shows or computes it;
  // the same element in another frame (C4) by its value only, as its computed one follows the width.
  mixed = (name) => this.#rest().some((o) => o.selected && (o.p[name]?.value !== this.p[name]?.value || (!this.#twin(o) && o.selected.value(name) !== this.selected.value(name))));
  #twin = (o) => o.selected.page === this.selected.page && o.selected.path.join() === this.selected.path.join();
  // What a Mixed field holds, a line each (its hover): "≤ 360 · 1rem" by breakpoint, widest first, for one
  // element in several frames (C4); several elements, each one's name before.
  spread(name) {
    const all = [this, ...this.#rest()].filter((o) => o.selected);
    const one = new Set(all.map((o) => o.selected.path.join())).size === 1;
    const line = (o) => `${one ? o.mark : `${o.selected.label} ${o.mark}`} · ${shown(o.p[name]?.value ?? "") || round(o.selected.value(name)) || "none"}`;
    return (one ? all.toSorted((a, b) => b.width - a.width) : all).map(line).join("\n");
  }

  // What a field's list offers (D8) → {items: [{label, text, group, hint?, swatch?, font?,
  // source?}], note}: the project's tokens of `kind`, once each ("radius" = the --radius-*, left
  // out of "length"; "shadow" = the ones named *shadow*; "size" = "length" after Fixed (the size `name` has now, in rem), Hug (no value) and Fill (100%), each with its `mode`; "gap" = "length" after Auto, Around and Evenly, the spread of `justify-content`); for "font" also the families of the project's @font-face, Google's and the
  // computer's (a family on Google comes from there: latin subsets, a web license). `text` is
  // what the field gets; `source` marks a family to copy into the project first.
  async choices(kind, name) {
    const radius = (t) => /^--radius-/.test(t.name);
    const seen = new Set();
    const k = kind === "size" || kind === "gap" ? "length" : kind;
    const of = { radius, shadow: (t) => /shadow/.test(t.name) }[k] ?? ((t) => t.kind === k && !(k === "length" && radius(t)));
    const items = (await window.bridge.tokens()).filter((t) => !seen.has(t.name) && seen.add(t.name) && of(t))
      .map((t) => ({ label: shown(`var(${t.name})`), text: shown(`var(${t.name})`), group: "Tokens", hint: shown(t.value), swatch: kind === "color" && (this.selected.value(t.name) || t.value), font: kind === "font" && t.value }));
    if (kind === "size") {
      const px = parseFloat(this.selected.computed[name]) || 0;
      const turn = name === "height";
      items.unshift({ label: `Fixed ${name} (${Math.round(px)})`, text: `${+(px / 16).toFixed(4)}rem`, group: "", mode: "Fixed", icon: "size-fixed", turn },
        { label: "Hug contents", text: "", group: "", mode: "Hug", icon: "size-hug", turn, title: "no value: the content's size" },
        { label: "Fill container", text: "100%", group: "", mode: "Fill", icon: "arrows-horizontal", turn, title: "100%" });
    }
    if (kind === "gap") items.unshift(...Object.entries(SPREAD).map(([v, label]) => ({ label, text: label, group: "", hint: "", title: `justify-content: ${v}` })));
    if (kind !== "font") return { items, note: "" };
    const f = await window.bridge.fonts();
    const own = new Set(f.project);
    const web = new Set(f.google.map((g) => g.family));
    const family = (name, group, source, generic = "sans-serif") => ({ label: name, text: `"${name}", ${generic}`, group, font: `"${name}"`, source });
    items.push(...f.project.map((n) => family(n, "Project")), ...f.google.filter((g) => !own.has(g.family)).map((g) => family(g.family, "Google Fonts", "google", g.generic)),
      ...f.local.filter((n) => !own.has(n) && !web.has(n)).map((n) => family(n, "On this computer", "local")));
    return { items, note: f.error ?? "" };
  }

  // A family from outside the project made its own (its woff2 in fonts/, an @font-face each in
  // tokens.css) before the field writes it: seconds, a download or a compression → the value, or null.
  async install(name, { label, source }) {
    this.busy = name;
    try {
      return (await window.bridge.installFont({ family: label, source })).value;
    } catch (e) {
      this.failed = { prop: name, message: clean(e.message) };
      return null;
    } finally {
      this.busy = "";
    }
  }

  // A token's declaration that holds on screen (D20): the one of the mode of its collection the
  // element is in (its nearest container with data-<collection>, the canvas's preview included)
  // when that mode gives it a value, else its default's, outside @media; null when --x is not a token.
  tokenOf(ref) {
    const all = (this.#props().tokens ?? []).filter((t) => t.name === ref && t.collection !== undefined);
    const modes = this.selected?.modes?.() ?? {};
    return all.find((t) => !t.base && modes[t.collection] === t.mode) ?? all.find((t) => t.base) ?? null;
  }
  // The token a field changes (D1): the one its own value at this width is, var(--x); a
  // component's variable (--btn-bg) and a var() from elsewhere are not, they write on the element.
  token(name) {
    const v = this.p[name];
    const ref = !isVar(name) && v?.tag === "here" && v.value.match(/^var\((--[\w-]+)\)$/)?.[1];
    return ref ? this.tokenOf(ref) : null;
  }
  // What a token comes to, its var() followed: what Detach writes.
  resolve(v, n = 0) {
    const t = n < 8 && this.tokenOf(v.match(/^var\((--[\w-]+)\)$/)?.[1]);
    return t ? this.resolve(t.value, n + 1) : v;
  }

  // `back`: what the field shows again when nothing is written. A value (not a variable) in a
  // field that shows a token goes to the token's declaration, one line (D1); `detach` writes it here.
  // Else the value goes on the element at this width, and on each of the other selected at theirs,
  // one batch (one Ctrl+Z step); "" takes this width's own value away (↺), and off the source, on a
  // field that shows the source's value, writes "none of its own here": the Style's or the
  // component's value shows there (revert-layer, D24).
  async write(name, text, input, back = shown(this.p[name]?.value ?? ""), detach = false) {
    const value = this.css(text.trim());
    const at = (o) => o.p[name] ?? o.prop(name); // a property the element does not declare yet (Other's +)
    const none = (o) => !value && o.off && !o.attr && at(o).tag === "source";
    const t = !detach && value && !variable(value) && this.token(name);
    const rest = t ? [] : this.#rest();
    for (const o of rest) for (let i = 0; !o.ready && i < 100; i++) await new Promise((r) => setTimeout(r, 30)); // their rules may still be on their way
    const todo = [...rest, this].filter((o) => o.can && (none(o) || (value !== at(o).value && (value || at(o).tag === "here"))));
    if (!t && !todo.length) return void (input && (input.value = back));
    await this.#try(name, async () => {
      if (t) return await window.bridge.setStyle({ where: `${t.file}:${t.line}`, selector: t.selector, prop: t.name, value });
      // Shown at once (the reload the write brings comes ~400 ms later), before the write moves any path; refused, as it was.
      showAll(todo.map((o) => [o, [[name, none(o) ? NONE : value]]]));
      await this.#edit(todo.map((o) => ({ o, prop: name, value: none(o) ? NONE : value }))).catch((e) => (todo.forEach((o) => o.unshow()), Promise.reject(e)));
    });
    if ((t || this.failed) && input) input.value = back;
  }
  // Several properties at once (`pairs` [[name, text]]) on each selected element: one batch, one step.
  async writeAll(pairs, input) {
    const changes = pairs.map(([name, text]) => [name, this.css(text.trim())]);
    const todo = [...this.#rest(), this].filter((o) => o.can).map((o) => [o, changes.filter(([n, v]) => v !== o.p[n]?.value && (v || o.p[n]?.tag === "here"))]).filter(([, c]) => c.length);
    if (!todo.length) return void (input && (input.value = shown(this.p[pairs.at(-1)[0]].value)));
    await this.#try(pairs[0][0], async () => {
      showAll(todo);
      await this.#edit(todo.flatMap(([o, c]) => c.map(([prop, value]) => ({ o, prop, value })))).catch((e) => (todo.forEach(([o]) => o.unshow()), Promise.reject(e)));
    });
    if (this.failed && input) input.value = shown(this.p[pairs.at(-1)[0]].value);
  }
  async #try(prop, f) {
    try {
      await f();
      this.failed = null;
    } catch (e) {
      this.failed = { prop, message: refusal(clean(e.message)) };
    }
  }
  // `style` edits [{o, prop, value, all?, width?}] (o: the Style of a selected element), each at its
  // element's width (or `width`): one `editHtml` per page (the selection is on one page). An
  // element that gained or lost its <style> moves the paths under it: `onpaths(paths, shifts)`
  // gets the selection's paths after the edits (the others first, then this one; null when none
  // changed) and those {page, at, by}, at once in the frames before the reload.
  async #edit(list) {
    const pages = Map.groupBy(list, (e) => e.o.selected.page);
    const [done, shifts] = [new Map(), []];
    for (const [page, edits] of pages) {
      const ops = edits.map(({ o, prop, value, all, width }) => ({ op: "style", path: [...o.selected.path], el: { tag: o.selected.node.tag, classes: [...o.selected.node.classes] }, prop, value, width: width ?? o.at, source: o.source, ...(all && { all }), ...(stateOf(o.selected) && { state: stateOf(o.selected) }), ...namedOf(o.selected) }));
      const r = await window.bridge.editHtml(ops.length === 1 ? { page, ...ops[0] } : { page, op: "batch", edits: ops });
      if (r.error) throw new Error(r.error);
      (r.all ?? [r]).forEach((a, i) => (done.set(edits[i].o, a.path), a.shift && shifts.push({ page, at: a.path, by: a.shift })));
    }
    const all = [...this.#rest(), this];
    const paths = all.map((o) => done.get(o) ?? shifts.reduce((p, s) => (s.page === o.selected.page ? shiftPath(p, s.at, s.by) : p), [...o.selected.path]));
    const moved = paths.some((p, i) => p?.join() !== all[i].selected.path.join());
    if (moved || shifts.length) this.#props().onpaths(moved ? paths : null, shifts);
  }
  // The Styles on the element by section ({Typography: style, …}, D17), from `styles` (bridge.styles()).
  applied = $derived(Object.fromEntries(Object.keys(KINDS).map((k) => [k, (this.#props().styles ?? []).find((st) => st.kind === k && this.selected?.node.classes.includes(st.name))])));
  // A Style edit on the element (create, apply, detach; src/core/styles.js): one undo step.
  // → whether it went through.
  async styleOp(op, extra) {
    const { page, path, node } = this.selected;
    await this.#try("", async () => {
      const r = await window.bridge.editStyles({ op, page, path: [...path], el: { tag: node.tag, classes: [...node.classes] }, source: this.source, ...extra });
      if (r.error) throw new Error(r.error);
      if (r.shift) this.#props().onpaths(null, [{ page, at: r.path, by: r.shift }]);
    });
    return !this.failed;
  }
  // The element in mode `mode` of `collection` (D20): data-<collection> on it, "" takes it off (Auto).
  async modeOp(collection, mode) {
    const { page, path, node } = this.selected;
    await this.#try("", async () => {
      const r = await window.bridge.editModes({ op: "element", page, path: [...path], el: { tag: node.tag, classes: [...node.classes] }, collection, mode });
      if (r.error) throw new Error(r.error);
    });
    return !this.failed;
  }
  // The chip: this width's values written at breakpoint `width` too, or with none every width's (Apply to…
  // All: the source's value, the other breakpoints' own gone), or all go (↺); one step.
  applyTo = (width) => this.#try("", () => this.#edit(this.overrides.map((d) => ({ o: this, prop: d.name, value: valueAt(d.value, this.width) ?? "", ...(width ? { width } : { all: true }) }))));
  resetWidth = () => this.#try("", () => this.#edit(this.overrides.map((d) => ({ o: this, prop: d.name, value: "" }))));

  // Values shown in the frames without writing: the element's own CSS with `changes` [[prop,
  // value]] at this width, as the <style>'s text (or the style="" of one that takes none); with
  // several selected, on each of them (`showAll`).
  // A refused write: the frames show the element as the file has it again.
  unshow = () => this.selected && this.#props().previewOwn(this.selected.page, [...this.selected.path], null);
  live = (prop, value) => showAll([...this.#rest(), this].filter((o) => o.can).map((o) => [o, [[prop, value]]]));
  // `from`: the decls to change (another frame's Style of the same element showed its own already) → the decls shown.
  show(changes, from) {
    if (!this.can) return from;
    let decls = from ?? this.own.decls;
    try {
      for (const [prop, value] of changes) decls = setOwn(decls, prop, value, { ...this.spec, width: this.at });
    } catch {
      return from; // a value the app does not write (foreign): the frames keep the file's
    }
    const { page, path } = this.selected;
    // A style="" on one that takes a <style> leaves for it, as the write does.
    this.#props().previewOwn(page, [...path], this.attr ? { attr: decls.map((d) => `${d.name}: ${d.value}`).join("; ") } : { css: scopeText(decls, this.source), ...(this.own.form === "attr" && { attr: "" }) });
    return decls;
  }

  // Padding as ↕ and ↔ (one or two words), or per side ("0" top … "3" left, written as few words as
  // say the four); the side left empty keeps the computed px.
  padding(side, text) {
    if (/^\d$/.test(side)) {
      const [t, r, b, l] = this.sides.with(+side, this.css(text.trim()) || this.sides[+side]);
      return (t === b && r === l ? (t === r ? [t] : [t, r]) : r === l ? [t, r, b] : [t, r, b, l]).join(" ");
    }
    const px = (n) => (n ? `${n}px` : "0");
    const [v, h] = this.pad.length ? [this.pad[0], this.pad[1] ?? this.pad[0]] : [px(this.selected.padding[0]), px(this.selected.padding[3])];
    const [nv, nh] = side === "v" ? [this.css(text.trim()) || v, h] : [v, this.css(text.trim()) || h];
    return nv === nh ? nv : `${nv} ${nh}`;
  }
  // A handle on the canvas: `gap`, or the `padding` side `i` (0 top, 1 right, 2 bottom, 3 left),
  // written as the panel writes it (at the frame's width): one or two words move the ↕ or ↔ pair, three or
  // four only that side. → {at(d, shift): the value `d` page px further, 0.25rem a step (4px in px),
  // Shift 1rem; live, done, back: the element's own value at this width now}, or null with no field to drag either
  // (a var(), a gap of two words, another unit).
  grip(name, i = 0) {
    if (!this.selected || !this.can) return null; // before `p`: the rules may still be on their way
    const v = this.p[name].value;
    if (v.includes("var(")) return null;
    const [w, pad] = [parts(v), this.selected.padding];
    const words = name === "gap" ? (w.length ? w : parts(this.selected.computed.gap)) : w.length > 2 ? w : [w[0] ?? `${pad[0]}px`, w[1] ?? w[0] ?? `${pad[3]}px`];
    const k = name === "gap" ? 0 : words.length === 4 ? i : words.length === 3 ? [0, 1, 2, 1][i] : i % 2;
    const m = words[k]?.match(/^(-?\d*\.?\d+)(rem|em|px)?$/);
    if ((name === "gap" && words.length !== 1) || !m || (!m[2] && +m[1])) return null;
    const unit = m[2] ?? "rem";
    const [step, per] = unit === "px" ? [4, 1] : [0.25, 16];
    return this.#handle(name, (d, shift) => {
      const s = step * (shift ? 4 : 1);
      const n = Math.max(0, Math.round((+m[1] + d / per) / s) * s);
      const out = words.with(k, n ? `${+n.toFixed(4)}${unit}` : "0");
      return out.length === 2 && out[0] === out[1] ? out[0] : out.join(" ");
    });
  }
  // A size handle on the canvas (D7): `width` or `height` → {at(px, shift, exact): a box `px` page
  // px big in rem, 0.25rem a step (Shift 1rem; `exact`, the magnet's, none: D12), at least 0, past
  // the parent too; live, done ("" = Hug, no value at this width), back}, or null when it cannot be written
  // or holds a function (var(), calc()).
  size(name) {
    if (!this.selected || !this.can || this.p[name].value.includes("(")) return null;
    return this.#handle(name, (px, shift, exact) => {
      const s = shift ? 1 : 0.25;
      const n = Math.max(0, exact ? px / 16 : Math.round(px / 16 / s) * s);
      return n ? `${+n.toFixed(4)}rem` : "0";
    });
  }
  // The canvas's move of an absolute or fixed selection (D13), by the sides it declares (`offsets`),
  // from the px each measures now → {at([dx, dy], shift, [ex, ey]): [[name, value]]; live; done: one
  // batch, one Ctrl+Z step; back: [[name, value]] its own at this width now}, or null when it cannot be
  // written or a side holds a function (var(), calc()).
  move() {
    if (!this.selected || !this.can) return null;
    const names = ["top", "right", "bottom", "left"];
    const at = offsets(names.map((n) => this.#declared(n)), this.#declared("inset"), names.map((n) => parseFloat(this.selected.value(n)) || 0));
    return at && { at, live: (values) => this.show(values), done: (values) => this.#moveTo(values), back: [...names, "inset"].map((n) => [n, this.#held(n)]) };
  }
  // A side as a move left it less than 1 s ago (the rules are read again only after the page takes
  // the write), else the element's own value at this width (`#held`) or as the cascade gives it (`#declared`).
  #moved = null; // {el, at, values: {name: value}}
  #recent = () => (this.#moved?.el === this.el && Date.now() - this.#moved.at < 1000 ? this.#moved.values : {});
  #held = (name) => this.#recent()[name] ?? (this.p[name].tag === "here" ? this.p[name].value : "");
  #declared = (name) => this.#recent()[name] ?? this.p[name].value;
  #writes = Promise.resolve(); // the moves' writes, one after the other
  #moveTo(values) {
    const todo = values.filter(([name, value]) => value !== this.#held(name));
    if (!todo.length) return;
    this.#moved = { el: this.el, at: Date.now(), values: { ...this.#recent(), ...Object.fromEntries(todo) } };
    return (this.#writes = this.#writes.then(() => this.#try(todo[0][0], () => this.#edit(todo.map(([prop, value]) => ({ o: this, prop, value }))))));
  }
  #handle = (name, at) => ({ at, live: (value) => this.live(name, value), done: (value) => this.write(name, value), back: this.#held(name) });
  // Padding's four sides: the declared words, or the computed px.
  sides = $derived.by(() => {
    const w = this.pad.length && !this.p.padding.value.includes("var(") ? this.pad : (this.selected?.padding ?? [0, 0, 0, 0]).map((n) => (n ? `${n}px` : "0"));
    return [w[0], w[1] ?? w[0], w[2] ?? w[0], w[3] ?? w[1] ?? w[0]];
  });
  sideOf = (side) => (/^\d$/.test(side) ? (this.pad.length ? shown(this.sides[+side]) : "") : shown((side === "v" ? this.pad[0] : (this.pad[1] ?? this.pad[0])) ?? ""));
  writePad = (side, text, input) => this.write("padding", this.padding(side, text), input, this.sideOf(side));

  // Drag on a field's label or icon, as in Figma: the number follows the pointer and the frames
  // show it live (no write); the release writes once. Steps: 0.25rem for space, 1px (0.0625rem)
  // for text size, 100 for weight, 0.05 for a unitless line height and the opacity (0-1); Shift × 10.
  // An empty field (or one showing the computed size, `data-computed`) starts from the computed px, in rem (weight and opacity: the number). Only a single number (with unit) scrubs. A variable: 1 per
  // step (1px, 1%, 1), 0.0625 in rem or em.
  scrub = (name, side) => (handle) => {
    const down = (e) => {
      if (e.button !== 0 || !this.can) return;
      const input = handle.closest(".style__field, .style__group").querySelector("input");
      const px = side ? this.selected.padding[{ v: 0, h: 3 }[side] ?? +side] : parseFloat(this.selected.computed[name]);
      const from = "computed" in input.dataset ? "" : input.value;
      const bare = name === "font-weight" || name === "opacity";
      const m = from ? from.trim().match(/^(-?\d*\.?\d+)([a-z%]*)$/) : !isNaN(px) && [, bare ? px : px / 16, bare ? "" : "rem"];
      if (!m) return;
      const [n0, unit] = [+m[1], m[2]];
      const space = /^(gap|padding|margin)$/.test(name);
      const [step, per] = isVar(name) ? [/^r?em$/.test(unit) ? 0.0625 : 1, 2] : name === "font-weight" ? [100, 10] : !unit ? [0.05, 2] : unit === "px" ? [1, 2] : space ? [0.25, 4] : [0.0625, 2];
      const value = (text) => (side ? this.padding(side, text) : this.css(text));
      const [x0, before] = [e.clientX, input.value];
      // A field showing the computed size follows the frames live, in px, as Figma's; the others show the number.
      const live = "computed" in input.dataset;
      let last = before;
      e.preventDefault();
      const move = (e) => {
        const n = Math.round((n0 + Math.trunc((e.clientX - x0) / per) * step * (e.shiftKey ? 10 : 1)) / step) * step;
        const v = name === "font-weight" ? Math.min(900, Math.max(100, n)) : name === "opacity" ? Math.min(1, Math.max(0, n)) : name === "margin" ? n : Math.max(0, n);
        last = `${+v.toFixed(4)}${unit}`;
        if (!live) input.value = last;
        this.live(name, value(last));
      };
      const up = () => {
        removeEventListener("pointermove", move);
        removeEventListener("pointerup", up);
        if (last !== before) side ? this.writePad(side, last, input) : this.write(name, last, input);
      };
      // On the window, so the drag goes on past the label.
      addEventListener("pointermove", move);
      addEventListener("pointerup", up);
    };
    handle.addEventListener("pointerdown", down);
    return () => handle.removeEventListener("pointerdown", down);
  };
}
