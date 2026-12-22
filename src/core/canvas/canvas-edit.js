import { GAP, decode, encode, parseCanvas, sameRow } from "./canvas.js";

// Writes of `.canvas.html` (D10): the widths, the source and the place of one <section
// class="frame">, or the place of one <figure class="ref">, that exists, found by the line of its
// tag and its data-src (as parseCanvas reports them). Only the value of `data-widths` /
// `data-source` / `data-x` / `data-y` changes, the rest of the file stays as written; a missing
// attribute goes last in the tag. Each returns the new text or throws a reason.

// The tag of a section (of a reference with `ref`): its `end` offset in `html`, its attributes
// [name, value, start, end] and its frames (`own`), widths and source as the canvas shows them.
function tagAt(html, line, src, ref = false) {
  const canvas = parseCanvas(html);
  const own = (ref ? canvas.refs : canvas.frames).filter((f) => f.line === line && f.src === src);
  if (!own.length) throw new Error(`no ${ref ? "reference" : "frame of"} ${src} at line ${line} of the canvas`);
  // Comments blanked as parseCanvas does, so offsets and lines stay true.
  const text = html.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, " "));
  const start = text.split("\n").slice(0, line - 1).join("\n").length + (line > 1);
  for (const tag of text.slice(start).matchAll(ref ? /<figure\b[^>]*>/gi : /<section\b[^>]*>/gi)) {
    const at = start + tag.index;
    const attrs = [...tag[0].matchAll(/([\w-]+)\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+)/g)]
      .map((m) => [m[1].toLowerCase(), decode(m[2].replace(/^["']|["']$/g, "")), at + m.index + m[0].length - m[2].length, at + m.index + m[0].length]);
    const get = (name) => attrs.find((a) => a[0] === name)?.[1];
    if (get("data-src") === src && get("class")?.split(/\s+/).includes(ref ? "ref" : "frame"))
      return { end: at + tag[0].length, attrs, own, widths: own.map((f) => f.width), source: own.find((f) => f.source)?.width };
  }
}

// Sets attribute `name` of the tag to `value`: its value replaced in place, or a new one last.
function write(html, s, name, value) {
  const old = s.attrs.find((a) => a[0] === name);
  if (old) return html.slice(0, old[2]) + `"${value}"` + html.slice(old[3]);
  const at = s.end - html.slice(0, s.end).match(/\s*\/?>$/)[0].length;
  return `${html.slice(0, at)} ${name}="${value}"${html.slice(at)}`;
}

// Takes attribute `name` off the tag, with the space before it.
function drop(html, s, name) {
  const old = s.attrs.find((a) => a[0] === name);
  if (!old) return html;
  return html.slice(0, old[2] - html.slice(0, old[2]).match(new RegExp(`\\s+${name}\\s*=\\s*$`, "i"))[0].length) + html.slice(old[3]);
}

// A section or a reference (`ref`) put at `x`, `y` (dragged on the canvas): its data-x and
// data-y alone.
export function moveTo(html, { line, src, ref = false }, x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`bad position "${x} ${y}"`);
  for (const [name, v] of [["data-x", x], ["data-y", y]]) html = write(html, tagAt(html, line, src, ref), name, v);
  return html;
}

// A section's place in its row: its right edge (its frames where they are, and its background,
// data-size) and its data-y; `head` the section's first frame.
const edgeOf = (own) => Math.max(...own.map((f) => f.x + f.width), own[0].ox + (own[0].size?.[0] ?? -Infinity));
const headsOf = (frames) => frames.filter((f, i) => frames.findIndex((g) => g.section === f.section) === i);

// Nothing lands on anything: when the section at `line`/`src` gets wider (narrower) from `before`
// to `after`, the sections and references of its row (`sameRow` by data-y) that start at its right
// edge or beyond go right (left) by as much, in the same text (one undo step). A loose page (B1)
// that keeps its extent moves nothing. What already stood over it stays.
function shiftRow(before, after, { line, src }) {
  const mine = (h) => parseCanvas(h).frames.filter((f) => f.line === line && f.src === src);
  const [a, b] = [mine(before), mine(after)];
  const [edge, dx] = [edgeOf(a), edgeOf(b) - edgeOf(a)];
  if (!dx) return after;
  const { frames, refs } = parseCanvas(after);
  const row = { y: a[0].oy };
  for (const f of headsOf(frames)) if (f.section !== b[0].section && sameRow({ y: f.oy }, row) && f.ox >= edge) after = write(after, tagAt(after, f.line, f.src), "data-x", f.ox + dx);
  for (const r of refs) if (sameRow(r, row) && r.x >= edge) after = write(after, tagAt(after, r.line, r.src, true), "data-x", r.x + dx);
  return after;
}

const raw = (s) => (s.attrs.find((a) => a[0] === "data-widths")?.[1] ?? "1440").trim().split(/\s+/);

// data-at (or `name`: data-height) with width `width`'s entry renamed `to` (null: taken off; the
// attribute goes when empty).
function rePlace(html, line, src, width, to, name = "data-at") {
  if (name === "data-at") html = rePlace(html, line, src, width, to, "data-height");
  const s = tagAt(html, line, src);
  const old = s.attrs.find((a) => a[0] === name)?.[1];
  if (old === undefined) return html;
  const list = old.split(",").map((e) => e.trim()).filter(Boolean).flatMap((e) => (Number(e.split(/\s+/)[0]) !== width ? [e] : to == null ? [] : [e.replace(/^\S+/, to)]));
  return list.length ? write(html, s, name, list.join(", ")) : drop(html, s, name);
}

// Height of width `width` (H3): a number is Fixed, the window it stands for (data-height, in
// data-widths order); null is Auto (its entry taken off).
export function setHeight(html, { line, src }, width, height) {
  if (height != null && (!Number.isInteger(height) || height < 100 || height > 16000)) throw new Error(`bad height "${height}" (100-16000)`);
  const s = tagAt(html, line, src);
  if (!s.widths.includes(width)) throw new Error(`${src} has no ${width}`);
  const now = new Map(s.own.filter((f) => f.fixed).map((f) => [f.width, f.fixed]));
  if (height == null) now.delete(width);
  else now.set(width, height);
  const list = raw(s).map(Number).filter((w) => now.has(w)).map((w) => `${w} ${now.get(w)}`);
  return list.length ? write(html, s, "data-height", list.join(", ")) : drop(html, s, "data-height");
}

// Width `width` added in the order the list keeps (wider first, or narrower first); what stands
// to its right in the row goes right by it and its gap (`shiftRow`).
export function addWidth(html, { line, src }, width) {
  if (!Number.isInteger(width) || width < 200 || width > 3840) throw new Error(`bad width "${width}" (200-3840)`);
  const s = tagAt(html, line, src);
  if (s.widths.includes(width)) throw new Error(`${src} has ${width} already`);
  const list = raw(s);
  const down = s.widths.length < 2 || s.widths[0] > s.widths.at(-1);
  const i = list.findIndex((w) => (down ? Number(w) < width : Number(w) > width));
  list.splice(i < 0 ? list.length : i, 0, String(width));
  return shiftRow(html, write(html, s, "data-widths", list.join(" ")), { line, src });
}

// Width `width` taken off; the source and the only width stay. What adding it would push comes
// back by as much.
export function removeWidth(html, { line, src }, width) {
  const s = tagAt(html, line, src);
  if (!s.widths.includes(width)) throw new Error(`${src} has no ${width}`);
  if (width === s.source) throw new Error(`${width} is the source of ${src}`);
  return shiftRow(html, rePlace(write(html, s, "data-widths", raw(s).filter((w) => w !== String(width)).join(" ")), line, src, width, null), { line, src });
}

// Width `width` becomes `to` (its border dragged, C2): in place in data-widths, and in data-source
// when it marks it; what stands to its right in the row follows it (`shiftRow`). The page's
// neighbours are checked by its caller (`rebreak` refuses a crossing).
export function setWidth(html, { line, src }, width, to) {
  if (!Number.isInteger(to) || to < 200 || to > 3840) throw new Error(`bad width "${to}" (200-3840)`);
  const s = tagAt(html, line, src);
  if (!s.widths.includes(width)) throw new Error(`${src} has no ${width}`);
  if (to === width) return html;
  if (s.widths.includes(to)) throw new Error(`${src} has ${to} already`);
  let out = write(html, s, "data-widths", raw(s).map((w) => (Number(w) === width ? String(to) : w)).join(" "));
  if (Number(s.attrs.find((a) => a[0] === "data-source")?.[1]?.trim() || NaN) === width) out = write(out, tagAt(out, line, src), "data-source", to);
  return shiftRow(html, rePlace(out, line, src, width, to), { line, src });
}

// The page's frames let loose on its background (B1): `places` [[width, x, y]] put those widths
// there (plane px), every other width stays where the canvas shows it, and `box` [x, y, w, h] is
// the background (null: the one written, if any). The section's data-x/data-y become the top-left
// of the background and the frames, data-at holds every width from there (in data-widths order)
// and data-size the background; one text, one undo step. Heights are the caller's: it gives a box
// that holds the frames.
export function placeFrames(html, { line, src }, places, box = null) {
  const s = tagAt(html, line, src);
  const pos = new Map(s.own.map((f) => [f.width, [f.x, f.y]]));
  for (const [w, x, y] of places) {
    if (!pos.has(w)) throw new Error(`${src} has no ${w}`);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`bad position "${x} ${y}"`);
    pos.set(w, [Math.round(x), Math.round(y)]);
  }
  const { ox, oy, size } = s.own[0];
  box ??= size && [ox, oy, ...size];
  if (box && !(box.every(Number.isFinite) && box[2] > 0 && box[3] > 0)) throw new Error(`bad background "${box.join(" ")}"`);
  const [x0, y0] = [0, 1].map((i) => Math.min(...[...pos.values()].map((p) => p[i]), ...(box ? [Math.round(box[i])] : [])));
  html = write(html, s, "data-x", x0);
  html = write(html, tagAt(html, line, src), "data-y", y0);
  html = write(html, tagAt(html, line, src), "data-at", s.own.map((f) => `${f.width} ${pos.get(f.width)[0] - x0} ${pos.get(f.width)[1] - y0}`).join(", "));
  return box ? write(html, tagAt(html, line, src), "data-size", `${Math.round(box[0] + box[2]) - x0} ${Math.round(box[1] + box[3]) - y0}`) : html;
}

// Tidy up (D4): the page's frames back in a row from data-x/data-y, the background as large as
// them (data-at and data-size taken off).
export function tidy(html, { line, src }) {
  for (const name of ["data-at", "data-size"]) html = drop(html, tagAt(html, line, src), name);
  return html;
}

// Width `width` (one of the section's) marked the source, in data-source (a mark there already
// writes nothing); null takes the mark off (a section that does not show the page's source).
export function setSource(html, { line, src }, width) {
  const s = tagAt(html, line, src);
  if (width == null) return drop(html, s, "data-source");
  if (!s.widths.includes(width)) throw new Error(`${src} has no ${width}`);
  return s.attrs.find((a) => a[0] === "data-source")?.[1] === String(width) ? html : write(html, s, "data-source", width);
}

// The page's sense on this section (D4): data-range "max" (≤, each width tops its range) or
// "min" (≥, it floors it); null takes it off (≤ below the source, ≥ above). The app writes the
// same on every frame of the page.
export function setRange(html, { line, src }, range) {
  if (range != null && range !== "max" && range !== "min") throw new Error(`bad range "${range}" (max or min)`);
  const s = tagAt(html, line, src);
  if (range == null) return drop(html, s, "data-range");
  return s.attrs.find((a) => a[0] === "data-range")?.[1] === range ? html : write(html, s, "data-range", range);
}

// The instance at `path` of the section's page held in `state` on this canvas only (D23,
// State in the panel), "" lets it go: data-states, gone when empty.
export function setHeld(html, { line, src }, path, state) {
  if (state && !/^(:[a-z-]+|\.is-[a-z0-9-]+)$/.test(state)) throw new Error(`"${state}" is not a state`);
  if (!path?.every((i) => Number.isInteger(i) && i >= 0)) throw new Error("bad path");
  const s = tagAt(html, line, src);
  const at = path.join(".");
  const list = (s.own[0].states ?? []).filter((h) => h.path.join(".") !== at).map((h) => `${h.path.join(".")}${h.state}`);
  if (state) list.push(`${at}${state}`);
  return list.length ? write(html, s, "data-states", list.join(", ")) : drop(html, s, "data-states");
}

// The canvases themselves (D13): a canvas's file name from what one types (kebab-case, letters
// and digits), the text of a new one, and a page put on a canvas or taken off it.
export function canvasName(name) {
  const kebab = String(name).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!kebab) throw new Error(`bad canvas name "${name}" (letters or digits)`);
  return kebab;
}

