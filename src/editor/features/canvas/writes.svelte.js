// The writes of a canvas to its pages' HTML (html-edit, through the main), each done at once in
// every frame of the page: a layer moved, inserted, deleted, shown, renamed or ordered; the dock's
// tools and Ctrl+V at the selection; the arrows (`nudge`) and a layer dragged (`lift`).
// `c`: the canvas as Canvas.svelte hands it (its frames, selection, frame components, notice).
import { refusal } from "../../ui/refusal.js";
import { isLocked, library, placing } from "../components/index.js";
import { GAP, orders, ordersAll, movedPath, movesOf, shiftPath, tops, ownAt, setOwn, valueAt, SHAPES, imageShape, urlFrom } from "../../../core/format/index.js";

export function writes(c) {
  const { frameRefs, say, selectPath, selectPaths, tree, pageOf, keepAlso } = c;

  // Frame, a shape or Image at the selection (D22), named by its type (`fill`, the Layers' +: a
  // Frame): inside it or right after it, as the Insert list did; off the source at that width only (D5), and the right button on its tool: every width.
  const offSource = () => c.selection && !c.frames.find((f) => f.key === c.selection.key)?.source;
  async function add(t, all = false) {
    if (!c.selection || !c.selected?.node) return say("Select where it goes on the canvas");
    if (t === "image") return images(await window.bridge.importImages(), false, all);
    const only = !all && offSource();
    if (!(await insertHtml(c.selection.key, c.selection.path, c.selected.node, SHAPES[t], all, SHAPES[t].match(/^<div data-name="(\w+)"/)[1])) && only) say(`At ${c.frames.find((f) => f.key === c.selection.key).width} only; right-click the tool for every width`);
  }
  // Ctrl+V with no layer copied (clip.js; D28): image files copied in a file manager, or a picture, put into img/ and added right
  // after the selection, its siblings (as Figma's); in a frame of a design canvas, inside it.
  async function paste(onCanvas) {
    const r = await window.bridge.pasteImages();
    if (!r.error && !r.length) return say("Nothing to paste: copy a layer or an image first");
    if (!r.error && c.design && !c.selection) return onCanvas(r.map(({ file, width: w, height: h }, i) => ({ html: imageShape(urlFrom(c.design.file, file), w, h), x: r.slice(0, i).reduce((x, p) => x + p.width + GAP, 0), y: 0, w, h, shown: h, name: "Image" })));
    if (!c.selection || !c.selected?.node) return say("Click a page first, then Ctrl+V");
    images(r, !(c.design && c.selection.path.length === 2));
  }
  // Images put into img/ (`r`, the main's [{file, width, height}]) each added as an Image (a Rectangle
  // with it as Fill) beside the selection, at its size up to the frame's width, in their order:
  // `after` each right after the selection, so the last goes in first.
  async function images(r, after, all = false) {
    if (r.error) return say(refusal(r.error));
    const [key, path, node] = [c.selection.key, c.selection.path, c.selected.node]; // each beside the selection, not inside the one before
    const f = c.frames.find((g) => g.key === key);
    for (const { file, width, height } of after ? r.toReversed() : r) {
      const k = Math.min(1, f.width / width);
      if (await insertHtml(key, path, node, imageShape(urlFrom(f.src, file), Math.round(width * k), Math.round(height * k)), all, "Image", after)) return;
    }
  }

  // Every write to a page goes through here: none for a folder out of the format.
  const edit = (call) => (c.editing ? window.bridge.editHtml(call) : Promise.resolve({ error: "view only: the folder is not in the format" }));
  // The <style> a write gave (`by` 1) or took (-1) from the element at `at` of `page`: at once in
  // every frame of the page, and the selection's paths below it follow (shiftPath).
  function shifted(page, at, by) {
    if (!by) return;
    for (const g of c.frames) if (g.src === page) frameRefs[g.key]?.shiftLive(at, by);
    if (c.selection && pageOf(c.selection.key) === page)
      c.selection = { ...c.selection, path: shiftPath(c.selection.path, at, by), others: c.selection.others?.map((p) => shiftPath(p, at, by)) };
  }
  // The <style>s a write of the style panel gave or took ({page, at, by}, `at` where each ends):
  // the outer ones first, so the inner ones' paths hold in the live pages.
  const shiftAll = (list) =>
    list.toSorted((a, b) => a.at.length - b.at.length).forEach(({ page, at, by }) => c.frames.forEach((g) => g.src === page && frameRefs[g.key]?.shiftLive(at, by)));
  // A layer dropped elsewhere ({path, tag, classes} nodes of the tree; `index` among the kids of
  // `to` as they are now): the page's HTML changes, every frame of the page does the same move
  // at once (no wait for the reload) and the moved element is selected at its new path; `shown`:
  // the key of a frame that shows the move already (a drop on the canvas). Returns the reason
  // when the file is left as it was.
  // With several (`from` a list: none inside another, in the file's order) they go side by side
  // there, in that order, as one write (`moveAll`).
  async function moveLayer(k, from, to, index, shown = null) {
    if (Array.isArray(from)) return moveAll(k, from, to, index);
    const page = c.frames.find((f) => f.key === k)?.src;
    const el = (n) => ({ tag: n.tag, classes: [...n.classes] });
    const r = await edit({ page, op: "move", from: [...from.path], to: [...to.path], index, fromEl: el(from), toEl: el(to) });
    if (r.error) return say(refusal(r.error));
    if (r.path.join() === from.path.join()) return;
    for (const f of c.frames) if (f.src === page && f.key !== shown) frameRefs[f.key]?.moveLive([...from.path], [...to.path], index);
    selectPath(k, r.path);
  }
  // The selected elements as the layers' nodes ({path, tag, classes}), without the ones inside
  // another of them (they go with it), in the file's order; the place among them of the one
  // clicked last, or of the one that holds it; `paths` with the one at `i` last (`selectPaths`).
  function group() {
    const all = c.selectedAll.map((s) => ({ path: [...s.path], ...elOf(s.node) }));
    return tops(all.map((n) => n.path)).map((p) => all.find((n) => n.path === p));
  }
  const lastOf = (nodes) => Math.max(0, nodes.findIndex((n) => n.path.every((v, i) => v === c.selection?.path[i])));
  const lastAt = (paths, i) => [...paths.toSpliced(i, 1), paths[i]];
  // Several layers moved in one write, one Ctrl+Z step (the main's "batch"): `steps` [{from, to,
  // index, fromEl, toEl}] one after the other, each path as the ones before leave the tree, done
  // at once in every frame of the page but `shown` (which shows them already; a refused write
  // reads it again from the disk); `paths`: where they end up, selected. Returns the reason when
  // the file is left as it was.
  // The main takes each edit of a batch with its paths as before the batch and follows the
  // earlier ones itself: each step's paths go back through the steps before it (`unmove`).
  async function writeMoves(k, steps, paths, shown = null) {
    const page = pageOf(k);
    const edits = steps.map((s, i) => {
      const back = (p) => steps.slice(0, i).reduceRight(unmove, p);
      const slot = back([...s.to, s.index]);
      return { op: "move", ...s, from: back(s.from), to: slot.slice(0, -1), index: slot.at(-1) };
    });
    const r = await edit({ page, op: "batch", edits });
    if (r.error) return frameRefs[shown]?.changed(page, true), say(refusal(r.error));
    for (const f of c.frames) if (f.src === page && f.key !== shown) for (const s of steps) frameRefs[f.key]?.moveLive([...s.from], [...s.to], s.index);
    selectPaths(k, paths);
  }
  // `p` before the move `m` ({from, to, index}, movedPath's): movedPath undone.
  function unmove(p, { from, to, index }) {
    const pre = (a, b) => a.length <= b.length && a.every((v, i) => b[i] === v);
    const [k, up] = [from.length - 1, from.slice(0, -1)];
    const dest = to.length > k && pre(up, to) && to[k] > from[k] ? to.with(k, to[k] - 1) : to;
    const at = to.length === k && pre(to, from) && index > from[k] ? index - 1 : index;
    if (pre([...dest, at], p)) return [...from, ...p.slice(dest.length + 1)];
    const q = p.length > dest.length && pre(dest, p) && p[dest.length] > at ? p.with(dest.length, p[dest.length] - 1) : p;
    return q.length > k && pre(up, q) && q[k] >= from[k] ? q.with(k, q[k] + 1) : q;
  }
  // `nodes` (as `group` gives them) to before child `index` of `to`, side by side in their order
  // (`movesOf`); `shown`: the key of the frame the drop was on, which does the moves before the write answers.
  async function moveAll(k, nodes, to, index, shown = null) {
    const { steps, paths } = movesOf(nodes.map((n) => n.path), [...to.path], index);
    if (shown) for (const s of steps) frameRefs[shown]?.moveLive([...s.from], [...s.to], s.index);
    return writeMoves(k, steps.map((s, i) => ({ ...s, fromEl: elOf(nodes[i]), toEl: elOf(to) })), lastAt(paths, lastOf(nodes)), shown);
  }
  // A basic (`html`) inserted beside the element at `path` (D6; `after`: right after it): written by
  // html-edit, done at once in every frame of the page, and the new element selected. Off the source only at this
  // width (D5; `all`: every width): hidden in the base, shown in this width's range with the
  // display it gets there (D14). `named` (a layer type): written as "<type> <n>" (F2).
  async function insertHtml(k, path, node, html, all = false, named = null, after = false) {
    const f = c.frames.find((g) => g.key === k);
    const only = !all && !f.source && { width: f.width, display: frameRefs[k]?.probe(path, html) || "block" };
    const r = await edit({ page: f.src, op: "insert", path: [...path], el: elOf(node), html, only, after, ...(named && { named }) });
    if (r.error) return say(refusal(r.error));
    // Inserted at this width only: hidden at once in the other frames.
    for (const g of c.frames) if (g.src === f.src) frameRefs[g.key]?.insertLive(r.path, html, only && g.width !== f.width);
    selectPath(k, r.path);
  }
  // Ctrl+D (as Figma's): each selected element copied right after it, the copies selected, one Ctrl+Z
  // step; off the source shown at that width only (D5, as the dock's tools).
  async function duplicate() {
    const [k, nodes] = [c.selection.key, group()], f = c.frames.find((g) => g.key === k);
    if (nodes.some((n) => n.path.length < 2)) return say("Select a layer to duplicate");
    const only = (n) => !f.source && { width: f.width, display: frameRefs[k]?.displayAt(n.path) || "block" };
    const r = await edit({ page: f.src, op: "batch", edits: nodes.map((n) => ({ op: "copy", path: n.path, el: elOf(n), only: only(n) })) });
    if (r.error) return say(refusal(r.error));
    for (const g of c.frames) if (g.src === f.src) for (const n of nodes.toReversed()) frameRefs[g.key]?.copyLive(n.path, !f.source && g.width !== f.width);
    selectPaths(k, lastAt(r.all.map((a) => a.path), lastOf(nodes)));
  }
  // Ctrl+Alt+G and Ctrl+Backspace (as Figma's) on the source: the selected siblings into a new Frame
  // at the first's place, selected; or each selected taken out, its children in its place, selected
  // (its own style and classes go, said). Off the source a width changes only its own values.
  async function wrapLayers(out) {
    const [k, nodes] = [c.selection.key, group()], f = c.frames.find((g) => g.key === k);
    if (!f.source) return say(`${out ? "Ctrl+Backspace" : "Ctrl+Alt+G"} on the ${f.spec.source} frame: the others change only their own values`);
    if (nodes.some((n) => n.path.length < 2)) return say("Select a layer");
    const r = await edit(out ? { page: f.src, op: "batch", edits: nodes.map((n) => ({ op: "unwrap", path: n.path, el: elOf(n) })) }
      : { page: f.src, op: "wrap", paths: nodes.map((n) => n.path), els: nodes.map(elOf), named: "Frame" });
    if (r.error) return say(refusal(r.error));
    for (const g of c.frames) if (g.src === f.src) out ? nodes.toReversed().forEach((n) => frameRefs[g.key]?.unwrapLive(n.path)) : frameRefs[g.key]?.wrapLive(nodes.map((n) => n.path));
    if (!out) return selectPath(k, r.path);
    selectPaths(k, r.all.flatMap((a) => a.paths));
    if (r.all.some((a) => a.lost)) say("Its own style went with it");
  }
  // {tag, classes} for html-edit's check; the width a write in `f` goes to, with its page's
  // breakpoints (D15; the main writes with the page's own).
  const elOf = (node) => ({ tag: node.tag, classes: [...node.classes] });
  const widthOf = (f) => ({ width: f.width, ...$state.snapshot(f.spec) }); // a plain object: it crosses the IPC
  const hide = (f, n) => ({ op: "style", path: [...n.path], el: elOf(n), prop: "display", value: "none", ...widthOf(f) });
  // Inside an instance on a page of the site (D6), not the one open in place: Delete hides it, at
  // the source too (an override, with ↺ and Reset).
  const inside = (k, path) => !library.groups.some((g) => g.file === pageOf(k)) && !(placing.at?.page === pageOf(k) && placing.at.path.every((v, i) => v === path[i]))
    && Array.from({ length: path.length - 1 }, (_, i) => path.slice(0, i + 1)).some((p) => isLocked(frameRefs[k]?.classesAt(p) ?? []));
  // Delete (D4): on the source the element leaves the file, in every frame of the page at once; at
  // another width it is hidden in that width's range only (D15). The selection goes.
  async function deleteLayer(k, path, node) {
    const f = c.frames.find((g) => g.key === k);
    const base = f.source && !inside(k, path);
    const r = await edit(base ? { page: f.src, op: "remove", path: [...path], el: elOf(node) } : { page: f.src, ...hide(f, { ...node, path }) });
    if (r.error) return say(refusal(r.error));
    c.selection = null;
    if (base) for (const g of c.frames) if (g.src === f.src) frameRefs[g.key]?.removeLive([...path]);
    if (!base) shifted(f.src, r.path ?? [...path], r.shift);
  }
  // Delete with several selected (`nodes`, as `group` gives them: what is inside another goes
  // with it): the same for each, one write and one Ctrl+Z step.
  async function deleteLayers(k, nodes) {
    const f = c.frames.find((g) => g.key === k);
    const base = f.source && !nodes.some((n) => inside(k, n.path));
    const edits = base ? nodes.toReversed().map((n) => ({ op: "remove", path: n.path, el: elOf(n) })) : nodes.map((n) => hide(f, n)); // removes: the last one first, the paths before it hold
    const r = await edit({ page: f.src, op: "batch", edits });
    if (r.error) return say(refusal(r.error));
    c.selection = null;
    if (base) for (const g of c.frames) if (g.src === f.src) edits.forEach((e) => frameRefs[g.key]?.removeLive(e.path));
    if (!base) r.all.forEach((a) => shifted(f.src, a.path, a.shift));
  }
  // "Show at this width" on a hidden layer: after it, it shows at this width with the display it
  // has on the source (D14). This width's own none taken out when that is what hides it here;
  // else that display written here: its own base one, else what it computes with no style of its
  // own (its tag and classes), else block.
  async function showLayer(k, path, node) {
    const f = c.frames.find((g) => g.key === k);
    const [own] = await window.bridge.own({ page: f.src, paths: [[...path]] });
    const decls = own.decls ?? [];
    const d = decls.find((x) => x.name === "display")?.value;
    const off = d && ownAt(d, f.width, widthOf(f)) && valueAt(d, f.width) === "none";
    const left = off && setOwn(decls, "display", "", widthOf(f)).find((x) => x.name === "display")?.value;
    const base = d && valueAt(d, f.spec.source);
    const bare = frameRefs[k]?.probe(path, `<${node.tag}${node.classes.length ? ` class="${node.classes.join(" ")}"` : ""}></${node.tag}>`);
    const value = off && (!left || valueAt(left, f.width) !== "none") ? "" : base && base !== "none" ? base : bare && bare !== "none" ? bare : "block";
    const r = await edit({ page: f.src, op: "style", path: [...path], el: elOf(node), prop: "display", value, ...widthOf(f) });
    if (r.error) return say(refusal(r.error));
    shifted(f.src, r.path ?? [...path], r.shift);
  }
  // A layer renamed in the Layers (F2): its data-name; the reload shows it.
  async function renameLayer(k, node, name) {
    const r = await edit({ page: pageOf(k), op: "name", path: [...node.path], el: elOf(node), name });
    if (r.error) say(refusal(r.error));
  }
  // The Text tool (P1a 9): the element's text written (op `text`); the live page shows it already, and
  // a refused write reads the page again.
  async function textLayer(k, path, node, value) {
    const r = await edit({ page: pageOf(k), op: "text", path: [...path], el: elOf(node), value });
    if (r.error) frameRefs[k]?.changed(pageOf(k), true), say(refusal(r.error));
  }
  // The eye of a layer's row: hidden at this width (as Delete off the source), or shown again.
  async function eyeLayer(k, node) {
    if (node.hidden) return showLayer(k, node.path, node);
    const f = c.frames.find((g) => g.key === k);
    const r = await edit({ page: f.src, ...hide(f, node) });
    if (r.error) return say(refusal(r.error));
    shifted(f.src, r.path ?? [...node.path], r.shift);
  }
  // A drag among the kids of a flex or grid `parent` off the source (D6): `kids` as they must show,
  // `moved` the dragged one's index; `order` at this width for those whose value changes
  // (`orders`), one write; the HTML as it was. Returns the reason when the file is left as it was
  // ("" when nothing changes). With several dragged together, `moved` is the list of their indexes (`ordersAll`).
  async function orderLayers(k, parent, kids, moved) {
    const f = c.frames.find((g) => g.key === k);
    const list = kids.map((n) => ({ order: n.order, i: n.path.at(-1) }));
    const values = Array.isArray(moved) ? ordersAll(list, moved) : orders(list, moved);
    const edits = kids.flatMap((n, i) => (values[i] === n.order ? [] : [{ op: "style", path: [...n.path], el: elOf(n), prop: "order", value: `${values[i]}`, ...widthOf(f) }]));
    if (!edits.length) return "";
    const r = await edit({ page: f.src, op: "batch", edits });
    if (r.error) return say(refusal(r.error));
    r.all.forEach((a) => shifted(f.src, a.path, a.shift));
    if (Array.isArray(moved)) selectPaths(k, lastAt(moved.map((m) => kids[m].path), lastOf(moved.map((m) => kids[m]))));
    else selectPath(k, kids[moved].path);
  }
  // Several siblings (`nodes`) of the flex or grid `parent` off the source, as one block before
  // `kids[at]` of the others as they show (`kids`: the parent's, without them).
  const orderAll = (k, parent, kids, nodes, at) => orderLayers(k, parent, kids.toSpliced(at, 0, ...nodes), nodes.map((_, j) => at + j));
  const among = (nodes, n) => nodes.some((g) => g.path.join() === n.path.join());

  // An arrow on the selection, the focus on the canvas or on a page (D8). An absolute or fixed
  // element goes 1 px that way (Shift 10) by the sides it declares (Style.move), each press a
  // write and a series one Ctrl+Z step (the history's 1 s). One in the flow changes places with
  // the previous (← ↑) or the next (→ ↓) as they show: `moveLayer` on the source, `orderLayers`
  // on a variation (Frame.beside); nothing at the ends, nor while the last one is on its way.
  // With several selected (`nudgeAll`) each one in the flow changes places with its neighbour, the
  // last one first (→ ↓; ← ↑ the first), so the ones side by side go as one block, and one with
  // another selected in its way stays: one write, one Ctrl+Z step. On a variation, siblings of one
  // flex or grid parent go as one block past the next one shown (`orderAll`); others do nothing.
  let stepping = false;
  async function nudgeAll(k, variation, dir) {
    const nodes = group();
    stepping = true;
    try {
      if (variation) {
        const t = tree(k);
        const parent = nodes[0].path.slice(t.path.length, -1).reduce((n, i) => n?.kids.find((kid) => kid.path.at(-1) === i), t);
        const mine = parent?.flow ? parent.kids.filter((n) => among(nodes, n)) : [];
        const op = mine.length === nodes.length && frameRefs[k]?.beside([...mine.at(dir > 0 ? -1 : 0).path], true, dir);
        if (!op) return;
        const kids = parent.kids.filter((n) => !among(nodes, n));
        return await orderAll(k, parent, kids, mine, kids.findIndex((n) => among([op.kids[op.moved - dir]], n)) + (dir > 0 ? 1 : 0));
      }
      let cur = nodes.map((n) => n.path);
      const steps = [];
      for (const j of dir > 0 ? [...cur.keys()].reverse() : cur.keys()) {
        const op = frameRefs[k]?.beside([...cur[j]], false, dir);
        if (!op || op === "free" || cur.some((p) => p.join() === [...op.to.path, op.index - (dir > 0 ? 1 : 0)].join())) continue;
        const s = { from: cur[j], to: [...op.to.path], index: op.index, fromEl: elOf(op.from), toEl: elOf(op.to) };
        frameRefs[k].moveLive([...s.from], [...s.to], s.index);
        cur = cur.map((p) => movedPath(p, s.from, s.to, s.index));
        steps.push(s);
      }
      if (steps.length) await writeMoves(k, steps, lastAt(cur, lastOf(nodes)), k);
    } finally {
      stepping = false;
    }
  }
  async function nudge(e) {
    const [{ key: k, path }, [dx, dy]] = [c.selection, { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code]];
    const variation = !c.frames.find((f) => f.key === k)?.source;
    if (c.selectedAll.length > 1) return void (stepping || nudgeAll(k, variation, dx + dy));
    const op = frameRefs[k]?.beside([...path], variation, dx + dy);
    if (op === "free") {
      const [g, px] = [c.grip?.("move"), e.shiftKey ? 10 : 1];
      const values = g?.at([dx * px, dy * px], false, ["px", "px"]);
      if (values) g.live(values), g.done(values);
    } else if (op && !stepping) {
      stepping = true;
      await (variation ? orderLayers(k, op.parent, op.kids, op.moved) : moveLayer(k, op.from, op.to, op.index)).finally(() => (stepping = false));
    }
  }

  // Past 3 px of the press (D10) the selection follows the pointer in its frame (Frame.lift; not
  // <body>); the drop moves it (`moveLayer`) or, on a variation, orders it among its siblings
  // (`orderLayers`); Esc puts it back. Where nothing goes the cursor says no and the drop writes nothing.
  // An absolute or fixed one follows the pointer by its sides instead, written by the frame on the drop (D13).
  // With several selected (`many`: {one: the selection a click there makes, under: the path under
  // the pointer}) the pressed one follows the pointer and the drop takes them all there, side by
  // side in the file's order (`moveAll`), or, on a variation, as one block among their siblings
  // (`orderAll`; of different parents: refused); nothing goes into one of them.
  // With Alt (at the press or on the way) one element on the source leaves a copy where it was: the
  // copy written right after it and it moved, one Ctrl+Z step; it stays selected where dropped.
  let refused = $state(false);
  function lift(e, many = null) {
    const [k, x0, y0, nodes] = [c.selection.key, e.clientX, e.clientY, many && group()];
    const path = nodes ? nodes.find((n) => n.path.every((v, i) => v === many.under[i])).path : c.selection.path;
    const variation = !c.frames.find((f) => f.key === k)?.source;
    const apart = nodes && variation && new Set(nodes.map((n) => n.path.slice(0, -1).join())).size > 1;
    let [held, alt] = [null, e.altKey];
    const move = (e) => {
      alt ||= e.altKey;
      if (!held && Math.hypot(e.clientX - x0, e.clientY - y0) < 3) return;
      held ??= frameRefs[k]?.lift([...path], variation, x0, y0, nodes?.map((n) => n.path)) ?? (stop(), null);
      if (held) refused = !held.to(e.clientX, e.clientY, e) || apart;
    };
    const stop = () => ((refused = false), [["pointermove", move], ["pointerup", up], ["keydown", esc, true]].forEach(([n, f, cap]) => removeEventListener(n, f, cap)));
    const up = async () => {
      stop();
      if (nodes && !held) return void (c.selection = many.one);
      if (apart) return void held.back();
      const dup = alt && !nodes && !variation;
      if (dup && held?.free) {
        const r = await edit({ page: pageOf(k), op: "copy", path: [...path] }); // before the drop writes its sides: the copy keeps the old ones
        if (r.error) return held.back(), say(refusal(r.error));
      }
      const op = held?.drop(dup); // the page stays as dropped; a refused write puts it back
      if (!op) return;
      if (dup) {
        const [from, to] = [[...op.from.path], [...op.to.path]];
        const r = await edit({ page: pageOf(k), op: "batch", edits: [{ op: "copy", path: from, el: elOf(op.from) }, { op: "move", from, to, index: op.index, fromEl: elOf(op.from), toEl: elOf(op.to) }] });
        if (r.error) return frameRefs[k]?.changed(pageOf(k), true), say(refusal(r.error)); // the frame reads the file again
        return selectPath(k, r.all[1].path);
      }
      if (nodes && variation) return void ((await orderAll(k, op.parent, op.kids.filter((n) => !among(nodes, n)), op.parent.kids.filter((n) => among(nodes, n)), op.kids.slice(0, op.moved).filter((n) => !among(nodes, n)).length)) !== undefined && held.back());
      if (nodes) return held.back(), void moveAll(k, nodes, op.to, op.index, k); // the pressed one back, then all of them, no frame painted between
      const hit = !variation && frameRefs[k]?.at(op.path);
      if (hit) c.selection = { key: k, ...hit, ...keepAlso(k) };
      if ((await (variation ? orderLayers(k, op.parent, op.kids, op.moved) : moveLayer(k, op.from, op.to, op.index, k))) === undefined) return;
      held.back();
      if (!variation) selectPath(k, path);
    };
    const esc = (e) => e.key === "Escape" && (stop(), held && (e.stopPropagation(), held.back()));
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("keydown", esc, true); // before the canvas's Esc, which selects the parent
  }
  return { get refused() { return refused; }, add, paste, duplicate, wrapLayers, offSource, moveLayer, insertHtml, deleteLayer, deleteLayers, showLayer, renameLayer, textLayer, eyeLayer, orderLayers, shiftAll, group, lastAt, nudge, lift };
}
