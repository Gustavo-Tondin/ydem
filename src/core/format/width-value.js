// A property's value per breakpoint (docs/arquivo/uxui-1-isolado-contrato.md), with no Node
// import: the editor uses it. Each breakpoint inherits only from the source: on disk the element's
// <style>@scope has the source's values in `:scope` and one @media per breakpoint, a range that
// never crosses another (widthRules, scopeStyle below). In memory, one canonical text per property:
//   if(media(width <= 720px): 0; media(720px < width <= 1080px): 1rem; else: 2rem)
// each branch `media` + a range condition (parseRange), lowest first, no two crossing; `else` the
// source's value, which holds wherever no branch does. `revert-layer` = no value of the element's
// own there (the Style's or the component's shows). Reading needs no page list; only writing a
// branch for a width needs the page's {widths, source, sense} (ranges). Any other `if()` is
// foreign: read as text, never written.

export const NONE = "revert-layer";

// Top-level pieces of `text` cut at `sep`, outside parentheses and quotes; null when the
// parentheses do not balance.
export function split(text, sep) {
  const out = [""];
  let [depth, quote] = [0, ""];
  for (let i = 0; i < text.length; i++) {
    let ch = text[i];
    if (quote) {
      if (ch === "\\") ch += text[++i] ?? "";
      else if (ch === quote) quote = "";
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(") depth++;
    else if (ch === ")" && --depth < 0) return null;
    else if (ch === sep && !depth) {
      out.push("");
      continue;
    }
    out[out.length - 1] += ch;
  }
  return depth || quote ? null : out;
}

// Each width's range for the list `widths`, its `source` and `sense` ("max": the width tops its
// range, "min": it floors it, null: max below the source, min above) → [[width, condition]] in
// the order the format writes them: below the source nearest first, then above it nearest first.
// The narrowest and the widest cover what lies beyond them; the source has no range of its own.
export function ranges(widths, { source, sense = null }) {
  const list = [...new Set(widths)].sort((a, b) => a - b);
  if (!list.includes(source)) throw new Error(`source ${source} is not one of ${list.join(" ")}`);
  const out = list.flatMap((w, i) => {
    if (w === source) return [];
    const [lo, hi] = [list[i - 1], list[i + 1]];
    if ((sense ?? (w < source ? "max" : "min")) === "max") return [[w, lo == null ? `(width <= ${w}px)` : hi == null ? `(width > ${lo}px)` : `(${lo}px < width <= ${w}px)`]];
    return [[w, hi == null ? `(width >= ${w}px)` : lo == null ? `(width < ${hi}px)` : `(${w}px <= width < ${hi}px)`]];
  });
  const side = (w) => (w < source ? 0 : 1);
  return out.sort(([a], [b]) => side(a) - side(b) || Math.abs(a - source) - Math.abs(b - source));
}

// The page's sense as its breakpoints show it: `sense`, else max with every breakpoint below the
// source, min with every one above, null with both sides (or the source alone).
export function senseIn({ widths, source, sense = null }) {
  const [below, above] = [widths.some((w) => w < source), widths.some((w) => w > source)];
  return sense ?? (below === above ? null : below ? "max" : "min");
}

// An if() in a value: the format writes none (a value per width is a @media range).
export const IF = /(^|[^\w-])if\(/i;
// A width of the cascade of before (each breakpoint inheriting from the next): width-cascade.
export const CASCADE = /\((?:max|min)-width\s*:/i;
// The six range forms parseRange reads, as a message says them.
export const FORMS = "(width <= Bpx), (Apx < width <= Bpx), (width > Apx), (Apx <= width < Bpx), (width >= Apx) or (width < Bpx)";
const RANGE = [/^\(width (<=|<|>=|>) (\d+)px\)$/, /^\((\d+)px (<) width (<=) (\d+)px\)$|^\((\d+)px (<=) width (<) (\d+)px\)$/];
// A range condition, one of the six forms → {lo, hi} (each [width, inclusive] or null), else null.
export function parseRange(cond) {
  const [one, m] = RANGE.map((r) => String(cond).trim().match(r));
  const two = m && (m[1] ? m.slice(1, 5) : m.slice(5, 9));
  if (two) return +two[0] < +two[3] ? { lo: [+two[0], two[1] === "<="], hi: [+two[3], two[2] === "<="] } : null;
  if (!one) return null;
  const end = [+one[2], one[1].endsWith("=")];
  return one[1].startsWith("<") ? { lo: null, hi: end } : { lo: end, hi: null };
}
const range = (cond) => {
  const r = parseRange(cond);
  if (!r) throw new Error(`not a range: ${cond}`);
  return r;
};
// Whether viewport width `x` is inside `cond`.
export function inRange(cond, x) {
  const r = range(cond);
  return (!r.lo || (r.lo[1] ? x >= r.lo[0] : x > r.lo[0])) && (!r.hi || (r.hi[1] ? x <= r.hi[0] : x < r.hi[0]));
}
// Whether two ranges share a width (any real one: zoom gives fractional widths).
export function crosses(a, b) {
  const [p, q] = [range(a), range(b)];
  const lo = [p.lo, q.lo].filter(Boolean).sort((x, y) => y[0] - x[0] || x[1] - y[1])[0];
  const hi = [p.hi, q.hi].filter(Boolean).sort((x, y) => x[0] - y[0] || x[1] - y[1])[0];
  return !lo || !hi || lo[0] < hi[0] || (lo[0] === hi[0] && lo[1] && hi[1]);
}
// The width of the list whose range holds viewport width `x` (the source where none does).
export const ownerAt = (x, spec) => ranges(spec.widths, spec).find(([, c]) => inRange(c, x))?.[0] ?? spec.source;
// The range of breakpoint `w` in the page's `spec` {widths, source, sense}; null for the source.
export function condAt(w, spec) {
  if (!spec.widths?.includes(w)) throw new Error(`${w} is not one of the page's widths`);
  return w === spec.source ? null : ranges(spec.widths, spec).find(([x]) => x === w)[1];
}

// Ranges that never cross, lowest first.
const low = (c) => range(c).lo?.[0] ?? -Infinity;
const byRange = ([a], [b]) => low(a) - low(b) || (range(a).lo?.[1] ? 0 : 1) - (range(b).lo?.[1] ? 0 : 1);

// Text → {base, at: [[condition, value]] lowest first}, or {foreign: text, why} for an `if()` out of
// the form: "form", "else" (no `else` branch), "empty" (a branch with no value) or "cross" (two
// branches that share a width). No if() = one value everywhere; no text = base NONE.
export function parse(text) {
  const t = String(text ?? "").trim();
  if (!IF.test(t)) return { base: t || NONE, at: [] };
  const foreign = (why) => ({ foreign: t, why });
  const inner = /^if\(/i.test(t) && t.endsWith(")") && split(t.slice(3, -1), ";");
  if (!inner) return foreign("form");
  const at = [];
  let base = null;
  for (const [i, piece] of inner.entries()) {
    const [head, ...rest] = split(piece, ":");
    const value = rest.join(":").trim();
    if (!rest.length || IF.test(value)) return foreign("form");
    if (!value) return foreign("empty");
    if (head.trim() === "else") {
      if (i !== inner.length - 1) return foreign("form");
      base = value;
      continue;
    }
    const cond = head.trim().match(/^media(\(.*\))$/)?.[1];
    if (!cond || !parseRange(cond)) return foreign("form");
    if (at.some(([c]) => crosses(c, cond))) return foreign("cross");
    at.push([cond, value]);
  }
  return base === null ? foreign("else") : { base, at: at.sort(byRange) };
}

// The parsed value → text; null when nothing of its own is left (the declaration goes).
export function serialize(v) {
  if (v.foreign) return v.foreign;
  if (!v.at.length) return v.base === NONE ? null : v.base;
  return `if(${v.at.toSorted(byRange).map(([c, x]) => `media${c}: ${x}`).join("; ")}; else: ${v.base})`;
}

const writable = (text, name = "") => {
  const v = parse(text);
  if (v.foreign) throw new Error(`${name ? `${name}: ` : ""}not a value the app writes: ${v.foreign}`);
  return v;
};

// What `text` gives at viewport (frame) width `w`: the branch whose range holds it, else the
// source's; null when the element has nothing of its own there (NONE), the whole text when foreign.
export function valueAt(text, w) {
  const v = parse(text);
  if (v.foreign) return v.foreign;
  const x = v.at.find(([c]) => inRange(c, w))?.[1] ?? v.base;
  return x === NONE ? null : x;
}

// Whether width `w` has a value of its own in `text` (a branch holding it, or the source's base).
export function ownAt(text, w, { source }) {
  const v = parse(text);
  if (v.foreign) return true;
  return w === source ? v.base !== NONE : v.at.some(([c]) => inRange(c, w));
}

// `text` with breakpoint `w` of the page `spec` set to `next` (null or "" = nothing of its own
// there): the source sets the base; another width its branch, the range condAt gives. Nothing else
// changes: no width follows another, and a value equal to the base stays. A branch that holds `w`
// with another condition was written for another list: an error. → text or null.
export function setAt(text, w, next, spec) {
  const v = writable(text);
  const x = next == null || !String(next).trim() ? null : String(next).trim();
  const i = v.at.findIndex(([c]) => inRange(c, w));
  const cond = w === spec.source ? null : condAt(w, spec);
  if (i >= 0 && v.at[i][0] !== cond) throw new Error(`the branch ${v.at[i][0]} holds ${w}, whose range is ${cond ?? "the source's"}: written for another list of widths`);
  if (!cond) v.base = x ?? NONE;
  else {
    if (i >= 0) v.at.splice(i, 1);
    const hit = x != null && v.at.find(([c]) => crosses(c, cond));
    if (hit) throw new Error(`the branch ${hit[0]} crosses ${cond}: written for another list of widths`);
    if (x != null) v.at.push([cond, x]);
  }
  return serialize(v);
}

// The element's own declarations [{name, value}] with `prop` set to `value` at `width` (none or
// the source's = the base; another width its branch, "" = its own value goes: ↺). `all`: one plain
// value at every width (Apply to all), "" = the declaration goes. A value that serializes to
// nothing takes the declaration out; a new one goes last. Callers pass {width, ...spec}. → a new list.
export function setOwn(decls, prop, value, { width, source, widths, sense, all } = {}) {
  if (width != null && source == null) throw new Error("a width needs its source");
  if (width != null && width !== source && !widths) throw new Error("a breakpoint needs the page's widths");
  const old = decls.find((d) => d.name === prop)?.value ?? "";
  writable(old);
  const x = String(value ?? "").trim();
  const next = all ? x || null : setAt(old, width ?? source, x, { widths, source, sense });
  const out = decls.filter((d) => d.name !== prop || next);
  return out.some((d) => d.name === prop) ? out.map((d) => (d.name === prop ? { name: prop, value: next } : d)) : next ? [...out, { name: prop, value: next }] : out;
}

// The declarations as the format writes an element's own CSS: the source's values in `:scope`,
// then one @media per range with what that breakpoint has of its own, below the source nearest
// first, then above it nearest first (a range is below when its top is at or under the source).
// Ranges never cross, so the order changes nothing on screen: it is what makes a write come back
// byte for byte. `source` is needed only when there is a branch. A foreign if() throws.
// → {base: [[name, value]], media: [[condition, [[name, value]]]]}.
export function widthRules(decls, source) {
  const base = [], media = new Map();
  for (const { name, value } of decls) {
    const v = writable(value, name);
    if (v.base !== NONE) base.push([name, v.base]);
    for (const [c, x] of v.at) (media.get(c) ?? media.set(c, []).get(c)).push([name, x]);
  }
  if (!media.size) return { base, media: [] };
  if (source == null) throw new Error("a breakpoint needs the page's source");
  const conds = [...media.keys()];
  for (const [i, c] of conds.entries()) {
    if (inRange(c, source)) throw new Error(`@media ${c} holds the source, ${source}`);
    const hit = conds.slice(0, i).find((d) => crosses(c, d));
    if (hit) throw new Error(`@media ${c} crosses @media ${hit}`);
  }
  const place = (c) => {
    const { lo, hi } = range(c);
    return hi && hi[0] <= source ? [0, source - hi[0]] : [1, lo[0] - source];
  };
  return { base, media: [...media].sort(([a], [b]) => place(a)[0] - place(b)[0] || place(a)[1] - place(b)[1]) };
}

const body = (decls) => decls.map(([n, v]) => `${n}: ${v};`).join(" ");
// `widthRules`'s result as rules for `selector`, one per line (`pad` before each) or on one line.
export function rulesText({ base, media }, selector, pad = null) {
  const rules = [...(base.length ? [`${selector} { ${body(base)} }`] : []), ...media.map(([c, d]) => `@media ${c} { ${selector} { ${body(d)} } }`)];
  return pad === null ? rules.join(" ") : rules.map((r) => `${pad}${r}\n`).join("");
}

// The element's <style>: one @scope rule (its root = the element, the <style>'s parent).
// `indent`: the <style>'s own indentation and one step (multi-line); null = one line, for an
// element whose content starts on its tag's line (a newline there would add a space).
export const scopeStyle = (css, indent = null) =>
  indent === null ? `<style>@scope { ${rulesText(css, ":scope")} }</style>` : `<style>@scope {\n${rulesText(css, ":scope", indent[0] + indent[1])}${indent[0]}}</style>`;

// The <style>'s textContent on one line, "" with nothing to write (the live preview's).
export function scopeText(decls, source) {
  const css = widthRules(decls, source);
  return css.base.length || css.media.length ? `@scope { ${rulesText(css, ":scope")} }` : "";
}

// One element's declarations when the page's list changes (contract, "rebreak"), `spec`
// {widths, source, sense} the list before, every condition one of its ranges; `op` one of
// {add: w} (w gets a copy of the width whose range held it, C3b), {remove: w}, {move: [w, to]}
// (to stays between w's neighbours, C2), {sense: s}, {source: t} (t's values become the base;
// every other width keeps what it showed). → {decls, spec} with the list after, the conditions
// re-derived from it.
export function rebreak(decls, op, spec) {
  const list = [...new Set(spec.widths)].sort((a, b) => a - b);
  const widthOf = new Map(ranges(list, spec).map(([w, c]) => [c, w]));
  const own = (v, w) => v.at.find(([x]) => x === w)?.[1];
  let next, f = (v) => v;
  if (op.add != null) {
    if (list.includes(op.add)) throw new Error(`${op.add} is a breakpoint already`);
    const from = ownerAt(op.add, spec);
    next = { ...spec, widths: [...list, op.add].sort((a, b) => a - b) };
    f = (v) => (from === spec.source || own(v, from) == null ? v : { ...v, at: [...v.at, [op.add, own(v, from)]] });
  } else if (op.remove != null) {
    if (op.remove === spec.source) throw new Error("the source is not removed");
    if (!list.includes(op.remove)) throw new Error(`${op.remove} is not a breakpoint`);
    next = { ...spec, widths: list.filter((w) => w !== op.remove) };
    f = (v) => ({ ...v, at: v.at.filter(([w]) => w !== op.remove) });
  } else if (op.move) {
    const [w, to] = op.move, i = list.indexOf(w);
    if (i < 0) throw new Error(`${w} is not a breakpoint`);
    if (!(to > (list[i - 1] ?? 0) && to < (list[i + 1] ?? Infinity))) throw new Error(`${to} crosses a neighbour of ${w}`);
    next = { ...spec, source: spec.source === w ? to : spec.source, widths: list.map((x) => (x === w ? to : x)) };
    f = (v) => ({ ...v, at: v.at.map(([x, y]) => [x === w ? to : x, y]) });
  } else if ("sense" in op) next = { ...spec, sense: op.sense };
  else if (op.source != null) {
    const t = op.source;
    if (!list.includes(t)) throw new Error(`${t} is not a breakpoint`);
    next = { ...spec, source: t };
    f = (v) => {
      const base = own(v, t) ?? v.base;
      return { base, at: list.filter((w) => w !== t).flatMap((w) => (own(v, w) != null ? [[w, own(v, w)]] : v.base !== base ? [[w, v.base]] : [])) };
    };
  } else throw new Error(`no such change: ${JSON.stringify(op)}`);
  const condOf = new Map(ranges(next.widths, next));
  return {
    spec: next,
    decls: decls.flatMap(({ name, value }) => {
      const v = writable(value, name);
      const at = v.at.map(([c, x]) => {
        if (!widthOf.has(c)) throw new Error(`${name}: @media ${c} is not a range of this page's breakpoints`);
        return [widthOf.get(c), x];
      });
      const out = f({ base: v.base, at });
      const text = serialize({ base: out.base, at: out.at.map(([w, x]) => [condOf.get(w), x]) });
      return text == null ? [] : [{ name, value: text }];
    }),
  };
}

// A new <style> for the element whose start tag begins at `start` and ends at `after` in `html`,
// as the text to insert at `after`: on its own line, `step` in from the tag's line, when the
// content starts on the next line; else on the tag's line, in the one-line form.
export function newStyle(html, start, after, css, step) {
  const own = html.slice(html.lastIndexOf("\n", start - 1) + 1, start).match(/^\s*/)[0];
  return /^[ \t]*\n/.test(html.slice(after)) ? `\n${own}${step}${scopeStyle(css, [own + step, step])}` : scopeStyle(css);
}
