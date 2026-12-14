// Page on a canvas of breakpoints (D26): a drag draws the new page's frame, in plane px, and its
// name field opens on it. `c`: the canvas as Canvas.svelte hands it; `unshift`: the plates' (plane → file).
import { refusal } from "../../ui/refusal.js";
import { VIEWPORT } from "../../../core/format/index.js";

export function drawing(c, unshift) {
  const { say } = c;

  // Page (D26): a drag on the canvas draws the new page's frame, in plane px; on the release its
  // name field opens on it (a click alone: a 1440 one), Enter makes the page there, Esc drops it.
  // Its width is the frame's; its height, as any page's, the content's.
  let draft = $state(null); // {x, y, w, h, naming?: name}
  const plane = (e) => { const r = c.el.getBoundingClientRect(); return [(e.clientX - r.left - c.view.x) / c.view.z, (e.clientY - r.top - c.view.y) / c.view.z]; };
  function draw(e) {
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x0, y0] = plane(e);
    draft = { x: x0, y: y0, w: 0, h: 0 };
    const move = (m) => {
      const [x1, y1] = plane(m);
      draft = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
    };
    const off = () => (removeEventListener("pointermove", move), removeEventListener("pointerup", up), removeEventListener("pointercancel", cancel), (stop = null));
    const cancel = (stop = () => (off(), (draft = null)));
    const up = () => {
      off();
      const click = draft.w * c.view.z < 8;
      const w = click ? 1440 : Math.min(3840, Math.max(100, Math.round(draft.w)));
      const pages = new Set([...c.list.canvases.flatMap((cv) => cv.pages), ...c.list.outside]);
      let n = 1;
      while (pages.has(`page-${n}.html`)) n++;
      draft = { ...draft, w, h: click ? VIEWPORT : Math.max(draft.h, 1), naming: `page-${n}` };
      c.mode = "select";
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", cancel);
  }
  let stop = null; // a drag of Page on its way: Esc or a cancel drops it
  async function drawn(name) {
    const d = draft;
    if (!d?.naming) return;
    draft = null;
    if (!name.trim()) return;
    const { x, y } = unshift(d);
    const r = await window.bridge.editCanvases({ op: "page", file: c.canvasFile, name, width: d.w, x: Math.round(x), y: Math.round(y) });
    if (r.error) return say(refusal(r.error));
    if (r.moved) say(`${r.moved.from ?? "The canvas"} moved to ${r.moved.created}`);
  }
  return { get draft() { return draft; }, set draft(v) { draft = v; }, get stop() { return stop; }, set stop(v) { stop = v; }, plane, draw, drawn };
}
