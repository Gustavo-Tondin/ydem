// The frames of a design canvas (CL, D9 as Figma's): one selected, dragged, copied with Alt,
// duplicated, drawn with Frame, renamed and its right-button menu. `c`: the canvas as Canvas.svelte
// hands it; `dr`: its drawing (the draft); `insertHtml`: the writes' (a Frame inside a frame).
import { refusal } from "../../ui/refusal.js";
import { MAGNET, snap, SHAPES, frameShape } from "../../../core/format/index.js";

export function designCanvas(c, dr, insertHtml) {
  const { frameRefs, say, selectPath, framesBox, actionMenu } = c;

  // The <body> index of the frame selected on the design canvas (the frame itself, not inside it), or null.
  const framePicked = () => (c.design && c.selection?.key === c.design.key && c.selection.path.length === 2 && !c.selection.others?.length ? c.selection.path[1] : null);
  // A frame of the design canvas duplicated (Ctrl+D, its menu): the copy to its right, selected; one undo step.
  async function frameDuplicate(j, at = null) {
    const r = await window.bridge.editDesign({ op: "duplicate", file: c.design.file, path: [1, j], ...(at && { x: at[0], y: at[1] }) });
    if (r.error) return say(refusal(r.error));
    await selectNew(r.path);
  }
  // Ctrl+Alt+G on frames of the design canvas (`paths`): a new frame around them, at their heights as
  // drawn, selected; Ctrl+Backspace on one (`[1, j]`): the frames in it on the canvas where they show,
  // selected. One undo step each.
  async function frameWrap(paths, out = false) {
    const boxes = framesBox();
    const r = await window.bridge.editDesign(out ? { op: "unwrap", file: c.design.file, path: paths[0] }
      : { op: "wrap", file: c.design.file, paths, heights: paths.map((p) => boxes.find((b) => b.j === p[1])?.box[1]) });
    if (r.error) return say(refusal(r.error));
    await selectNew(r.path);
    if (out && r.paths.length > 1) c.selectPaths(c.design.key, r.paths);
  }
  // The frame at `path`, just written, selected once the world has it.
  async function selectNew(path) {
    for (let t = 0; t < 200 && !frameRefs[c.design?.key]?.kid(path[1]); t++) await new Promise((r) => setTimeout(r, 25));
    if (c.design) await selectPath(c.design.key, path);
  }
  // A frame pressed (its name, or itself once selected) and taken past 3 px goes with the pointer
  // (screen px ÷ zoom, moved on screen only), its sides and middles stuck within 4 screen px to the
  // other frames' (`snap`; Ctrl: none), the guide drawn; with Alt (at the press or the first move)
  // a copy goes and the frame stays. The release writes its place (`move`) or the copy there
  // (`duplicate`), one undo step; Esc puts it back. The frame goes over the others, its name and
  // selection outline with it (not with a copy) until the canvas draws them where it was written.
  function frameDrag(e, j) {
    const [x0, y0, k, file] = [e.clientX, e.clientY, c.design.key, c.design.file];
    const all = framesBox().filter((b) => b.j != null), me = all.find((b) => b.j === j), el = frameRefs[k]?.kid(j);
    if (!me || !el) return;
    const box = (b, [dx, dy] = [0, 0]) => ({ left: b.x + dx, top: b.y + dy, right: b.x + dx + b.box[0], bottom: b.y + dy + b.box[1] });
    const others = all.filter((b) => b.j !== j).map((b) => box(b));
    let [d, ghost, copy, along] = [null, null, e.altKey, []];
    const move = (m) => {
      if (!d && Math.hypot(m.clientX - x0, m.clientY - y0) < 3) return;
      if (!d) {
        copy ||= m.altKey;
        ghost = copy ? el.parentElement.appendChild(el.cloneNode(true)) : el;
        if (!copy) (el.style.zIndex = "1"), (along = [document.querySelector(`.design__name[data-index="${j}"]`), document.querySelector(`.frame[data-key=${JSON.stringify(k)}] .frame__hit > .sel`)].filter(Boolean));
      }
      d = [(m.clientX - x0) / c.view.z, (m.clientY - y0) / c.view.z];
      const b = box(me, d);
      const hits = m.ctrlKey ? [] : [["left", "right", "top", "bottom"], ["top", "bottom", "left", "right"]].map(([lo, hi, a, z]) => {
        const lines = others.flatMap((o) => [o[lo], o[hi], (o[lo] + o[hi]) / 2].map((at) => ({ at, lo: o[a], hi: o[z] })));
        return [b[lo], b[hi], (b[lo] + b[hi]) / 2].map((v) => ({ v, ...snap(v, lines, MAGNET / c.view.z) })).filter((h) => h.guide).sort((p, q) => Math.abs(p.value - p.v) - Math.abs(q.value - q.v))[0];
      });
      hits.forEach((h, i) => h && (d[i] += h.value - h.v));
      const n = box(me, d);
      c.guides = hits.flatMap((h, i) => (!h ? [] : i ? [{ y1: h.value, y2: h.value, x1: Math.min(n.left, h.guide.lo), x2: Math.max(n.right, h.guide.hi) }]
        : [{ x1: h.value, x2: h.value, y1: Math.min(n.top, h.guide.lo), y2: Math.max(n.bottom, h.guide.hi) }]));
      ghost.style.translate = `${d[0]}px ${d[1]}px`;
      for (const a of along) a.style.transform = `translate(${d[0]}px, ${d[1]}px)`; // the name has its own translate
    };
    const back = () => (along.forEach((a) => (a.style.transform = "")), ghost === el ? ((el.style.translate = ""), (el.style.zIndex = "")) : ghost?.remove());
    // The name and outline keep their offset until the canvas moves them (their style rewritten), 3 s at most.
    const settle = () => along.forEach((a) => {
      const done = () => (o.disconnect(), (a.style.transform = ""));
      const o = new MutationObserver(done);
      o.observe(a, { attributeFilter: ["style"] });
      setTimeout(done, 3000);
    });
    const stop = () => ((c.guides = []), [["pointermove", move], ["pointerup", up], ["keydown", esc, true]].forEach(([n, f, cap]) => removeEventListener(n, f, cap)));
    const up = async () => {
      stop();
      const [x, y] = d ? [Math.round(me.x + d[0]), Math.round(me.y + d[1])] : [me.x, me.y];
      if (!d || (!copy && x === Math.round(me.x) && y === Math.round(me.y))) return back();
      settle(); // before the write: the canvas may draw it before the answer comes
      const r = await window.bridge.editDesign({ op: copy ? "duplicate" : "move", file, path: [1, j], x, y }); // the reload brings the page as written
      if (r.error) return back(), say(refusal(r.error));
      if (copy) await selectNew(r.path);
    };
    const esc = (k) => k.key === "Escape" && (stop(), k.stopPropagation(), back());
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("keydown", esc, true); // before the canvas's Esc, which selects the parent
  }
  // Frame on a design canvas (D9 of the CL, as Figma's): a drag off the frames draws a new one,
  // its size the drag's (a click alone: 1440 × 900 from there), named "Frame <n>", selected; in a
  // frame a Frame (div) goes into the element pressed, or right after it (`insertHtml`), the drag's
  // size (a click: 160 × 160). Then back to Select.
  function drawFrame(e) {
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x0, y0] = dr.plane(e), k = c.design.key;
    const inside = framesBox().some((b) => b.j != null && x0 >= b.x && x0 <= b.x + b.box[0] && y0 >= b.y && y0 <= b.y + b.box[1]);
    const hit = inside && frameRefs[k]?.pick(e.clientX, e.clientY);
    dr.draft = { x: x0, y: y0, w: 0, h: 0 };
    const move = (m) => {
      const [x1, y1] = dr.plane(m);
      dr.draft = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
    };
    const off = () => (removeEventListener("pointermove", move), removeEventListener("pointerup", up), removeEventListener("pointercancel", cancel), (dr.stop = null));
    const cancel = (dr.stop = () => (off(), (dr.draft = null)));
    const up = async () => {
      off();
      const d = dr.draft, click = d.w * c.view.z < 8 && d.h * c.view.z < 8;
      [dr.draft, c.mode] = [null, "select"];
      if (hit && hit.path.length > 1) {
        const node = frameRefs[k]?.nodeAt(hit.path);
        return void (node && insertHtml(k, hit.path, node, click ? SHAPES.frame : frameShape(Math.max(1, Math.round(d.w)), Math.max(1, Math.round(d.h))), false, "Frame"));
      }
      if (inside) return;
      const names = new Set(c.design.frames.map((f) => f.name));
      let n = 1;
      while (names.has(`Frame ${n}`)) n++;
      const [w, h] = click ? [1440, 900] : [Math.max(1, Math.round(d.w)), Math.max(1, Math.round(d.h))];
      const r = await window.bridge.editDesign({ op: "add", file: c.design.file, name: `Frame ${n}`, x: Math.round(d.x), y: Math.round(d.y), w, h });
      if (r.error) return say(refusal(r.error));
      await selectNew(r.path);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", cancel);
  }
  // A frame of the design canvas named (its name over it, D9): one undo step.
  async function frameRename(path, name) {
    const r = await window.bridge.editDesign({ op: "rename", file: c.design.file, path: [...path], name });
    if (r.error) say(refusal(r.error));
  }

  // Right button on a frame of a design canvas (its name, or itself selected): Duplicate and Delete.
  function frameMenu(e) {
    const named = e.target.closest?.(".design__name"), j = named ? +named.dataset.index : framePicked();
    const f = j != null && c.design.frames.find((g) => g.path[1] === j);
    if (!f) return;
    if (named) selectPath(c.design.key, [1, j]);
    actionMenu(e.clientX, e.clientY, f.name ?? "Frame", [{ icon: "copy", name: "Duplicate", run: () => frameDuplicate(j) },
      { icon: "x", name: "Delete", run: async () => { const r = await window.bridge.editDesign({ op: "remove", file: c.design.file, path: [1, j] }); if (r.error) say(refusal(r.error)); else c.selection = null; } }]);
  }
  return { framePicked, frameDuplicate, frameWrap, selectNew, frameDrag, drawFrame, frameRename, frameMenu };
}
