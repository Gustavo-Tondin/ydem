<script>
  import Frame from "./Frame.svelte";
  import Design from "./Design.svelte";
  import { heldStates, isLocked, library, placing } from "../components/index.js";
  import Icon from "../../ui/Icon.svelte";
  import { refusal } from "../../ui/refusal.js";
  import { VIEWPORT, GAP, orders, ordersAll, runs, snap, spans, byPath, movedPath, movesOf, shiftPath, tops, ownAt, senseIn, setOwn, valueAt, SHAPES, frameShape, imageShape, urlFrom } from "../../../core/format/index.js";
  import { kind, mark } from "../../ui/breakpoint.js";

  // `selected`: the selection as the style panel reads it (Frame.selectionInfo), or null; with
  // several selected, the one clicked last, and `selectedAll` every one of them, in the file's order.
  // `selectedWidths`: the same selection in the other frames of its plate picked with Shift + click on
  // their bars (C4), each one's infos: the panel writes at their widths too.
  // `editing`: false for a folder out of the format (view only): no tool but Select, no Delete,
  // drag nor right-button menu, nothing written but Ctrl+Z of earlier writes, and no dock (the shell puts its bar there).
  // `canvasFile`: the file of the canvas on screen (D13; the main's choice until `open(file)`); `list`:
  // every canvas {name, file, pages} and the pages on none (`outside`), read again as .html files change.
  let { canvasFile = $bindable(), list = $bindable({ canvases: [], outside: [] }), frames = $bindable([]), view = $bindable({ x: 0, y: 0, z: 1 }), selected = $bindable(null), selectedAll = $bindable([]), selectedWidths = $bindable([]), selectedPage = $bindable(null), modes = {}, grip, editing = false } = $props(); // modes: Frame's; grip: StylePanel's
  let el;
  let heights = $state({});
  let refs = $state([]); // reference images: [{src, x, y, key}]
  // A design canvas on screen (CL, D7): {file, frames (framesOf's), key} and one frame, its world:
  // an iframe of the canvas as large as its frames + PAD, its <body> moved so that the file's
  // coordinates are the plane's (Frame `world`); null on a canvas of breakpoints.
  let design = $state(null);
  const PAD = 200;
  const sizes = $state({}); // ref key → [width, height] once loaded
  let refVersion = $state(0);
  const frameRefs = $state({});
  let space = $state(false);
  let drag = $state(null);
  let fitted = $state(false);
  let fresh = $state(false);
  let mode = $state("select"); // "select": a click selects; "hand": a drag pans; "use": the pages get the pointer; "page": a drag draws a page (D26); "frame": a drag draws a frame (a design canvas's, D9 of the CL)
  // The dock as Figma's (D22): a button per list of tools [tool, icon, name, key], each showing the
  // one picked last and a caret with its menu. Select, Use, Hand and Page are modes; Frame, the
  // shapes and Text add theirs at the selection (`add`), as the Insert list did.
  const DOCK = [
    [["select", "cursor", "Select", "V"], ["use", "hand-pointing", "Use", "P"], ["hand", "hand", "Hand", "H"]],
    [["frame", "hash", "Frame", "A"], ["page", "file", "Page", ""]],
    [["rectangle", "rectangle", "Rectangle", "R"], ["ellipse", "circle", "Ellipse", "O"]],
    [["text", "text-t", "Text", "T"]],
  ];
  const MODES = ["select", "use", "hand", "page"];
  const ADDS = { KeyA: [1, 0], KeyR: [2, 0], KeyO: [2, 1], KeyT: [3, 0] }; // key → [button, tool]
  const chosen = $state(DOCK.map(() => 0)); // per button, the tool picked last
  const now = $derived(space ? "hand" : mode);
  // A design canvas (D9 of the CL): no Page; Frame draws a frame (a mode) instead of adding one at the selection.
  const dock = $derived(design ? DOCK.map((list) => list.filter(([t]) => t !== "page")) : DOCK);
  const tools = $derived(dock.map((list, g) => list.find(([t]) => t === now) ?? list[chosen[g]] ?? list[0]));
  $effect(() => dock.forEach((list, g) => { const i = list.findIndex(([t]) => t === mode); if (i >= 0) chosen[g] = i; }));
  let menu = $state(); // the tools menu (a popover), of button `menuOf`
  let menuOpen = $state(false);
  let menuOf = $state(0);
  function use(g, i = chosen[g]) {
    const [t] = dock[g][i] ?? dock[g][0];
    chosen[g] = dock[g][i] ? i : 0;
    MODES.includes(t) || (design && t === "frame") ? (mode = t) : add(t);
  }
  // Frame, a shape or Text at the selection (D22): inside it or right after it, as the Insert list
  // did; off the source at that width only (D5), and the right button on its tool: every width.
  const offSource = () => selection && !frames.find((f) => f.key === selection.key)?.source;
  async function add(t, all = false) {
    if (!selection || !selected?.node) return say("Select where it goes on the canvas");
    const only = !all && offSource();
    if (!(await insertHtml(selection.key, selection.path, selected.node, SHAPES[t], all, t[0].toUpperCase() + t.slice(1))) && only) say(`At ${frames.find((f) => f.key === selection.key).width} only; right-click the tool for every width`);
  }
  // Ctrl+V (D28): image files copied in a file manager, or a picture, put into img/ and each added
  // as an Image (a Rectangle with it as Fill) at the selection, at its size up to the frame's width.
  async function paste() {
    if (!selection || !selected?.node) return say("Select where it goes on the canvas");
    const r = await window.bridge.pasteImages();
    if (r.error) return say(refusal(r.error));
    if (!r.length) return say("No image to paste");
    const [key, path, node] = [selection.key, selection.path, selected.node]; // each beside the selection, not inside the one before
    const f = frames.find((g) => g.key === key);
    for (const { file, width, height } of r) {
      const k = Math.min(1, f.width / width);
      if (await insertHtml(key, path, node, imageShape(urlFrom(f.src, file), Math.round(width * k), Math.round(height * k)), false, "Image")) return;
    }
  }
  function addEvery(e, t) {
    e.preventDefault();
    if (!MODES.includes(t) && offSource()) actionMenu(e.clientX, e.clientY, DOCK.flat().find(([x]) => x === t)[2], [{ icon: "plus", name: "Insert at every width", run: () => add(t, true) }]);
  }
  const panning = $derived(space || mode === "hand"); // space held = the hand for as long as it is held
  // {key, path} of the selected element, only in memory; `others`: the paths of the other ones
  // selected in that frame (Shift + click, Ctrl or Shift in the Layers), this one clicked last;
  // `also`: the keys of the other frames of its plate and page holding the same paths (C4).
  let selection = $state(null);
  const NONE = [];
  let zoomEnd;
  $effect(() => {
    const f = selection && frameRefs[selection.key];
    const last = f?.selectionInfo() || null;
    selected = last;
    selectedAll = last ? [...f.selectionInfos(), last].sort((a, b) => byPath(a.path, b.path)) : [];
    selectedWidths = last ? (selection.also ?? NONE).flatMap((k) => (frameRefs[k] ? [frameRefs[k].selectionInfo(), ...frameRefs[k].selectionInfos()].filter(Boolean) : [])) : [];
    selectedPage = last && selection.page ? selection.key : null;
  });

  // Plates: each <section> of `.canvas.html` one plate holding its widths. Side by side shows
  // them all (a collapsed plate only its source); Single, one per plate: the width picked last
  // there (its source at first). Each plate is moved right and down by as much chrome as the
  // plates left of and above it have, so the plates never cover each other; the file's
  // positions stay as they are. The chrome keeps its screen size down to 1/6 zoom (CAP plane px
  // per rem of chrome), then shrinks with the pages: each plate standing in a line before a
  // point (`runs`: by its widths in the file across, by VIEWPORT down, as the file's rows are)
  // moves what is there by its sides (SIDE) or by its head and bottom (TOP + BOTTOM).
  const CAP = 96;
  const [TOP, SIDE, BOTTOM] = [5.125, 0.75, 0.75];
  let side = $state(true); // Side by side; false = Single
  let folded = $state({}); // section → collapsed to its source (Side by side)
  let picked = $state({}); // section → width shown in Single
  let last = $state(null); // key of the frame selected last: its bar and plate stay active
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
  const plates = $derived.by(() => {
    const groups = Object.values(Object.groupBy(frames.map((f) => live(sizedTo(f))), (f) => f.section));
    const across = (g) => [corner(g)[0], Math.max(...g.map((f) => f.x + f.width), g[0].ox + (g[0].size?.[0] ?? 0))];
    const [cols, rows] = [runs(groups.map(across)), runs(groups.map((g) => [corner(g)[1], corner(g)[1] + VIEWPORT]))];
    const shift = ({ x, y }) => ({ x: x + cols(x) * 2 * SIDE * CAP, y: y + rows(y) * (TOP + BOTTOM) * CAP });
    // Back from the plane to the file (a page drawn with Page, D26): the run count that maps to it.
    const back = (v, at, c) => { for (let k = 0; k <= groups.length; k++) if (at(v - k * c) === k) return v - k * c; return v; };
    return {
      shift,
      unshift: ({ x, y }) => ({ x: back(x, cols, 2 * SIDE * CAP), y: back(y, rows, (TOP + BOTTOM) * CAP) }),
      list: groups.map((all) => {
        const source = all.find((f) => f.source) ?? all[0];
        const s = source.section;
        const one = !side ? all.find((f) => f.width === picked[s]) ?? source : folded[s] && source;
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
        const [fw, fh] = [Math.max(...shown.map((f) => f.x + f.width)) - x, Math.max(...shown.map((f) => f.y + (heights[f.key] ?? VIEWPORT))) - y];
        return { section: s, src: source.src, all, shown, x, y, base: [bx, by], fits: [fw, fh], width: Math.max(fw, bg?.[0] ?? 0), height: Math.max(fh, bg?.[1] ?? 0),
          loose: !!(all[0].loose || all[0].size), whole: !one, spans: spans(source.spec.widths, source.spec) };
      }),
    };
  });
  const shown = $derived(plates.list.flatMap((p) => p.shown));
  const placed = $derived(refs.map((r) => ({ ...r, ...plates.shift(live(r)) })));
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
    if (dropped) held = dropped = null;
    if (sized) sizing = sized = null;
    if (stretched) stretching = stretched = null;
  }
  // The world of design canvas `canvas` (empty: a 1440 × 900 one at 0, 0): one frame of its file at
  // the world's width, its own source (no breakpoint: the panel writes the base, D9 of the CL).
  function world(canvas) {
    const fs = canvas.frames, key = `${canvas.file}|world`;
    const [l, t] = fs.length ? [Math.min(...fs.map((f) => f.x)), Math.min(...fs.map((f) => f.y))] : [0, 0];
    const [r, b] = fs.length ? [Math.max(...fs.map((f) => f.x + f.w)), Math.max(...fs.map((f) => f.y + (f.h ?? 0)))] : [1440, 900];
    const [x, y, w] = [l - PAD, t - PAD, Math.ceil(r - l + 2 * PAD)];
    design = { file: canvas.file, frames: fs, key };
    ids.has(key) || ids.set(key, ++lastId);
    frames = [{ src: canvas.file, width: w, x, y, ox: x, oy: y, section: 0, line: 0, fixed: Math.ceil(b - t + 2 * PAD), source: true,
      spec: { widths: [w], source: w, sense: null }, key, id: ids.get(key), world: { dx: PAD - l, dy: PAD - t, pad: PAD } }];
    refs = [];
    heldStates.list = [];
    if (dropped) held = dropped = null;
  }
  // The <body> index of the frame selected on the design canvas (the frame itself, not inside it), or null.
  const framePicked = () => (design && selection?.key === design.key && selection.path.length === 2 && !selection.others?.length ? selection.path[1] : null);
  // A frame of the design canvas duplicated (Ctrl+D, its menu): the copy to its right, selected; one undo step.
  async function frameDuplicate(j, at = null) {
    const r = await window.bridge.editDesign({ op: "duplicate", file: design.file, path: [1, j], ...(at && { x: at[0], y: at[1] }) });
    if (r.error) return say(refusal(r.error));
    await selectNew(r.path);
  }
  // The frame at `path`, just written, selected once the world has it.
  async function selectNew(path) {
    for (let t = 0; t < 200 && !frameRefs[design?.key]?.kid(path[1]); t++) await new Promise((r) => setTimeout(r, 25));
    if (design) await selectPath(design.key, path);
  }
  // A frame pressed (its name, or itself once selected) and taken past 3 px goes with the pointer
  // (screen px ÷ zoom, moved on screen only), its sides and middles stuck within 4 screen px to the
  // other frames' (`snap`; Ctrl: none), the guide drawn; with Alt (at the press or the first move)
  // a copy goes and the frame stays. The release writes its place (`move`) or the copy there
  // (`duplicate`), one undo step; Esc puts it back.
  function frameDrag(e, j) {
    const [x0, y0, k, file] = [e.clientX, e.clientY, design.key, design.file];
    const all = framesBox().filter((b) => b.j != null), me = all.find((b) => b.j === j), el = frameRefs[k]?.kid(j);
    if (!me || !el) return;
    const box = (b, [dx, dy] = [0, 0]) => ({ left: b.x + dx, top: b.y + dy, right: b.x + dx + b.box[0], bottom: b.y + dy + b.box[1] });
    const others = all.filter((b) => b.j !== j).map((b) => box(b));
    let [d, ghost, copy] = [null, null, e.altKey];
    const move = (m) => {
      if (!d && Math.hypot(m.clientX - x0, m.clientY - y0) < 3) return;
      if (!d) copy ||= m.altKey, ghost = copy ? el.parentElement.appendChild(el.cloneNode(true)) : el;
      d = [(m.clientX - x0) / view.z, (m.clientY - y0) / view.z];
      const b = box(me, d);
      const hits = m.ctrlKey ? [] : [["left", "right", "top", "bottom"], ["top", "bottom", "left", "right"]].map(([lo, hi, a, c]) => {
        const lines = others.flatMap((o) => [o[lo], o[hi], (o[lo] + o[hi]) / 2].map((at) => ({ at, lo: o[a], hi: o[c] })));
        return [b[lo], b[hi], (b[lo] + b[hi]) / 2].map((v) => ({ v, ...snap(v, lines, 4 / view.z) })).filter((h) => h.guide).sort((p, q) => Math.abs(p.value - p.v) - Math.abs(q.value - q.v))[0];
      });
      hits.forEach((h, i) => h && (d[i] += h.value - h.v));
      const n = box(me, d);
      guides = hits.flatMap((h, i) => (!h ? [] : i ? [{ y1: h.value, y2: h.value, x1: Math.min(n.left, h.guide.lo), x2: Math.max(n.right, h.guide.hi) }]
        : [{ x1: h.value, x2: h.value, y1: Math.min(n.top, h.guide.lo), y2: Math.max(n.bottom, h.guide.hi) }]));
      ghost.style.translate = `${d[0]}px ${d[1]}px`;
    };
    const back = () => (ghost === el ? (el.style.translate = "") : ghost?.remove());
    const stop = () => ((guides = []), [["pointermove", move], ["pointerup", up], ["keydown", esc, true]].forEach(([n, f, c]) => removeEventListener(n, f, c)));
    const up = async () => {
      stop();
      const [x, y] = d ? [Math.round(me.x + d[0]), Math.round(me.y + d[1])] : [me.x, me.y];
      if (!d || (!copy && x === Math.round(me.x) && y === Math.round(me.y))) return back();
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
    const [x0, y0] = plane(e), k = design.key;
    const inside = framesBox().some((b) => b.j != null && x0 >= b.x && x0 <= b.x + b.box[0] && y0 >= b.y && y0 <= b.y + b.box[1]);
    const hit = inside && frameRefs[k]?.pick(e.clientX, e.clientY);
    draft = { x: x0, y: y0, w: 0, h: 0 };
    const move = (m) => {
      const [x1, y1] = plane(m);
      draft = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
    };
    const off = () => (removeEventListener("pointermove", move), removeEventListener("pointerup", up), removeEventListener("pointercancel", cancel), (drawStop = null));
    const cancel = (drawStop = () => (off(), (draft = null)));
    const up = async () => {
      off();
      const d = draft, click = d.w * view.z < 8 && d.h * view.z < 8;
      [draft, mode] = [null, "select"];
      if (hit && hit.path.length > 1) {
        const node = frameRefs[k]?.nodeAt(hit.path);
        return void (node && insertHtml(k, hit.path, node, click ? SHAPES.frame : frameShape(Math.max(1, Math.round(d.w)), Math.max(1, Math.round(d.h))), false, "Frame"));
      }
      if (inside) return;
      const names = new Set(design.frames.map((f) => f.name));
      let n = 1;
      while (names.has(`Frame ${n}`)) n++;
      const [w, h] = click ? [1440, 900] : [Math.max(1, Math.round(d.w)), Math.max(1, Math.round(d.h))];
      const r = await window.bridge.editDesign({ op: "add", file: design.file, name: `Frame ${n}`, x: Math.round(d.x), y: Math.round(d.y), w, h });
      if (r.error) return say(refusal(r.error));
      await selectNew(r.path);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", cancel);
  }
  // A frame of the design canvas named (its name over it, D9): one undo step.
  async function frameRename(path, name) {
    const r = await window.bridge.editDesign({ op: "rename", file: design.file, path: [...path], name });
    if (r.error) say(refusal(r.error));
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
  // Every write to a page goes through here: none for a folder out of the format.
  const edit = (call) => (editing ? window.bridge.editHtml(call) : Promise.resolve({ error: "view only: the folder is not in the format" }));
  // The <style> a write gave (`by` 1) or took (-1) from the element at `at` of `page`: at once in
  // every frame of the page, and the selection's paths below it follow (shiftPath).
  function shifted(page, at, by) {
    if (!by) return;
    for (const g of frames) if (g.src === page) frameRefs[g.key]?.shiftLive(at, by);
    if (selection && pageOf(selection.key) === page)
      selection = { ...selection, path: shiftPath(selection.path, at, by), others: selection.others?.map((p) => shiftPath(p, at, by)) };
  }
  // The <style>s a write of the style panel gave or took ({page, at, by}, `at` where each ends):
  // the outer ones first, so the inner ones' paths hold in the live pages.
  export const shiftAll = (list) =>
    list.toSorted((a, b) => a.at.length - b.at.length).forEach(({ page, at, by }) => frames.forEach((g) => g.src === page && frameRefs[g.key]?.shiftLive(at, by)));
  // A layer dropped elsewhere ({path, tag, classes} nodes of the tree; `index` among the kids of
  // `to` as they are now): the page's HTML changes, every frame of the page does the same move
  // at once (no wait for the reload) and the moved element is selected at its new path; `shown`:
  // the key of a frame that shows the move already (a drop on the canvas). Returns the reason
  // when the file is left as it was.
  // With several (`from` a list: none inside another, in the file's order) they go side by side
  // there, in that order, as one write (`moveAll`).
  export async function moveLayer(k, from, to, index, shown = null) {
    if (Array.isArray(from)) return moveAll(k, from, to, index);
    const page = frames.find((f) => f.key === k)?.src;
    const el = (n) => ({ tag: n.tag, classes: [...n.classes] });
    const r = await edit({ page, op: "move", from: [...from.path], to: [...to.path], index, fromEl: el(from), toEl: el(to) });
    if (r.error) return say(refusal(r.error));
    if (r.path.join() === from.path.join()) return;
    for (const f of frames) if (f.src === page && f.key !== shown) frameRefs[f.key]?.moveLive([...from.path], [...to.path], index);
    selectPath(k, r.path);
  }
  // The selected elements as the layers' nodes ({path, tag, classes}), without the ones inside
  // another of them (they go with it), in the file's order; the place among them of the one
  // clicked last, or of the one that holds it; `paths` with the one at `i` last (`selectPaths`).
  function group() {
    const all = selectedAll.map((s) => ({ path: [...s.path], ...elOf(s.node) }));
    return tops(all.map((n) => n.path)).map((p) => all.find((n) => n.path === p));
  }
  const lastOf = (nodes) => Math.max(0, nodes.findIndex((n) => n.path.every((v, i) => v === selection?.path[i])));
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
    for (const f of frames) if (f.src === page && f.key !== shown) for (const s of steps) frameRefs[f.key]?.moveLive([...s.from], [...s.to], s.index);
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
  // A basic (`html`) inserted beside the element at `path` (D6): written by html-edit, done at
  // once in every frame of the page, and the new element selected. Off the source only at this
  // width (D5; `all`: every width): hidden in the base, shown in this width's range with the
  // display it gets there (D14). `named` (a layer type): written as "<type> <n>" (F2).
  export async function insertHtml(k, path, node, html, all = false, named = null) {
    const f = frames.find((g) => g.key === k);
    const only = !all && !f.source && { width: f.width, display: frameRefs[k]?.probe(path, html) || "block" };
    const r = await edit({ page: f.src, op: "insert", path: [...path], el: elOf(node), html, only, ...(named && { named }) });
    if (r.error) return say(refusal(r.error));
    // Inserted at this width only: hidden at once in the other frames.
    for (const g of frames) if (g.src === f.src) frameRefs[g.key]?.insertLive(r.path, html, only && g.width !== f.width);
    selectPath(k, r.path);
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
  export async function deleteLayer(k, path, node) {
    const f = frames.find((g) => g.key === k);
    const base = f.source && !inside(k, path);
    const r = await edit(base ? { page: f.src, op: "remove", path: [...path], el: elOf(node) } : { page: f.src, ...hide(f, { ...node, path }) });
    if (r.error) return say(refusal(r.error));
    selection = null;
    if (base) for (const g of frames) if (g.src === f.src) frameRefs[g.key]?.removeLive([...path]);
    if (!base) shifted(f.src, r.path ?? [...path], r.shift);
  }
  // Delete with several selected (`nodes`, as `group` gives them: what is inside another goes
  // with it): the same for each, one write and one Ctrl+Z step.
  async function deleteLayers(k, nodes) {
    const f = frames.find((g) => g.key === k);
    const base = f.source && !nodes.some((n) => inside(k, n.path));
    const edits = base ? nodes.toReversed().map((n) => ({ op: "remove", path: n.path, el: elOf(n) })) : nodes.map((n) => hide(f, n)); // removes: the last one first, the paths before it hold
    const r = await edit({ page: f.src, op: "batch", edits });
    if (r.error) return say(refusal(r.error));
    selection = null;
    if (base) for (const g of frames) if (g.src === f.src) edits.forEach((e) => frameRefs[g.key]?.removeLive(e.path));
    if (!base) r.all.forEach((a) => shifted(f.src, a.path, a.shift));
  }
  // "Show at this width" on a hidden layer: after it, it shows at this width with the display it
  // has on the source (D14). This width's own none taken out when that is what hides it here;
  // else that display written here: its own base one, else what it computes with no style of its
  // own (its tag and classes), else block.
  export async function showLayer(k, path, node) {
    const f = frames.find((g) => g.key === k);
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
  export async function renameLayer(k, node, name) {
    const r = await edit({ page: pageOf(k), op: "name", path: [...node.path], el: elOf(node), name });
    if (r.error) say(refusal(r.error));
  }
  // The eye of a layer's row: hidden at this width (as Delete off the source), or shown again.
  export async function eyeLayer(k, node) {
    if (node.hidden) return showLayer(k, node.path, node);
    const f = frames.find((g) => g.key === k);
    const r = await edit({ page: f.src, ...hide(f, node) });
    if (r.error) return say(refusal(r.error));
    shifted(f.src, r.path ?? [...node.path], r.shift);
  }
  // A drag among the kids of a flex or grid `parent` off the source (D6): `kids` as they must show,
  // `moved` the dragged one's index; `order` at this width for those whose value changes
  // (`orders`), one write; the HTML as it was. Returns the reason when the file is left as it was
  // ("" when nothing changes). With several dragged together, `moved` is the list of their indexes (`ordersAll`).
  export async function orderLayers(k, parent, kids, moved) {
    const f = frames.find((g) => g.key === k);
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
  window.bridge.onShow(({ src, width, file, frame }) => (file && file !== canvasFile ? open(file, { src, width, frame }) : show(src, width, frame)));

  // Right button on a plate's head or on a frame (not in Use), or the active bar's "Breakpoint +"
  // (straight to the widths): add a breakpoint (the first one with its sense, ≤ or ≥, D3), make
  // this one the source (Primary), switch the page's sense, remove it. The <section> of
  // .canvas.html changes (canvas-edit), the watcher redraws, Ctrl+Z goes back.
  const WIDTHS = [1440, 1024, 768, 540, 360];
  let ctx = $state(null); // {section, key (null on the head), x, y, sub, other, only, sense (the first breakpoint's)}
  let ctxMenu = $state();
  let ctxOpen = $state(false);
  const ctxFrames = $derived(ctx ? frames.filter((f) => f.section === ctx.section) : []);
  const ctxFrame = $derived(ctx?.key && frames.find((f) => f.key === ctx.key));
  // The page's breakpoints; with its source alone the menu asks the first one's sense (a group's
  // page keeps its Device's: no sense asked, none switched).
  const ctxSpec = $derived(ctxFrames[0]?.spec);
  const ctxGroup = $derived(ctxFrames[0] && library.groups.some((g) => g.file === ctxFrames[0].src));
  const first = $derived(ctxSpec?.widths.length < 2 && !ctxGroup);
  // Switch to ≥ / ≤: the other sense of a page with breakpoints (both when they go both ways).
  const switches = $derived(!ctxSpec || ctxSpec.widths.length < 2 || ctxGroup ? []
    : { max: ["min"], min: ["max"] }[senseIn(ctxSpec)] ?? ["max", "min"]);
  // Width `w` in the Add breakpoint list: its mark and what it covers once added, or "added" / "primary".
  const offer = (w, has) => {
    if (has) return [mark(w, ctxSpec), w === ctxSpec.source ? "primary" : "added"];
    const spec = { ...ctxSpec, widths: [...ctxSpec.widths, w], sense: first ? ctx.sense : ctxSpec.sense };
    return [mark(w, spec), spans(spec.widths, spec)[w]];
  };
  function openMenu(at) {
    ctx = { sub: false, other: false, only: false, sense: "max", ...at, x: Math.min(at.x, innerWidth - 400), y: Math.min(at.y, innerHeight - 280) };
    ctxMenu.showPopover();
  }
  function context(e) {
    e.preventDefault();
    const frame = e.target.closest?.(".frame");
    const plate = !frame && e.target.closest?.(".plate__head") && e.target.closest(".plate");
    const f = frame && frames.find((g) => g.key === frame.dataset.key);
    if (design && editing && mode !== "use") return frameMenu(e); // a design canvas has no breakpoint
    if (!editing || mode === "use" || design || !(f || plate)) return;
    openMenu({ section: f ? f.section : +plate.dataset.section, key: f?.key ?? null, x: e.clientX, y: e.clientY });
  }
  // The same menu with a list of actions ({icon, name, run} or {icon, name, items: [actions]}, a
  // submenu; `divide` draws a line above it) under a note: a layer's, an Insert row's, a canvas's.
  export const actionMenu = (x, y, note, actions) => openMenu({ section: null, key: null, x, y, note, actions });
  // Right button on a frame of a design canvas (its name, or itself selected): Duplicate and Delete.
  function frameMenu(e) {
    const named = e.target.closest?.(".design__name"), j = named ? +named.dataset.index : framePicked();
    const f = j != null && design.frames.find((g) => g.path[1] === j);
    if (!f) return;
    if (named) selectPath(design.key, [1, j]);
    actionMenu(e.clientX, e.clientY, f.name ?? "Frame", [{ icon: "copy", name: "Duplicate", run: () => frameDuplicate(j) },
      { icon: "x", name: "Delete", run: async () => { const r = await window.bridge.editDesign({ op: "remove", file: design.file, path: [1, j] }); if (r.error) say(refusal(r.error)); else selection = null; } }]);
  }
  export const addMenu = (k, button) => {
    const r = button.getBoundingClientRect();
    openMenu({ section: frames.find((f) => f.key === k).section, key: k, x: r.left, y: r.bottom + 4, sub: true, only: true });
  };
  async function editCanvas(op, width, sense = op === "add" && first ? ctx.sense : undefined) {
    const { line, src, section } = ctxFrames[0];
    ctxMenu.hidePopover();
    const r = await window.bridge.editCanvas({ file: canvasFile, op, line, src, width, ...(sense && { sense }) });
    if (r.error) return say(refusal(r.error));
    if (op === "add") [folded[section], picked[section]] = [false, width];
  }
  function other(e) {
    if (e.key !== "Enter") return;
    const w = Number(e.currentTarget.value);
    if (Number.isInteger(w) && w >= 200 && w <= 3840 && !ctxFrames.some((f) => f.width === w)) editCanvas("add", w);
    else say(ctxFrames.some((f) => f.width === w) ? `${ctxFrames[0].src} has ${w} already` : "a width from 200 to 3840");
  }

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
  function fit(list = design ? framesBox() : [...shown, ...placed]) {
    const box = list.map((f) => {
      const [w, h] = f.box ?? (f.width ? [f.width, heights[f.key] ?? VIEWPORT] : (sizes[f.key] ?? [0, 0]));
      return [f.x, f.y, f.x + w, f.y + h];
    });
    if (!box.length || !el) return;
    const [l, t] = [0, 1].map((i) => Math.min(...box.map((b) => b[i])));
    const [r, b] = [2, 3].map((i) => Math.max(...box.map((bb) => bb[i])));
    const { clientWidth: w, clientHeight: h } = el;
    const rem = 16;
    const [px, top, bottom] = [64 + SIDE * rem, 48 + TOP * rem, 64 + BOTTOM * rem];
    const z = Math.min(1, (w - 2 * px) / (r - l), (h - top - bottom) / (b - t));
    view = { x: (w - (r - l) * z) / 2 - l * z, y: top + (h - top - bottom - (b - t) * z) / 2 - t * z, z };
  }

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

  // The plane is its own layer, so pan and zoom only move pixels already drawn; 150 ms after
  // a zoom it leaves the layer for one frame to be drawn sharp at the new scale.
  // cx, cy are window coordinates.
  function zoomAt(cx, cy, factor) {
    const r = el.getBoundingClientRect();
    [cx, cy] = [cx - r.left, cy - r.top];
    clearTimeout(zoomEnd);
    zoomEnd = setTimeout(() => ((fresh = true), requestAnimationFrame(() => requestAnimationFrame(() => (fresh = false)))), 150);
    const z = Math.min(4, Math.max(0.02, view.z * factor));
    view = { x: cx - ((cx - view.x) * z) / view.z, y: cy - ((cy - view.y) * z) / view.z, z };
  }

  // Two fingers / wheel pan; Ctrl + wheel and pinch (Chromium sends ctrlKey) zoom at the cursor,
  // a wheel notch at most e^0.5; the − and + of the zoom do one notch at the canvas center.
  const NOTCH = 50;
  const RATE = 0.01;
  function wheel(e) {
    e.preventDefault?.();
    const k = e.deltaMode === 1 ? 16 : 1;
    if (e.ctrlKey) zoomAt(e.clientX, e.clientY, Math.exp(-Math.max(-NOTCH, Math.min(NOTCH, e.deltaY * k)) * RATE));
    else view = { ...view, x: view.x - e.deltaX * k, y: view.y - e.deltaY * k };
  }
  function zoomStep(dir) {
    const r = el.getBoundingClientRect();
    zoomAt(r.left + r.width / 2, r.top + r.height / 2, Math.exp(dir * NOTCH * RATE));
  }

  // Ctrl+Z / Ctrl+Shift+Z: a step of changes on disk, the user's or the AI's; a short notice
  // above the mode bar says what came back, or which file changed since and kept it all.
  let notice = $state("");
  let noticeEnd;
  // The variation made in place closed (D13): Done renames it and makes it take what the instance
  // has, the instance back to it with nothing of its own, selected; Cancel undoes it all.
  let placeName = $state();
  async function closePlace(done) {
    const f = frames.find((g) => g.src === placing.at.page);
    const r = await window.bridge.editComponents(done ? { op: "instance-done", name: placeName?.value.trim(), source: f?.spec.source } : { op: "instance-cancel" });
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
    } else if (e.type === "keydown" && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === "KeyD" && editing && design && !e.repeat && framePicked()) {
      e.preventDefault();
      frameDuplicate(framePicked());
    } else if (e.type === "keydown" && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === "KeyV" && editing && !e.repeat && mode !== "use") {
      e.preventDefault();
      paste();
    } else if (e.type === "keydown" && !(e.ctrlKey || e.metaKey || e.altKey)) {
      if (e.code === "KeyF") fit();
      else if (!editing && e.code !== "Escape") return;
      else if (e.code === "KeyV") mode = "select";
      else if (e.code === "KeyH") mode = "hand";
      else if (e.code === "KeyP") mode = "use";
      else if (ADDS[e.code] && !e.repeat && mode !== "use") use(...ADDS[e.code]); // in Use the keys are the page's
      else if (e.code === "Escape" && (mode === "page" || mode === "frame")) (mode = "select"), drawStop?.();
      else if ((e.code === "Delete" || e.code === "Backspace") && selection && selected?.node && !menuOpen && !ctxOpen) (e.preventDefault(), selectedAll.length > 1 ? deleteLayers(selection.key, group()) : deleteLayer(selection.key, selection.path, selected.node));
      else if (e.code === "Escape" && selection && !menuOpen && !ctxOpen) { // an open menu takes its own Esc
        const up = selection.levels.findLast((n) => n < selection.path.length && (!design || n >= 2)); // the stop above (a design canvas's: up to its frame)
        selection = selection.others?.length ? { ...selection, others: NONE } : up ? { ...selection, path: selection.path.slice(0, up) } : null; // several: back to the one clicked last
      } else if (e.code.startsWith("Arrow") && selection && mode !== "use" && !menuOpen && !ctxOpen && (e.target === document.body || e.target.ownerDocument !== document || el.contains(e.target))) (e.preventDefault(), nudge(e)); // in Use they are the page's; the Layers and a menu have their own
    }
  }

  // An arrow on the selection, the focus on the canvas or on a page (D8). An absolute or fixed
  // element goes 1 px that way (Shift 1rem) by the sides it declares (Style.move), each press a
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
        const parent = nodes[0].path.slice(t.path.length, -1).reduce((n, i) => n?.kids.find((c) => c.path.at(-1) === i), t);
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
    const [{ key: k, path }, [dx, dy]] = [selection, { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code]];
    const variation = !frames.find((f) => f.key === k)?.source;
    if (selectedAll.length > 1) return void (stepping || nudgeAll(k, variation, dx + dy));
    const op = frameRefs[k]?.beside([...path], variation, dx + dy);
    if (op === "free") {
      const [g, px] = [grip?.("move"), e.shiftKey ? 16 : 1];
      const values = g?.at([dx * px, dy * px], false, ["px", "px"]);
      if (values) g.live(values), g.done(values);
    } else if (op && !stepping) {
      stepping = true;
      await (variation ? orderLayers(k, op.parent, op.kids, op.moved) : moveLayer(k, op.from, op.to, op.index)).finally(() => (stepping = false));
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
  function select(e) {
    if (panning || e.button !== 0 || mode === "use" || mode === "page" || mode === "frame" || e.target.closest?.(".plate__head, .plate__edge, .sel__grip, .sel__size, .draw, .frame__edge, .design__field")) return;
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
    // The page with Alt (B1): its frame goes, nothing selected.
    const loose = editing && !design && frame && !e.shiftKey && plates.list.find((p) => p.shown.some((f) => f.key === frame.dataset.key))?.whole;
    if (loose && e.altKey && mode === "select" && !label) return void carry(e, { frame: frame.dataset.key });
    const hit = frame && (label || e.target.closest(".frame__hit")) && frameRefs[frame.dataset.key]?.pick(label ? undefined : e.clientX, e.clientY);
    if (!hit) return (selection = null);
    const { path, levels } = hit;
    if (e.shiftKey && label && selection && pickFrame(frame.dataset.key)) return;
    // A frame of a design canvas selected and a click out of it: as with nothing selected (Figma's).
    const cur = picks(frame.dataset.key) && !(design && selection.path.length === 2 && selection.path[1] !== path[1]) ? selection.path : null;
    const inside = cur?.every((v, i) => v === path[i]);
    const at = cur ? levels.findLastIndex((n) => n <= cur.length) : design ? 2 : 1;
    const depth = e.ctrlKey || e.metaKey ? path.length : label ? levels[0] : inside ? Math.min(cur.length + (e.detail > 1), path.length) : levels[Math.min(at, levels.length - 1)];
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

  // Past 3 px of the press (D10) the selection follows the pointer in its frame (Frame.lift; not
  // <body>); the drop moves it (`moveLayer`) or, on a variation, orders it among its siblings
  // (`orderLayers`); Esc puts it back. Where nothing goes the cursor says no and the drop writes nothing.
  // An absolute or fixed one follows the pointer by its sides instead, written by the frame on the drop (D13).
  // With several selected (`many`: {one: the selection a click there makes, under: the path under
  // the pointer}) the pressed one follows the pointer and the drop takes them all there, side by
  // side in the file's order (`moveAll`), or, on a variation, as one block among their siblings
  // (`orderAll`; of different parents: refused); nothing goes into one of them.
  let refused = $state(false);
  function lift(e, many = null) {
    const [k, x0, y0, nodes] = [selection.key, e.clientX, e.clientY, many && group()];
    const path = nodes ? nodes.find((n) => n.path.every((v, i) => v === many.under[i])).path : selection.path;
    const variation = !frames.find((f) => f.key === k)?.source;
    const apart = nodes && variation && new Set(nodes.map((n) => n.path.slice(0, -1).join())).size > 1;
    let held = null;
    const move = (e) => {
      if (!held && Math.hypot(e.clientX - x0, e.clientY - y0) < 3) return;
      held ??= frameRefs[k]?.lift([...path], variation, x0, y0, nodes?.map((n) => n.path)) ?? (stop(), null);
      if (held) refused = !held.to(e.clientX, e.clientY, e) || apart;
    };
    const stop = () => ((refused = false), [["pointermove", move], ["pointerup", up], ["keydown", esc, true]].forEach(([n, f, c]) => removeEventListener(n, f, c)));
    const up = async () => {
      stop();
      if (nodes && !held) return void (selection = many.one);
      if (apart) return void held.back();
      const op = held?.drop(); // the page stays as dropped; a refused write puts it back
      if (!op) return;
      if (nodes && variation) return void ((await orderAll(k, op.parent, op.kids.filter((n) => !among(nodes, n)), op.parent.kids.filter((n) => among(nodes, n)), op.kids.slice(0, op.moved).filter((n) => !among(nodes, n)).length)) !== undefined && held.back());
      if (nodes) return held.back(), void moveAll(k, nodes, op.to, op.index, k); // the pressed one back, then all of them, no frame painted between
      const hit = !variation && frameRefs[k]?.at(op.path);
      if (hit) selection = { key: k, ...hit, ...keepAlso(k) };
      if ((await (variation ? orderLayers(k, op.parent, op.kids, op.moved) : moveLayer(k, op.from, op.to, op.index, k))) === undefined) return;
      held.back();
      if (!variation) selectPath(k, path);
    };
    const esc = (e) => e.key === "Escape" && (stop(), held && (e.stopPropagation(), held.back()));
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("keydown", esc, true); // before the canvas's Esc, which selects the parent
  }

  // A plate pressed on its head, or a reference on its image, and taken past 3 px goes with the
  // pointer (screen px ÷ zoom), nothing written; its sides and middle stick within 4 screen px to
  // those of the other plates and references (`snap`, as the handles'; Ctrl: none), the guide
  // drawn. The release writes its data-x and data-y (canvas-edit's `moveTo`: one line, one undo
  // step); Esc puts it back.
  let guides = $state([]); // the magnet's lines while one is held, in plane px
  let dropped = null; // released: `held` goes when the canvas is read again
  // A frame of a plate that shows them all (B1: its bar pressed, or the page with Alt) goes the same
  // way inside its plate, its siblings' sides too in the magnet (not its plate's: that grows with
  // it); the release writes every width of the page from the corner (`edit-canvas` "place"), the
  // background grown to hold the frame where it lands, never shrunk.
  const boxes = (frame) => [...plates.list.filter((p) => !frame || frames.find((f) => f.key === frame)?.section !== p.section).map((p) => [{ section: p.section }, p.x, p.y, p.width, p.height]),
    ...placed.map((r) => [{ ref: r.key }, r.x, r.y, ...(sizes[r.key] ?? [0, 0])]),
    ...(frame ? shown.filter((f) => f.section === frames.find((g) => g.key === frame)?.section).map((f) => [{ frame: f.key }, f.x, f.y, f.width, heights[f.key] ?? VIEWPORT]) : [])]
    .map(([id, x, y, w, h]) => ({ ...id, left: x, top: y, right: x + w, bottom: y + h }));
  // The page's background in the file's px [x, y, w, h]: its frames, its data-size and `extra` boxes.
  function background(section, ...extra) {
    const own = frames.filter((f) => f.section === section);
    const rects = [...own.map((f) => [f.x, f.y, f.x + f.width, f.y + (heights[f.key] ?? VIEWPORT)]), ...(own[0].size ? [[own[0].ox, own[0].oy, own[0].ox + own[0].size[0], own[0].oy + own[0].size[1]]] : []), ...extra];
    const [l, t, r, b] = [0, 1, 2, 3].map((i) => (i < 2 ? Math.min : Math.max)(...rects.map((q) => q[i])));
    return [l, t, r - l, b - t];
  }
  function carry(e, id) {
    const [x0, y0] = [e.clientX, e.clientY];
    const own = (b) => b.section === id.section && b.ref === id.ref && b.frame === id.frame;
    const move = (e) => {
      if (!held && Math.hypot(e.clientX - x0, e.clientY - y0) < 3) return;
      held = { ...id, dx: Math.round((e.clientX - x0) / view.z), dy: Math.round((e.clientY - y0) / view.z) };
      const [all, me] = [boxes(id.frame), boxes(id.frame).find(own)];
      const hits = e.ctrlKey ? [] : [["left", "right", "top", "bottom"], ["top", "bottom", "left", "right"]].map(([lo, hi, a, b]) => {
        const lines = all.filter((o) => !own(o)).flatMap((o) => [o[lo], o[hi], (o[lo] + o[hi]) / 2].map((at) => ({ at, lo: o[a], hi: o[b] })));
        return [me[lo], me[hi], (me[lo] + me[hi]) / 2].map((v) => ({ v, ...snap(v, lines, 4 / view.z) })).filter((m) => m.guide).sort((p, q) => Math.abs(p.value - p.v) - Math.abs(q.value - q.v))[0];
      });
      hits.forEach((m, i) => m && (held[i ? "dy" : "dx"] += m.value - m.v));
      const b = boxes(id.frame).find(own);
      guides = hits.flatMap((m, i) => (!m ? [] : i ? [{ y1: m.value, y2: m.value, x1: Math.min(b.left, m.guide.lo), x2: Math.max(b.right, m.guide.hi) }]
        : [{ x1: m.value, x2: m.value, y1: Math.min(b.top, m.guide.lo), y2: Math.max(b.bottom, m.guide.hi) }]));
    };
    const stop = () => ((guides = []), [["pointermove", move], ["pointerup", up], ["keydown", esc, true]].forEach(([n, f, c]) => removeEventListener(n, f, c)));
    const up = async () => {
      stop();
      if (!held) return id.click?.();
      let r;
      if (id.frame) {
        const f = frames.find((g) => g.key === id.frame);
        const [x, y] = [Math.round(f.x + held.dx), Math.round(f.y + held.dy)];
        r = await window.bridge.editCanvas({ file: canvasFile, op: "place", line: f.line, src: f.src, places: [[f.width, x, y]], box: background(f.section, [x, y, x + f.width, y + (heights[f.key] ?? VIEWPORT)]) });
      } else {
        const f = id.ref ? refs.find((r) => r.key === id.ref) : frames.find((g) => g.section === id.section);
        r = await window.bridge.editCanvas({ file: canvasFile, op: "move", line: f.line, src: f.src, ref: !!id.ref, x: Math.round((f.ox ?? f.x) + held.dx), y: Math.round((f.oy ?? f.y) + held.dy) });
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
    const p = plates.list.find((q) => q.section === section);
    const [x0, y0, w0, h0] = [e.clientX, e.clientY, p.width, p.height];
    const move = (e) => {
      const [w, h] = [axis !== "y" ? w0 + (e.clientX - x0) / view.z : w0, axis !== "x" ? h0 + (e.clientY - y0) / view.z : h0];
      stretching = { section, w: Math.round(Math.max(p.fits[0], w)), h: Math.round(Math.max(p.fits[1], h)) };
    };
    const stop = () => [["pointermove", move], ["pointerup", up], ["keydown", esc, true]].forEach(([n, f, c]) => removeEventListener(n, f, c));
    const up = async () => {
      stop();
      if (!stretching) return;
      const f = frames.find((g) => g.section === section);
      const r = await window.bridge.editCanvas({ file: canvasFile, op: "place", line: f.line, src: f.src, places: [], box: [...p.base, stretching.w, stretching.h] });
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
    const box = el.getBoundingClientRect();
    // The range the width tops (≤) holds up to `hi`, one it floors (≥) from `lo`: rewritten once.
    const far = (f.spec.sense ?? (f.width < f.spec.source ? "max" : "min")) === "max" ? hi : lo;
    let next = null; // the pointer's last move, drawn at the next frame
    const move = (m) => {
      if (!next) requestAnimationFrame(() => {
        if (!next) return;
        const width = Math.min(hi, Math.max(lo, Math.round(f.width + (next.clientX - x0) / view.z)));
        if (!sizing && f.width !== f.spec.source) frameRefs[f.key]?.rerange(f.spec, f.width, far);
        sizing = { key: f.key, from: f.width, width, x: next.clientX - box.left, y: next.clientY - box.top };
        next = null;
      });
      next = m;
    };
    const back = () => ((next = null), frameRefs[f.key]?.rerange(), (sizing = null));
    const stop = () => [["pointermove", move], ["pointerup", up], ["keydown", esc, true]].forEach(([n, g, c]) => removeEventListener(n, g, c));
    const up = async () => {
      stop();
      if (next) sizing = { key: f.key, from: f.width, width: Math.min(hi, Math.max(lo, Math.round(f.width + (next.clientX - x0) / view.z))) }, (next = null); // a move not drawn yet
      if (!sizing || sizing.width === f.width) return back();
      const to = sizing.width, same = frames.filter((g) => g.src === f.src && g.width === f.width); // the width on every section of the page
      renames = Object.fromEntries(same.map((g) => [g.key, `${f.src}|${to}|${g.section}`]));
      for (const g of same) if (picked[g.section] === f.width) picked[g.section] = to;
      const r = await window.bridge.editCanvas({ file: canvasFile, op: "width", line: f.line, src: f.src, width: f.width, to });
      if (r.error) return (renames = null), back(), say(refusal(r.error));
      sized = true;
      await refresh().catch((err) => (back(), say(err.message)));
    };
    const esc = (k) => k.key === "Escape" && (stop(), k.stopPropagation(), back());
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("keydown", esc, true); // before the canvas's Esc, which selects the parent
  }

  // Page (D26): a drag on the canvas draws the new page's frame, in plane px; on the release its
  // name field opens on it (a click alone: a 1440 one), Enter makes the page there, Esc drops it.
  // Its width is the frame's; its height, as any page's, the content's.
  let draft = $state(null); // {x, y, w, h, naming?: name}
  const plane = (e) => { const r = el.getBoundingClientRect(); return [(e.clientX - r.left - view.x) / view.z, (e.clientY - r.top - view.y) / view.z]; };
  function draw(e) {
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x0, y0] = plane(e);
    draft = { x: x0, y: y0, w: 0, h: 0 };
    const move = (m) => {
      const [x1, y1] = plane(m);
      draft = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
    };
    const off = () => (removeEventListener("pointermove", move), removeEventListener("pointerup", up), removeEventListener("pointercancel", cancel), (drawStop = null));
    const cancel = (drawStop = () => (off(), (draft = null)));
    const up = () => {
      off();
      const click = draft.w * view.z < 8;
      const w = click ? 1440 : Math.min(3840, Math.max(100, Math.round(draft.w)));
      const pages = new Set([...list.canvases.flatMap((c) => c.pages), ...list.outside]);
      let n = 1;
      while (pages.has(`page-${n}.html`)) n++;
      draft = { ...draft, w, h: click ? VIEWPORT : Math.max(draft.h, 1), naming: `page-${n}` };
      mode = "select";
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", cancel);
  }
  let drawStop = null; // a drag of Page on its way: Esc or a cancel drops it
  async function drawn(name) {
    const d = draft;
    if (!d?.naming) return;
    draft = null;
    if (!name.trim()) return;
    const { x, y } = plates.unshift(d);
    const r = await window.bridge.editCanvases({ op: "page", file: canvasFile, name, width: d.w, x: Math.round(x), y: Math.round(y) });
    if (r.error) return say(refusal(r.error));
    if (r.moved) say(`${r.moved.from ?? "The canvas"} moved to ${r.moved.created}`);
  }

  // The Page section's breakpoints (D6): the frame menu's Make primary and Remove breakpoint on the
  // page's plate; "height" sets a width's Height (H3: px Fixed, null Auto) on every canvas.
  export async function pageWidth(section, op, width, height) {
    const f = frames.find((g) => g.section === section);
    const r = f && (await window.bridge.editCanvas({ file: canvasFile, op, line: f.line, src: f.src, width, height }));
    if (r?.error) say(refusal(r.error));
  }
  // Duplicate page (B3): `<src>-copy.html` beside it, its frames like the original's.
  async function duplicate(src) {
    ctxMenu.hidePopover();
    const r = await window.bridge.editCanvases({ op: "duplicate", file: canvasFile, src });
    if (r.error) say(refusal(r.error));
    else if (r.moved) say(`${r.moved.from ?? "The canvas"} moved to ${r.moved.created}`);
  }

  // Hand (or space) + drag pans; with Select, a plate's head or a reference is carried.
  function down(e) {
    if (editing && mode === "page" && e.button === 0 && !panning) draw(e);
    else if (editing && mode === "frame" && design && e.button === 0 && !panning) drawFrame(e);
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
</script>

<svelte:window onkeydown={key} onkeyup={key} onblur={() => ((space = false), (alt = false))} />

<div
  class="canvas"
  class:is-space={panning}
  class:is-dragging={drag}
  class:is-refused={refused}
  class:is-sizing={sizing}
  data-fitted={fitted}
  data-canvas={canvasFile}
  data-mode={mode}
  data-view="{view.x} {view.y} {view.z}"
  {@attach (node) => ((el = node), node.addEventListener("wheel", wheel, { passive: false }), node.addEventListener("mousedown", select))}
  onpointerdown={down}
  onpointermove={move}
  onpointerup={() => (drag = null)}
  oncontextmenu={context}
  role="application"
>
  <div
    class="canvas__plane"
    class:is-fresh={fresh}
    style:transform="translate({view.x}px, {view.y}px) scale({view.z})"
    style:--z={view.z}
    style:--u="min({1 / view.z}rem, {CAP / 16}rem)"
  >
    {#each design ? [] : plates.list as p (p.section)}
      {@const more = p.all.length - p.shown.length}
      <div class="plate" class:is-active={p.section === activeSection} class:is-selected={selection?.page && p.shown.some((f) => f.key === selection.key)} class:is-stretched={stretching?.section === p.section} data-section={p.section}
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
    {#each placed as r (r.key)}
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
      <Frame {...f} span={p.spans[f.width] ?? spans(f.spec.widths, f.spec)[f.width]} active={f.key === active} onadd={editing && !design ? (b) => addMenu(f.key, b) : null} bind:this={frameRefs[f.key]} bind:height={heights[f.key]} onwheel={wheel} onkey={key} edge={editing && mode === "select" && !design} sizing={sizing?.key === f.key}
        selected={on ? selection.path : null} others={on ? selection.others ?? NONE : NONE} picked={twin} grip={twin ? null : grip}
        hovered={selection?.key === f.key && hovered?.key === f.key ? hovered.path : null} using={mode === "use"} zoom={view.z} {modes} alt={alt && selection?.key === f.key} />
      {/each}
    {/each}
    {#if design}<Design frames={design.frames} selected={selection?.key === design.key && selection.path.length === 2 ? selection.path[1] : null} onrename={editing ? frameRename : null} />{/if}
    {#if draft}
      <div class="draw" style:left="{draft.x}px" style:top="{draft.y}px" style:width="{draft.w}px" style:height="{draft.h}px">
        {#if draft.naming}
          <input class="draw__name" value={draft.naming} aria-label="Page name" spellcheck="false" {@attach (n) => (n.focus(), n.select())}
            onkeydown={(e) => (e.stopPropagation(), e.key === "Enter" ? drawn(e.currentTarget.value) : e.key === "Escape" && (draft = null))} onblur={(e) => document.hasFocus() && drawn(e.currentTarget.value)} />
        {/if}
      </div>
    {/if}
    {#each guides as l, i (i)}
      <i class="line" class:is-v={l.x1 === l.x2} style:left="{l.x1}px" style:top="{l.y1}px" style:width="{l.x2 - l.x1}px" style:height="{l.y2 - l.y1}px"></i>
    {/each}
  </div>
  {#if sizing?.x != null}<output class="canvas__width" style:left="{sizing.x}px" style:top="{sizing.y}px">{sizing.width}</output>{/if}
</div>

{#if notice}<p class="notice" role="status">{notice}</p>{/if}

<!-- zoom: small, in the canvas color, so it does not pull the eye -->
<div class="zoom">
  <button class="zoom__step" aria-label="Zoom out" title="Zoom out" onclick={() => zoomStep(-1)}><Icon name="minus" /></button>
  <span class="zoom__value" data-zoom={view.z}>{Math.round(view.z * 100)}%</span>
  <button class="zoom__step" aria-label="Zoom in" title="Zoom in" onclick={() => zoomStep(1)}><Icon name="plus" /></button>
</div>

<!-- tool dock, only for a folder in the format (D22): per button the tool picked last, named over
     it on hover, and a caret that opens its menu (as Figma's); then the views -->
{#if editing && placing.at}
<!-- a variation made in place (D13): its name, Cancel and Done, in the dock's place -->
<div class="place" role="toolbar" aria-label="New variant" data-place={placing.at.block}>
  <Icon name="diamonds-four" />
  <span class="place__block">{placing.at.block} /</span>
  <input class="place__name" data-place-name value={placing.at.name} aria-label="Variant name" spellcheck="false" bind:this={placeName}
    onkeydown={(e) => e.key === "Enter" && closePlace(true)} />
  <button class="place__button" data-place-cancel onclick={() => closePlace(false)}>Cancel</button>
  <button class="place__button place__button--done" data-place-done onclick={() => closePlace(true)}>Done</button>
</div>
{:else if editing}
<div class="dock" role="toolbar" aria-label="Tools">
  {#each tools as [t, icon, name, k], g (g)}
    <button class="dock__tool" style:anchor-name="--dock-{g}" data-tool={t} aria-pressed={t === now} aria-label={k ? `${name} (${k})` : name}
      onclick={() => use(g)} oncontextmenu={(e) => addEvery(e, t)}>
      {#if !menuOpen}<span class="dock__tip">{name.toUpperCase()}{k ? ` (${k})` : ""}</span>{/if}
      <Icon name={icon} />
    </button>
    {#if dock[g].length > 1}
      <button class="dock__caret" class:is-open={menuOpen && menuOf === g} popovertarget="dock-tools" aria-haspopup="menu" aria-expanded={menuOpen && menuOf === g}
        aria-label="More tools" title={dock[g].map(([, , n]) => n).join(", ")} onclick={(e) => (menuOpen && menuOf !== g && e.preventDefault(), (menuOf = g))}>
        <Icon name="caret-down" />
      </button>
    {/if}
  {/each}
  {#if !design}
  <span class="dock__divider"></span>
  <div class="dock__group" role="group" aria-label="View">
    <button class="dock__view" aria-pressed={!side} aria-label="Single" title="Single: one breakpoint per page" onclick={() => (side = false)}><Icon name="square" /></button>
    <button class="dock__view" aria-pressed={side} aria-label="Side by side" title="Side by side: every breakpoint" onclick={() => (side = true)}><Icon name="columns" /></button>
  </div>
  {/if}
</div>
{/if}
<div class="dock__menu canvas__menu" id="dock-tools" popover role="menu" aria-label="Tools" style:position-anchor="--dock-{menuOf}" bind:this={menu} ontoggle={(e) => (menuOpen = e.newState === "open")}>
  {#each dock[menuOf] as [t, icon, name, k], i (t)}
    <button class="dock__item" role="menuitemradio" aria-checked={tools[menuOf][0] === t} onclick={() => (menu.hidePopover(), use(menuOf, i))}>
      <span class="dock__check">{#if tools[menuOf][0] === t}<Icon name="check" />{/if}</span>
      <Icon name={icon} />
      <span class="dock__name">{name}</span>
      <span class="dock__key">{k}</span>
    </button>
  {/each}
</div>

<!-- right-button menu: the frame's or the plate's actions, and the widths to add beside it -->
<div class="ctx" popover role="presentation" bind:this={ctxMenu} style:left="{ctx?.x ?? 0}px" style:top="{ctx?.y ?? 0}px"
  ontoggle={(e) => (ctxOpen = e.newState === "open")}>
  {#if ctx?.actions}
    {#snippet item(a, sub)}
      {#if a.divide}<span class="ctx__divider"></span>{/if}
      {#if a.items}
        <button class="dock__item" class:is-open={ctx.open === a.name} role="menuitem" aria-haspopup="menu" aria-expanded={ctx.open === a.name} onclick={() => (ctx.open = a.name)} onpointerenter={() => (ctx.open = a.name)}>
          <span></span><Icon name={a.icon} /><span class="dock__name">{a.name}</span><Icon name="caret-right" />
        </button>
      {:else}
        <button class="dock__item" role="menuitem" disabled={a.disabled} onclick={() => (ctxMenu.hidePopover(), a.run())} onpointerenter={() => sub || (ctx.open = null)}>
          <span></span>{#if a.icon}<Icon name={a.icon} />{:else}<span class="ctx__blank"></span>{/if}<span class="dock__name">{a.name}</span>
        </button>
      {/if}
    {/snippet}
    <div class="dock__menu canvas__menu ctx__panel" role="menu" aria-label={ctx.note}>
      <p class="ctx__note">{ctx.note}</p>
      {#each ctx.actions as a (a.name)}{@render item(a, false)}{/each}
    </div>
    <!-- an action with `items` opens them beside it, as Add breakpoint does -->
    {#each ctx.actions.filter((a) => a.items && a.name === ctx.open) as open (open.name)}
      <div class="dock__menu canvas__menu ctx__panel ctx__widths" role="menu" aria-label={open.name}>
        {#each open.items as a (a.name)}{@render item(a, true)}{/each}
      </div>
    {/each}
  {:else if ctx}
    {#if !ctx.only}
      <div class="dock__menu canvas__menu ctx__panel" role="menu" aria-label="Breakpoint">
        <p class="ctx__note">{ctxFrame ? `${kind(ctxFrame.width)[0]} ${ctxFrame.width} of ${ctxFrame.src}` : ctxFrames[0]?.src}</p>
        <button class="dock__item" class:is-open={ctx.sub} role="menuitem" aria-haspopup="menu" aria-expanded={ctx.sub} onclick={() => (ctx.sub = true)} onpointerenter={() => (ctx.sub = true)}>
          <span></span><Icon name="plus" /><span class="dock__name">Add breakpoint</span><Icon name="caret-right" />
        </button>
        {#if ctxFrame}
          <button class="dock__item" role="menuitem" disabled={ctxFrame.source} onclick={() => editCanvas("source", ctxFrame.width)} onpointerenter={() => (ctx.sub = false)}>
            <span></span><Icon name="star" /><span class="dock__name">{ctxFrame.source ? "The primary" : "Make primary"}</span>
          </button>
        {/if}
        {#each switches as to (to)}
          <button class="dock__item" role="menuitem" onclick={() => editCanvas("sense", undefined, to)} onpointerenter={() => (ctx.sub = false)}>
            <span></span><Icon name="arrows-left-right" /><span class="dock__name">Switch to {to === "max" ? "≤" : "≥"}</span>
          </button>
        {/each}
        {#if !ctxFrame && !ctxGroup}
          <span class="ctx__divider"></span>
          <button class="dock__item" role="menuitem" onclick={() => duplicate(ctxFrames[0].src)} onpointerenter={() => (ctx.sub = false)}>
            <span></span><Icon name="copy" /><span class="dock__name">Duplicate page</span>
          </button>
        {/if}
        <!-- a page let loose (B1): back in a row, the background as large as its frames -->
        {#if !ctxFrame && (ctxFrames[0]?.loose || ctxFrames[0]?.size)}
          <span class="ctx__divider"></span>
          <button class="dock__item" role="menuitem" onclick={() => editCanvas("tidy")} onpointerenter={() => (ctx.sub = false)}>
            <span></span><Icon name="grid-four" /><span class="dock__name">Tidy up</span>
          </button>
        {/if}
        {#if ctxFrame}
          <span class="ctx__divider"></span>
          <button class="dock__item ctx__danger" role="menuitem" disabled={ctxFrame.source} title={ctxFrame.source ? "The primary stays: make another width primary first" : ""}
            onclick={() => editCanvas("remove", ctxFrame.width)} onpointerenter={() => (ctx.sub = false)}>
            <span></span><Icon name="x" /><span class="dock__name">Remove breakpoint</span>
          </button>
        {/if}
      </div>
    {/if}
    {#if ctx.sub}
      <div class="dock__menu canvas__menu ctx__panel ctx__widths" role="menu" aria-label="Add breakpoint">
        {#if first}
          <p class="ctx__note">First breakpoint of {ctxFrames[0].src}</p>
          <div class="ctx__sense" role="group" aria-label="Sense">
            {#each [["max", "≤ Max width"], ["min", "≥ Min width"]] as [v, name] (v)}
              <button class="ctx__sense-option" aria-pressed={ctx.sense === v} onclick={() => (ctx.sense = v)}>{name}</button>
            {/each}
          </div>
        {/if}
        {#each WIDTHS as w (w)}
          {@const has = ctxFrames.some((f) => f.width === w)}
          {@const [at, covers] = offer(w, has)}
          <button class="dock__item" role="menuitem" disabled={has} title="{kind(w)[0]} {w}" onclick={() => editCanvas("add", w)}>
            <span></span><span></span><span class="dock__name ctx__mono">{at}</span><span class="dock__key ctx__mono">{covers}</span>
          </button>
        {/each}
        <span class="ctx__divider"></span>
        {#if ctx.other}
          <!-- svelte-ignore a11y_autofocus -->
          <input class="ctx__other" type="number" min="200" max="3840" step="1" placeholder="200–3840, Enter" aria-label="Other width" autofocus onkeydown={other} />
        {:else}
          <button class="dock__item" role="menuitem" onclick={() => (ctx.other = true)}><span></span><span></span><span class="dock__name">Other width…</span></button>
        {/if}
        {#if first}<p class="ctx__note ctx__foot">The next breakpoints follow this sense.</p>{/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .canvas {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
  }

  .canvas.is-space {
    cursor: grab;
  }

  .canvas.is-dragging {
    cursor: grabbing;
  }

  .canvas.is-refused,
  .canvas.is-refused :global(*) {
    cursor: not-allowed;
  }

  .canvas.is-sizing,
  .canvas.is-sizing :global(*) {
    cursor: ew-resize;
  }

  /* The width in the hand, by the pointer (D13) */
  .canvas__width {
    position: absolute;
    z-index: 1;
    margin: 1rem 0 0 1rem;
    padding: 0.1875rem 0.5rem;
    border-radius: var(--radius-pill);
    background: var(--accent);
    color: var(--on-accent);
    font: 600 0.625rem / 1.2 var(--font-ui);
    white-space: nowrap;
    pointer-events: none;
  }

  .canvas[data-mode="page"],
  .canvas[data-mode="frame"] {
    cursor: crosshair;
  }

  /* Page drawn (D26): its frame as the pointer goes, then its name field on its top edge */
  .draw {
    position: absolute;
    box-shadow: inset 0 0 0 calc(1.5px / var(--z)) var(--accent);
    background: rgb(255 255 255 / 40%);
  }

  .draw__name {
    position: absolute;
    bottom: 100%;
    left: 0;
    width: calc(12 * var(--u));
    height: calc(2 * var(--u));
    margin-bottom: calc(0.5 * var(--u));
    padding: 0 calc(0.375 * var(--u));
    border-radius: calc(0.375 * var(--u));
    background: var(--chrome);
    box-shadow: 0 0 0 calc(1px / var(--z)) var(--accent);
    color: var(--text);
    font: 600 calc(1 * var(--u)) / 1 var(--font-ui);
  }

  /* While panning, the pointer belongs to the canvas, not to the pages nor the selection's handles. */
  .canvas.is-space :global(:is(iframe, .sel__grip, .sel__size)) {
    pointer-events: none;
  }

  .canvas__plane {
    position: absolute;
    top: 0;
    left: 0;
    transform-origin: 0 0;
    will-change: transform;
  }

  .canvas__plane.is-fresh {
    will-change: auto;
  }

  /* plate: a page (a <section> of .canvas.html) holding its widths; the active one a raised tile,
     the others only their outline. In --u, a rem of chrome at screen size (down to 1/6 zoom). */
  .plate {
    position: absolute;
    border-radius: calc(1.25 * var(--u));
    background: var(--canvas);
    box-shadow: inset 0 0 0 calc(1px / var(--z)) var(--outline);
  }

  .plate.is-active {
    background: var(--chrome);
    box-shadow: 0 calc(0.25 * var(--u)) calc(1 * var(--u)) rgb(0 0 0 / 8%), 0 0 0 calc(1px / var(--z)) rgb(0 0 0 / 6%);
  }

  /* the page selected (D6): its plate outlined in the accent */
  .plate.is-selected {
    box-shadow: 0 calc(0.25 * var(--u)) calc(1 * var(--u)) rgb(0 0 0 / 8%), 0 0 0 calc(1.5px / var(--z)) var(--accent);
  }

  /* The background's borders (B1): strips across its right and bottom edges and their corner; the
     edge in the accent under the pointer or held, as the frame's (C2) */
  /* above the plates after it: a background grown over another page keeps its border */
  .plate__edge {
    position: absolute;
    z-index: 1;
    right: calc(-0.25 * var(--u));
    bottom: calc(-0.25 * var(--u));
    width: calc(0.5 * var(--u));
    height: calc(0.5 * var(--u));
  }

  .plate__edge--x {
    top: 0;
    cursor: ew-resize;
  }

  .plate__edge--y {
    left: 0;
    cursor: ns-resize;
  }

  .plate__edge--xy {
    width: calc(0.75 * var(--u));
    height: calc(0.75 * var(--u));
    cursor: nwse-resize;
  }

  .plate__edge--x::after,
  .plate__edge--y::after {
    position: absolute;
    inset: 0;
    background: var(--accent);
    opacity: 0;
    content: "";
  }

  .plate__edge--x::after {
    left: 50%;
    width: calc(2px / var(--z));
    transform: translateX(-50%);
  }

  .plate__edge--y::after {
    top: 50%;
    height: calc(2px / var(--z));
    transform: translateY(-50%);
  }

  .plate__edge:hover::after,
  .plate.is-stretched .plate__edge::after {
    opacity: 1;
  }

  .plate__head {
    display: flex;
    align-items: center;
    gap: calc(0.5 * var(--u));
    height: calc(2 * var(--u));
    margin: calc(0.5 * var(--u)) calc(0.75 * var(--u)) 0;
    padding-left: calc(0.25 * var(--u));
    color: var(--text);
    font: 600 calc(1 * var(--u)) / 1 var(--font-ui);
    letter-spacing: -0.01em;
    white-space: nowrap;
    --icon-size: calc(0.875 * var(--u));
  }

  .plate__name {
    overflow: hidden;
    min-width: 0;
    text-overflow: ellipsis;
  }

  .plate__more {
    flex: 0 99 auto;
    overflow: hidden;
    min-width: 0;
    color: var(--text-weak);
    text-overflow: ellipsis;
    font-size: calc(0.75 * var(--u));
    font-weight: 400;
    letter-spacing: 0;
  }

  .plate__fold {
    display: grid;
    flex: none;
    place-items: center;
    width: calc(1.75 * var(--u));
    height: calc(1.75 * var(--u));
    margin-left: auto;
    border-radius: calc(0.5 * var(--u));
    color: var(--text-weak);
    transition: background-color var(--transition), color var(--transition);
  }

  .plate__fold:hover {
    background: var(--control);
    color: var(--text);
  }

  /* tool dock: a black island floating at the bottom of the canvas; the active tool and its caret */
  /* the bar of a variation made in place: magenta, where the dock is */
  .place {
    position: absolute;
    bottom: 0.75rem;
    left: 50%;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.25rem 0.25rem 0.25rem 0.75rem;
    border-radius: 0.75rem;
    background: var(--component);
    color: white;
    font-size: 0.8125rem;
    transform: translateX(-50%);
    --icon-size: 1rem;
  }

  .place__name {
    width: 9rem;
    height: 1.75rem;
    padding: 0 0.5rem;
    border: 0;
    border-radius: 0.5rem;
    background: rgb(255 255 255 / 18%);
    color: inherit;
    font: inherit;
  }

  .place__name:focus-visible,
  .place__button:focus-visible {
    outline: 2px solid white;
    outline-offset: 1px;
  }

  .place__button {
    height: 1.75rem;
    padding: 0 0.75rem;
    border: 0;
    border-radius: 0.5rem;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .place__button--done {
    background: white;
    color: var(--component);
    font-weight: 600;
  }

  .dock {
    anchor-name: --dock;
    position: absolute;
    bottom: 0.75rem;
    left: 50%;
    display: flex;
    align-items: center;
    gap: 0.125rem;
    padding: 0.1875rem;
    border-radius: 0.9375rem; /* the tool and the caret inside: 0.9375 − 0.1875 = 0.75rem */
    background: var(--island);
    box-shadow: 0 0 0 1px var(--island-edge);
    color: var(--on-island-weak);
    transform: translateX(-50%);
    --icon-size: 1rem;
  }

  /* tool of the dock; the pressed one veiled */
  .dock__tool {
    position: relative;
    display: grid;
    place-items: center;
    width: 2rem;
    height: 1.75rem;
    border-radius: 0.75rem;
    transition: background-color var(--transition), color var(--transition);
  }

  .dock__tool:hover {
    color: var(--on-island);
  }

  .dock__tool[aria-pressed="true"] {
    background: var(--veil);
    color: var(--on-island);
  }

  /* caret: opens the tools menu; veiled while it is open */
  .dock__caret {
    display: grid;
    place-items: center;
    width: 1rem;
    height: 1.75rem;
    border-radius: 0.75rem;
    transition: background-color var(--transition), color var(--transition);
    --icon-size: 0.625rem;
  }

  .dock__caret:hover,
  .dock__caret.is-open {
    color: var(--on-island);
  }

  .dock__caret.is-open {
    background: var(--veil);
  }

  .dock__divider {
    width: 1px;
    height: 1rem;
    margin: 0 0.25rem;
    background: var(--veil);
  }

  /* views: a veiled track, the pressed one cut back to the black */
  .dock__group {
    display: flex;
    padding: 0.125rem;
    border-radius: 0.75rem; /* the views inside: 0.75 − 0.125 = 0.625rem */
    background: var(--veil);
  }

  .dock__view {
    display: grid;
    place-items: center;
    width: 1.75rem;
    height: 1.5rem;
    border-radius: 0.625rem;
    transition: background-color var(--transition), color var(--transition);
  }

  .dock__view:hover {
    color: var(--on-island);
  }

  /* a view with its name (Read, Edit) */
  .dock__view[aria-pressed="true"] {
    background: var(--island);
    color: var(--on-island);
  }

  /* tools menu (base.css): above the dock, from its left edge */
  .canvas__menu {
    position-anchor: --dock;
    inset: auto;
    bottom: anchor(top);
    left: anchor(left);
    margin: 0 0 0.5rem;
  }

  /* right-button menu: a clear top-layer box at the pointer holding the island panels side by side */
  .ctx {
    position: fixed;
    inset: auto;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    overflow: visible;
  }

  .ctx:popover-open {
    display: flex;
    align-items: flex-start;
    gap: 0.25rem;
  }

  .ctx__panel {
    position: static;
    min-width: 12rem;
    margin: 0;
  }

  .ctx__widths {
    width: 12rem;
  }

  .ctx__mono {
    font-family: var(--font-mono);
  }

  /* the first breakpoint's sense: two segments, the chosen one lit */
  .ctx__sense {
    display: flex;
    gap: 0.125rem;
    margin: 0 0 0.25rem;
    padding: 0.125rem;
    border-radius: 0.5rem;
    box-shadow: inset 0 0 0 1px var(--veil);
  }

  .ctx__sense-option {
    flex: 1;
    min-width: 0;
    height: 1.5rem;
    padding: 0 0.375rem;
    text-align: center;
    white-space: nowrap;
    border-radius: 0.375rem;
    color: var(--on-island-weak);
    font-size: 0.75rem;
    transition: background-color var(--transition), color var(--transition);
  }

  .ctx__sense-option:hover,
  .ctx__sense-option[aria-pressed="true"] {
    color: var(--on-island);
  }

  .ctx__sense-option[aria-pressed="true"] {
    background: var(--veil);
  }

  .ctx__note {
    padding: 0.375rem 0.5rem 0.25rem;
    color: var(--on-island-weak);
    font-size: 0.6875rem;
  }

  .ctx__foot {
    padding: 0.25rem 0.5rem;
    line-height: 1.4;
    white-space: normal;
  }

  .ctx__danger:not(:disabled) {
    color: var(--danger);
  }

  .ctx__other {
    width: 100%;
    height: 1.75rem;
    padding: 0 0.5rem;
    border-radius: 0.5rem;
    background: var(--veil);
    color: var(--on-island);
    font-size: 0.75rem;
  }

  /* name and key of the active tool, over it while the pointer or the focus is on it (as Figma's) */
  .dock__tip,
  .notice {
    position: absolute;
    left: 50%;
    border-radius: 0.4375rem;
    background: var(--island);
    box-shadow: 0 0 0 1px var(--island-edge);
    color: var(--on-island);
    white-space: nowrap;
    transform: translateX(-50%);
  }

  .dock__tip {
    bottom: calc(100% + 0.5rem);
    padding: 0.25rem 0.4375rem;
    font: 400 0.625rem / 1 var(--font-mono);
    letter-spacing: 0.04em;
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--transition);
  }

  .dock__tool:hover .dock__tip,
  .dock__tool:focus-visible .dock__tip {
    opacity: 1;
  }

  /* notice: one short line above the dock and its tip (undo, redo, a refusal) */
  .notice {
    bottom: 5rem;
    padding: 0.375rem 0.75rem;
    font-size: 0.75rem;
    font-weight: 500;
  }

  /* zoom of the canvas: in its bottom right corner, a − and a + on the sides of the value */
  .zoom {
    position: absolute;
    right: 0.75rem;
    bottom: 0.75rem;
    display: flex;
    align-items: center;
    height: 1.5rem;
    padding: 0 0.125rem;
    border-radius: var(--radius-field);
    background: var(--canvas);
    box-shadow: inset 0 0 0 1px var(--outline);
    color: var(--text-weak);
    --icon-size: 0.625rem;
  }

  .zoom__step {
    display: grid;
    place-items: center;
    width: 1.25rem;
    height: 1.25rem;
    border-radius: var(--radius-pill);
    transition: color var(--transition);
  }

  .zoom__step:hover {
    color: var(--text);
  }

  .zoom__value {
    min-width: 2.25rem;
    font: 400 0.625rem / 1 var(--font-mono);
    text-align: center;
  }

  /* Reference image (a Figma export, a print) at its real size. */
  .ref {
    position: absolute;
    margin: 0;
  }

  .ref img {
    display: block;
    outline: calc(1px / var(--z)) solid var(--line);
  }

  /* The magnet's guide while a plate or a reference is carried: Frame's hairline in --guide. */
  .line {
    position: absolute;
    border: 0 solid var(--guide);
    border-top-width: calc(1px / var(--z));
    pointer-events: none;
  }

  .line.is-v {
    border-top-width: 0;
    border-left-width: calc(1px / var(--z));
  }
</style>
