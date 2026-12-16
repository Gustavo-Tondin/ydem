import { parse } from "parse5";
import { posix } from "node:path";
import { NONE, SHEETS, newStyle, ownerAt, parse as parseValue, scopeStyle, senseIn, setAt, widthRules, worldOf } from "../format/index.js";
import { RESET, layered } from "../check/index.js";
import { looseText } from "../document/index.js";
export { rulesText, scopeStyle, widthRules } from "../format/index.js";
import { encode, pageSpecs, pagesOf } from "../canvas/index.js";
import { designFiles, loadDesign } from "../design/index.js";

// A static site → the format (docs/formato.md), the pure half: which widths to render, how the
// winning declarations of each width become the element's <style>@scope (a @media per width),
// and the files of the copy. The
// renders, the DevTools Protocol and the pixel check are src/main/convert.js.

// ---- widths (D12)

const PX = { px: 1, em: 16, rem: 16 };
const WIDTH = /\(\s*(?:(min|max)-width\s*:\s*([\d.]+)(px|r?em)|width\s*(<=|>=|<|>)\s*([\d.]+)(px|r?em)|([\d.]+)(px|r?em)\s*(<=|>=|<|>)\s*width(?:\s*(<=|<)\s*([\d.]+)(px|r?em))?)\s*\)/gi;
const FLIP = { "<": ">", ">": "<", "<=": ">=", ">=": "<=" };

// The cuts the `@media` texts make in the integer widths: cut c = c and c + 1 can differ.
// Conditions on anything else than the width are kept in `frozen` (each sample freezes them).
export function cuts(medias) {
  const out = new Set(), frozen = [];
  const cut = (op, n) => out.add(op === "<=" || op === ">" ? Math.floor(n) : Math.ceil(n) - 1);
  for (const text of medias) {
    const rest = text.replace(WIDTH, (_, mm, a, au, op, b, bu, c, cu, cop, dop, d, du) => {
      if (mm) cut(mm.toLowerCase() === "max" ? "<=" : ">=", a * PX[au.toLowerCase()]);
      else if (op) cut(op, b * PX[bu.toLowerCase()]);
      else {
        cut(FLIP[cop], c * PX[cu.toLowerCase()]);
        if (dop) cut(dop, d * PX[du.toLowerCase()]);
      }
      return "";
    });
    if (/\(/.test(rest.replace(/\(\s*\)/g, "")) || /[a-z]/i.test(rest.replace(/\b(only|screen|all|and|not)\b|,/gi, ""))) frozen.push(text);
  }
  return { cuts: [...out].filter((c) => c > 0).sort((a, b) => a - b), frozen };
}

// The widths to render for a page: each of its list, measured at the width itself (inside its own
// range, `key` the branch it is written for); a cut inside one range changes nothing in the copy.
export const samples = (widths) => widths.map((width) => ({ width, key: width }));

// The cuts of `cutList` that fall inside one range of the page's `spec` {widths, source, sense}:
// the copy has a single value on both sides of them.
export const hiddenCuts = (cutList, spec) => cutList.filter((c) => ownerAt(c, spec) === ownerAt(c + 1, spec));

// The sense the migrator gives a page: max with every breakpoint below the source, min with every
// one above, none with both sides (or only the source).
export const senseOf = ({ widths, source }) => senseIn({ widths, source });

// What a conversion of `root` renders, in order → [{page, spec: {widths, source, sense}, dir, world}]:
// each page at the list its canvases give it (on none: 1440), its URLs written from its folder
// (`dir`); then each design canvas as one page with no breakpoint, at its world's width and height
// (`world`, worldOf: the width the editor draws it at), its URLs from the root (its <base>).
export function convertPages(root) {
  const { specs } = pageSpecs(root);
  const spec = (s = { widths: [1440], source: 1440 }) => ({ widths: [1440], source: 1440, ...s, sense: senseOf(s) });
  return [
    ...pagesOf(root).map((page) => ({ page, spec: spec(specs.get(page)), dir: posix.dirname(page).replace(/^\.$/, ""), world: null })),
    ...designFiles(root).map((page) => {
      const world = worldOf(loadDesign(root, page).frames);
      return { page, spec: { widths: [world.w], source: world.w, sense: null }, dir: "", world };
    }),
  ];
}

// A canvas's text with `data-source` and `data-range` on the frames of each page of `specs`
// (page → {widths, source, sense}) that has breakpoints.
export function isolateCanvas(html, specs) {
  // The attribute in place; else after the widths/source, else after data-src, else before data-x.
  const set = (tag, name, v) => (tag.includes(` ${name}="`) ? tag.replace(new RegExp(`( ${name}=")[^"]*`), `$1${v}`)
    : /\sdata-(?:widths|source)="/.test(tag) ? tag.replace(/(\sdata-(?:widths|source)="[^"]*")(?![\s\S]*\sdata-(?:widths|source)=")/, `$1 ${name}="${v}"`)
    : /\sdata-src="/.test(tag) ? tag.replace(/(\sdata-src="[^"]*")/, `$1 ${name}="${v}"`) : tag.replace(/(\sdata-x=)/, ` ${name}="${v}"$1`));
  return html.replace(/<section\b[^>]*>/gi, (tag) => {
    const spec = /\bclass="[^"]*\bframe\b/.test(tag) && specs.get(tag.match(/\sdata-src="([^"]*)"/)?.[1]);
    if (!spec || spec.widths.length < 2) return tag;
    const shows = tag.match(/\sdata-widths="([^"]*)"/)?.[1].trim().split(/\s+/).map(Number).includes(spec.source);
    const out = shows ? set(tag, "data-source", spec.source) : tag.replace(/\sdata-source="[^"]*"/, "");
    return spec.sense ? set(out, "data-range", spec.sense) : out;
  });
}