export const newCanvas = (name) => `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Canvas · ${name.replace(/[<&]/g, "")}</title>
</head>
<body>
</body>
</html>
`;

// Each <section class="frame"> as written: [start, end] of the element (to its </section>, or the
// open tag alone), its data-src, the line around it ([lineStart, lineEnd] when the element is all
// its line holds) and the line's indent. Comments are blanked first, so a commented-out section is
// not one (nor its text the indent).
function frameSections(html) {
  const text = html.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, " "));
  return [...text.matchAll(/<section\b[^>]*>/gi)].flatMap((m) => {
    const attr = (name) => decode(m[0].match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i"))?.slice(1).find((v) => v !== undefined));
    if (!attr("class")?.split(/\s+/).includes("frame")) return [];
    const open = m.index + m[0].length;
    const close = /\/>$/.test(m[0]) ? -1 : text.slice(open).search(/<\/section\s*>|<section\b/i);
    const own = close >= 0 && /^<\/section/i.test(text.slice(open + close));
    const end = own ? open + close + text.slice(open + close).indexOf(">") + 1 : open;
    const lineStart = text.lastIndexOf("\n", m.index - 1) + 1;
    const nl = text.indexOf("\n", end);
    const lineEnd = nl < 0 ? text.length : nl + 1;
    const alone = !text.slice(lineStart, m.index).trim() && !text.slice(end, lineEnd).trim();
    return [{ start: m.index, end, src: attr("data-src"), lineStart, lineEnd, alone, indent: html.slice(lineStart).match(/^[ \t]*/)[0] }];
  });
}

