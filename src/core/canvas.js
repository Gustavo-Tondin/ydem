import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { listFiles, resolveInside } from "./paths.js";
import { GAP } from "./layout.js";
import { VIEWPORT } from "./viewport.js";
import { productName } from "./socket.js";

export { GAP, spans } from "./layout.js";
// The app's folder in a project (D9) and its canvases, one file each (D6); `.canvas.html` at the
// root is the legacy single canvas, read as "main" while the folder has none.
export const APP_DIR = `.${productName}`;
export const CANVAS_DIR = `${APP_DIR}/canvas`;
// The Components canvas (D16): every project has it, first in the list, never renamed nor deleted;
// a file the app writes with the first component. It is none of the canvases below (`canvasFiles`).
export const COMPONENTS = `${CANVAS_DIR}/components.html`;
const LEGACY = ".canvas.html";

// The project's pages: its .html files, without the legacy canvas (dot folders are skipped).
export const pagesOf = (root) => listFiles(root, ".html").filter((p) => p !== LEGACY);

// The canvas files in CANVAS_DIR, by name; none when the folder is missing or leads outside.
const canvasFiles = (root) => {
  const dir = resolveInside(root, CANVAS_DIR);
  if (!dir || !existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith(".html") && `${CANVAS_DIR}/${e.name}` !== COMPONENTS && resolveInside(root, `${CANVAS_DIR}/${e.name}`))
    .map((e) => `${CANVAS_DIR}/${e.name}`)
    .sort();
};

// An attribute value as the browser reads it: character references decoded (`&amp;` is "&"), and
// written back the same way.
const NAMED = { quot: '"', apos: "'", amp: "&", lt: "<", gt: ">" };
export const decode = (v) => v?.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (m, e) =>
  e[0] !== "#" ? NAMED[e.toLowerCase()] ?? m : String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))));
export const encode = (v) => String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;");

const num = (v) => (v === undefined ? 0 : /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : NaN);