// ---- declarations

// The declarations of an element that win at least one longhand, in cascade order (`list`:
// ascending priority, as the protocol gives them); !important ones go last, as they win.
export function winners(list, longhands) {
  const sorted = [...list.filter((d) => !d.important), ...list.filter((d) => d.important)];
  const taken = new Set(), out = [];
  for (const d of sorted.toReversed()) {
    const ls = longhands[d.name] ?? [d.name];
    if (ls.some((l) => !taken.has(l))) out.unshift(d), ls.forEach((l) => taken.add(l));
  }
  return out.map(({ name, value }) => ({ name, value }));
}

const ZERO = /^(?:[-+]?0(?:\.0*)?[a-z%]*\s*)+$/i;
// What the format's reset already gives (RESET): not written.
export const fromReset = ({ name, value }) => (name === "box-sizing" && value.trim() === "border-box") || (/^margin(-top|-right|-bottom|-left)?$/.test(name) && ZERO.test(value.trim()));

const SIDES = ["top", "right", "bottom", "left"];
// The declarations the copy needs because its reset differs from the browser's: the margin the
// browser gave (`computed` px, written in em of the element's font size) and a content-box,
// where no declaration of the site covers them. → declarations to put first.
export function lostToReset({ margins, boxSizing, fontSize }, covered) {
  const em = (px) => (px ? `${+(px / fontSize).toFixed(4)}em` : "0");
  const out = [];
  if (!covered.has("box-sizing") && boxSizing !== "border-box") out.push({ name: "box-sizing", value: boxSizing });
  const open = SIDES.filter((s) => !covered.has(`margin-${s}`));
  if (open.length === 4 && margins.some(Boolean)) {
    const [t, r, b, l] = margins.map(em);
    out.push({ name: "margin", value: l !== r ? `${t} ${r} ${b} ${l}` : t !== b ? `${t} ${r} ${b}` : t !== r ? `${t} ${r}` : t });
  } else for (const s of open) if (margins[SIDES.indexOf(s)]) out.push({ name: `margin-${s}`, value: em(margins[SIDES.indexOf(s)]) });
  return out;
}

