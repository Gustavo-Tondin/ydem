import { copy, editPage, insert, ownStyle, remove, rename, setOwnStyle, unwrap, wrap } from "../document/index.js";
import { parse } from "parse5";
import { GAP, asPx, framesOf } from "../format/index.js";

// The writes of a design canvas (docs/formato.md › "Canvas de desenho"), each on its text and
// giving {text, path}: only the touched frame's lines change, the rest of the file byte for byte.
// A frame is addressed by its path (framesOf's: [<body>, i]), as the editor's selection.

const BODY = [1]; // parse5 always makes <head> and <body> the two children of <html>
const kids = (n) => (n.childNodes ?? []).filter((c) => c.tagName);
const len = (n, what) => {
  if (!Number.isFinite(n)) throw new Error(`a frame's ${what} is a number of px, not ${n}`);
  return n ? `${+n.toFixed(2)}px` : "0";
};
const size = (n, what) => {
  if (!(n > 0)) throw new Error(`a frame's ${what} is above 0, not ${n}`);
  return len(n, what);
};
const frameAt = (html, path) => {
  const f = framesOf(html).frames.find((x) => x.path.join() === path.join());
  if (!f) throw new Error(`no frame at [${path}]`);
  return f;
};
// One name per frame: the MCP reads a frame by it (D11 of the CL).
const free = (html, name, path = []) => {
  const v = String(name ?? "").trim().replace(/\s+/g, " ");
  if (framesOf(html).frames.some((f) => f.name === v && f.path.join() !== path.join())) throw new Error(`a frame "${v}" is on the canvas already`);
  return v;
};
const style = (html, path, decls) => decls.reduce((t, [p, v]) => setOwnStyle(t, path, p, v).text, html);

// A frame's tag at x, y, w × h px (h null: Fit content), white as Figma's frame (D13 of the P1a: the
// panel's Fill swaps it for a token).
function frameTag(x, y, w, h = null) {
  const geo = [`left: ${len(x, "x")}`, `top: ${len(y, "y")}`, `width: ${size(w, "width")}`, ...(h == null ? [] : [`height: ${size(h, "height")}`])];
  const scope = `position: absolute; ${geo.join("; ")}; overflow: clip; container-type: ${h == null ? "inline-size" : "size"}; contain: layout; background-color: #ffffff;`;
  return `<div>\n\t<style>@scope { :scope { ${scope} } }</style>\n</div>`;
}
// The first "Frame <n>" no frame of the canvas has.
const nextFrame = (html) => {
  const names = new Set(framesOf(html).frames.map((f) => f.name));
  let n = 1;
  while (names.has(`Frame ${n}`)) n++;
  return `Frame ${n}`;
};

// A new frame `name` at x, y, w × h px (h null: Fit content), last in the <body>.
export function addFrame(html, { name, x, y, w, h = null }) {
  const v = free(html, name);
  const r = insert(html, BODY, kids(kids(kids(parse(html))[0])[1]).length, frameTag(x, y, w, h));
  return rename(r.text, r.path, v);
}

// The frames at `paths` put into a new frame "Frame <n>" around them (Ctrl+Alt+G), at the first's
// place in the file; each keeps its place on the canvas, its x, y now from the new frame's corner.
// `heights`: a Fit content one's height as drawn, in the order of `paths`.
export function wrapFrames(html, paths, heights = []) {
  const all = paths.map((p, i) => {
    const f = frameAt(html, p), h = f.h ?? heights[i];
    if (!(h > 0)) throw new Error(`${f.name ?? "a frame"} is Fit content: its height as drawn is needed`);
    return { ...f, h };
  });
  const [x, y] = [Math.min(...all.map((f) => f.x)), Math.min(...all.map((f) => f.y))];
  const [w, h] = [Math.max(...all.map((f) => f.x + f.w)) - x, Math.max(...all.map((f) => f.y + f.h)) - y];
  const text = all.reduce((t, f) => style(t, f.path, [["left", len(f.x - x, "x")], ["top", len(f.y - y, "y")]]), html);
  const r = wrap(text, paths, frameTag(x, y, w, h));
  return rename(r.text, r.path, nextFrame(r.text));
}

// The frame at `path` taken out (Ctrl+Backspace), the frames in it put on the canvas where they
// show; something in it that is no frame refuses it (the <body> holds only frames).
export function unwrapFrame(html, path) {
  const f = frameAt(html, path);
  const r = unwrap(html, path);
  const [was, now] = [framesOf(html).problems.map((q) => q.text), framesOf(r.text)];
  const bad = now.problems.find((q) => !was.includes(q.text));
  if (bad) throw new Error(`only frames go on a design canvas: ${bad.text}`);
  const text = r.paths.reduce((t, p) => {
    const k = now.frames.find((g) => g.path.join() === p.join());
    return style(t, p, [["left", len(k.x + f.x, "x")], ["top", len(k.y + f.y, "y")]]);
  }, r.text);
  return { text, path: r.path, paths: r.paths };
}

// The frame at `path` moved to x, y.
export const moveFrame = (html, path, x, y) => (frameAt(html, path), { text: style(html, path, [["left", len(x, "x")], ["top", len(y, "y")]]), path });

// The frame's size: `w` px; `h` px (Fixed: container-type size), null (Fit content: no height,
// container-type inline-size) or undefined (as it is).
export function sizeFrame(html, path, { w, h } = {}) {
  frameAt(html, path);
  const decls = [...(w === undefined ? [] : [["width", size(w, "width")]]),
    ...(h === undefined ? [] : h === null ? [["height", ""], ["container-type", "inline-size"]] : [["height", size(h, "height")], ["container-type", "size"]])];
  return { text: style(html, path, decls), path };
}

