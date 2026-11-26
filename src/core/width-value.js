// A property's value per frame width (docs/formato.md, D3), with no Node import: the editor uses it.
// The in-memory model: the file holds the element's <style>@scope (widthRules, scopeStyle below),
// never an if(); the model reads and writes this canonical text form:
//   if(media(max-width: 360px): a; media(max-width: 768px): b; media(min-width: 1440px): c; else: base)
// `else` is the source width's value; the max-width branches are widths below the source,
// narrowest first; the min-width ones are widths above it, widest first (the first true branch
// wins). A width without a branch of its own follows the nearest wider one below the source, the
// nearest narrower one above it (D15: as an @media cascade). `revert-layer` = no value of the
// element's own there (the Style's or the component's shows). A value without `if()` holds at
// every width. Any other `if()` is foreign: read as text, never written.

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

const COND = /^media\(\s*(max|min)-width\s*:\s*(\d+)px\s*\)$/i;

// Text → {base, below: [[width, value]] narrowest first, above: [[width, value]] widest first},
// or {foreign: text, why} for an `if()` out of the form: "form", "else" (no `else` branch: the
// widths no branch covers get the property's initial value) or "empty" (a branch with no value).
// No text = no value of its own: base NONE.
export function parse(text) {
  const t = String(text ?? "").trim();
  if (!/(^|[^\w-])if\(/i.test(t)) return { base: t || NONE, below: [], above: [] };
  const foreign = (why) => ({ foreign: t, why });
  const inner = /^if\(/i.test(t) && t.endsWith(")") && split(t.slice(3, -1), ";");
  if (!inner) return foreign("form");
  const [below, above] = [[], []];
  let base = null;
  for (const [i, piece] of inner.entries()) {
    const [cond, ...rest] = split(piece, ":");
    const value = rest.join(":").trim();
    if (!rest.length || /(^|[^\w-])if\(/i.test(value)) return foreign("form");
    if (!value) return foreign("empty");
    if (cond.trim() === "else") {
      if (i !== inner.length - 1) return foreign("form");
      base = value;
      continue;
    }
    const m = cond.trim().match(COND);
    if (!m) return foreign("form");
    (m[1].toLowerCase() === "max" ? below : above).push([+m[2], value]);
  }
  if (base === null) return foreign("else");
  // Canonical order, and every max-width below every min-width: else first-true-wins would hide one.
  const rising = (l) => l.every(([w], i) => !i || w > l[i - 1][0]);
  if (!rising(below) || !rising(above.toReversed()) || (below.length && above.length && below.at(-1)[0] >= above.at(-1)[0])) return foreign("form");
  return { base, below, above };
}

// The parsed value → text; null when nothing of its own is left (the declaration goes).
export function serialize(v) {
  if (v.foreign) return v.foreign;
  const branches = [...v.below.map(([w, x]) => `media(max-width: ${w}px): ${x}`), ...v.above.map(([w, x]) => `media(min-width: ${w}px): ${x}`)];
  if (!branches.length) return v.base === NONE ? null : v.base;
  return `if(${branches.join("; ")}; else: ${v.base})`;
}

// What `text` gives at `width`: the value as written, null when the element has nothing of its own
// there (NONE), the whole text when foreign (the browser decides).
export function valueAt(text, width) {
  const v = parse(text);
  if (v.foreign) return v.foreign;
  const hit = v.below.find(([w]) => width <= w) ?? v.above.find(([w]) => width >= w);
  const x = hit ? hit[1] : v.base;
  return x === NONE ? null : x;
}

// Whether `width` has a value of its own in `text` (a branch, or the source's `else`).
export function ownAt(text, width, { source }) {
  const v = parse(text);
  if (v.foreign) return true;
  if (width === source) return v.base !== NONE;
  return (width < source ? v.below : v.above).some(([w]) => w === width);
}

// `text` with `width` set to `next` (null or "" = nothing of its own there) for a section whose
// source is `source`: the source sets `else`; another width, its branch, which the widths beyond
// it without one follow. Branches that repeat what they would follow anyway go. → text or null.
export function setAt(text, width, next, { source }) {
  const v = parse(text);
  if (v.foreign) throw new Error(`not a value the app writes: ${v.foreign}`);
  if (v.below.some(([w]) => w >= source) || v.above.some(([w]) => w <= source)) throw new Error(`the branches of "${text}" do not fit source ${source}`);
  const x = next == null || !String(next).trim() ? NONE : String(next).trim();
  if (width === source) v.base = x;
  else {
    const side = width < source ? v.below : v.above;
    const kept = [...side.filter(([w]) => w !== width), [width, x]];
    side.splice(0, side.length, ...kept.sort(width < source ? (a, b) => a[0] - b[0] : (a, b) => b[0] - a[0]));
  }
  // A branch equal to the next one toward the source (or to `else`) changes nothing.
  for (const side of [v.below, v.above])
    for (let i = side.length - 1; i >= 0; i--) if (side[i][1] === (side[i + 1]?.[1] ?? v.base)) side.splice(i, 1);
  return serialize(v);
}

// `text` without `width`'s own value: the source's goes to NONE; another width's branch goes, and
// that width follows the next one toward the source again.
export function dropAt(text, width, { source }) {
  const v = parse(text);
  if (v.foreign) throw new Error(`not a value the app writes: ${v.foreign}`);
  if (width === source) return setAt(text, width, null, { source });
  for (const side of [v.below, v.above]) side.splice(0, side.length, ...side.filter(([w]) => w !== width));
  return setAt(serialize(v) ?? "", source, v.base, { source });
}

// The element's own declarations [{name, value}] with `prop` set to `value` at `width` (none or
// the source's = the base; another width's branch, "" = its own value dropped: ↺). `all`: one
// plain value at every width (Apply to all), "" = the declaration goes. A value that serializes to
// nothing takes the declaration out; a new one goes last. → a new list.
export function setOwn(decls, prop, value, { width, source, all } = {}) {
  if (width != null && source == null) throw new Error("a width needs its source");
  const old = decls.find((d) => d.name === prop)?.value ?? "";
  const v = parse(old);
  if (v.foreign) throw new Error(`not a value the app writes: ${v.foreign}`);
  const x = String(value ?? "").trim();
  const next = all ? x || null : width == null || width === source ? setAt(old, source, x, { source }) : x ? setAt(old, width, x, { source }) : dropAt(old, width, { source });
  const out = decls.filter((d) => d.name !== prop || next);
  return out.some((d) => d.name === prop) ? out.map((d) => (d.name === prop ? { name: prop, value: next } : d)) : next ? [...out, { name: prop, value: next }] : out;
}

// The declarations (each value plain or one canonical if()) as the format writes an element's own
// CSS (D3): the source width's values in `:scope`, then one @media per other width with what
// changes there, in the order the cascade needs: below the source widest first, above it
// narrowest first (the later one wins where both hold, as the if()'s first true branch).
// A foreign if() throws: nothing writes one. → {base: [[name, value]], media: [[condition, [[name, value]]]]}.
export function widthRules(decls) {
  const base = [], media = new Map();
  const at = (cond, w, name, value) => (media.get(cond) ?? media.set(cond, { w, decls: [] }).get(cond)).decls.push([name, value]);
  for (const { name, value } of decls) {
    const v = parse(value);
    if (v.foreign) throw new Error(`${name}: not a value the app writes: ${v.foreign}`);
    if (v.base !== NONE) base.push([name, v.base]);
    for (const [w, x] of v.below) at(`(max-width: ${w}px)`, -w, name, x);
    for (const [w, x] of v.above) at(`(min-width: ${w}px)`, w, name, x);
  }
  return { base, media: [...media].sort((a, b) => a[1].w - b[1].w).map(([cond, { decls }]) => [cond, decls]) };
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
export function scopeText(decls) {
  const css = widthRules(decls);
  return css.base.length || css.media.length ? `@scope { ${rulesText(css, ":scope")} }` : "";
}

// ---- isolated breakpoints (docs/pendências/uxui-1-isolado-contrato.md): each breakpoint inherits
// only from the source; on disk one @media per breakpoint, a range that never crosses another.
// Not used by the app yet. The in-memory text: if(media(width: 360px): a; media(width: 768px): b;
// else: base), widths narrowest first, each its own value (no branch follows another).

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

const RANGE = [/^\(width (<=|<|>=|>) (\d+)px\)$/, /^\((\d+)px (<=|<) width (<=|<) (\d+)px\)$/];
// A range condition → {lo, hi} (each [width, inclusive] or null), or null out of the six forms.
export function parseRange(cond) {
  const [one, two] = RANGE.map((r) => String(cond).trim().match(r));
  if (two) return +two[1] < +two[4] ? { lo: [+two[1], two[2] === "<="], hi: [+two[4], two[3] === "<="] } : null;
  if (!one) return null;
  const end = [+one[2], one[1].endsWith("=")];
  return one[1].startsWith("<") ? { lo: null, hi: end } : { lo: end, hi: null };
}
// Whether viewport width `x` is inside `cond`.
export function inRange(cond, x) {
  const r = parseRange(cond);
  if (!r) throw new Error(`not a range: ${cond}`);
  return (!r.lo || (r.lo[1] ? x >= r.lo[0] : x > r.lo[0])) && (!r.hi || (r.hi[1] ? x <= r.hi[0] : x < r.hi[0]));
}
// The width of the list whose range holds viewport width `x` (the source where none does).
export const ownerAt = (x, spec) => ranges(spec.widths, spec).find(([, c]) => inRange(c, x))?.[0] ?? spec.source;

const AT = /^media\(\s*width\s*:\s*(\d+)px\s*\)$/i;
// Text → {base, at: [[width, value]] narrowest first} or {foreign: text}.
export function isoParse(text) {
  const t = String(text ?? "").trim();
  if (!/(^|[^\w-])if\(/i.test(t)) return { base: t || NONE, at: [] };
  const foreign = { foreign: t };
  const inner = /^if\(/i.test(t) && t.endsWith(")") && split(t.slice(3, -1), ";");
  if (!inner) return foreign;
  let base = null;
  const at = [];
  for (const [i, piece] of inner.entries()) {
    const [cond, ...rest] = split(piece, ":");
    const value = rest.join(":").trim();
    if (!value || /(^|[^\w-])if\(/i.test(value)) return foreign;
    if (cond.trim() === "else") {
      if (i !== inner.length - 1) return foreign;
      base = value;
      continue;
    }
    const m = cond.trim().match(AT);
    if (!m || at.some(([w]) => w === +m[1])) return foreign;
    at.push([+m[1], value]);
  }
  return base === null ? foreign : { base, at: at.sort((a, b) => a[0] - b[0]) };
}

// The parsed value → text; null when nothing of its own is left.
export function isoSerialize(v) {
  if (v.foreign) return v.foreign;
  if (!v.at.length) return v.base === NONE ? null : v.base;
  return `if(${v.at.map(([w, x]) => `media(width: ${w}px): ${x}`).join("; ")}; else: ${v.base})`;
}

const iso = (text) => {
  const v = isoParse(text);
  if (v.foreign) throw new Error(`not a value the app writes: ${v.foreign}`);
  return v;
};
// What `text` gives at breakpoint `width`: its own value there, else the source's; null for NONE.
export function isoValueAt(text, width) {
  const v = iso(text);
  const x = v.at.find(([w]) => w === width)?.[1] ?? v.base;
  return x === NONE ? null : x;
}
// Whether `width` has a value of its own (the source: its base).
export function isoOwnAt(text, width, { source }) {
  const v = iso(text);
  return width === source ? v.base !== NONE : v.at.some(([w]) => w === width);
}
// `text` with `width` set to `next` (null or "" = its own value goes). Nothing else changes: no
// other width follows it, and a value equal to the source's stays. → text or null.
export function isoSetAt(text, width, next, { source }) {
  const v = iso(text);
  const x = next == null || !String(next).trim() ? null : String(next).trim();
  if (width === source) v.base = x ?? NONE;
  else v.at = [...v.at.filter(([w]) => w !== width), ...(x == null ? [] : [[width, x]])].sort((a, b) => a[0] - b[0]);
  return isoSerialize(v);
}
// setOwn for the isolated model: `prop` set to `value` at `width` (none = the source); `all` one
// plain value at every width, "" = the declaration goes. → a new list.
export function isoSetOwn(decls, prop, value, { width, source, all } = {}) {
  if (width != null && source == null) throw new Error("a width needs its source");
  const x = String(value ?? "").trim();
  const next = all ? x || null : isoSetAt(decls.find((d) => d.name === prop)?.value ?? "", width ?? source, x, { source });
  const out = decls.filter((d) => d.name !== prop || next);
  return out.some((d) => d.name === prop) ? out.map((d) => (d.name === prop ? { name: prop, value: next } : d)) : next ? [...out, { name: prop, value: next }] : out;
}

// The declarations as the isolated format writes them: the source's in `:scope`, then one @media
// per breakpoint with a value of its own, in `list`'s order (ranges'). → widthRules's shape.
export function isoRules(decls, list) {
  const conds = new Map(list), base = [], media = new Map(list.map(([, c]) => [c, []]));
  for (const { name, value } of decls) {
    const v = iso(value);
    if (v.base !== NONE) base.push([name, v.base]);
    for (const [w, x] of v.at) {
      if (!conds.has(w)) throw new Error(`${name}: a value at ${w}, which is not a breakpoint`);
      media.get(conds.get(w)).push([name, x]);
    }
  }
  return { base, media: [...media].filter(([, d]) => d.length) };
}
// The rules of a <style> as read ([[condition or "", [[name, value]]]]) → declarations, each
// condition one of `list`'s ranges; another one throws.
export function isoDecls(rules, list) {
  const widthOf = new Map(list.map(([w, c]) => [c, w])), out = new Map();
  for (const [cond, decls] of rules) {
    if (cond && !widthOf.has(cond)) throw new Error(`@media ${cond}: not a range of this page's breakpoints`);
    for (const [name, value] of decls) {
      const v = out.get(name) ?? { base: NONE, at: [] };
      if (cond) v.at.push([widthOf.get(cond), value]);
      else v.base = value;
      out.set(name, v);
    }
  }
  return [...out].map(([name, v]) => ({ name, value: isoSerialize({ base: v.base, at: v.at.sort((a, b) => a[0] - b[0]) }) }));
}

// A cascade value (parse's) at width `w`, NONE kept.
const cascadeAt = (v, w) => v.below.find(([b]) => w <= b)?.[1] ?? v.above.find(([a]) => w >= a)?.[1] ?? v.base;
// Cascade declarations → isolated ones on the page's `widths` with its `source`: each breakpoint
// gets what the cascade gave there, written where it differs from the source or was its own.
export function isolate(decls, { widths, source }) {
  return decls.flatMap(({ name, value }) => {
    const v = parse(value);
    if (v.foreign) throw new Error(`${name}: not a value the app writes: ${v.foreign}`);
    const own = new Set([...v.below, ...v.above].map(([w]) => w));
    for (const w of own) if (!widths.includes(w)) throw new Error(`${name}: a value at ${w}, a width no frame has`);
    if (v.below.some(([w]) => w >= source) || v.above.some(([w]) => w <= source)) throw new Error(`${name}: the branches of "${value}" do not fit source ${source}`);
    const at = [...new Set(widths)].filter((w) => w !== source).sort((a, b) => a - b).map((w) => [w, cascadeAt(v, w)]).filter(([w, x]) => own.has(w) || x !== v.base);
    const text = isoSerialize({ base: v.base, at });
    return text == null ? [] : [{ name, value: text }];
  });
}

// One element's declarations when the page's list changes (contract, "rebreak"), `spec`
// {widths, source, sense} the list before; `op` one of {add: w} (w gets a copy of the width whose
// range held it, C3b), {remove: w}, {move: [w, to]} (to stays between w's neighbours, C2),
// {sense: s}, {source: t} (t's values become the base; every other width keeps what it showed).
// → {decls, spec} with the list after.
export function rebreak(decls, op, spec) {
  const list = [...new Set(spec.widths)].sort((a, b) => a - b);
  const each = (f) => decls.flatMap(({ name, value }) => {
    const text = isoSerialize(f(iso(value)));
    return text == null ? [] : [{ name, value: text }];
  });
  const sorted = (at) => at.sort((a, b) => a[0] - b[0]);
  if (op.add != null) {
    if (list.includes(op.add)) throw new Error(`${op.add} is a breakpoint already`);
    const from = ownerAt(op.add, spec);
    return { spec: { ...spec, widths: [...list, op.add] }, decls: each((v) => {
      const x = from === spec.source ? null : v.at.find(([w]) => w === from)?.[1];
      return x == null ? v : { ...v, at: sorted([...v.at, [op.add, x]]) };
    }) };
  }
  if (op.remove != null) {
    if (op.remove === spec.source) throw new Error("the source is not removed");
    return { spec: { ...spec, widths: list.filter((w) => w !== op.remove) }, decls: each((v) => ({ ...v, at: v.at.filter(([w]) => w !== op.remove) })) };
  }
  if (op.move) {
    const [w, to] = op.move, i = list.indexOf(w);
    if (i < 0) throw new Error(`${w} is not a breakpoint`);
    if (!(to > (list[i - 1] ?? 0) && to < (list[i + 1] ?? Infinity))) throw new Error(`${to} crosses a neighbour of ${w}`);
    const source = spec.source === w ? to : spec.source;
    return { spec: { ...spec, source, widths: list.map((x) => (x === w ? to : x)) }, decls: each((v) => ({ ...v, at: sorted(v.at.map(([x, y]) => [x === w ? to : x, y])) })) };
  }
  if ("sense" in op) return { spec: { ...spec, sense: op.sense }, decls };
  if (op.source != null) {
    const t = op.source;
    if (!list.includes(t)) throw new Error(`${t} is not a breakpoint`);
    return { spec: { ...spec, source: t }, decls: each((v) => {
      const base = v.at.find(([w]) => w === t)?.[1] ?? v.base;
      const at = list.filter((w) => w !== t).flatMap((w) => {
        const own = w === spec.source ? null : v.at.find(([x]) => x === w)?.[1];
        return own != null ? [[w, own]] : v.base !== base ? [[w, v.base]] : [];
      });
      return { base, at };
    }) };
  }
  throw new Error(`no such change: ${JSON.stringify(op)}`);
}

// A new <style> for the element whose start tag begins at `start` and ends at `after` in `html`,
// as the text to insert at `after`: on its own line, `step` in from the tag's line, when the
// content starts on the next line; else on the tag's line, in the one-line form.
export function newStyle(html, start, after, css, step) {
  const own = html.slice(html.lastIndexOf("\n", start - 1) + 1, start).match(/^\s*/)[0];
  return /^[ \t]*\n/.test(html.slice(after)) ? `\n${own}${step}${scopeStyle(css, [own + step, step])}` : scopeStyle(css);
}