// The declarations of every sample merged into one list, each value one canonical if() (or plain
// when equal at every width): the source's value, and a branch for each width whose value differs
// from it (no pruning by neighbour: no width follows another). `byKey` Map key → the winners at that width (`fromReset` ones
// included: they still count when a value is derived); `fill(list, name)` → the value the browser
// gives `name` after `list` (a longhand of a shorthand, say): the merged list repeats it at a
// width where `name` has no declaration but one written before it there covers its longhands.
// → {decls: [{name, value}], notes: [text]}.
export async function merge(byKey, { spec, longhands, fill }) {
  const { source } = spec;
  const notes = [];
  const keys = [...byKey.keys()];
  const own = new Map(keys.map((k) => [k, byKey.get(k).filter((d) => !fromReset(d))]));
  // One order for every width: the source's, the others' names inserted after their predecessor.
  const order = own.get(source).map((d) => d.name);
  for (const k of keys)
    own.get(k).forEach((d, i, list) => {
      if (order.includes(d.name)) return;
      const before = list.slice(0, i).findLast((x) => order.includes(x.name));
      order.splice(before ? order.indexOf(before.name) + 1 : 0, 0, d.name);
    });
  const overlap = (a, b) => (longhands[a] ?? [a]).some((l) => (longhands[b] ?? [b]).includes(l));
  // Only the order of two that share a longhand matters; the source's order is kept.
  for (const k of keys)
    own.get(k).forEach((a, i, list) => {
      for (const b of list.slice(i + 1)) if (overlap(a.name, b.name) && order.indexOf(a.name) > order.indexOf(b.name)) notes.push(`${b.name} before ${a.name} at ${k}px, after it at the source: ${k}px may differ`);
    });
  const decls = [];
  for (const name of order) {
    const at = new Map();
    for (const k of keys) {
      const hit = own.get(k).find((d) => d.name === name);
      if (hit) at.set(k, hit.value);
      else if (own.get(k).some((d) => d.name !== name && overlap(d.name, name) && order.indexOf(d.name) < order.indexOf(name))) {
        const v = await fill(byKey.get(k), name);
        if (!v) notes.push(`${name} at ${k}px: no value to repeat (var() in a shorthand)`);
        at.set(k, v || NONE);
      } else at.set(k, NONE);
    }
    let text = "";
    try {
      for (const k of [source, ...keys.filter((k) => k !== source && at.get(k) !== at.get(source))]) text = setAt(text, k, at.get(k) === NONE && k === source ? null : at.get(k), spec) ?? "";
    } catch (e) {
      notes.push(`${name}: ${e.message}; kept the source's`);
      text = at.get(source) === NONE ? "" : at.get(source);
    }
    if (text && parseValue(text).foreign) notes.push(`${name}: if() is not in the format; dropped`);
    else if (text) decls.push({ name, value: text });
  }
  return { decls, notes };
}

