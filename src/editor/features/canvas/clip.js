// Ctrl+C and Ctrl+V of layers, frames and pages, within a canvas and from one to another (as Figma's).
// `c`: the canvas as Canvas.svelte hands it; `w`: its writes; `d`: its design canvas's.
import { refusal } from "../../ui/refusal.js";
import { isLocked } from "../components/index.js";
import { autoBase, byPath, inFrame } from "../../../core/format/index.js";

const SHAPE = new Set(["Rectangle", "Ellipse", "Image"]); // a <div> that is a drawing: nothing goes into it
const same = (a, b) => a.join() === b.join();
const folder = (page) => (page.startsWith(".ydem/") ? "" : page.split("/").slice(0, -1).join("/"));

export function clips(c, w, d) {
  const { frameRefs, say, selectPath, selectPaths, tree, pageOf } = c;
  // {page, file: its canvas, spec, body, items: [{raw, flat, loose, frame, x, y, w, h, shown, name}],
  // at: [{page, path}]: what was copied and what the last Ctrl+V put in, never pasted into}.
  let held = null;

  const nodeAt = (k, path) => path.slice(1).reduce((n, i) => n?.kids.find((x) => x.path.at(-1) === i), tree(k));

  // The selected layers (what is inside another goes with it), a frame of a design canvas, or a page
  // (its <body>), as the frame they are selected in shows them.
  async function copy() {
    const [k, nodes, design] = [c.selection.key, w.group(), !!c.design], f = c.frames.find((g) => g.key === k), page = pageOf(k);
    const items = nodes.map((n) => {
      const [body, r, own] = [n.path.length === 1, frameRefs[k].rectOf(n.path), design && c.design.frames.find((g) => same(g.path, n.path))];
      const node = nodeAt(k, n.path), h = Math.max(1, Math.round(r.height));
      return { path: [...n.path], el: { tag: n.tag, classes: n.classes }, frame: body || !!own, x: f.x + r.left, y: f.y + r.top, shown: h, // a page or a Fit content frame keeps no height
        w: body ? f.width : own ? own.w : Math.max(1, Math.round(r.width)), h: body ? null : own ? own.h : h,
        name: body ? `${page.split("/").pop().slice(0, -5)} ${f.width}` : node?.name || node?.type };
    });
    const r = await window.bridge.copyLayers({ page, width: f.width, items: items.map(({ path, el, frame, name }) => ({ path, el, ...(frame && { name }) })) });
    if (r.error) return say(refusal(r.error));
    held = { page, file: c.canvasFile, spec: JSON.stringify(f.spec), design, body: items.some((i) => i.path.length === 1), at: items.map((i) => ({ page, path: i.path })), items: items.map((i, n) => ({ ...i, ...r[n] })) };
    say(items.length > 1 ? `${items.length} layers copied` : `${items[0].name} copied`);
  }

  // The middle of what shows between the panels, in plane px.
  function middle() {
    const { width, height } = c.el.getBoundingClientRect(), [l, r] = c.cover.map((x) => x * 16), { x, y, z } = c.view;
    return [((l + width - r) / 2 - x) / z, (height / 2 - y) / z];
  }
  async function onCanvas(items) {
    const r = await window.bridge.editDesign({ op: "paste", file: c.design.file, items, at: middle() });
    if (r.error) return say(refusal(r.error));
    await d.selectNew(r.path);
    if (r.paths.length > 1) selectPaths(c.design.key, r.paths);
    return r.paths;
  }

  // Nothing selected: in the middle of the screen, as frames of the design canvas (a page on a
  // canvas of breakpoints: a copy of it, a new file). A page, a frame or a layer that holds others
  // selected: inside it, last. Any other layer, an instance, or what was just copied or pasted: right after it.
  async function paste() {
    if (!held || !(await window.bridge.copied())) return w.paste(onCanvas);
    const sel = c.selection && c.selected?.node ? { key: c.selection.key, path: [...c.selection.path], page: pageOf(c.selection.key) } : null;
    const own = sel && held.at.some((a) => a.page === sel.page && same(a.path, sel.path));
    if (held.page !== (sel?.page ?? c.design?.file) && !(held.body && !c.design) && folder(held.page) !== folder(sel?.page ?? "") && held.items.some((i) => /\b(src|href)=|url\(/.test(i.raw))) return say("Its links and images point from another folder: it cannot be pasted here");
    if (c.design && !sel) {
      const paths = await onCanvas(held.items.map(({ flat, loose, frame, x, y, w, h, shown, name }) => ({ html: held.design ? (frame ? flat : loose) : inFrame(frame ? flat : loose), frame, x, y, w, h, shown, name })));
      if (Array.isArray(paths)) held.at = [...held.at, ...paths.map((path) => ({ page: c.design.file, path }))];
      return;
    }
    if (c.design && own && sel.path.length === 2) {
      await d.frameDuplicate(sel.path[1]);
      if (c.selection) held.at = [...held.at, { page: sel.page, path: [...c.selection.path] }];
      return;
    }
    if (held.body && !c.design && (!sel || own)) {
      const [x, y] = middle();
      const r = await window.bridge.editCanvases({ op: "duplicate", file: c.canvasFile, src: held.page, ...(!own && { from: held.file, x: x - held.items[0].w / 2, y: y - Math.min(held.items[0].shown, 900) / 2 }) });
      return say(r.error ? refusal(r.error) : `${r.file} made`);
    }
    if (!sel) return say("Click a page first, then Ctrl+V");
    const node = nodeAt(sel.key, sel.path), f = c.frames.find((g) => g.key === sel.key);
    const whole = sel.path.length === 1 || (c.design && sel.path.length === 2);
    const into = whole || (!own && ["Frame", "Stack", "Grid"].includes(node?.type) && !SHAPE.has(autoBase(node.name)) && !isLocked(node.classes));
    const htmls = held.items.map((i) => (c.design && !held.design ? inFrame(i.flat) : i.frame && held.design ? i.loose : JSON.stringify(f.spec) === held.spec ? i.raw : i.flat));
    const el = { tag: node.tag, classes: [...node.classes] };
    const edits = htmls.map((html) => ({ op: "insert", path: sel.path, el, html, after: !into, only: !f.source && { width: f.width, display: frameRefs[sel.key]?.probe(sel.path, html) || "block" } }));
    if (!into) edits.reverse(), htmls.reverse(); // each right after the selection: the last goes in first
    const r = await (c.editing ? window.bridge.editHtml({ page: sel.page, op: "batch", edits }) : { error: "view only" });
    if (r.error) return say(refusal(r.error));
    const put = r.all.map((a, i) => ({ path: a.path, html: htmls[i] })).sort((a, b) => byPath(a.path, b.path));
    for (const g of c.frames) if (g.src === sel.page) for (const p of put) frameRefs[g.key]?.insertLive(p.path, p.html, !f.source && g.width !== f.width);
    held.at = [...held.at, ...put.map(({ path }) => ({ page: sel.page, path }))];
    await (put.length > 1 ? selectPaths(sel.key, put.map((p) => p.path)) : selectPath(sel.key, put[0].path));
  }
  return { copy, paste };
}
