// The plates of a canvas of breakpoints and the gestures on them (a plate, frame or reference
// carried, a background stretched, a width's border dragged). `c`: the canvas as Canvas.svelte hands it.
import { refusal } from "../../ui/refusal.js";
import { VIEWPORT, GAP, MAGNET, runs, snap, spans } from "../../../core/format/index.js";

// Plates: each <section> of `.canvas.html` one plate holding its widths. Side by side shows
// them all (a collapsed plate only its source); Single, one per plate: the width picked last
// there (its source at first). Each plate is moved right and down by as much chrome as the
// plates left of and above it have, so the plates never cover each other; the file's
// positions stay as they are. The chrome keeps its screen size down to 1/6 zoom (CAP plane px
// per rem of chrome), then shrinks with the pages: each plate standing in a line before a
// point (`runs`: by its widths in the file across, by VIEWPORT down, as the file's rows are)
// moves what is there by its sides (SIDE) or by its head and bottom (TOP + BOTTOM).
export const CAP = 96;
export const [TOP, SIDE, BOTTOM] = [5.125, 0.75, 0.75];

export function platesOf(c) {
  const { frameRefs, say, sizes, refresh } = c;

  // The plate, a frame of one or the reference in the hand ({section}, {frame: key} or {ref: key};
  // `carry`), `dx`, `dy` plane px from where the file has it: drawn there, written on the release.
  let held = $state(null);
  const live = (f) => {
    if (!held) return f;
    const [x, y] = [f.x + held.dx, f.y + held.dy];
    if (f.width ? f.section === held.section : f.key === held.ref) return { ...f, x, y, ...(f.width && { ox: f.ox + held.dx, oy: f.oy + held.dy }) };
    return f.width && f.key === held.frame ? { ...f, x, y } : f;
  };
  // A page's background with its border in the hand (B1, `stretch`): {section, w, h} plane px from
  // the plate's corner; written on the release.
  let stretching = $state(null);
  let stretched = null;
  // A width's border in the hand (C2, `size`): {key, from, width, x, y} (x, y: the pointer in the
  // canvas's px, for its label); that frame drawn at `width` and its page's list with it.
  let sizing = $state(null);
  let sized = null; // released: `sizing` goes when the canvas is read again
  const sizedTo = (f) => {
    if (f.key !== sizing?.key) return f;
    const swap = (w) => (w === sizing.from ? sizing.width : w);
    return { ...f, width: sizing.width, spec: { ...f.spec, widths: f.spec.widths.map(swap), source: swap(f.spec.source) } };
  };
  // A page let loose (B1, data-at): its frames where the file has them, from the corner of them and
  // its background (data-size, as large as the frames at least); else in a row as written.
  const corner = (g) => (g[0].loose ? [Math.min(g[0].ox, ...g.map((f) => f.x)), Math.min(g[0].oy, ...g.map((f) => f.y))] : [g[0].ox, g[0].oy]);
  const layout = $derived.by(() => {
    const groups = Object.values(Object.groupBy(c.frames.map((f) => live(sizedTo(f))), (f) => f.section));
    const across = (g) => [corner(g)[0], Math.max(...g.map((f) => f.x + f.width), g[0].ox + (g[0].size?.[0] ?? 0))];
    const [cols, rows] = [runs(groups.map(across)), runs(groups.map((g) => [corner(g)[1], corner(g)[1] + VIEWPORT]))];
    const shift = ({ x, y }) => ({ x: x + cols(x) * 2 * SIDE * CAP, y: y + rows(y) * (TOP + BOTTOM) * CAP });
    // Back from the plane to the file (a page drawn with Page, D26): the run count that maps to it.
    const back = (v, at, step) => { for (let k = 0; k <= groups.length; k++) if (at(v - k * step) === k) return v - k * step; return v; };
    return {
      shift,
      unshift: ({ x, y }) => ({ x: back(x, cols, 2 * SIDE * CAP), y: back(y, rows, (TOP + BOTTOM) * CAP) }),
      list: groups.map((all) => {
        const source = all.find((f) => f.source) ?? all[0];
        const s = source.section;
        const one = !c.side ? all.find((f) => f.width === c.picked[s]) ?? source : c.folded[s] && source;
        const free = !one && all[0].loose;
        const [bx, by] = one ? [all[0].ox, all[0].oy] : corner(all);
        const { x, y } = shift({ x: bx, y: by });
        let left = x;
        const shown = (one ? [one] : all).map((f) => {
          if (free) return { ...f, x: x + f.x - bx, y: y + f.y - by };
          const at = left;
          left += f.width + GAP;
          return { ...f, x: at, y };
        });
        // The background: what the file says (or the border in the hand), never smaller than the frames.
        const bg = one ? null : stretching?.section === s ? [stretching.w, stretching.h] : all[0].size && [all[0].ox - bx + all[0].size[0], all[0].oy - by + all[0].size[1]];
        const [fw, fh] = [Math.max(...shown.map((f) => f.x + f.width)) - x, Math.max(...shown.map((f) => f.y + (c.heights[f.key] ?? VIEWPORT))) - y];
        return { section: s, src: source.src, all, shown, x, y, base: [bx, by], fits: [fw, fh], width: Math.max(fw, bg?.[0] ?? 0), height: Math.max(fh, bg?.[1] ?? 0),
          loose: !!(all[0].loose || all[0].size), whole: !one, spans: spans(source.spec.widths, source.spec) };
      }),
    };
  });
  const shown = $derived(layout.list.flatMap((p) => p.shown));
  const placed = $derived(c.refs.map((r) => ({ ...r, ...layout.shift(live(r)) })));

  // A plate pressed on its head, or a reference on its image, and taken past 3 px goes with the
  // pointer (screen px ÷ zoom), nothing written; its sides and middle stick within 4 screen px to
  // those of the other plates and references (`snap`, as the handles'; Ctrl: none), the guide
  // drawn. The release writes its data-x and data-y (canvas-edit's `moveTo`: one line, one undo
  // step); Esc puts it back.
  let dropped = null; // released: `held` goes when the canvas is read again
  // A frame of a plate that shows them all (B1: its bar pressed, or the page with Alt) goes the same
  // way inside its plate, its siblings' sides too in the magnet (not its plate's: that grows with
  // it); the release writes every width of the page from the corner (`edit-canvas` "place"), the
  // background grown to hold the frame where it lands, never shrunk.
  const boxes = (frame) => [...layout.list.filter((p) => !frame || c.frames.find((f) => f.key === frame)?.section !== p.section).map((p) => [{ section: p.section }, p.x, p.y, p.width, p.height]),
    ...placed.map((r) => [{ ref: r.key }, r.x, r.y, ...(sizes[r.key] ?? [0, 0])]),
    ...(frame ? shown.filter((f) => f.section === c.frames.find((g) => g.key === frame)?.section).map((f) => [{ frame: f.key }, f.x, f.y, f.width, c.heights[f.key] ?? VIEWPORT]) : [])]
    .map(([id, x, y, w, h]) => ({ ...id, left: x, top: y, right: x + w, bottom: y + h }));
  // The page's background in the file's px [x, y, w, h]: its frames, its data-size and `extra` boxes.
  function background(section, ...extra) {
    const own = c.frames.filter((f) => f.section === section);
    const rects = [...own.map((f) => [f.x, f.y, f.x + f.width, f.y + (c.heights[f.key] ?? VIEWPORT)]), ...(own[0].size ? [[own[0].ox, own[0].oy, own[0].ox + own[0].size[0], own[0].oy + own[0].size[1]]] : []), ...extra];
    const [l, t, r, b] = [0, 1, 2, 3].map((i) => (i < 2 ? Math.min : Math.max)(...rects.map((q) => q[i])));
    return [l, t, r - l, b - t];
  }
  function carry(e, id) {
    const [x0, y0] = [e.clientX, e.clientY];
    const own = (b) => b.section === id.section && b.ref === id.ref && b.frame === id.frame;
    const move = (e) => {
      if (!held && Math.hypot(e.clientX - x0, e.clientY - y0) < 3) return;
      held = { ...id, dx: Math.round((e.clientX - x0) / c.view.z), dy: Math.round((e.clientY - y0) / c.view.z) };
      const [all, me] = [boxes(id.frame), boxes(id.frame).find(own)];
      const hits = e.ctrlKey ? [] : [["left", "right", "top", "bottom"], ["top", "bottom", "left", "right"]].map(([lo, hi, a, b]) => {
        const lines = all.filter((o) => !own(o)).flatMap((o) => [o[lo], o[hi], (o[lo] + o[hi]) / 2].map((at) => ({ at, lo: o[a], hi: o[b] })));
        return [me[lo], me[hi], (me[lo] + me[hi]) / 2].map((v) => ({ v, ...snap(v, lines, MAGNET / c.view.z) })).filter((m) => m.guide).sort((p, q) => Math.abs(p.value - p.v) - Math.abs(q.value - q.v))[0];
      });
      hits.forEach((m, i) => m && (held[i ? "dy" : "dx"] += m.value - m.v));
      const b = boxes(id.frame).find(own);
      c.guides = hits.flatMap((m, i) => (!m ? [] : i ? [{ y1: m.value, y2: m.value, x1: Math.min(b.left, m.guide.lo), x2: Math.max(b.right, m.guide.hi) }]
        : [{ x1: m.value, x2: m.value, y1: Math.min(b.top, m.guide.lo), y2: Math.max(b.bottom, m.guide.hi) }]));
    };
    const stop = () => ((c.guides = []), [["pointermove", move], ["pointerup", up], ["keydown", esc, true]].forEach(([n, f, cap]) => removeEventListener(n, f, cap)));
    const up = async () => {
      stop();
      if (!held) return id.click?.();
      let r;
      if (id.frame) {
        const f = c.frames.find((g) => g.key === id.frame);
        const [x, y] = [Math.round(f.x + held.dx), Math.round(f.y + held.dy)];
        r = await window.bridge.editCanvas({ file: c.canvasFile, op: "place", line: f.line, src: f.src, places: [[f.width, x, y]], box: background(f.section, [x, y, x + f.width, y + (c.heights[f.key] ?? VIEWPORT)]) });
      } else {
        const f = id.ref ? c.refs.find((r) => r.key === id.ref) : c.frames.find((g) => g.section === id.section);
        r = await window.bridge.editCanvas({ file: c.canvasFile, op: "move", line: f.line, src: f.src, ref: !!id.ref, x: Math.round((f.ox ?? f.x) + held.dx), y: Math.round((f.oy ?? f.y) + held.dy) });
      }
      if (r.error) return (held = null), say(refusal(r.error));
      dropped = true;
      await refresh();
    };
    const esc = (e) => e.key === "Escape" && (stop(), held && (e.stopPropagation(), (held = null)));
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("keydown", esc, true); // before the canvas's Esc, which selects the parent
  }

  // A page's background dragged by its right or bottom border, or its corner (B1, D4): it goes with
  // the pointer, never smaller than its frames; the release writes it (`edit-canvas` "place": the
  // page's widths from the corner and data-size, one undo step); Esc puts it back.
  function stretch(e, section, axis) {
    const p = layout.list.find((q) => q.section === section);
    const [x0, y0, w0, h0] = [e.clientX, e.clientY, p.width, p.height];
    const move = (e) => {
      const [w, h] = [axis !== "y" ? w0 + (e.clientX - x0) / c.view.z : w0, axis !== "x" ? h0 + (e.clientY - y0) / c.view.z : h0];
      stretching = { section, w: Math.round(Math.max(p.fits[0], w)), h: Math.round(Math.max(p.fits[1], h)) };
    };
    const stop = () => [["pointermove", move], ["pointerup", up], ["keydown", esc, true]].forEach(([n, f, cap]) => removeEventListener(n, f, cap));
    const up = async () => {
      stop();
      if (!stretching) return;
      const f = c.frames.find((g) => g.section === section);
      const r = await window.bridge.editCanvas({ file: c.canvasFile, op: "place", line: f.line, src: f.src, places: [], box: [...p.base, stretching.w, stretching.h] });
      if (r.error) return (stretching = null), say(refusal(r.error));
      stretched = true;
      await refresh();
    };
    const esc = (e) => e.key === "Escape" && (stop(), stretching && (e.stopPropagation(), (stretching = null)));
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("keydown", esc, true);
  }

  // A frame's right border dragged (C2, D13 as Figma's): the frame goes with the pointer (screen px
  // ÷ zoom), its label near it, between the page's neighbouring widths and within 200-3840; the
  // release writes the new value (`edit-canvas` "width": the canvases and the page's <style>s, one
  // undo step), the selection kept in the frame it becomes (unless one clicked meanwhile); Esc puts
  // it back. While held, the frame's page takes the ranges the new list would have (`rerange`).
  function size(e, f) {
    const [x0, list] = [e.clientX, f.spec.widths.toSorted((a, b) => a - b)];
    const i = list.indexOf(f.width), [lo, hi] = [(list[i - 1] ?? 199) + 1, (list[i + 1] ?? 3841) - 1];
    const box = c.el.getBoundingClientRect();
    // The range the width tops (≤) holds up to `hi`, one it floors (≥) from `lo`: rewritten once.
    const far = (f.spec.sense ?? (f.width < f.spec.source ? "max" : "min")) === "max" ? hi : lo;
    let next = null; // the pointer's last move, drawn at the next frame
    const move = (m) => {
      if (!next) requestAnimationFrame(() => {
        if (!next) return;
        const width = Math.min(hi, Math.max(lo, Math.round(f.width + (next.clientX - x0) / c.view.z)));
        if (!sizing && f.width !== f.spec.source) frameRefs[f.key]?.rerange(f.spec, f.width, far);
        sizing = { key: f.key, from: f.width, width, x: next.clientX - box.left, y: next.clientY - box.top };
        next = null;
      });
      next = m;
    };
    const back = () => ((next = null), frameRefs[f.key]?.rerange(), (sizing = null));
    const stop = () => [["pointermove", move], ["pointerup", up], ["keydown", esc, true]].forEach(([n, g, cap]) => removeEventListener(n, g, cap));
    const up = async () => {
      stop();
      if (next) sizing = { key: f.key, from: f.width, width: Math.min(hi, Math.max(lo, Math.round(f.width + (next.clientX - x0) / c.view.z))) }, (next = null); // a move not drawn yet
      if (!sizing || sizing.width === f.width) return back();
      const to = sizing.width, same = c.frames.filter((g) => g.src === f.src && g.width === f.width); // the width on every section of the page
      c.renames = Object.fromEntries(same.map((g) => [g.key, `${f.src}|${to}|${g.section}`]));
      for (const g of same) if (c.picked[g.section] === f.width) c.picked[g.section] = to;
      const r = await window.bridge.editCanvas({ file: c.canvasFile, op: "width", line: f.line, src: f.src, width: f.width, to });
      if (r.error) return (c.renames = null), back(), say(refusal(r.error));
      sized = true;
      await refresh().catch((err) => (back(), say(err.message)));
    };
    const esc = (k) => k.key === "Escape" && (stop(), k.stopPropagation(), back());
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("keydown", esc, true); // before the canvas's Esc, which selects the parent
  }

  // The canvas read again: what a release wrote is in the file now, and its gesture's state goes
  // (`heldOnly`: a design canvas's world, where only a reference or plate may have been held).
  function settle(heldOnly = false) {
    if (dropped) held = dropped = null;
    if (heldOnly) return;
    if (sized) sizing = sized = null;
    if (stretched) stretching = stretched = null;
  }
  return {
    get list() { return layout.list; }, get shown() { return shown; }, get placed() { return placed; },
    get sizing() { return sizing; }, get stretching() { return stretching; },
    unshift: (p) => layout.unshift(p), carry, stretch, size, settle,
  };
}