// `value` with each relative url() written from `from` resolved for a file in `to` (folders
// relative to the project, "" = its root).
export const rebase = (value, from, to) =>
  from === to ? value : value.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi, (m, q, url) =>
    /^(?:[a-z][\w+.-]*:|\/|#)/i.test(url) ? m : `url(${q}${posix.relative(to, posix.normalize(posix.join(from, url))) || "."}${q})`);

export const styleText = (decls) => decls.map((d) => `${d.name}: ${d.value}`).join("; ");

// The text a computed `content` draws (its strings joined; the alternative text after `/` is not
// drawn), null when it draws anything else: counter(), attr(), url(), quotes.
export function contentText(content) {
  const m = content.match(/^((?:"(?:[^"\\]|\\.)*"\s*)+)(?:\/.*)?$/s);
  return m ? [...m[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(([, t]) => t.replace(/\\([0-9a-f]{1,6})\s?|\\(.)/gis, (_, hex, ch) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : ch))).join("") : null;
}

// ---- files

const DROP = new Set(["script", "style"]);
const SKIP = new Set(["head", "meta", "title", "link", "base", "script", "style", "noscript", "template"]);
// The elements of a page in document order, as document.querySelectorAll("*") lists them (no
// <template> content), with whether they are styled (not in <head>, not a script).
export function elementsOf(html) {
  const out = [];
  const walk = (n, inHead) => {
    for (const k of n.childNodes ?? []) {
      if (!k.tagName) continue;
      const head = inHead || k.tagName === "head";
      out.push({ el: k, tag: k.tagName, styled: !head && !SKIP.has(k.tagName) });
      walk(k, head);
    }
  };
  walk(parse(html, { sourceCodeLocationInfo: true }), false);
  return out;
}

// The page in the format: `styles[i]` = {name, style, css, before, after} for the i-th element of
// elementsOf (`css`: widthRules's result, written as the element's first child by newStyle, a `</`
// in a value as `<\/`; `before`/`after` {name, text, css}: a <span> of its own, on one line, first
// after the <style> or last in the element, its loose text then in <span>s too); loose text in a <span>; no class, style, on… or <script>/<style>/stylesheet
// link; `modes` [{attr, name}] the modes converted: an attribute of theirs (`data-theme`) with one
// of their names becomes data-mode, with another name it goes, as a data-mode of no mode does; the
// three sheets linked where the first stylesheet was (else at the end of <head>), relative to the
// page's folder `dir`. Unwritable elements (implicit, no tag in the file) → `lost`. → {html, lost: [tag]}.
export function writePage(html, styles, { dir = "", modes = [] } = {}) {
  const known = (a) => modes.some((m) => m.name === a.value);
  const modal = (a) => a.name !== "data-mode" && modes.some((m) => m.attr === a.name);
  const safe = (list) => list.map(([n, v]) => [n, v.replaceAll("</", "<\\/")]);
  const edits = [], lost = [];
  // The file's indent step: the smallest indentation of a line.
  const unit = html.match(/^[ \t]+(?=\S)/gm)?.reduce((a, b) => (b.length < a.length ? b : a)) ?? "  ";
  const cutLine = (start, end) => {
    const from = html.lastIndexOf("\n", start - 1) + 1;
    return /^\s*$/.test(html.slice(from, start)) && /^\s*(\n|$)/.test(html.slice(end)) ? [from, end + html.slice(end).match(/^[ \t]*\n?/)[0].length] : [start, end];
  };
  let linkAt = null, head = null;
  const span = (p) => `<span data-name="${encode(p.name)}">${p.css ? scopeStyle({ base: safe(p.css.base), media: p.css.media.map(([c, d]) => [c, safe(d)]) }) : ""}${p.text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</span>`;
  for (const [i, { el }] of elementsOf(html).entries()) {
    const s = styles[i];
    // Loose text (lint's text-loose) in a <span> of its own; the blank around it stays outside.
    for (const t of looseText(el, !!(s?.before || s?.after))) {
      const { startOffset: a, endOffset: b } = t.sourceCodeLocation;
      const raw = html.slice(a, b), lead = raw.length - raw.trimStart().length;
      edits.push([a + lead, a + raw.trimEnd().length, `<span>${raw.trim()}</span>`]);
    }
    const loc = el.sourceCodeLocation;
    const rel = el.attrs.find((a) => a.name === "rel")?.value ?? "";
    if (el.tagName === "head") head = loc?.endTag?.startOffset ?? null;
    if (DROP.has(el.tagName) || (el.tagName === "link" && /(^|\s)stylesheet(\s|$)/i.test(rel))) {
      if (!loc) continue;
      const [a, b] = cutLine(loc.startOffset, loc.endOffset);
      if (el.tagName === "link" && linkAt === null) linkAt = { at: a, indent: html.slice(a, loc.startOffset) };
      edits.push([a, b, ""]);
      continue;
    }
    const touch = el.attrs.filter((a) => a.name === "class" || a.name === "style" || /^on/i.test(a.name) || modal(a) || (a.name === "data-mode" && !known(a)));
    if (!s?.style && !s?.css && !s?.name && !s?.before && !s?.after && !touch.length) continue;
    if (!loc?.startTag) {
      lost.push(el.tagName);
      continue;
    }
    for (const a of touch) {
      const l = loc.startTag.attrs[a.name];
      edits.push([l.startOffset - html.slice(0, l.startOffset).match(/\s*$/)[0].length, l.endOffset, ""]);
    }
    const add = [...el.attrs.filter((a) => modal(a) && known(a)).map((a) => `data-mode="${encode(a.value)}"`),
      s?.name && !el.attrs.some((a) => a.name === "data-name") ? `data-name="${encode(s.name)}"` : "", s?.style ? `style="${encode(s.style)}"` : ""].filter(Boolean);
    const end = loc.startTag.endOffset - (html.slice(loc.startTag.startOffset, loc.startTag.endOffset).endsWith("/>") ? 2 : 1);
    if (add.length) edits.push([end, end, ` ${add.join(" ")}`]);
    const first = `${s?.css ? newStyle(html, loc.startOffset, loc.startTag.endOffset, { base: safe(s.css.base), media: s.css.media.map(([c, d]) => [c, safe(d)]) }, unit) : ""}${s?.before ? span(s.before) : ""}`;
    if (first) edits.push([loc.startTag.endOffset, loc.startTag.endOffset, first]);
    if (s?.after && loc.endTag) edits.push([loc.endTag.startOffset, loc.endTag.startOffset, span(s.after)]);
    else if (s?.after) lost.push(`${el.tagName}::after`);
  }
  const links = SHEETS.map((f) => `<link rel="stylesheet" href="${posix.relative(dir, f)}">`);
  if (linkAt) edits.push([linkAt.at, linkAt.at, links.map((l) => `${linkAt.indent}${l}\n`).join("")]);
  else if (head !== null) edits.push([head, head, `${links.join("\n")}\n`]);
  else lost.push("head");
  let out = html;
  // From the end; two insertions at one offset (an empty element's <style> and its ::after) keep the order they were pushed in.
  for (const [a, b, t] of edits.map((e, i) => [...e, i]).sort((x, y) => y[0] - x[0] || y[1] - x[1] || y[3] - x[3])) out = out.slice(0, a) + t + out.slice(b);
  return { html: out, lost };
}

const block = (selector, decls) => `${selector} {\n${decls.map((d) => `    ${d.name}: ${d.value};\n`).join("")}}\n`;
// The error of adding token `d` {name, value} to the `kept` Map name → value (its ranges and the
// kept ones must not cross, or tokensCss throws); null when it fits.
export function tokenClash(kept, d, source) {
  try {
    widthRules([...[...kept].map(([name, value]) => ({ name, value })), d], source);
    return null;
  } catch (e) {
    return e.message;
  }
}

// tokens.css: the tokens of :root, the modes, the @font-face rules and the reset (RESET), in its @layer.
export const tokensCss = ({ root, source, modes = [], fonts = [] }) => {
  const css = widthRules(root, source);
  return layered("tokens.css", [`/* tokens */\n\n${block(":root", css.base.map(([name, value]) => ({ name, value })))}`,
    ...css.media.map(([c, d]) => `@media ${c} {\n${block(":root", d.map(([name, value]) => ({ name, value }))).replace(/^(?=.)/gm, "    ")}}\n`), ...modes.map((m) => block(`[data-mode="${m.name}"]`, m.decls)),
    ...fonts.map((f) => `${f}\n`), `/* reset */\n\n${RESET.selectors.join(",\n")} {\n${RESET.decls.map((d) => `    ${d};\n`).join("")}}\n`].join("\n"));
};