// Page `src` put on the canvas: one frame (1440, or `widths`) in the row of the last section (`sameRow`), to the
// right of every section and reference of that row (`refWidth(src)`: a reference's width in px,
// which the file does not have), on a line of its own after the last section (or before </body>
// on an empty canvas). `at` {x, y}: there instead (a page drawn with the dock's Page, D26).
export function addPage(html, src, refWidth, widths = "1440", at = null) {
  const all = frameSections(html);
  if (all.some((s) => s.src === src)) throw new Error(`${src} is on this canvas already`);
  const last = all.at(-1);
  const { frames, refs } = parseCanvas(html);
  // The row of the last section by its data-y; a loose page (B1) ends at its frames and background.
  const end = last && frames.length && { y: frames.at(-1).oy };
  const row = headsOf(frames).filter((f) => sameRow({ y: f.oy }, end)).map((f) => edgeOf(frames.filter((g) => g.section === f.section)));
  const [x, y] = at ? [at.x, at.y] : end ? [Math.max(...row, ...refs.filter((r) => sameRow(r, end)).map((r) => r.x + refWidth(r.src))) + GAP, end.y] : [0, 0];
  const tag = `<section class="frame" data-src="${encode(src)}" data-widths="${widths}" data-x="${x}" data-y="${y}"></section>`;
  if (last) {
    const at = last.alone ? last.lineEnd : last.end;
    const line = last.alone ? `${last.indent}${tag}\n` : `\n${last.indent}${tag}`;
    return html.slice(0, at) + (last.alone && !html.slice(0, at).endsWith("\n") ? "\n" : "") + line + html.slice(at);
  }
  const body = html.search(/<\/body\s*>/i);
  if (body < 0) return `${html}${html.endsWith("\n") || !html ? "" : "\n"}${tag}\n`;
  const lineStart = html.lastIndexOf("\n", body - 1) + 1;
  const indent = /^\s*$/.test(html.slice(lineStart, body)) ? `${html.slice(lineStart, body)}    ` : "    ";
  return `${html.slice(0, lineStart)}${indent}${tag}\n${html.slice(lineStart)}`;
}