export const renameFrame = (html, path, name) => (frameAt(html, path), rename(html, path, free(html, name, path)));

export const removeFrame = (html, path) => (frameAt(html, path), remove(html, path));

// A copy of the frame right after it in the file, named "<name> copy" (" copy 2"…), at its y, to
// the right of it past every frame in the way (a Fit content frame's height counts as endless);
// `at` [x, y]: there instead (Alt + drag).
export function duplicateFrame(html, path, at = null) {
  const f = frameAt(html, path), all = framesOf(html).frames;
  const over = (o, x) => x < o.x + o.w && o.x < x + f.w && f.y < o.y + (o.h ?? Infinity) && o.y < f.y + (f.h ?? Infinity);
  let x = f.x + f.w + GAP;
  for (let hit; (hit = all.find((o) => over(o, x))); ) x = hit.x + hit.w + GAP;
  const names = new Set(all.map((o) => o.name));
  const base = `${f.name ?? "Frame"} copy`;
  let name = base;
  for (let i = 2; names.has(name); i++) name = `${base} ${i}`;
  const r = copy(html, path);
  return rename(style(r.text, r.path, at ? [["left", len(at[0], "x")], ["top", len(at[1], "y")]] : [["left", len(x, "x")]]), r.path, name);
}

// What Ctrl+C took put on the canvas as frames, last in the <body>: `items` [{html, frame, x, y, w,
// h, name}], their box centred at `at` [x, y] and each as far from the others as it was. A design
// frame or a page (`frame`) is the frame itself (a page with no height: Fit content); any other
// element goes into a new one of its size. → {text, path: the last one's, paths}.
export function pasteFrames(html, items, at) {
  if (!items?.length) throw new Error("nothing to paste");
  const mid = (a, size) => (Math.min(...items.map((i) => i[a])) + Math.max(...items.map((i) => i[a] + (i[size] ?? 0)))) / 2;
  const [dx, dy] = [at[0] - mid("x", "w"), at[1] - mid("y", "shown")].map(Math.round);
  let text = html;
  const paths = items.map((it) => {
    const all = framesOf(text).frames.map((f) => f.name), base = String(it.name ?? "").trim() || nextFrame(text);
    let name = base;
    for (let i = 1; all.includes(name); i++) name = `${base} copy${i > 1 ? ` ${i}` : ""}`;
    const [x, y] = [Math.round(it.x) + dx, Math.round(it.y) + dy];
    const r = insert(text, BODY, kids(kids(kids(parse(text))[0])[1]).length, it.frame ? it.html : frameTag(x, y, it.w, it.h));
    text = it.frame ? r.text : insert(r.text, r.path, 1, it.html).text;
    if (it.frame) {
      const own = ownStyle(text, r.path).decls.map((d) => d.name), painted = own.some((n) => n.startsWith("background")) || /^\s*<\w+[^>]*\sclass=/.test(it.html);
      text = style(text, r.path, [["position", "absolute"], ["left", len(x, "x")], ["top", len(y, "y")], ["width", size(it.w, "width")], ["height", it.h == null ? "" : size(it.h, "height")],
        ["container-type", it.h == null ? "inline-size" : "size"], ["contain", "layout"], ...(painted || own.includes("container-type") ? [] : [["background-color", "#ffffff"]])]);
    }
    text = rename(text, r.path, name).text;
    return r.path;
  });
  return { text, path: paths.at(-1), paths };
}

// editPage's edits (move, remove, insert, style, tag, attr, title, name) on a design canvas, with
// its `guard`: no breakpoint (a width, an insert's `only`, throws: the canvas has no @media; a
// width that is the edit's own `source`, the editor's one frame of the canvas, is the base), and
// refused when they leave something in the <body> that is no frame (an element moved out of its
// frame, a frame's geometry taken off; a frame moved into another is an element of it). A frame's
// height set or taken off (the panel's Height, a handle) brings its container-type along: size
// (Fixed) or inline-size (Fit content); a place or size given in rem is written in px, 16 a rem
// (the panel writes px, D9 of the P1a). → {text, all}.
const GEO = new Set(["left", "top", "width", "height"]);
export function editDesign(html, edits, guard = {}) {
  const frame = (e) => e.op === "style" && e.path?.length === 2 && e.path[0] === BODY[0] && GEO.has(e.prop);
  const base = edits.map((e) => (e.width != null && e.width === e.source ? (({ width, source, ...x }) => x)(e) : e))
    .flatMap((e) => (!frame(e) ? [e] : e.prop === "height" ? [{ ...e, value: asPx(e.value) }, { ...e, prop: "container-type", value: e.value ? "size" : "inline-size" }] : [{ ...e, value: asPx(e.value) }]));
  let r;
  try {
    r = editPage(html, base, { spec: {}, guard });
  } catch (e) {
    // An element brought from a page with its @media (D10): its width rules stay as they are.
    if (/needs the page's source/.test(e.message)) throw new Error("its <style> has a @media of the page it came from, and a design canvas has no breakpoint: change it on that page, or take the @media out");
    throw e;
  }
  const [was, now] = [framesOf(html).problems, framesOf(r.text).problems];
  if (now.length > was.length) throw new Error(now.find((p) => !was.some((q) => q.text === p.text))?.text ?? now.at(-1).text);
  return r;
}
