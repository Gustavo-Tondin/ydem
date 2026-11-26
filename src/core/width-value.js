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

// A new <style> for the element whose start tag begins at `start` and ends at `after` in `html`,
// as the text to insert at `after`: on its own line, `step` in from the tag's line, when the
// content starts on the next line; else on the tag's line, in the one-line form.
export function newStyle(html, start, after, css, step) {
  const own = html.slice(html.lastIndexOf("\n", start - 1) + 1, start).match(/^\s*/)[0];
  return /^[ \t]*\n/.test(html.slice(after)) ? `\n${own}${step}${scopeStyle(css, [own + step, step])}` : scopeStyle(css);
}
