<script>
  import Frame from "./Frame.svelte";
  import Design from "./Design.svelte";
  import ContextMenu from "./ContextMenu.svelte";
  import Dock, { ADDS } from "./Dock.svelte";
  import { viewport } from "./viewport.svelte.js";
  import { platesOf, CAP, TOP, SIDE, BOTTOM } from "./plates.svelte.js";
  import { writes } from "./writes.svelte.js";
  import { drawing } from "./draw.svelte.js";
  import { typing } from "./text.js";
  import { designCanvas } from "./design.svelte.js";
  import { clips } from "./clip.js";
  import { heldStates, placing } from "../components/index.js";
  import Icon from "../../ui/Icon.svelte";
  import { refusal } from "../../ui/refusal.js";
  import { VIEWPORT, WORLD_PAD, spans, byPath, worldOf } from "../../../core/format/index.js";

  // `selected`: the selection as the style panel reads it (Frame.selectionInfo), or null; with
  // several selected, the one clicked last, and `selectedAll` every one of them, in the file's order.
  // `selectedWidths`: the same selection in the other frames of its plate picked with Shift + click on
  // their bars (C4), each one's infos: the panel writes at their widths too.
  // `editing`: false for a folder out of the format (view only): no tool but Select, no Delete,
  // drag nor right-button menu, nothing written but Ctrl+Z of earlier writes, and no dock (the shell puts its bar there).
  // `canvasFile`: the file of the canvas on screen (D13; the main's choice until `open(file)`); `list`:
  // every canvas {name, file, pages} and the pages on none (`outside`), read again as .html files change.
  let { canvasFile = $bindable(), list = $bindable({ canvases: [], outside: [] }), frames = $bindable([]), view = $bindable({ x: 0, y: 0, z: 1 }), selected = $bindable(null), selectedAll = $bindable([]), selectedWidths = $bindable([]), selectedPage = $bindable(null), modes = {}, grip, editing = false, cover = [0, 0] } = $props(); // modes: Frame's; grip: StylePanel's; cover: rem of each side under a panel
  let el;
  let heights = $state({});
  let refs = $state([]); // reference images: [{src, x, y, key}]
  // A design canvas on screen (CL, D7): {file, frames (framesOf's), key} and one frame, its world:
  // an iframe of the canvas as large as its frames + WORLD_PAD (worldOf), its <body> moved so that the file's
  // coordinates are the plane's (Frame `world`); null on a canvas of breakpoints.
  let design = $state(null);
  const sizes = $state({}); // ref key → [width, height] once loaded
  let refVersion = $state(0);
  const frameRefs = $state({});
  let space = $state(false);
  let drag = $state(null);
  let fitted = $state(false);
  let dockBar = $state(); // the tool dock (Dock)
  let menuOpen = $state(false); // the dock's tools menu on screen: its Esc, Delete and arrows are its own
  let mode = $state("select"); // "select": a click selects; "hand": a drag pans; "use": the pages get the pointer; "page": a drag draws a page (D26); "frame": a drag draws a frame (a design canvas's, D9 of the CL); "text": a click or a drag opens a text box (P1a 9)
  const panning = $derived(space || mode === "hand"); // space held = the hand for as long as it is held
  // {key, path} of the selected element, only in memory; `others`: the paths of the other ones
  // selected in that frame (Shift + click, Ctrl or Shift in the Layers), this one clicked last;
  // `also`: the keys of the other frames of its plate and page holding the same paths (C4).
  let selection = $state(null);
  const NONE = [];
  $effect(() => {
    const f = selection && frameRefs[selection.key];
    const last = f?.selectionInfo() || null;
    selected = last;
    selectedAll = last ? [...f.selectionInfos(), last].sort((a, b) => byPath(a.path, b.path)) : [];
    selectedWidths = last ? (selection.also ?? NONE).flatMap((k) => (frameRefs[k] ? [frameRefs[k].selectionInfo(), ...frameRefs[k].selectionInfos()].filter(Boolean) : [])) : [];
    selectedPage = last && selection.page ? selection.key : null;
  });

  let side = $state(true); // Side by side; false = Single
  let folded = $state({}); // section → collapsed to its source (Side by side)
  let picked = $state({}); // section → width shown in Single
  let last = $state(null); // key of the frame selected last: its bar and plate stay active
  const shown = $derived(plates.shown);
  const active = $derived(frames.some((f) => f.key === last) ? last : frames[0]?.key);
  const activeSection = $derived(frames.find((f) => f.key === active)?.section);
  $effect(() => {
    const f = selection && frames.find((g) => g.key === selection.key);
    if (f) [last, picked[f.section]] = [f.key, f.width];
  });
  // A frame no longer shown (its plate collapsed) drops the selection in it.
  $effect(() => void (selection && !shown.some((f) => f.key === selection.key) && (selection = null)));
  $effect(() => void (selection?.also?.some((k) => !isShown(k)) && (selection = { ...selection, also: selection.also.filter(isShown) })));
  export const isShown = (k) => shown.some((f) => f.key === k);
  // Shows the frame `k` if hidden (its plate opened in Side by side, picked in Single) and waits for its page.
  async function reveal(k) {
    const f = frames.find((g) => g.key === k);
    if (!f || isShown(k)) return;
    if (side) folded[f.section] = false;
    else picked[f.section] = f.width;
    for (let t = 0; t < 200 && !frameRefs[k]?.layers(); t++) await new Promise((r) => setTimeout(r, 25));
  }

  // Each frame's id for the {#each}: its key's, and kept when only its width changes (a border
  // dragged: `renames` old key → new, read by the refresh that first has the new one), so the
  // frame stays and its page reloads behind it instead of a blank one loading.
  const ids = new Map();
  let lastId = 0, renames = null;
  let readFile = $state(null); // the canvas the frames are of: no first fit of another's while one is read
  async function refresh() {
    const canvas = await window.bridge.getCanvas(canvasFile);
    canvasFile = readFile = canvas.file;
    for (const w of canvas.warnings) console.warn(`${canvas.file} ${w}`);
    if (canvas.design) return world(canvas);
    design = null;
    if (mode === "frame") mode = "select";
    // Keys without the place: a plate moved keeps its pages loaded and the selection in them. Each
    // frame carries its page's breakpoints (`spec` {widths, source, sense}, the main's; a page on no
    // canvas file, its section's) and `source` is the page's source, not its section's.
    const own = (f) => canvas.frames.filter((g) => g.section === f.section);
    frames = canvas.frames.map((f) => {
      const spec = canvas.specs?.[f.src] ?? { widths: own(f).map((g) => g.width).sort((a, b) => a - b), source: own(f).find((g) => g.source).width, sense: f.range ?? null };
      return { ...f, spec, source: f.width === spec.source, key: `${f.src}|${f.width}|${f.section}` };
    });
    const moved = renames && Object.entries(renames).filter(([, b]) => frames.some((f) => f.key === b));
    if (moved?.length) {
      for (const [a, b] of moved) ids.set(b, ids.get(a)), ids.delete(a);
      const to = Object.fromEntries(moved);
      if (selection && (to[selection.key] || selection.also?.some((x) => to[x]))) selection = { ...selection, key: to[selection.key] ?? selection.key, ...(selection.also && { also: selection.also.map((x) => to[x] ?? x) }) };
      last = to[last] ?? last;
      renames = null;
    }
    for (const f of frames) ids.has(f.key) || ids.set(f.key, ++lastId);
    frames = frames.map((f) => ({ ...f, id: ids.get(f.key) }));
    refs = canvas.refs.map((r) => ({ ...r, key: `${r.src}|${r.line}` }));
    heldStates.list = canvas.frames.filter((f) => f.source).flatMap((f) => (f.states ?? []).map((h) => ({ src: f.src, ...h })));
    plates.settle();
  }
  // The world of design canvas `canvas` (empty: a 1440 × 900 one at 0, 0): one frame of its file at
  // the world's width, its own source (no breakpoint: the panel writes the base, D9 of the CL).
  function world(canvas) {
    const fs = canvas.frames, key = `${canvas.file}|world`;
    const { x, y, w, h, dx, dy } = worldOf(fs);
    design = { file: canvas.file, frames: fs, key };
    ids.has(key) || ids.set(key, ++lastId);
    frames = [{ src: canvas.file, width: w, x, y, ox: x, oy: y, section: 0, line: 0, fixed: h, source: true,
      spec: { widths: [w], source: w, sense: null }, key, id: ids.get(key), world: { dx, dy, pad: WORLD_PAD } }];
    refs = [];
    heldStates.list = [];
    plates.settle(true);
  }
  // State in the panel (D23): the instance at `path` of page `src` held in `state` on this canvas
  // only ("" lets it go), in the canvas file; one undo step.
  export async function holdState(src, path, state) {
    const f = frames.find((g) => g.src === src);
    const r = f && (await window.bridge.editCanvas({ file: canvasFile, op: "held", line: f.line, src, path: [...path], state }));
    if (r?.error) say(refusal(r.error));
  }
  const urlOf = (path) => new URL(`/project/${path}`, location.href).pathname;
  const readList = () => window.bridge.getCanvases().then((l) => (list = l));
  refresh();
  readList();
  // Another canvas on screen: its frames fitted as at the start (or framing `then`, {src, width},
  // the MCP's `show`); the plates' Single and collapsed state start over.
  let then = null;
  export async function open(file, target = null) {
    if (file === canvasFile) return target && show(target.src, target.width, target.frame);
    [canvasFile, fitted, then, folded, picked] = [file, false, target, {}, {}];
    await refresh();
  }

  // Canvas `file` on screen and, in the frame of page `src`, the element at `path` selected (Go to component).
  export async function goTo(file, src, path) {
    await open(file);
    const f = frames.find((g) => g.src === src);
    if (!f) return;
    for (let t = 0; t < 200 && !frameRefs[f.key]?.at(path); t++) await new Promise((r) => setTimeout(r, 25)); // its page loading (a variation just made: reloading)
    await show(src, f.width);
    await selectPath(f.key, path);
  }

  // Frames a page: all its widths, or one (the MCP, the pages list).
  // Live value while scrubbing a field of the style panel: an element's own style, in its page's frames.
  export const previewOwn = (...a) => Object.values(frameRefs).forEach((f) => f?.previewOwn(...a));

  export async function show(src, width, frame) {
    if (design && src === design.file) return fit(framesBox(frame == null ? null : (design.frames.find((f) => f.name === frame)?.path[1] ?? null)));
    const hit = frames.find((f) => f.src === src && f.width === width);
    if (hit) await reveal(hit.key);
    fit(shown.filter((f) => f.src === src && (!width || f.width === width)));
  }

  // A layer framed (a double click on its row, past its name): the canvas centred on it and zoomed
  // to fill what shows, past 100% up to the zoom's top (4×), as Figma's.
  export async function focus(k, path) {
    await reveal(k);
    const [f, r] = [shown.find((g) => g.key === k), frameRefs[k]?.rectOf(path)];
    if (f && (r?.width || r?.height)) vp.fit([[f.x + r.left, f.y + r.top, f.x + r.right, f.y + r.bottom]], 4);
  }

  // The layers panel: the live tree of a frame, a layer selected by its path, the one under the pointer.
  let hovered = $state(null); // {key, path}
  export const tree = (k) => frameRefs[k]?.layers();
  // A frame not shown is shown first; no path = its <body>.
  export async function selectPath(k, path) {
    await reveal(k);
    const hit = frameRefs[k]?.at(path ?? frameRefs[k]?.layers()?.path);
    if (hit) selection = { key: k, ...hit, ...keepAlso(k) };
  }
  // The page selected (D6, Page in the panel): a click on its plate's name or its row in the Layers
  // selects its <body> in the frame selected last there (its Height is that width's, H3), else its
  // source frame (the shown one, else the first shown), the plate in blue.
  export async function selectPage(section) {
    const own = shown.filter((g) => g.section === section);
    const f = own.find((g) => g.key === last) ?? own.find((g) => g.source) ?? own[0];
    if (!f) return;
    await reveal(f.key);
    const hit = frameRefs[f.key]?.pick();
    if (hit) selection = { key: f.key, path: hit.path.slice(0, hit.levels[0]), levels: hit.levels, page: true };
  }
  // Several layers of one frame (the Layers' Ctrl and Shift), the last of `paths` as the one clicked last; none selects nothing.
  export async function selectPaths(k, paths) {
    await reveal(k);
    paths = paths.filter((p, i) => paths.findLastIndex((q) => q.join() === p.join()) === i); // a path twice (the same element in another frame) once, at its last place
    const hit = paths.length && frameRefs[k]?.at(paths.at(-1));
    selection = hit ? { key: k, ...hit, others: paths.slice(0, -1), ...keepAlso(k) } : null;
  }
  export const hover = (k, path) => (hovered = path && { key: k, path });
  export const heightOf = (k) => heights[k]; // a frame's height on the canvas, px
  // A place of the Organize list: the element at `path` in page `src`'s source frame, selected
  // (shown first) or under the pointer; no `src` = none.
  const placeOf = (src) => frames.find((f) => f.src === src && f.source) ?? frames.find((f) => f.src === src);
  export async function selectAt(src, path) {
    const f = placeOf(src);
    if (f) await show(src, f.width), await selectPath(f.key, path);
  }
  export const hoverAt = (src, path) => ((f) => hover(f?.key, f ? path : null))(src && placeOf(src));
  const pageOf = (k) => frames.find((f) => f.key === k)?.src;
  // Select matching layers: every element of the page of frame `k` with the tag and the name of
  // the one at `path` (Frame.matching), that one as the one clicked last.
  export function selectMatching(k, path) {
    const all = frameRefs[k]?.matching(path) ?? [];
    const i = all.findIndex((p) => p.join() === path.join());
    return selectPaths(k, i < 0 ? all : lastAt(all, i));
  }
  // Select all uses of class `cls` (a Style): every element with it in one frame, the selection's
  // when it has some, else the first source frame that does → how many.
  export function selectClass(cls) {
    for (const k of [selection?.key, ...frames.filter((f) => f.source).map((f) => f.key)].filter(Boolean)) {
      const all = frameRefs[k]?.withClass(cls) ?? [];
      if (all.length) return selectPaths(k, all), all.length;
    }
    return 0;
  }
  window.bridge.onShow(({ src, width, file, frame }) => (file && file !== canvasFile ? open(file, { src, width, frame }) : show(src, width, frame)));

  let ctxMenu = $state(); // the right-button menu (ContextMenu)
  let ctxOpen = $state(false);
  function context(e) {
    e.preventDefault();
    const frame = e.target.closest?.(".frame");
    const plate = !frame && e.target.closest?.(".plate__head") && e.target.closest(".plate");
    const f = frame && frames.find((g) => g.key === frame.dataset.key);
    if (design && editing && mode !== "use") return frameMenu(e); // a design canvas has no breakpoint
    if (!editing || mode === "use" || design || !(f || plate)) return;
    ctxMenu.open({ section: f ? f.section : +plate.dataset.section, key: f?.key ?? null, x: e.clientX, y: e.clientY });
  }
  // The same menu with a list of actions ({icon, name, run} or {icon, name, items: [actions]}, a
  // submenu; `divide` draws a line above it) under a note: a layer's, an Insert row's, a canvas's.
  export const actionMenu = (x, y, note, actions) => ctxMenu.open({ section: null, key: null, x, y, note, actions });
  export const addMenu = (k, button) => {
    const r = button.getBoundingClientRect();
    ctxMenu.open({ section: frames.find((f) => f.key === k).section, key: k, x: r.left, y: r.bottom + 4, sub: true, only: true });
  };

  // An MCP call on a page waves its frames at that width (all its frames when the width is
  // not on the canvas) until the call answers.
  const calls = new Map(); // call id → resolve
  window.bridge.onBusy(({ id, src, width }) => {
    const own = frames.filter((f) => f.src === src);
    const hit = own.some((f) => f.width === width) ? own.filter((f) => f.width === width) : own;
    const done = new Promise((r) => calls.set(id, r));
    for (const f of hit) frameRefs[f.key]?.wave(done);
    return hit.map((f) => `${f.src} ${f.width}`);
  }, (id) => (calls.get(id)?.(), calls.delete(id)));

  window.bridge.onFileChanged((path, own) => {
    // Any .html may change the list, and any canvas a page's breakpoints: the frames come again.
    if (path.endsWith(".html")) {
      readList();
      refresh();
    }
    if (refs.some((r) => urlOf(r.src) === urlOf(path))) refVersion++;
    for (const frame of Object.values(frameRefs)) frame?.changed(path, own);
  });

  // Fits the given frames (the shown ones and the references by default, where they are
  // drawn) in the canvas with their plates' chrome around (screen size), never above 100%.
  function fit(list = design ? framesBox() : [...shown, ...plates.placed]) {
    const box = list.map((f) => {
      const [w, h] = f.box ?? (f.width ? [f.width, heights[f.key] ?? VIEWPORT] : (sizes[f.key] ?? [0, 0]));
      return [f.x, f.y, f.x + w, f.y + h];
    });
    vp.fit(box);
  }

  const vp = viewport(() => view, (v) => (view = v), () => el, () => [...cover.map((c) => 64 + (SIDE + c) * 16), 48 + TOP * 16, 64 + BOTTOM * 16]); // pan, zoom, fit

  // A design canvas's frames as drawn on the plane ([{x, y, box: [w, h]}]; Fit content: its height
  // now), or only the one at <body> index `i`; none drawn yet: the world.
  function framesBox(i = null) {
    const w = shown[0], r = (w && frameRefs[w.key]?.rects()) ?? [];
    const all = r.map((b, j) => ({ j, x: w.x + b.left, y: w.y + b.top, box: [b.width, b.height] })).filter((b) => (i === null ? design.frames.some((f) => f.path[1] === b.j) : b.j === i));
    return all.length ? all : shown;
  }
  // First fit once every shown frame has its height and every reference its size.
  $effect(() => {
    if (!fitted && readFile === canvasFile && shown.length && shown.every((f) => heights[f.key]) && refs.every((r) => sizes[r.key])) {
      fit();
      fitted = true;
      if (then) show(then.src, then.width, then.frame), (then = null);
    }
  });

  // Ctrl+Z / Ctrl+Shift+Z: a step of changes on disk, the user's or the AI's; a short notice
  // above the mode bar says what came back, or which file changed since and kept it all.
  let notice = $state("");
  let noticeEnd;
  // The variation made in place closed (D13): Done renames it and makes it take what the instance
  // has, the instance back to it with nothing of its own, selected; Cancel undoes it all.
  async function closePlace(done, name) {
    const f = frames.find((g) => g.src === placing.at.page);
    const r = await window.bridge.editComponents(done ? { op: "instance-done", name: name?.trim(), source: f?.spec.source } : { op: "instance-cancel" });
    if (r.error) return say(refusal(r.error));
    placing.at = null;
    if (r.lost?.length) say(`Not in the variant: ${r.lost.join(", ")}`, 5000);
    if (done && f) selectPath(f.key, r.path);
    else selection = null;
  }
  export function say(text, ms = 2500) {
    notice = text;
    clearTimeout(noticeEnd);
    noticeEnd = setTimeout(() => (notice = ""), ms);
    return text;
  }
  async function history(redo) {
    if (placing.at) return redo || closePlace(false); // a variation made in place is one step: Ctrl+Z is its Cancel
    const r = await (redo ? window.bridge.redo() : window.bridge.undo());
    const verb = redo ? "Redone" : "Undone";
    say(!r ? `Nothing to ${redo ? "redo" : "undo"}` : r.conflicts.length ? `${r.conflicts.join(", ")} changed since; nothing ${verb.toLowerCase()}` : `${verb}: ${r.done.join(", ")}`);
  }

  let alt = $state(false); // held: the selection's distances (Frame `alt`)
  function key(e) {
    if (e.key === "Alt") alt = e.type === "keydown";
    if (e.target?.closest?.("input, textarea, select, [contenteditable]")) return;
    if (e.code === "Space") {
      e.preventDefault();
      space = e.type === "keydown";
    } else if (e.type === "keydown" && (e.ctrlKey || e.metaKey) && !e.altKey && e.code === "KeyZ") {
      e.preventDefault();
      history(e.shiftKey);
    } else if (e.type === "keydown" && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === "KeyD" && editing && !e.repeat && selection && mode !== "use") {
      e.preventDefault(); // the first frame is index 0
      if (design && framePicked() != null) frameDuplicate(framePicked());
      else duplicate();
    } else if (e.type === "keydown" && (e.ctrlKey || e.metaKey) && !e.shiftKey && (e.altKey ? e.code === "KeyG" : e.code === "Backspace") && editing && !e.repeat && selection && mode !== "use" && !menuOpen && !ctxOpen) {
      e.preventDefault(); // Ctrl+Alt+G wraps, Ctrl+Backspace takes out; a design canvas's frames by its own writes
      const out = !e.altKey;
      if (design && selectedAll.length && selectedAll.every((s) => s.path.length === 2)) frameWrap(out ? [[...selection.path]] : selectedAll.map((s) => [...s.path]), out);
      else wrapLayers(out);
    } else if (e.type === "keydown" && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === "KeyV" && editing && !e.repeat && mode !== "use") {
      e.preventDefault();
      cl.paste();
    } else if (e.type === "keydown" && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === "KeyC" && editing && !e.repeat && selection && mode !== "use" && !`${getSelection()}`) {
      e.preventDefault(); // text selected in a panel: the browser's own
      cl.copy();
    } else if (e.type === "keydown" && !(e.ctrlKey || e.metaKey || e.altKey)) {
      if (e.code === "KeyF") fit();
      else if (!editing && e.code !== "Escape") return;
      else if (e.code === "KeyV") mode = "select";
      else if (e.code === "KeyH") mode = "hand";
      else if (e.code === "KeyP") mode = "use";
      else if (ADDS[e.code] && !e.repeat && mode !== "use") dockBar.use(...ADDS[e.code]); // in Use the keys are the page's
      else if (e.code === "Escape" && (mode === "page" || mode === "frame" || mode === "text")) (mode = "select"), dr.stop?.();
      else if ((e.code === "Delete" || e.code === "Backspace") && selection && selected?.node && !menuOpen && !ctxOpen) (e.preventDefault(), selectedAll.length > 1 ? deleteLayers(selection.key, group()) : deleteLayer(selection.key, selection.path, selected.node));
      else if (e.code === "Escape" && selection && !menuOpen && !ctxOpen) { // an open menu takes its own Esc
        const up = selection.levels.findLast((n) => n < selection.path.length && (!design || n >= 2)); // the stop above (a design canvas's: up to its frame)
        selection = selection.others?.length ? { ...selection, others: NONE } : up ? { ...selection, path: selection.path.slice(0, up) } : null; // several: back to the one clicked last
      } else if (e.code.startsWith("Arrow") && selection && mode !== "use" && !menuOpen && !ctxOpen && (e.target === document.body || e.target.ownerDocument !== document || el.contains(e.target))) (e.preventDefault(), nudge(e)); // in Use they are the page's; the Layers and a menu have their own
    }
  }

  // Selection in Figma's order, over the stops of `pick` (wrappers with their parent's box
  // skipped): the frame's label selects the page's <body>; a click on the page selects the
  // first stop below it, or, with a selection in that frame, the stop under the pointer at the
  // same depth; each further click of a fast series (mousedown `detail` 2, 3…) on the selection
  // goes one element in toward the pointer, a child with its parent's box too (nothing else
  // reaches it but Ctrl), and a click on it keeps it; Ctrl + click goes straight to the deepest
  // element. Off a page: nothing.
  // Shift + click adds the element the click would select to the selection of that frame, or
  // takes it out (in another frame it selects alone). On press, not on release.
  // Shift + click on the bar of another frame of the plate's page adds that breakpoint (C4): the same
  // selection there too; again, it goes (the one clicked last, the next one picked takes its place).
  let entered = false; // the last press of a fast series went one element in: that double click does not type
  function select(e) {
    entered = false;
    if (panning || e.button !== 0 || mode === "use" || mode === "page" || mode === "frame" || mode === "text" || e.target.closest?.(".plate__head, .plate__edge, .sel__grip, .sel__size, .draw, .frame__edge, .design__field")) return;
    // A design canvas (CL, D9): a frame's name selects it; in the world a click starts inside a
    // frame (as Figma's), and off every frame selects nothing.
    const named = design && e.target.closest?.(".design__name");
    if (named) {
      const hit = frameRefs[design.key]?.at([1, +named.dataset.index]);
      if (hit) selection = { key: design.key, ...hit };
      return void (editing && hit && frameDrag(e, +named.dataset.index));
    }
    const frame = e.target.closest?.(".frame");
    const label = e.target.closest?.(".frame__bar");
    // The page with Alt (B1): its frame goes, nothing selected; pressed on the selection, Alt copies it instead (P1a 7, `lift`).
    const loose = editing && !design && frame && !e.shiftKey && plates.list.find((p) => p.shown.some((f) => f.key === frame.dataset.key))?.whole;
    const onSel = (k) => selection?.key === k && ((p) => p && selection.path.every((v, i) => v === p[i]))(frameRefs[k]?.pick(e.clientX, e.clientY)?.path);
    if (loose && e.altKey && mode === "select" && !label && !onSel(frame.dataset.key)) return void carry(e, { frame: frame.dataset.key });
    const hit = frame && (label || e.target.closest(".frame__hit")) && frameRefs[frame.dataset.key]?.pick(label ? undefined : e.clientX, e.clientY);
    const kept = e.shiftKey && selection?.key === design?.key ? [...(selection.others ?? NONE), selection.path] : NONE;
    // A design canvas's background, in the world (where its <body> does not reach) or off it: as the world's (P1a 8).
    if (!hit && design && (frame || e.target.closest?.(".canvas__plane, .canvas") === e.target)) return void (kept.length || (selection = null), marquee(e, design.key, [1], kept));
    if (!hit) return (selection = null);
    const { path, levels } = hit;
    if (e.shiftKey && label && selection && pickFrame(frame.dataset.key)) return;
    // A background (P1a 8): the empty part of the selection's parent (the current level), its page's
    // <body>, a design canvas's world, or a frame of it not selected that holds something (as Figma's).
    // The press selects as a click (Shift: keeps), a drag draws a marquee over its stops.
    const [deep, k] = [levels.at(-1), frame.dataset.key];
    const mine = selection?.key === k ? [...(selection.others ?? NONE), selection.path] : NONE;
    // The parent's background, not over a selected one (a child with its parent's box is no stop).
    const up = mine.length && !mine.some((p) => p.every((v, i) => v === path[i])) && selection.levels.findLast((n) => n < selection.path.length);
    const back = !label && !(e.ctrlKey || e.metaKey) && !e.altKey && !placing.at && ((up && deep === up && selection.path.slice(0, up).every((v, i) => v === path[i])) || (design
      ? deep === 1 || (deep === 2 && !mine.some((p) => p.length === 2 && p[1] === path[1]) && !!frameRefs[k]?.kid(path[1])?.querySelector(":scope > :not(style, script)"))
      : deep === levels[0]));
    if (back) {
      if (!e.shiftKey) selection = design && deep === 1 ? null : { key: k, path: path.slice(0, deep), levels, ...keepAlso(k) };
      return marquee(e, k, path.slice(0, deep), e.shiftKey ? mine : NONE);
    }
    // A frame of a design canvas selected and a click out of it: as with nothing selected (Figma's).
    const cur = picks(frame.dataset.key) && !(design && selection.path.length === 2 && selection.path[1] !== path[1]) ? selection.path : null;
    const inside = cur?.every((v, i) => v === path[i]);
    const at = cur ? levels.findLastIndex((n) => n <= cur.length) : design ? 2 : 1;
    const depth = e.ctrlKey || e.metaKey ? path.length : label ? levels[0] : inside ? Math.min(cur.length + (e.detail > 1), path.length) : levels[Math.min(at, levels.length - 1)];
    entered = !!inside && e.detail > 1 && depth > cur.length;
    if (design && depth < 2) return (selection = null);
    // A variation made in place (D13): only the instance and what is in it take a click.
    if (placing.at && !(pageOf(frame.dataset.key) === placing.at.page && depth >= placing.at.path.length && placing.at.path.every((v, i) => v === path[i]))) return;
    if (e.shiftKey && cur && !label) {
      const [hit, all] = [path.slice(0, depth), [...(selection.others ?? NONE), cur]];
      const rest = all.filter((p) => p.join() !== hit.join());
      return selectPaths(frame.dataset.key, rest.length < all.length ? rest : [...all, hit]);
    }
    // A press on one of several selected keeps them all for the drag; released where it was, it selects alone.
    const one = { key: frame.dataset.key, path: path.slice(0, depth), levels, ...keepAlso(frame.dataset.key) };
    const held = editing && !label && !(e.ctrlKey || e.metaKey) && cur && selection.key === frame.dataset.key && selection.others?.length && [...selection.others, cur].some((p) => p.every((v, i) => v === path[i]));
    if (!held) selection = one;
    if (design && depth === 2) return void (editing && !held && frameDrag(e, path[1])); // a frame goes as a whole: its own gesture
    if (loose && label && !e.target.closest(".frame__add")) carry(e, { frame: frame.dataset.key });
    else if (editing) lift(e, held ? { one, under: path } : null);
  }

  // The frames picked together (C4) stay so while what is selected changes in any of them: a click
  // (or the Layers) in one makes it the selection's frame, the others its `also`; only a click off the
  // pages, or in a frame not picked, ends them.
  const picks = (k) => !!selection && (selection.key === k || !!selection.also?.includes(k));
  const keepAlso = (k) => (selection?.also?.length && picks(k) ? { also: [selection.key, ...selection.also].filter((x) => x !== k) } : null);
  // The frames picked together (C4): `k` added to the selection's, or taken out → whether it was one of its plate's.
  function pickFrame(k) {
    const [a, b, also] = [frames.find((f) => f.key === selection.key), frames.find((f) => f.key === k), selection.also ?? NONE];
    if (k === selection.key) return also.length > 0 && ((selection = { ...selection, key: also.at(-1), also: also.slice(0, -1) }), true);
    if (!a || !b || a.src !== b.src || a.section !== b.section) return false;
    selection = { ...selection, also: also.includes(k) ? also.filter((x) => x !== k) : [...also, k] };
    return true;
  }

  let guides = $state([]); // the magnet's lines while one is held, in plane px

  // The Page section's breakpoints (D6): the frame menu's Make primary and Remove breakpoint on the
  // page's plate; "height" sets a width's Height (H3: px Fixed, null Auto) on every canvas.
  export async function pageWidth(section, op, width, height) {
    const f = frames.find((g) => g.section === section);
    const r = f && (await window.bridge.editCanvas({ file: canvasFile, op, line: f.line, src: f.src, width, height }));
    if (r?.error) say(refusal(r.error));
  }

  // Hand (or space) + drag pans; with Select, a plate's head or a reference is carried.
  function down(e) {
    if (editing && mode === "page" && e.button === 0 && !panning) draw(e);
    else if (editing && mode === "frame" && design && e.button === 0 && !panning) drawFrame(e);
    else if (editing && mode === "text" && e.button === 0 && !panning) tx.start(e);
    else if (panning) {
      e.currentTarget.setPointerCapture(e.pointerId);
      drag = { px: e.clientX, py: e.clientY, x: view.x, y: view.y };
    } else if (editing && mode !== "use" && e.button === 0 && !e.target.closest?.(".plate__fold")) {
      const [head, image, border, back] = [e.target.closest?.(".plate__head"), e.target.closest?.(".ref img"), e.target.closest?.(".frame__edge"), e.target.closest?.(".plate__edge")];
      if (border) e.preventDefault(), size(e, shown.find((f) => f.key === border.closest(".frame").dataset.key));
      else if (back) e.preventDefault(), stretch(e, +back.closest(".plate").dataset.section, back.dataset.axis);
      else if (head) carry(e, { section: +head.closest(".plate").dataset.section, click: () => selectPage(+head.closest(".plate").dataset.section) });
      else if (image) carry(e, { ref: image.closest(".ref").dataset.key });
    }
  }

  function move(e) {
    if (drag) view = { ...view, x: drag.x + e.clientX - drag.px, y: drag.y + e.clientY - drag.py };
  }

  // The canvas as its parts see it (writes, plates, draw, design .svelte.js).
  const c = {
    get frames() { return frames; }, get editing() { return editing; }, get grip() { return grip; }, get design() { return design; },
    get selection() { return selection; }, set selection(v) { selection = v; },
    get selected() { return selected; }, get selectedAll() { return selectedAll; },
    get view() { return view; }, get el() { return el; }, get list() { return list; }, get canvasFile() { return canvasFile; },
    get side() { return side; }, get folded() { return folded; }, get picked() { return picked; }, get heights() { return heights; }, get refs() { return refs; }, get cover() { return cover; },
    set mode(v) { mode = v; }, set guides(v) { guides = v; }, set renames(v) { renames = v; },
    frameRefs, say, selectPath, selectPaths, tree, pageOf, keepAlso, framesBox, actionMenu, sizes, refresh,
  };
  const w = writes(c);
  export const { add, moveLayer, insertHtml, deleteLayer, showLayer, renameLayer, eyeLayer, orderLayers, shiftAll } = w;
  const tx = typing(c, w);
  const { duplicate, wrapLayers, offSource, deleteLayers, group, lastAt, nudge, lift } = w;
  const plates = platesOf(c);
  const { carry, stretch, size } = plates;
  const dr = drawing(c, plates.unshift);
  const { draw, drawn, marquee } = dr;
  const dc = designCanvas(c, dr, insertHtml);
  const { framePicked, frameDuplicate, frameWrap, frameDrag, drawFrame, frameRename, frameMenu } = dc;
  const cl = clips(c, w, dc);
