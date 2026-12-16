// Pan and zoom of the plane: `get()` and `set(view)` the canvas's {x, y, z}, `el()` its root, `margin()`
// [left, right, top, bottom] screen px a fit leaves around (the floating panels in it). The plane is its own layer, so pan and zoom
// only move pixels already drawn; 150 ms after a zoom it leaves the layer for one frame to be
// drawn sharp at the new scale (`fresh`).
export function viewport(get, set, el, margin) {
  let fresh = $state(false);
  let zoomEnd;
  // cx, cy are window coordinates.
  function zoomAt(cx, cy, factor) {
    const [r, view] = [el().getBoundingClientRect(), get()];
    [cx, cy] = [cx - r.left, cy - r.top];
    clearTimeout(zoomEnd);
    zoomEnd = setTimeout(() => ((fresh = true), requestAnimationFrame(() => requestAnimationFrame(() => (fresh = false)))), 150);
    const z = Math.min(4, Math.max(0.02, view.z * factor));
    set({ x: cx - ((cx - view.x) * z) / view.z, y: cy - ((cy - view.y) * z) / view.z, z });
  }
  // Two fingers / wheel pan; Ctrl + wheel and pinch (Chromium sends ctrlKey) zoom at the cursor,
  // a wheel notch at most e^0.5; the − and + of the zoom do one notch at the center of what shows.
  const [NOTCH, RATE] = [50, 0.01];
  function wheel(e) {
    e.preventDefault?.();
    const [k, view] = [e.deltaMode === 1 ? 16 : 1, get()];
    if (e.ctrlKey) zoomAt(e.clientX, e.clientY, Math.exp(-Math.max(-NOTCH, Math.min(NOTCH, e.deltaY * k)) * RATE));
    else set({ ...view, x: view.x - e.deltaX * k, y: view.y - e.deltaY * k });
  }
  function zoomStep(dir) {
    const [r, [ml, mr]] = [el().getBoundingClientRect(), margin()];
    zoomAt(r.left + (r.width + ml - mr) / 2, r.top + r.height / 2, Math.exp(dir * NOTCH * RATE));
  }
  // Fits the boxes [left, top, right, bottom] (plane px) in the canvas with `margin` around, never above `max` (100%).
  function fit(box, max = 1) {
    if (!box.length || !el()) return;
    const [l, t] = [0, 1].map((i) => Math.min(...box.map((b) => b[i])));
    const [r, b] = [2, 3].map((i) => Math.max(...box.map((bb) => bb[i])));
    const [{ clientWidth: w, clientHeight: h }, [ml, mr, top, bottom]] = [el(), margin()];
    const z = Math.min(max, (w - ml - mr) / (r - l), (h - top - bottom) / (b - t));
    set({ x: ml + (w - ml - mr - (r - l) * z) / 2 - l * z, y: top + (h - top - bottom - (b - t) * z) / 2 - t * z, z });
  }
  return { get fresh() { return fresh; }, wheel, zoomStep, fit };
}
