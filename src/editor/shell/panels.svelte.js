// The side panels, floating over the canvas: opening, closing or resizing one never moves the plane.
// Each one collapses into an icon in the canvas corner of its side. Their widths and the left one's
// split, dragged from their edges (D4, D16), are kept in the app's ui.json (D5) on release; a
// double-click gives the default back.
export const UI = { left: 16, right: 17.5, split: null, vars: null }; // rem, rem, the most of the left panel its top pane takes (%; null: 45 %), the variables window
// The variables window's place ({x, y, w, h} in rem, max), or null when ui.json has none that makes sense.
const box = (b) => (b && typeof b === "object" ? ["x", "y", "w", "h"].every((k) => Number.isFinite(b[k]) && b[k] >= 0) ? { x: b.x, y: b.y, w: b.w, h: b.h, max: !!b.max } : b.max ? { max: true } : null : null);
const LIMIT = { left: [12, 28], right: [12, 28], split: [5, 80] };
const fit = (key, v) => (v == null || !Number.isFinite(+v) ? UI[key] : Math.min(LIMIT[key][1], Math.max(LIMIT[key][0], +v)));
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize);

export class Panels {
  open = $state({ left: true, right: true });
  ui = $state({ ...UI });
  constructor() {
    window.bridge.getUi().then((u) => (this.ui = { left: fit("left", u.left), right: fit("right", u.right), split: fit("split", u.split), vars: box(u.vars) }));
  }
  toggle = (side) => (this.open[side] = !this.open[side]);
  set = (key, v) => (this.ui[key] = v);
  keep = () => window.bridge.setUi($state.snapshot(this.ui));
  resize = (e, key) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const edge = e.currentTarget, panel = edge.closest(".panel");
    const r = rem();
    const tall = panel.clientHeight - parseFloat(getComputedStyle(panel).paddingTop) * 2;
    const from = key === "split" ? (panel.querySelector(".panel__top-pane").offsetHeight / tall) * 100 : this.ui[key];
    edge.setPointerCapture(e.pointerId);
    edge.onpointermove = (m) =>
      this.set(key, fit(key, key === "split" ? from + ((m.clientY - e.clientY) / tall) * 100 : from + ((m.clientX - e.clientX) * (key === "left" ? 1 : -1)) / r));
    edge.onlostpointercapture = () => ((edge.onpointermove = edge.onlostpointercapture = null), this.keep());
  };
}