// `.canvas.html` → frames [{src, width, x, y, ox, oy, line, section, source, range, loose?, size?, fixed?}] and refs [{src, x, y, line}].
// Each <section class="frame"> becomes one frame per width in `data-widths`, side by side
// with GAP between them; `section` counts the sections, `source` marks the width in
// `data-source` (the widest without it; `marked` when data-source names it), `range` the
// section's data-range ("max", "min" or null). Each <figure class="ref"> is a reference image at
// its real size. Bad entries are skipped and reported in `warnings` ("line N: …").
export function parseCanvas(html) {
  const frames = [];
  const refs = [];
  const warnings = [];
  let section = 0;
  // Blank out comments, keeping newlines so line numbers stay true.
  html = html.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ""));
  for (const m of html.matchAll(/<(section|figure)\b([^>]*)>/gi)) {
    const a = Object.fromEntries(
      [...m[2].matchAll(/([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)].map((p) => [p[1].toLowerCase(), decode(p[2] ?? p[3] ?? p[4])]),
    );
    const ref = m[1].toLowerCase() === "figure";
    if (!a.class?.split(/\s+/).includes(ref ? "ref" : "frame")) continue;
    const line = html.slice(0, m.index).split("\n").length;
    const warn = (msg) => warnings.push(`line ${line}: ${msg}`);
    const x = num(a["data-x"]);
    const y = num(a["data-y"]);
    if (!a["data-src"]) { warn("missing data-src"); continue; }
    if (Number.isNaN(x + y)) { warn("data-x and data-y must be numbers"); continue; }
    if (ref) { refs.push({ src: a["data-src"], x, y, line }); continue; }
    const own = [];
    // Loose frames (B1): data-at "768 1540 200, 360 2400 0" puts a width at x, y from the section's
    // data-x/data-y; the widths without one go in a row to the right of those with one.
    // data-size "w h" is the page's background from there (it grows to its frames).
    const at = new Map();
    for (const e of (a["data-at"] ?? "").split(",").map((t) => t.trim()).filter(Boolean)) {
      const [w, ...xy] = e.split(/\s+/).map(num);
      if (e.split(/\s+/).length !== 3 || [w, ...xy].some(Number.isNaN)) warn(`data-at "${e}" is not "width x y"`);
      else at.set(w, xy);
    }
    // Height Fixed per width (H3): data-height "1440 900, 360 800" is the window each of those widths
    // stands for, the frame cut there; a width without one is Auto (as tall as the page).
    const tall = new Map();
    for (const e of (a["data-height"] ?? "").split(",").map((t) => t.trim()).filter(Boolean)) {
      const [w, h, more] = e.split(/\s+/).map(num);
      if (more !== undefined || !Number.isInteger(w) || !Number.isInteger(h) || h < 100 || h > 16000) warn(`data-height "${e}" is not "width height" (100-16000)`);
      else tall.set(w, h);
    }
    const sz = a["data-size"]?.trim().split(/\s+/).map(num);
    const size = sz?.length === 2 && sz.every((v) => v > 0) ? sz : null;
    if (sz && !size) warn(`data-size "${a["data-size"]}" is not "width height"`);
    const list = (a["data-widths"] ?? "1440").trim().split(/\s+/);
    const placed = list.filter((w) => at.has(Number(w)));
    let left = x + Math.max(0, ...placed.map((w) => at.get(Number(w))[0] + Number(w) + GAP));
    for (const w of at.keys()) if (!list.includes(String(w))) warn(`data-at ${w} is not one of data-widths`);
    for (const w of tall.keys()) if (!list.includes(String(w))) warn(`data-height ${w} is not one of data-widths`);
    // Instances held in a state on this canvas (D23): data-states="1.1.2:hover, 1.1.4.is-open".
    const range = a["data-range"]?.trim() ?? null;
    if (range !== null && range !== "max" && range !== "min") warn(`data-range "${range}" is not max or min`);
    const states = (a["data-states"] ?? "").split(",").map((t) => t.trim().match(/^(\d+(?:\.\d+)*)(:[a-z-]+|\.is-[a-z0-9-]+)$/)).filter(Boolean).map(([, p, state]) => ({ path: p.split(".").map(Number), state }));
    for (const w of list) {
      const width = /^\d+$/.test(w) ? Number(w) : 0;
      if (width < 200 || width > 3840) { warn(`bad width "${w}" (200-3840)`); continue; }
      const place = at.get(width);
      own.push({ src: a["data-src"], width, x: place ? x + place[0] : left, y: place ? y + place[1] : y, ox: x, oy: y, line, section, source: false, range: range === "max" || range === "min" ? range : null,
        ...(placed.length && { loose: true }), ...(size && { size }), ...(states.length && { states }), ...(tall.has(width) && { fixed: tall.get(width) }) });
      if (!place) left += width + GAP;
    }
    if (!own.length) continue;
    const want = a["data-source"]?.trim();
    const source = own.find((f) => String(f.width) === want);
    if (want !== undefined && !source) warn(`data-source "${want}" is not one of data-widths`);
    (source ?? own.reduce((m, f) => (f.width > m.width ? f : m))).source = true;
    if (source) source.marked = true;
    frames.push(...own);
    section++;
  }
  return { frames, refs, warnings };
}

// Without `.canvas.html`: one 1440 frame per page, in a row (heights are unknown until render).
export const defaultCanvas = (pages) => ({
  frames: pages.map((src, i) => ({ src, width: 1440, x: i * (1440 + GAP), y: 0, ox: i * (1440 + GAP), oy: 0, section: i, source: true, range: null })),
  refs: [],
  warnings: [],
});

// Whether CANVAS_DIR holds a canvas: without one the legacy `.canvas.html` is the canvas still,
// and the first canvas made (or a conversion) moves it in.
export const hasCanvases = (root) => canvasFiles(root).length > 0;

// Reads one canvas file; frames and refs whose file is missing or outside the root become warnings.
// A missing legacy file is the default canvas.
function readCanvas(root, file) {
  let canvas;
  try {
    canvas = parseCanvas(readFileSync(join(root, file), "utf8"));
  } catch (err) {
    if (err.code !== "ENOENT" || file !== LEGACY) throw err;
    return defaultCanvas(readdirSync(root).filter((f) => f.endsWith(".html") && f !== LEGACY).sort());
  }
  const ok = (what) => (f) => {
    const abs = resolveInside(root, f.src);
    if (abs && existsSync(abs)) return true;
    canvas.warnings.push(`line ${f.line}: ${abs ? `missing ${what}` : "outside the project"} "${f.src}"`);
  };
  canvas.frames = canvas.frames.filter(ok("page"));
  canvas.refs = canvas.refs.filter(ok("image"));
  canvas.warnings = [...new Set(canvas.warnings)];
  return canvas;
}

// The project's canvases [{name, file, frames, refs, warnings}]: one per CANVAS_DIR/*.html by
// name, or else "main" from the legacy `.canvas.html` (or the default). With both, the folder
// wins and the legacy file is a warning of each.
export function loadCanvases(root) {
  const files = canvasFiles(root);
  if (!files.length) return [{ name: "main", file: LEGACY, ...readCanvas(root, LEGACY) }];
  const legacy = existsSync(join(root, LEGACY)) ? [`${LEGACY} at the root is ignored: the canvases are in ${CANVAS_DIR}/`] : [];
  return files.map((file) => {
    const c = readCanvas(root, file);
    return { name: file.slice(CANVAS_DIR.length + 1, -5), file, ...c, warnings: [...legacy, ...c.warnings] };
  });
}

// One canvas: the one in `file` (a file loadCanvases lists, or COMPONENTS; else an error), or the default
// (D6): "main", else the first by name.
export function loadCanvas(root, file) {
  if (file === COMPONENTS) return { name: "Components", file, ...(existsSync(join(root, file)) ? readCanvas(root, file) : { frames: [], refs: [], warnings: [] }) };
  const all = loadCanvases(root);
  if (file === undefined) return all.find((c) => c.name === "main") ?? all[0];
  const c = all.find((c) => c.file === file);
  if (!c) throw new Error(`no canvas ${file}; canvases: ${all.map((c) => c.file).join(", ")}`);
  return c;
}

// Each page's breakpoints from the frames of `canvases` [{file, html}] (every canvas of the
// project, the Components one included): the union of its frames' widths, the width a data-source
// marks (else the widest) and its frames' data-range. → {specs: Map(page → {widths (rising),
// source, sense}), problems: [{file, line, rule, text}]}: frames of one page that disagree on
// data-source (page-source) or data-range (page-range), each against the first one.
export function specsFrom(canvases) {
  const pages = new Map(), problems = [];
  for (const { file, html } of canvases)
    for (const f of parseCanvas(html).frames) {
      const p = pages.get(f.src) ?? pages.set(f.src, { widths: new Set(), marks: [], senses: [], heights: new Map() }).get(f.src);
      p.widths.add(f.width);
      (p.heights.get(f.width) ?? p.heights.set(f.width, []).get(f.width)).push({ v: f.fixed ?? null, file, line: f.line });
      if (f.marked) p.marks.push({ v: f.width, file, line: f.line });
      if (!p.senses.some((s) => s.file === file && s.line === f.line)) p.senses.push({ v: f.range, file, line: f.line });
    }
  const specs = new Map();
  for (const [page, p] of pages) {
    for (const [rule, list, name] of [["page-source", p.marks, "data-source"], ["page-range", p.senses, "data-range"], ...[...p.heights].map(([w, l]) => ["page-height", l, `data-height of ${w}`])])
      for (const s of list.filter((s) => s.v !== list[0].v))
        problems.push({ file: s.file, line: s.line, rule, text: `${page}: ${name} ${s.v ?? "none"} here, ${list[0].v ?? "none"} at ${list[0].file}:${list[0].line}; the frames of a page agree` });
    const widths = [...p.widths].sort((a, b) => a - b);
    const heights = Object.fromEntries([...p.heights].filter(([, l]) => l[0].v).map(([w, l]) => [w, l[0].v])); // Fixed ones (H3)
    specs.set(page, { widths, source: p.marks[0]?.v ?? widths.at(-1), sense: p.senses[0].v, ...(Object.keys(heights).length && { heights }) });
  }
  return { specs, problems };
}

// specsFrom over the project's canvas files (`loadCanvases`'s that exist, and COMPONENTS).
export function pageSpecs(root) {
  const files = [...new Set([...loadCanvases(root).map((c) => c.file), COMPONENTS])].filter((f) => resolveInside(root, f) && existsSync(join(root, f)));
  return specsFrom(files.map((file) => ({ file, html: readFileSync(join(root, file), "utf8") })));
}

// The canvases as a list [{name, file, pages}] (pages once each, in canvas order) and the
// project's pages on none of them (`outside`, D13).
export function canvasList(root) {
  const canvases = loadCanvases(root).map((c) => ({ name: c.name, file: c.file, pages: [...new Set(c.frames.map((f) => f.src))] }));
  return { canvases, outside: pagesOf(root).filter((p) => !canvases.some((c) => c.pages.includes(p))) };
}

// Moves the legacy canvas into the app's folder (D4): CANVAS_DIR/main.html gets the text of
// `.canvas.html` byte for byte (or a default canvas written out), and the root file is deleted.
// Refuses when main.html exists. → {created, from: ".canvas.html" | null}.
export function migrate(root) {
  const created = `${CANVAS_DIR}/main.html`;
  const dest = resolveInside(root, created);
  if (!dest) throw new Error(`${CANVAS_DIR} leads outside the project`);
  if (existsSync(dest)) throw new Error(`${created} exists already`);
  const legacy = join(root, LEGACY);
  const had = existsSync(legacy);
  const text = had ? readFileSync(legacy) : canvasText(readCanvas(root, LEGACY));
  mkdirSync(join(root, CANVAS_DIR), { recursive: true });
  writeFileSync(dest, text, { flag: "wx" });
  if (had) rmSync(legacy);
  return { created, from: had ? LEGACY : null };
}

// A canvas written out as the AI would write it: one <section> per frame, in a row.
const canvasText = ({ frames }) => `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Canvas</title>
</head>
<body>
${frames.map((f) => `    <section class="frame" data-src="${encode(f.src)}" data-widths="${f.width}" data-x="${f.x}" data-y="${f.y}"></section>\n`).join("")}</body>
</html>
`;

// The rows of a canvas, by the file alone: it has no heights, so a section and a reference each
// stand for VIEWPORT px down from their data-y (a page's height before it is measured), and two
// are in a row when those ranges overlap.
export const sameRow = (a, b) => Math.abs(a.y - b.y) < VIEWPORT;

// Each reference with the frame it sits beside: the nearest frame on its left in its row
// (`sameRow`; of two as near, the one nearer in y), as the canvas shows them. `frame` is null for
// a reference with no frame there.
export const refFrames = ({ frames, refs }) => refs.map((ref) => ({
  ref,
  frame: frames.filter((f) => sameRow(f, ref) && f.x + f.width <= ref.x).sort((a, b) => b.x - a.x || Math.abs(a.y - ref.y) - Math.abs(b.y - ref.y))[0] ?? null,
}));