// Duplicate page (B3): page `src`'s first section copied for page `to` (widths, source, sense,
// loose frames, background and held states as written), to the right of every section and
// reference of the original's row (`refWidth` as addPage's), on a line of its own after the original.
export function copyPage(html, src, to, refWidth = () => 1440) {
  const all = frameSections(html);
  const s = all.find((x) => x.src === src);
  if (!s) throw new Error(`${src} is not on this canvas`);
  if (all.some((x) => x.src === to)) throw new Error(`${to} is on this canvas already`);
  const { frames, refs } = parseCanvas(html);
  const line = html.slice(0, s.start).split("\n").length;
  const head = frames.find((f) => f.src === src && f.line === line);
  const row = headsOf(frames).filter((f) => sameRow({ y: f.oy }, { y: head.oy })).map((f) => edgeOf(frames.filter((g) => g.section === f.section)));
  const x = Math.max(...row, ...refs.filter((r) => sameRow(r, { y: head.oy })).map((r) => r.x + refWidth(r.src))) + GAP;
  const attrs = tagAt(html, line, src).attrs.map(([name, v]) => `${name}="${encode(name === "data-src" ? to : name === "data-x" ? x : name === "data-y" ? head.oy : v)}"`);
  const tag = `<section ${attrs.join(" ")}></section>`;
  const at = s.alone ? s.lineEnd : s.end;
  return html.slice(0, at) + (s.alone ? `${html.slice(0, at).endsWith("\n") ? "" : "\n"}${s.indent}${tag}\n` : `\n${s.indent}${tag}`) + html.slice(at);
}

// Every section of page `src` made one of page `to` (the page's file renamed): its data-src alone.
export function retargetPage(html, src, to) {
  for (const s of frameSections(html).filter((x) => x.src === src).reverse())
    html = html.slice(0, s.start) + html.slice(s.start).replace(/(\sdata-src\s*=\s*)("[^"]*"|'[^']*'|[^\s"'>]+)/i, (_m, name) => `${name}"${encode(to)}"`);
  return html;
}

// Page `src` taken off the canvas: each of its sections, with its line when it is alone on it and
// the comment lines right above it (they talk about it); the rest stays as written.
export function removePage(html, src) {
  const own = frameSections(html).filter((s) => s.src === src);
  if (!own.length) throw new Error(`${src} is not on this canvas`);
  for (const s of own.reverse()) {
    let [a, b] = s.alone ? [s.lineStart, s.lineEnd] : [s.start, s.end];
    if (s.alone) for (let up; (up = html.lastIndexOf("\n", a - 2) + 1) < a && /^\s*<!--[\s\S]*-->\s*$/.test(html.slice(up, a)); ) a = up;
    html = html.slice(0, a) + html.slice(b);
  }
  return html;
}
