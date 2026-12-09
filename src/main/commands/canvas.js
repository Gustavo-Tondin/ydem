// The canvases: the one on screen, the list, and their edits (src/main/structure.js).
import { COMPONENTS, canvasList, loadCanvas, specsFrom } from "../../core/canvas/index.js";
import { attempt } from "./index.js";

export function register(ipc, c) {
  // The canvas on screen (D13): `file` when the editor names it (a switch is kept per folder, D7,
  // in view only too: it writes nothing in the project), else the one kept, else the default (D6).
  // A file gone (renamed, undone) falls back the same way.
  ipc.handle("get-canvas", (_event, file) => {
    const tried = (f) => { try { return f && loadCanvas(c.root, f); } catch {} };
    const kept = c.kept();
    const canvas = tried(file) || tried(kept) || loadCanvas(c.root);
    if (canvas.file === file && file !== kept) c.keep(file);
    c.shown = canvas.file;
    // Each page's breakpoints {widths, source, sense}: its frames on every canvas (D4).
    return { ...canvas, specs: Object.fromEntries(specsFrom(c.s.canvasTexts()).specs) };
  });
  // Every canvas by name with its pages, and the pages on none (`canvasList`); the Components
  // canvas first (D16), `reserved`: not renamed, no page of the site goes on it.
  ipc.handle("get-canvases", () => {
    const l = canvasList(c.root);
    const comp = loadCanvas(c.root, COMPONENTS);
    return { ...l, canvases: [{ name: comp.name, file: comp.file, pages: [...new Set(comp.frames.map((f) => f.src))], reserved: true }, ...l.canvases] };
  });
  // The canvas's right button, the canvases and the dock's Page.
  ipc.handle("edit-canvas", attempt((_event, e) => c.s.canvas(e)));
  ipc.handle("edit-canvases", attempt((_event, e) => c.s.canvases(e)));
}