</script>

<svelte:window onkeydown={key} onkeyup={key} onblur={() => ((space = false), (alt = false))} />

<div
  class="canvas"
  class:is-space={panning}
  class:is-dragging={drag}
  class:is-refused={w.refused}
  class:is-sizing={plates.sizing}
  data-fitted={fitted}
  data-canvas={canvasFile}
  data-mode={mode}
  data-view="{view.x} {view.y} {view.z}"
  {@attach (node) => ((el = node), node.addEventListener("wheel", vp.wheel, { passive: false }), node.addEventListener("mousedown", select))}
  onpointerdown={down}
  ondblclick={(e) => editing && mode === "select" && !entered && tx.dbl(e)}
  onpointermove={move}
  onpointerup={() => (drag = null)}
  oncontextmenu={context}
  role="application"
>
  <div
    class="canvas__plane"
    class:is-fresh={vp.fresh}
    style:transform="translate({view.x}px, {view.y}px) scale({view.z})"
    style:--z={view.z}
    style:--u="min({1 / view.z}rem, {CAP / 16}rem)"
  >
    {#each design ? [] : plates.list as p (p.section)}
      {@const more = p.all.length - p.shown.length}
      <div class="plate" class:is-active={p.section === activeSection} class:is-selected={selection?.page && p.shown.some((f) => f.key === selection.key)} class:is-stretched={plates.stretching?.section === p.section} data-section={p.section}
        style:left="calc({p.x}px - {SIDE} * var(--u))" style:top="calc({p.y}px - {TOP} * var(--u))"
        style:width="calc({p.width}px + {2 * SIDE} * var(--u))" style:height="calc({p.height}px + {TOP + BOTTOM} * var(--u))">
        <p class="plate__head">
          <Icon name="file" /><span class="plate__name">{p.src}</span>
          {#if more}<span class="plate__more">+{more} breakpoint{more > 1 ? "s" : ""}</span>{/if}
          {#if side && p.all.length > 1}
            {@const label = folded[p.section] ? `Show ${p.all.length} breakpoints` : "Collapse breakpoints"}
            <button class="plate__fold" aria-label={label} title={label} aria-expanded={!folded[p.section]} onclick={() => (folded[p.section] = !folded[p.section])}>
              <Icon name={folded[p.section] ? "arrows-out-line-horizontal" : "arrows-in-line-horizontal"} />
            </button>
          {/if}
        </p>
        <!-- the background's right and bottom borders and their corner (B1): dragged, it grows or shrinks to its frames -->
        {#if editing && mode === "select" && p.whole}
          {#each ["x", "y", "xy"] as axis (axis)}<i class="plate__edge plate__edge--{axis}" data-axis={axis}></i>{/each}
        {/if}
      </div>
    {/each}
    {#each plates.placed as r (r.key)}
      <figure class="ref" data-key={r.key} style:left="{r.x}px" style:top="{r.y}px">
        <figcaption class="plane-label"><b>ref</b> {r.src}</figcaption>
        <img
          src="{urlOf(r.src)}?v={refVersion}"
          alt="reference {r.src}"
          draggable="false"
          onload={(e) => (sizes[r.key] = [e.currentTarget.naturalWidth, e.currentTarget.naturalHeight])}
          onerror={() => (console.warn(`.canvas.html line ${r.line}: cannot show "${r.src}"`), (sizes[r.key] = [0, 0]))}
        />
      </figure>
    {/each}
    {#each plates.list as p (p.section)}
      {#each p.shown as f (f.id)}
      {@const twin = !!selection?.also?.includes(f.key)}
      {@const on = selection?.key === f.key || twin}
      <Frame {...f} span={p.spans[f.width] ?? spans(f.spec.widths, f.spec)[f.width]} active={f.key === active} onadd={editing && !design ? (b) => addMenu(f.key, b) : null} bind:this={frameRefs[f.key]} bind:height={heights[f.key]} onwheel={vp.wheel} onkey={key} edge={editing && mode === "select" && !design} sizing={plates.sizing?.key === f.key}
        selected={on ? selection.path : null} others={on ? selection.others ?? NONE : NONE} picked={twin} grip={twin ? null : grip}
        hovered={selection?.key === f.key && hovered?.key === f.key ? hovered.path : null} using={mode === "use"} zoom={view.z} {modes} alt={alt && selection?.key === f.key} />
      {/each}
    {/each}
    {#if design}<Design frames={design.frames} selected={selection?.key === design.key && selection.path.length === 2 ? selection.path[1] : null} onrename={editing ? frameRename : null} />{/if}
    {#if dr.draft}
      <div class="draw" style:left="{dr.draft.x}px" style:top="{dr.draft.y}px" style:width="{dr.draft.w}px" style:height="{dr.draft.h}px">
        {#if dr.draft.naming}
          <input class="draw__name" value={dr.draft.naming} aria-label="Page name" spellcheck="false" {@attach (n) => (n.focus(), n.select())}
            onkeydown={(e) => (e.stopPropagation(), e.key === "Enter" ? drawn(e.currentTarget.value) : e.key === "Escape" && (dr.draft = null))} onblur={(e) => document.hasFocus() && drawn(e.currentTarget.value)} />
        {/if}
      </div>
    {/if}
    {#if dr.band}<div class="marquee" style:left="{dr.band.x}px" style:top="{dr.band.y}px" style:width="{dr.band.w}px" style:height="{dr.band.h}px"></div>{/if}
    {#each guides as l, i (i)}
      <i class="line" class:is-v={l.x1 === l.x2} style:left="{l.x1}px" style:top="{l.y1}px" style:width="{l.x2 - l.x1}px" style:height="{l.y2 - l.y1}px"></i>
    {/each}
  </div>
  {#if plates.sizing?.x != null}<output class="canvas__width" style:left="{plates.sizing.x}px" style:top="{plates.sizing.y}px">{plates.sizing.width}</output>{/if}
</div>

{#if notice}<p class="notice" role="status">{notice}</p>{/if}

<!-- zoom: small, in the canvas color, so it does not pull the eye -->
<div class="zoom">
  <button class="zoom__step" aria-label="Zoom out" title="Zoom out" onclick={() => vp.zoomStep(-1)}><Icon name="minus" /></button>
  <span class="zoom__value" data-zoom={view.z}>{Math.round(view.z * 100)}%</span>
  <button class="zoom__step" aria-label="Zoom in" title="Zoom in" onclick={() => vp.zoomStep(1)}><Icon name="plus" /></button>
</div>

<Dock bind:this={dockBar} bind:mode bind:side bind:menuOpen {space} design={!!design} {editing} onadd={add} onclose={closePlace}
  onevery={(e, t, name) => offSource() && actionMenu(e.clientX, e.clientY, name, [{ icon: "plus", name: "Insert at every width", run: () => add(t, true) }])} />

<ContextMenu bind:this={ctxMenu} bind:isOpen={ctxOpen} {frames} {canvasFile} {say} onadded={(section, width) => ([folded[section], picked[section]] = [false, width])} />
