import postcss from "postcss";
import { cpSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join, posix } from "node:path";
import { elementsOf, rebase } from "./convert.js";
import { SHEETS, scopeDecls, takesStyle } from "./format.js";
import { NONE, parse as parseValue, widthRules } from "./width-value.js";
import { encode, pagesOf } from "./canvas.js";

// The format → a plain site (Export, Copy HTML/CSS; docs/formato.md): each element's own CSS (its
// <style>@scope or style="") becomes a class, equal ones one class, in `local.css`, unlayered and
// linked after the three sheets, so it beats them as the <style> did; each width an
// `@media (width <= Npx)`; a `revert-layer` branch becomes ranges where the value holds. The sheets
// keep their `@layer` (CSS of every browser since 2022): Styles, components and tokens keep their
// names, and who wins stays the same. `data-name` goes; `.ydem/` is not copied.

export const LOCAL = "local.css";

// widthRules's condition → the range form the export writes.
const range = (c) => c.replace(/^\(max-width: (\d+)px\)$/, "(width <= $1px)").replace(/^\(min-width: (\d+)px\)$/, "(width >= $1px)");

// A value with a revert-layer branch as the widths where it holds: [[condition | null, value]].
function segments(v) {
  const below = v.below, above = v.above.toReversed(); // both narrowest first
  const segs = [];
  let low = null;
  for (const [w, x] of below) segs.push([low, w, x]), (low = [">", w]);
  segs.push([low, above.length ? ["<", above[0][0]] : null, v.base]);
  above.forEach(([w, x], i) => segs.push([[">=", w], above[i + 1] ? ["<", above[i + 1][0]] : null, x]));
  // Neighbours with the same value join.
  const runs = [];
  for (const [lo, hi, x] of segs) {
    const last = runs.at(-1);
    if (last && last.x === x) last.hi = hi;
    else runs.push({ lo, hi, x });
  }
  const to = (hi) => (hi[0] === "<" ? "<" : "<="), at = (hi) => (Array.isArray(hi) ? hi : ["<=", hi]);
  return runs.filter((r) => r.x !== NONE).map(({ lo, hi, x }) => {
    const h = hi == null ? null : at(hi);
    const cond = !lo && !h ? null : !lo ? `(width ${to(h)} ${h[1]}px)` : !h ? `(width ${lo[0]} ${lo[1]}px)` : `(${lo[1]}px ${lo[0] === ">" ? "<" : "<="} width ${to(h)} ${h[1]}px)`;
    return [cond, x];
  });
}

// An element's own declarations → [[condition | null, [[name, value]]]]: the base first, then the
// @media in cascade order (widthRules's); a property with a revert-layer branch in ranges, which
// never overlap, so their place does not matter.
export function localRules(decls) {
  const plain = [], ranged = [];
  for (const d of decls) (parseValue(d.value).below.concat(parseValue(d.value).above).some(([, x]) => x === NONE) ? ranged : plain).push(d);
  const css = widthRules(plain);
  const out = [[null, css.base], ...css.media.map(([c, d]) => [range(c), d])];
  for (const { name, value } of ranged)
    for (const [cond, x] of segments(parseValue(value))) {
      const hit = out.find(([c]) => c === cond);
      if (hit) hit[1].push([name, x]);
      else out.push([cond, [[name, x]]]);
    }
  return out.filter(([, d]) => d.length);
}

const block = (sel, d, pad = "") => `${pad}${sel} {\n${d.map(([n, v]) => `${pad}    ${n}: ${v};\n`).join("")}${pad}}\n`;
// localRules's result as CSS for `.cls`.
export const rulesCss = (cls, rules) => rules.map(([c, d]) => (c ? `@media ${c} {\n${block(`.${cls}`, d, "    ")}}\n` : block(`.${cls}`, d))).join("\n");

