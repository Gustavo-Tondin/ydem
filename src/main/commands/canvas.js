// The canvases: the one on screen, the list, and their edits (src/main/structure.js).
import { COMPONENTS, canvasList, loadCanvas, specsFrom } from "../../core/canvas/index.js";
import { designFiles, isDesign, loadDesign } from "../../core/design/index.js";
import { attempt } from "./index.js";

export function register(ipc, c) {
  // A canvas by file: a design canvas (`design`: its frames {path, name, x, y, w, h, fit}, no
  // breakpoint) or one of breakpoints (loadCanvas's).
  const load = (file) => {
    if (!isDesign(file)) return loadCanvas(c.root, file);
    const d = loadDesign(c.root, file);
    return { name: d.name, file, design: true, frames: d.frames, refs: [], warnings: d.problems.map((p) => `line ${p.line}: ${p.text}`) };
  };
  // The canvas on screen (D13): `file` when the editor names it (a switch is kept per folder, D7,
  // in view only too: it writes nothing in the project), else the one kept, else the default (D6).
  // A file gone (renamed, undone) falls back the same way.
  ipc.handle("get-canvas", (_event, file) => {
    const tried = (f) => { try { return f && load(f); } catch {} };
    const kept = c.kept();
    const canvas = tried(file) || tried(kept) || loadCanvas(c.root);
    if (canvas.file === file && file !== kept) c.keep(file);
    c.shown = canvas.file;
    // Each page's breakpoints {widths, source, sense}: its frames on every canvas (D4).
    return { ...canvas, specs: Object.fromEntries(specsFrom(c.s.canvasTexts()).specs) };
  });
  // Every canvas by name with its pages, and the pages on none (`canvasList`); the Components
  // canvas first (D16), `reserved`: not renamed, no page of the site goes on it. The design
  // canvases among the others by name (D9 of the CL), `design` with their count of frames.
  ipc.handle("get-canvases", () => {
    const l = canvasList(c.root);
    const comp = loadCanvas(c.root, COMPONENTS);
    const designs = designFiles(c.root).flatMap((file) => { try { const d = loadDesign(c.root, file); return [{ name: d.name, file, pages: [], frames: d.frames.length, design: true }]; } catch { return []; } });
    const all = [...l.canvases];
    for (const d of designs) all.splice(((i) => (i < 0 ? all.length : i))(all.findIndex((x) => x.name.localeCompare(d.name) > 0)), 0, d);
    return { ...l, canvases: [{ name: comp.name, file: comp.file, pages: [...new Set(comp.frames.map((f) => f.src))], reserved: true }, ...all] };
  });
  // The canvas's right button, the canvases and the dock's Page.
  ipc.handle("edit-canvas", attempt((_event, e) => c.s.canvas(e)));
  ipc.handle("edit-canvases", attempt((_event, e) => c.s.canvases(e)));
}
