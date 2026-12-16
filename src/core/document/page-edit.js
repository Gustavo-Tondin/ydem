// The edits the editor makes on a page's HTML, by name, each element checked against the live DOM
// (`el` {tag, classes}); paths are child indices from <html>, the <style> counted. One or several
// on one page: the paths of each are as before the batch, and the ones done move the next.
import { ATTRS, movedPath, shiftPath } from "../format/index.js";
import { copy, insert, locate, move, nameLayer, ownStyle, remove, rename, setAttr, setOwnStyle, setTag, setText, setTitle, slot, unwrap, wrap } from "./html-edit.js";

// `p` after child `from` of `parent` and the ones after it moved by `by` (an element taken out, -1,
// or put in, +1, there): only a path strictly below `parent` at that index or later changes.
const slide = (p, parent, from, by) => (p.length > parent.length && parent.every((v, i) => p[i] === v) && p[parent.length] >= from ? p.with(parent.length, p[parent.length] + by) : p);
// `only` {width, display} on what an op just put in (`r`): hidden in the base, shown at that width (D5).
const onlyAt = (r, only, spec) => (!only ? r : { ...r, text: [[spec.source, "none"], [only.width, only.display]].reduce((t, [w, v]) => setOwnStyle(t, r.path, "display", v, { ...spec, width: w }).text, r.text) });

const OPS = {
  // Delete on the source: the element leaves the file → {path} of its parent.
  remove: (html, { path, el }) => (locate(html, path, el), remove(html, path)),
  // The Layers: the element at `from` to before child `index` of `to`.
  move: (html, { from, to, index, fromEl, toEl }) => (locate(html, from, fromEl), locate(html, to, toEl), move(html, from, to, index)),
  // One property of the element's own CSS at `width` (`setOwnStyle` with the page's `spec`: the
  // source writes the base, another width its range's @media; `value` "" takes that width's value
  // off, `all` sets it at every width) → {path, shift}.
  style: (html, { path, el, prop, value, width, all }, spec) => (locate(html, path, el), setOwnStyle(html, path, prop, value, { width, ...spec, all })),
  // Tag in Typography (D27): a text element made another (`setTag`), the rest as written.
  tag: (html, { path, el, tag }) => (locate(html, path, el), setTag(html, path, tag)),
  // An attribute of the panel's (ATTRS, D6): the alt of an <img> ("" = decorative), required true
  // or false, the others "" taken off; an <img> keeps its src.
  attr: (html, { path, el, name, value }) => {
    if (!ATTRS.includes(name)) throw new Error(`the panel does not write ${name}`);
    if (name === "src" && !value) throw new Error("an image needs its src");
    locate(html, path, el);
    return setAttr(html, path, name, value === false || (value === "" && name !== "alt") ? null : value);
  },
  // The Text tool (P1a 9): the element's text made `value`, the rest byte for byte (`setText`).
  text: (html, { path, el, value }) => (locate(html, path, el), setText(html, path, value)),
  // The page's <title> (Page in the panel, D6).
  title: (html, { value }) => setTitle(html, value),
  // A layer renamed (F2): its data-name.
  name: (html, { path, el, name }) => (locate(html, path, el), rename(html, path, name)),
  // `html` inside or after the element at `path` (D6); `after`: right after it, its sibling (Ctrl+V,
  // as Figma's), but beside <body> or <head>. `only` {width, display}: shown at that width only,
  // `display: none` in the base and `display` in that width's range.
  insert: (html, { path, el, html: snippet, only, after }, spec) => {
    locate(html, path, el);
    const { parent, index } = slot(html, path, after);
    return onlyAt(insert(html, parent, index, snippet), only, spec);
  },
  // Ctrl+D, Alt + drag: the element copied right after it, as written (`only` as insert's).
  copy: (html, { path, el, only }, spec) => (locate(html, path, el), onlyAt(copy(html, path), only, spec)),
  // Ctrl+Alt+G: the siblings at `paths` ({tag, classes} each in `els`) into a new <div> at the first's
  // place. Alone in its batch: the edits after it do not follow its paths.
  wrap: (html, { paths, els = [] }) => (paths.forEach((p, i) => locate(html, p, els[i])), wrap(html, paths, "<div></div>")),
  // Ctrl+Backspace: the element taken out, its children in its place → {path, paths, lost}.
  unwrap: (html, { path, el }) => (locate(html, path, el), unwrap(html, path)),
};
export const isPageOp = (op) => Object.hasOwn(OPS, op);

// How an edit done moves the paths of the others: a move (`movedPath`), an element that gained
// or lost its <style> (`shiftPath`), one taken out or put in (`slide`).
const after = (op, e, r) =>
  op === "move" ? (p) => movedPath(p, e.from, e.to, e.placed)
  : r.shift ? (p) => shiftPath(p, e.path, r.shift)
  : op === "remove" ? (p) => slide(p, e.path.slice(0, -1), e.path.at(-1) + 1, -1)
  : op === "insert" || op === "copy" ? (p) => slide(p, r.path.slice(0, -1), r.path.at(-1), 1)
  : op === "unwrap" ? (p) => (p.length > e.path.length && e.path.every((v, i) => p[i] === v)
    ? [...r.path.slice(0, -1), r.path.at(-1) + p[e.path.length] - r.from, ...p.slice(e.path.length + 1)]
    : slide(p, e.path.slice(0, -1), e.path.at(-1) + 1, r.paths.length - 1))
  : null;

// `edits` [{op, …}] on `html` in order, all or nothing: `spec` the page's breakpoints (style,
// insert's `only`); `guard[op](text, edit)` throws to refuse one (an instance's inside). `named`
// (a type) on an edit: what it leaves is named "<type> <n>", on insert always, else only a layer
// with no name (D5), on wrap always. → {text, all: [{path, shift?, paths?, lost?}]}, each path where
// it ends after the batch (an unwrap's `paths` and `lost` as it left them).
export function editPage(html, edits, { spec = {}, guard = {} } = {}) {
  let text = html;
  const fixes = [], all = [];
  const fix = (p) => fixes.reduce((q, f) => f(q), p);
  for (const { op, ...e } of edits) {
    if (!isPageOp(op)) throw new Error(`no edit "${op}"`);
    const x = { ...e, ...(e.path && { path: fix(e.path) }), ...(e.paths && { paths: e.paths.map(fix) }) };
    if (op === "move") {
      Object.assign(x, { from: fix(e.from), to: fix(e.to), index: fix([...e.to, e.index]).at(-1) });
      x.placed = x.index === 0 && ownStyle(text, x.to).form === "scope" ? 1 : x.index; // decision 3
    }
    guard[op]?.(text, x);
    const r = OPS[op](text, x, spec);
    text = e.named ? nameLayer(r.text, r.path, e.named, op === "insert" || op === "wrap").text : r.text;
    const f = after(op, x, r);
    if (f) fixes.push(f), all.forEach((a) => ((a.path = f(a.path)), a.paths && (a.paths = a.paths.map((p) => f(p)))));
    all.push({ path: r.path, ...(r.shift && { shift: r.shift }), ...(r.paths && { paths: r.paths }), ...(r.lost && { lost: true }) });
  }
  return { text, all };
}