const slug = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9_]+/g, "-").replace(/^[^a-z]+|-+$/g, "");
const attrOf = (el, name) => el.attrs.find((a) => a.name === name)?.value;
function attrDecls(style) {
  const root = postcss.parse(`a{${style}}`);
  return root.first?.nodes.filter((n) => n.type === "decl").map((d) => ({ name: d.prop, value: d.value })) ?? [];
}
// The classes the sheets and pages already use: a local class never takes one.
export function usedClasses(texts) {
  const out = new Set();
  for (const t of texts) for (const m of t.matchAll(/\.(-?[a-z_][\w-]*)/gi)) out.add(m[1]);
  return out;
}
const classAttrs = (html) => [...html.matchAll(/\sclass\s*=\s*(["'])(.*?)\1/gis)].flatMap((m) => m[2].split(/\s+/)).filter(Boolean);

// The names of the local classes: one per equal style (`key`), from the layer's name, else the
// element's first class, else its tag; a name the project uses, or another style's, gets -2, -3…
export function namer(taken) {
  const byKey = new Map(), names = new Set(taken);
  return (key, name, tag) => {
    if (byKey.has(key)) return { cls: byKey.get(key), fresh: false };
    const base = slug(name ?? "") || tag;
    let cls = base;
    for (let i = 2; names.has(cls); i++) cls = `${base}-${i}`;
    names.add(cls), byKey.set(key, cls);
    return { cls, fresh: true };
  };
}

// The page's HTML without the format's marks, each own style a class from `name` (namer's);
// `dir` the page's folder (url() move to the root, where local.css is); `within` [from, to]: only
// the elements inside. → {html, css: [[cls, rules]] the new classes, used: whether a local class is on it}.
export function exportPage(html, name, { dir = "", within = null } = {}) {
  const edits = [], css = [];
  let used = false, styles = null;
  const cut = (start, end) => {
    const from = html.lastIndexOf("\n", start - 1) + 1;
    return /^\s*$/.test(html.slice(from, start)) && /^[ \t]*(\n|$)/.test(html.slice(end)) ? [from, end + html.slice(end).match(/^[ \t]*\n?/)[0].length] : [start, end];
  };
  const dropAttr = (l) => edits.push([l.startOffset - html.slice(0, l.startOffset).match(/\s*$/)[0].length, l.endOffset, ""]);
  for (const { el } of elementsOf(html)) {
    const loc = el.sourceCodeLocation;
    if (!loc?.startTag) continue;
    if (el.tagName === "link" && /(^|\/)styles\.css$/.test(attrOf(el, "href") ?? "")) styles = loc;
    if (within && (loc.startOffset < within[0] || loc.endOffset > within[1])) continue;
    const first = (el.childNodes ?? []).find((c) => c.tagName);
    const own = takesStyle(el) && first?.tagName === "style" ? first : null;
    let decls = [];
    if (own) {
      const l = own.sourceCodeLocation;
      decls = scopeDecls(html.slice(l.startTag.endOffset, l.endTag?.startOffset ?? l.endOffset));
      edits.push([...cut(l.startOffset, l.endOffset), ""]);
    } else if (attrOf(el, "style") !== undefined) decls = attrDecls(attrOf(el, "style"));
    if (loc.startTag.attrs?.style) dropAttr(loc.startTag.attrs.style);
    if (loc.startTag.attrs?.["data-name"]) dropAttr(loc.startTag.attrs["data-name"]);
    decls = decls.map((d) => ({ name: d.name, value: rebase(d.value, dir, "") }));
    const rules = localRules(decls);
    if (!rules.length) continue;
    const { cls, fresh } = name(JSON.stringify(rules), attrOf(el, "data-name") ?? attrOf(el, "class")?.trim().split(/\s+/)[0], el.tagName);
    if (fresh) css.push([cls, rules]);
    used = true;
    const c = loc.startTag.attrs?.class;
    if (c) {
      dropAttr(c);
      edits.push([c.endOffset, c.endOffset, ` class="${encode(`${attrOf(el, "class").trim()} ${cls}`.trim())}"`]);
    } else {
      const end = loc.startTag.endOffset - (html.slice(loc.startTag.startOffset, loc.startTag.endOffset).endsWith("/>") ? 2 : 1);
      edits.push([end, end, ` class="${cls}"`]);
    }
  }
  if (used && styles && !within) {
    const pre = html.slice(html.lastIndexOf("\n", styles.startOffset - 1) + 1, styles.startOffset);
    edits.push([styles.endOffset, styles.endOffset, `${/^\s*$/.test(pre) ? `\n${pre}` : ""}<link rel="stylesheet" href="${posix.relative(dir, LOCAL)}">`]);
  }
  let out = html;
  for (const [a, b, t] of edits.sort((x, y) => y[0] - x[0] || y[1] - x[1])) out = out.slice(0, a) + t + out.slice(b);
  return { html: out, css, used };
}

const localSheet = (css) => `/* local: each element's own style, one class per equal style */\n\n${css.map(([cls, rules]) => rulesCss(cls, rules)).join("\n")}`;

// `from` (a folder in the format) → `to`, a new folder: every file but the dot ones (`.ydem/`,
// `.git`), the pages rewritten, local.css added. → {pages, classes}.
export function exportFolder(from, to) {
  if (statSync(to, { throwIfNoEntry: false })) throw new Error(`${to} exists: the export goes into a new folder`);
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true, verbatimSymlinks: true, filter: (f) => f === from || !basename(f).startsWith(".") });
  const pages = pagesOf(from);
  const read = (f) => readFileSync(join(from, f), "utf8");
  const texts = pages.map(read);
  const name = namer(usedClasses([...SHEETS.filter((f) => statSync(join(from, f), { throwIfNoEntry: false })).map(read), ...texts.map((t) => classAttrs(t).map((c) => `.${c}`).join(" "))]));
  const css = [];
  pages.forEach((page, i) => {
    const out = exportPage(texts[i], name, { dir: posix.dirname(page).replace(/^\.$/, "") });
    css.push(...out.css);
    writeFileSync(join(to, page), out.html);
  });
  if (css.length) writeFileSync(join(to, LOCAL), localSheet(css));
  return { pages, classes: css.length };
}

// The rules of the sheets (`sheets` [[file, text]]) that name one of `classes`, out of their
// @layer, @media kept: what a copied element needs of components and Styles.
export function sheetRules(sheets, classes) {
  const out = [];
  for (const [, text] of sheets) {
    postcss.parse(text).walkRules((r) => {
      if (![...r.selector.matchAll(/\.(-?[a-z_][\w-]*)/gi)].some((m) => classes.has(m[1]))) return;
      const media = r.parent?.type === "atrule" && r.parent.name === "media" ? r.parent.params : null;
      const d = r.nodes.filter((n) => n.type === "decl").map((n) => [n.prop, n.value]);
      out.push(media ? `@media ${media} {\n${block(r.selector, d, "    ")}}\n` : block(r.selector, d));
    });
  }
  return out;
}

// Copy HTML / Copy CSS of the element at [from, to] of a page (`html`, in `dir`), `sheets` the
// project's [[file, text]]: the element as Export writes it, dedented, and its CSS: the rules of
// the components and Styles it and its children use, then the local classes. → {html, css}.
export function exportSelection(html, [from, to], { dir = "", sheets = [] } = {}) {
  const name = namer(usedClasses([...sheets.map(([, t]) => t), classAttrs(html).map((c) => `.${c}`).join(" ")]));
  const out = exportPage(html, name, { dir, within: [from, to] });
  // Every edit falls inside the element: what is before and after it did not move.
  const text = out.html.slice(from, out.html.length - (html.length - to));
  const pad = html.slice(html.lastIndexOf("\n", from - 1) + 1, from).match(/^[ \t]*/)[0];
  const snippet = text.split("\n").map((l, i) => (i && l.startsWith(pad) ? l.slice(pad.length) : l)).join("\n");
  const classes = new Set(classAttrs(snippet));
  return { html: snippet, css: [...sheetRules(sheets, classes), ...out.css.map(([cls, rules]) => rulesCss(cls, rules))].join("\n") };
}
