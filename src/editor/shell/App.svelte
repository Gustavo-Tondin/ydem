<script>
  import { tick, untrack } from "svelte";
  import { Canvas } from "../features/canvas/index.js";
  import { CodeView } from "../features/code/index.js";
  import { ConvertNotice } from "../features/convert/index.js";
  import Icon from "../ui/Icon.svelte";
  import { Components, componentAt, library, multiEdit, readLibrary } from "../features/components/index.js";
  import { Layers } from "../features/layers/index.js";
  import { StylePanel, StyleEdit } from "../features/style/index.js";
  import TitleBar from "./TitleBar.svelte";
  import { VariablesTable } from "../features/tokens/index.js";
  import Assets from "./Assets.svelte";
  import { kind, mark } from "../ui/breakpoint.js";
  import { spans } from "../../core/format/index.js";
  import { LEFT, RIGHT } from "../registry.js";

  // The tile's corners concentric to the window's, when the compositor says its radius (niri);
  // anything but a number (an older main under a hot-reloaded editor) keeps the design's.
  window.bridge.getInfo().then(({ radius }) => Number.isFinite(radius) && document.documentElement.style.setProperty("--radius-window", `max(0px, calc(${radius}px - var(--gutter)))`));

  // A folder in the format is edited; any other is only viewed (decision 5): pages, layers,
  // selection, zoom and Code, nothing written, no script run. Asked again at each change on disk
  // (the AI may put the folder in the format or take it out). {access, count} | null until known.
  let access = $state(null);
  const editing = $derived(access?.access === "edit");
  const readAccess = () => window.bridge.getAccess().then((a) => (access = a), (e) => console.warn(e.message));
  readAccess();

  let canvas = $state();
  let canvasFile = $state(); // the file of the canvas on screen
  let list = $state({ canvases: [], outside: [] });
  const current = $derived(list.canvases.find((c) => c.file === canvasFile));
  // The canvases themselves (D13, canvas-lista.html): `+` names a new one, a double click
  // renames, the right button on a page of Layers moves, copies or takes it off, and a page on no
  // canvas goes on one. `naming`: {file (null: a new one), value, then?: {src, move}} while typed.
  let naming = $state(null);
  const canvasEdit = async (edit) => {
    const r = await window.bridge.editCanvases(edit);
    if (r.error) canvas.say(r.error);
    else if (r.moved) canvas.say(`${r.moved.from ?? "The canvas"} moved to ${r.moved.created}`);
    return r;
  };
  // `src`: a page, or several (one write per canvas, so one undo step).
  const pageOp = (op, src, c) => canvasEdit(op === "move" ? { op, file: canvasFile, to: c.file, src } : { op, file: c.file, src })
    .then((r) => r.error || r.moved || canvas.say(`${[src].flat().length > 1 ? `${src.length} pages` : src} ${{ move: "moved to", add: "added to", remove: "taken off" }[op]} ${c.name}`));
  // Not on a canvas: a click picks a page, Shift the range from the last one, Ctrl one more or one
  // less; the right button, the + and a drag take the picked ones when the row is one of them.
  let picked = $state([]);
  let anchor = null;
  function pick(src, e) {
    const all = list.outside, at = all.indexOf(src), from = Math.max(0, all.indexOf(anchor));
    if (e.shiftKey && anchor) return (picked = all.slice(Math.min(from, at), Math.max(from, at) + 1));
    anchor = src;
    picked = e.ctrlKey || e.metaKey ? (picked.includes(src) ? picked.filter((s) => s !== src) : [...picked, src]) : [src];
  }
  const group = (src) => (picked.includes(src) ? picked.filter((s) => list.outside.includes(s)) : [src]);
  // A page dragged onto a canvas of the list (D13; canvas-lista.html, 3): from Layers it moves
  // there, with Ctrl a copy; from Not on a canvas, it and the picked ones go on it. Past 4 px the
  // row follows (the panel holds the pointer, so the click after it lands on none); a canvas
  // that has one of them already takes none. Esc drops nothing.
  let carry = $state.raw(null); // {srcs, op: "move" | "add", x, y, on, to: canvas, copy}
  function carryDown(e, srcs, op) {
    if (e.button === 0 && editing) carry = { srcs, op, x: e.clientX, y: e.clientY, on: false, to: null, copy: false };
  }
  function carryMove(e) {
    if (!carry || (!carry.on && Math.hypot(e.clientX - carry.x, e.clientY - carry.y) < 4)) return;
    if (!carry.on) e.currentTarget.setPointerCapture(e.pointerId);
    const file = document.elementFromPoint(e.clientX, e.clientY)?.closest(".panel__row--canvas")?.dataset.file;
    const to = list.canvases.find((c) => c.file === file && !c.design && !carry.srcs.some((s) => c.pages.includes(s)));
    carry = { ...carry, on: true, to, copy: e.ctrlKey || e.metaKey };
  }
  function carryUp() {
    const c = carry;
    carry = null;
    if (c?.on && c.to) pageOp(c.op === "move" && !c.copy ? "move" : "add", c.op === "move" ? c.srcs[0] : c.srcs, c.to);
  }
  const carryKey = (e) => {
    if (!carry?.on) return;
    if (e.key === "Escape") e.stopPropagation(), (carry = null);
    else if (e.key === "Control" || e.key === "Meta") carry = { ...carry, copy: e.type === "keydown" };
  };
  const carryLabel = (c) => `${carry.op === "add" ? "Add" : carry.copy ? "Copy" : "Move"} to ${c.name}`;
  function nameCanvas(c, then = null) {
    let n = list.canvases.length + 1;
    while (list.canvases.some((x) => x.name === `canvas-${n}`)) n++;
    naming = c ? { file: c.file, value: c.name } : { file: null, value: `canvas-${n}`, then };
  }
  async function nameDone(value) {
    const n = naming;
    naming = null;
    if (!n || !value.trim() || (n.file && value === n.value)) return;
    // The + makes a design canvas (D9 of the CL), a page's New canvas… one of breakpoints; a design
    // canvas's name is its <title>.
    const drawing = n.file ? list.canvases.find((c) => c.file === n.file)?.design : !n.then;
    const r = drawing ? await designEdit(n.file ? { page: n.file, op: "title", value: value.trim() } : { op: "create", name: value })
      : await canvasEdit(n.file ? { op: "rename", file: n.file, name: value } : { op: "create", name: value });
    if (r.error) return;
    if (drawing) return n.file || canvas.open(r.file);
    if (n.file === canvasFile) canvas.open(r.file);
    if (n.then) pageOp(n.then.move ? "move" : "add", n.then.src, { file: r.file, name: r.file.split("/").pop().slice(0, -5) });
  }
  const designEdit = async (edit) => {
    const r = await (edit.page ? window.bridge.editHtml(edit) : window.bridge.editDesign(edit));
    if (r.error) canvas.say(r.error);
    return r;
  };
  // The canvases a page can go to: those without it, then a new one.
  const targets = (src, op) => [...list.canvases.filter((c) => !c.reserved && !c.design && ![src].flat().some((s) => c.pages.includes(s))).map((c) => ({ name: c.name, run: () => pageOp(op, src, c) })),
    { icon: "plus", name: "New canvas…", divide: true, run: () => nameCanvas(null, { src, move: op === "move" }) }];
  const pageMenu = (src, e) => canvas.actionMenu(e.clientX, e.clientY, src, [
    ...(library.groups.some((g) => g.file === src) ? [] : [{ icon: "copy", name: "Duplicate page", run: () => canvasEdit({ op: "duplicate", file: canvasFile, src }) }]),
    { icon: "arrow-right", name: "Move to canvas", items: targets(src, "move"), divide: true },
    { icon: "copy", name: "Copy to canvas", items: targets(src, "add") },
    { icon: "minus", name: `Remove from ${current?.name}`, divide: true, run: () => pageOp("remove", src, current) },
  ]);
  function outsideMenu(src, e) {
    if (!picked.includes(src)) (picked = [src]), (anchor = src);
    const srcs = group(src);
    canvas.actionMenu(e.clientX, e.clientY, srcs.length > 1 ? `${srcs.length} pages` : src, [{ icon: "plus", name: "Add to canvas", items: targets(srcs, "add") }]);
  }
  let design = $state(); // the style panel: the canvas's handles write through it
  let frames = $state([]);
  let view = $state({ x: 0, y: 0, z: 1 });
  let selected = $state(null);
  let selection = $state([]); // every selected element, in the file's order; `selected` the one clicked last
  // The page selected (D6): its frame, for the Page section; the right panel shows only with a
  // selection or a Style open (as pen.dev), and never when collapsed by hand.
  let pageKey = $state(null);
  const page = $derived(pageKey && frames.find((f) => f.key === pageKey));
  const content = $derived(!!(selected || styles.some((st) => st.name === styleOpen)));
  const right = $derived(open.right && content); // collapsed by hand, its reopen button shows only when there is something to show
  let twins = $state([]); // the same in the other breakpoints picked with it (C4)
  // The width of the selection's frame when it is not its plate's source, else 0.
  const variation = $derived(selected && !frames.find((f) => f.key === selected.key)?.source ? selected.width : 0);
  let tab = $state("pages"); // left panel's lower part: "pages" (Layers) | "components" | "assets"; Canvases stay above
  // The project's tokens (Assets tab, right panel with nothing selected, the selection's colors),
  // read again when a .css changes; the variables by collection with their modes (D20), again
  // when a page changes too (the containers of each mode); the mode of each collection the frames
  // show, on screen only ({collection: mode}).
  let tokens = $state([]);
  let vars = $state({ collections: [], used: {} });
  let modes = $state({});
  let table = $state(false); // the table of the variables, over the canvas
  const readTokens = () => window.bridge.tokens().then((t) => (tokens = t), (e) => console.warn(e.message));
  // A preview whose collection or mode is gone (Rename, Delete) is dropped.
  const readModes = () => window.bridge.modes().then((v) => {
    vars = v;
    for (const c of Object.keys(modes)) if (!v.collections.some((x) => x.name === c && x.modes.some((m) => m.name === modes[c]))) delete modes[c];
  }, () => (vars = { collections: [], used: {} }));
  readTokens();
  readModes();
  // Nothing goes back to the bridge (a $state proxy cannot be cloned).
  // The Styles of styles.css (D17): the Assets tab, the panel's section lists, the one being edited.
  let styles = $state([]);
  let styleOpen = $state(null); // the Style the right panel edits, with nothing selected
  const readStyles = () => window.bridge.styles().then((l) => (styles = l), () => (styles = []));
  readStyles();
  readLibrary();
  // Organize (src/core/organize/organize.js): read with the Assets tab in view; the folder's menu opens it there.
  let proposals = $state([]);
  let organizing = $state(false);
  let assets;
  const readOrganize = () => tab === "assets" && window.bridge.organize().then((l) => (proposals = l), () => (proposals = []));
  $effect(() => void (tab === "assets" && untrack(readOrganize)));
  const organize = () => ((tab = "assets"), (open.left = true), assets ? assets.organize() : (organizing = true));
  window.bridge.onFileChanged((path) => void (path.endsWith(".css") && readTokens(), /\.(css|html)$/.test(path) && (readStyles(), readModes(), readLibrary(), readOrganize()), readAccess()));
  // Create component (D16): the selection made a component, its 1st instance where it is; the
  // component's main goes to its group on the Components canvas. Go to component: that canvas,
  // the main selected.
  async function createComponent({ name, group }) {
    const r = await window.bridge.editComponents({ op: "create", page: selected.page, path: [...selected.path], el: { tag: selected.node.tag, classes: [...selected.node.classes] }, name, group, source });
    canvas.say(r.error ?? `${name} created in ${group}`);
    if (!r.error) readLibrary();
    return r;
  }
  const goToComponent = (g, c) => canvas.goTo(list.canvases.find((x) => x.reserved).file, g.file, c.path);
  // An element of a group page selected (a variation from the Variants list, a new one).
  const pickInGroup = (file, path) => (readLibrary(), canvas.goTo(list.canvases.find((x) => x.reserved).file, file, path));
  // Multi-edit variants on (D16): one part selected on the Components canvas selects it in every variation.
  $effect(() => {
    const at = multiEdit.on && selected && selection.length < 2 && componentAt(selected);
    if (at && !at.instance && at.c.variants.length > 1) untrack(() => canvas.selectMatching(selected.key, selected.path));
  });
  $effect(() => void (selected && (styleOpen = null)));
  const editStyle = (name) => (selected && canvas.selectPaths(selected.key, []), (styleOpen = name));
  // Layers, as in Figma: each page a grey box (left.html "page-group"), its breakpoints the roots of
  // their trees; the selection's opens by itself. `folded`: section → page closed by its caret;
  // `trees`: each frame's Layers, for fold().
  let folded = $state({});
  let trees = $state({});
  $effect(() => {
    const k = selected?.key;
    untrack(() => k && Object.keys(folded).forEach((s) => groups.find((g) => g.section === s)?.all.some((f) => f.key === k) && delete folded[s]));
  });
  const foldAll = (all) => frames.forEach((f) => trees[f.key]?.fold(all));
  // Right button on a layer: Copy HTML and Copy CSS (as Export writes it); hidden at its width,
  // shown there again first (D4).
  function layerMenu(f, n, e) {
    const label = n.name || n.type || n.tag;
    const copy = (what) => () => window.bridge.plain({ page: f.src, path: [...n.path], el: { tag: n.tag, classes: [...n.classes] }, copy: what });
    canvas.actionMenu(e.clientX, e.clientY, n.hidden ? `${label} hidden at ${f.width}` : label, [
      ...(n.hidden ? [{ icon: "eye", name: "Show at this width", run: () => canvas.showLayer(f.key, n.path, n) }] : []),
      { icon: "copy", name: "Copy HTML", run: copy("html"), divide: n.hidden }, { name: "Copy CSS", run: copy("css") }]);
  }
  let side = $state("style"); // right panel: "style" | "code"
  // The part of each tab and view of registry.js (the snippets below the script).
  const tabs = { pages: layersTab, components: componentsTab, assets: assetsTab };
  const views = { style: designView, code: codeView };
  let rules = $state(null); // what the style panel read, for the Code tab
  // The layers by plate: each <section> of the canvas a block with its widths as roots and what each covers.
  const groups = $derived(Object.values(Object.groupBy(frames, (f) => f.section)).map((all) => {
    const source = all.find((f) => f.source) ?? all[0];
    return { section: source.section, src: source.src, all, spans: spans(source.spec.widths, source.spec) };
  }));
  // For the style panel, the page's breakpoints of the selected frame and its source, the base width.
  const spec = $derived(frames.find((f) => f.key === selected?.key)?.spec);
  const source = $derived(spec?.source);
  // Each side panel collapses into an icon in the canvas corner of its side; the canvas takes its
  // place and the view shifts by as much, so the pages stay where they were on screen.
  let open = $state({ left: true, right: true });
  let main;
  async function toggle(side) {
    const before = main.getBoundingClientRect().left;
    open[side] = !open[side];
    await tick();
    view = { ...view, x: view.x + before - main.getBoundingClientRect().left };
  }
  // The panels' widths and the left one's split, dragged from their edges (D4, D16) and kept in the
  // app's ui.json (D5) on release; a double-click gives the default back. The pages stay where they
  // were on screen, as when a panel collapses.
  const UI = { left: 16, right: 17.5, split: null, vars: null }; // rem, rem, % of the left panel (null: its content, up to 45 %), the variables window
  // The variables window's place ({x, y, w, h} in rem, max), or null when ui.json has none that makes sense.
  const box = (b) => (b && typeof b === "object" ? ["x", "y", "w", "h"].every((k) => Number.isFinite(b[k]) && b[k] >= 0) ? { x: b.x, y: b.y, w: b.w, h: b.h, max: !!b.max } : b.max ? { max: true } : null : null);
  const LIMIT = { left: [12, 28], right: [12, 28], split: [20, 80] };
  const fit = (key, v) => (v == null || !Number.isFinite(+v) ? UI[key] : Math.min(LIMIT[key][1], Math.max(LIMIT[key][0], +v)));
  let ui = $state({ ...UI });
  window.bridge.getUi().then((u) => (ui = { left: fit("left", u.left), right: fit("right", u.right), split: fit("split", u.split), vars: box(u.vars) }));
  function set(key, v) {
    if (key === "left") view = { ...view, x: view.x + (ui.left - v) * parseFloat(getComputedStyle(document.documentElement).fontSize) };
    ui[key] = v;
  }
  const keep = () => window.bridge.setUi($state.snapshot(ui));
  function resize(e, key) {
    if (e.button !== 0) return;
    e.preventDefault();
    const edge = e.currentTarget, panel = edge.closest(".panel");
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const tall = panel.clientHeight - parseFloat(getComputedStyle(panel).paddingTop) * 2;
    const from = key === "split" ? (panel.querySelector(".panel__top-pane").offsetHeight / tall) * 100 : ui[key];
    edge.setPointerCapture(e.pointerId);
    edge.onpointermove = (m) =>
      set(key, fit(key, key === "split" ? from + ((m.clientY - e.clientY) / tall) * 100 : from + ((m.clientX - e.clientX) * (key === "left" ? 1 : -1)) / rem));
    edge.onlostpointercapture = () => ((edge.onpointermove = edge.onlostpointercapture = null), keep());
  }
</script>

{#snippet edge(key, label)}
  <div class="panel__edge panel__edge--{key}" role="separator" aria-label={label} aria-orientation={key === "split" ? "horizontal" : "vertical"}
    onpointerdown={(e) => resize(e, key)} ondblclick={() => (set(key, UI[key]), keep())}></div>
{/snippet}

{#snippet collapse(side, label)}
  <button class="panel__collapse panel__collapse--{side}" aria-label={label} title={label} aria-expanded={open[side]} onclick={() => toggle(side)}><Icon name="sidebar-simple" /></button>
{/snippet}

<!-- The parts the registry's tabs and views show (registry.js), by id: `tabs` below Canvases, `views` in the right panel. -->
{#snippet layersTab()}
  <h2 class="panel__title">Layers
    <button class="panel__action" aria-label="Collapse all" title="Collapse all (the path to the selection stays open)" onclick={() => foldAll(false)}><Icon name="arrows-in-line-vertical" /></button>
    <button class="panel__action" aria-label="Expand all" title="Expand all" onclick={() => foldAll(true)}><Icon name="arrows-out-line-vertical" /></button>
  </h2>
  <div class="panel__layers">
    <!-- a design canvas (CL, D9): its frames at the top, no page nor breakpoint row -->
    {#each groups.filter((g) => g.all[0].world) as g (g.section)}
      {@const f = g.all[0]}
      <Layers bind:this={trees[f.key]} tree={canvas?.tree(f.key)} key={f.key} bare collections={vars.collections.filter((c) => c.name).map((c) => c.name)}
        path={selected?.key === f.key ? selected.path : null} paths={selected?.key === f.key ? selection.map((s) => s.path) : []}
        onselect={(path) => canvas.selectPath(f.key, path)} onpick={(paths) => canvas.selectPaths(f.key, paths)} onhover={(path) => canvas.hover(f.key, path)}
        onmove={editing ? (...a) => canvas.moveLayer(f.key, ...a) : null} onorder={(...a) => canvas.orderLayers(f.key, ...a)}
        onmenu={editing ? (n, e) => layerMenu(f, n, e) : null}
        onrename={editing ? (n, name) => canvas.renameLayer(f.key, n, name) : null} oneye={editing ? (n) => canvas.eyeLayer(f.key, n) : null} />
    {/each}
    {#each groups.filter((g) => !g.all[0].world) as g (g.section)}
      {@const closed = !!folded[g.section]}
      <div class="page-group fold">
        <button class="panel__page" class:is-selected={page?.section === g.section} class:is-carried={carry?.on && carry.srcs[0] === g.src} data-src={g.src} aria-expanded={!closed} onclick={() => (canvas.show(g.src), canvas.selectPage(g.section))}
          onpointerdown={(e) => carryDown(e, [g.src], "move")} oncontextmenu={(e) => (e.preventDefault(), editing && pageMenu(g.src, e))}>
          <span class="panel__caret" class:is-closed={closed} role="presentation" onclick={(e) => (e.stopPropagation(), (folded[g.section] = !closed))}><Icon name="caret-down" /></span><span class="panel__name">{g.src}</span>
        </button>
        <div class="page-group__frames" hidden={closed}>
          {#each g.all as f (f.key)}
            {@const tree = canvas?.tree(f.key)}
            {@const [name, icon] = kind(f.width)}
            <Layers bind:this={trees[f.key]} {tree} key={f.key} head={{ icon, name, end: mark(f.width, f.spec), title: f.source ? "primary" : g.spans[f.width], shown: canvas?.isShown(f.key) }}
              collections={vars.collections.filter((c) => c.name).map((c) => c.name)} path={selected?.key === f.key && !page ? selected.path : null} paths={selected?.key === f.key && !page ? selection.map((s) => s.path) : []}
              onselect={(path) => canvas.selectPath(f.key, path)} onpick={(paths) => canvas.selectPaths(f.key, paths)} onhover={(path) => canvas.hover(f.key, path)}
              variation={!f.source} onmove={editing ? (...a) => canvas.moveLayer(f.key, ...a) : null} onorder={(...a) => canvas.orderLayers(f.key, ...a)}
              onmenu={editing ? (n, e) => layerMenu(f, n, e) : null} group={library.groups.some((x) => x.file === f.src)}
              onrename={editing ? (n, name) => canvas.renameLayer(f.key, n, name) : null} oneye={editing ? (n) => canvas.eyeLayer(f.key, n) : null} />
          {/each}
        </div>
      </div>
    {/each}
  </div>
{/snippet}

{#snippet componentsTab()}
  <Components {selected} oninsert={(html) => canvas.insertHtml(selected.key, selected.path, selected.node, html)} ongo={goToComponent} oncreate={createComponent}
    onselect={(name) => canvas.selectClass(name)} onmenu={(e, name, actions) => canvas.actionMenu(e.clientX, e.clientY, name, actions)} />
{/snippet}

{#snippet assetsTab()}
  <Assets bind:this={assets} {tokens} {vars} bind:modes {styles} {styleOpen} {proposals} bind:organizing ontable={() => (table = !table)} onedit={editStyle}
    onselect={(name) => canvas.selectClass(name)} onmenu={(e, name, actions) => canvas.actionMenu(e.clientX, e.clientY, name, actions)}
    onplace={(x) => canvas.selectAt(x.file, x.path)} onhover={(x) => canvas.hoverAt(x?.file, x?.path)} />
{/snippet}

{#snippet designView(shown)}
  <!-- The style panel stays mounted under the Code tab: it reads the rules both show and keeps its choice of rule. -->
  <div class="panel__pane" class:is-inert={!editing} inert={!editing} hidden={!shown}>
    <StylePanel bind:this={design} {selected} others={[...selection.filter((o) => o.path.join() !== selected?.path.join()), ...twins]} onrules={(r) => (rules = r)}
      previewOwn={(...a) => canvas.previewOwn(...a)} onpaths={(paths, shifts) => (canvas.shiftAll(shifts), paths && canvas.selectPaths(selected.key, paths))}
      onmatch={() => canvas.selectMatching(selected.key, selected.path)} onpick={pickInGroup} onhold={(st) => canvas.holdState(selected.page, selected.path, st)}
      onhide={() => canvas.eyeLayer(selected.key, { path: selected.path, tag: selected.node.tag, classes: selected.node.classes, hidden: selected.computed.display === "none" })} {source} {spec} {tokens} {vars} {styles}
      {page} pageHeight={page && canvas?.heightOf(page.key)} onwidth={(op, width, more) => (op === "add" ? canvas.addMenu(page.key, more) : canvas.pageWidth(page.section, op, width, more))} />
    {#if !selected && styles.find((st) => st.name === styleOpen)}
      <StyleEdit st={styles.find((st) => st.name === styleOpen)} widths={[...new Set(frames.map((f) => f.width).filter(Boolean))].sort((a, b) => b - a)} onselect={(name) => canvas.selectClass(name)} onclose={() => (styleOpen = null)} />
    {/if}
  </div>
{/snippet}

{#snippet codeView(shown)}
  {#if shown && selected}<CodeView {rules} {selected} />{/if}
{/snippet}

<svelte:window onkeydowncapture={carryKey} onkeyupcapture={carryKey} />

<div class="app" class:is-left-closed={!open.left} class:is-right-closed={!right} style:--left-w="{ui.left}rem" style:--right-w="{ui.right}rem" style:--split={ui.split == null ? null : `${ui.split}%`}>
  <TitleBar onorganize={organize} />

  <!-- the drag of a page onto a canvas, from any of its rows (carryDown) -->
  <nav class="panel" aria-label="Pages and layers" hidden={!open.left} onpointermove={carryMove} onpointerup={carryUp} onpointercancel={() => (carry = null)}>
    <div class="panel__top">
      {@render collapse("left", "Collapse left panel")}
      <div class="panel__tabs panel__tabs--icons" role="tablist">
        {#each LEFT as { id, label, icon, when = () => true } (id)}
          {@const off = !when({ editing })}
          <button class="panel__tab" class:is-inert={off} inert={off} role="tab" aria-selected={tab === id} title={label} onclick={() => (tab = id)}><Icon name={icon} /><span class="panel__tab-label">{label}</span></button>
        {/each}
      </div>
    </div>
    <!-- Canvases stay on top; the tabs switch the part below (D14, left.html "left-panel"). -->
    <div class="panel__top-pane">
      <!-- the canvases by name (D13; canvas-lista.html): a click opens one, its pages are in Layers -->
      {#snippet nameField()}
        <div class="panel__row panel__row--canvas">
          <Icon name={(naming.file ? list.canvases.find((c) => c.file === naming.file)?.design : !naming.then) ? "hash" : "frame-corners"} />
          <input class="panel__field" value={naming.value} aria-label="Canvas name" spellcheck="false" {@attach (el) => (el.focus(), el.select())}
            onkeydown={(e) => (e.key === "Enter" ? nameDone(e.currentTarget.value) : e.key === "Escape" && (naming = null))} onblur={(e) => nameDone(e.currentTarget.value)} />
        </div>
      {/snippet}
      <section class="panel__group" aria-label="Canvases">
        <h2 class="panel__title">Canvases
          <button class="panel__action" class:is-inert={!editing} inert={!editing} aria-label="New canvas" title="New canvas" data-new-canvas onclick={() => nameCanvas(null)}><Icon name="plus" /></button>
        </h2>
        {#each list.canvases as c (c.file)}
          {#if naming?.file === c.file}
            {@render nameField()}
          {:else}
            <button class="panel__row panel__row--canvas" class:is-drop={carry?.to?.file === c.file} aria-current={c.file === canvasFile ? "true" : undefined} data-file={c.file} title={c.file}
              class:is-component={c.reserved} onclick={() => canvas.open(c.file)} ondblclick={() => editing && !c.reserved && nameCanvas(c)}>
              <Icon name={c.reserved ? "diamonds-four" : c.design ? "hash" : "frame-corners"} /><span class="panel__name">{c.name}</span>
              {#if carry?.to?.file === c.file}<span class="panel__badge"><Icon name={carry.op === "move" && !carry.copy ? "arrow-right" : "plus"} />{carryLabel(c)}</span>
              {:else}<span class="panel__count">{c.design ? c.frames : c.pages.length}</span>{/if}
            </button>
          {/if}
        {/each}
        {#if naming && !naming.file}{@render nameField()}{/if}
        {#if list.outside.length}
          <h2 class="panel__title panel__title--weak">Not on a canvas<span class="panel__count">{list.outside.length}</span></h2>
          {#each list.outside as src (src)}
            <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events (pointer only; the + and the menu are the keyboard's way) -->
            <div class="panel__row panel__row--outside" class:is-picked={editing && picked.includes(src)} class:is-carried={carry?.on && carry.srcs.includes(src)} data-src={src}
              onclick={(e) => editing && pick(src, e)} onpointerdown={(e) => carryDown(e, group(src), "add")}
              oncontextmenu={(e) => (e.preventDefault(), editing && outsideMenu(src, e))}>
              <Icon name="file" /><span class="panel__name">{src}</span>
              {#if editing && current}<button class="panel__add" aria-label="Add {src} to {current.name}" title="Add to {current.name}" onpointerdown={(e) => e.stopPropagation()}
                onclick={(e) => (e.stopPropagation(), pageOp("add", group(src), current))}><Icon name="plus" /></button>{/if}
            </div>
          {/each}
        {/if}
      </section>
    </div>
    {@render edge("split", "Resize canvases and the tab below")}
    <section class="panel__group panel__group--fill">
      {@render tabs[tab]()}
    </section>
    {@render edge("left", "Resize left panel")}
  </nav>

  <main class="app__canvas" bind:this={main}>
    <Canvas bind:this={canvas} bind:canvasFile bind:list bind:frames bind:view bind:selected bind:selectedAll={selection} bind:selectedWidths={twins} bind:selectedPage={pageKey} {modes} {editing} grip={editing ? (name, i) => design?.grip(name, i) : null} />
    {#if !open.left}<button class="app__reopen" aria-label="Show left panel" title="Show left panel" onclick={() => toggle("left")}><Icon name="sidebar-simple" /></button>{/if}
    {#if table && editing}<VariablesTable {vars} {tokens} bind:box={ui.vars} onbox={keep} onclose={() => (table = false)} />{/if}
    {#if access?.access === "read"}<ConvertNotice count={access.count} />{/if}
    {#if !open.right && content}<button class="app__reopen app__reopen--right" aria-label="Show right panel" title="Show right panel" onclick={() => toggle("right")}><Icon name="sidebar-simple" /></button>{/if}
  </main>

  <aside class="panel panel--right" hidden={!right}>
    <div class="panel__top">
      <div class="panel__tabs" role="tablist">
        {#each RIGHT as { id, label } (id)}
          <button class="panel__tab" role="tab" aria-selected={side === id} onclick={() => (side = id)}>{label}</button>
        {/each}
      </div>
      {@render collapse("right", "Collapse right panel")}
    </div>
    {#each RIGHT as { id } (id)}{@render views[id](side === id)}{/each}
    {@render edge("right", "Resize right panel")}
  </aside>
</div>

<style>
  /* layout: the black floor (island) with the title bar on it, then one tile: pages | canvas | panel,
     rounded only at its outer corners, straight hairlines between */
  .app {
    display: grid;
    grid-template: "bar bar bar" auto "left canvas right" 1fr / var(--left-w, 16rem) minmax(0, 1fr) var(--right-w, 17.5rem);
    height: 100vh;
    padding: 0 var(--gutter) var(--gutter);
  }

  .app :global(.titlebar) {
    grid-area: bar;
  }

  /* the canvas: a dot grid over the warm grey; it takes the place of a collapsed panel and its corners */
  .app__canvas {
    grid-area: canvas;
    position: relative;
    overflow: hidden;
    background: radial-gradient(circle, var(--outline) 1px, transparent 1.5px) 0 0 / 1.25rem 1.25rem, var(--canvas);
  }

  .is-left-closed .app__canvas {
    grid-column-start: left;
    border-top-left-radius: var(--radius-window);
    border-bottom-left-radius: var(--radius-window);
  }

  .is-right-closed .app__canvas {
    grid-column-end: right;
    border-top-right-radius: var(--radius-window);
    border-bottom-right-radius: var(--radius-window);
  }

  /* button that opens a collapsed panel again: in the canvas corner of its side, a white tile as the panel it brings back */
  .app__reopen {
    position: absolute;
    top: 0.75rem;
    left: 0.75rem;
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border-radius: var(--radius-pill);
    background: var(--chrome);
    box-shadow: var(--float);
    color: var(--on-chrome);
    --icon-size: 1rem;
  }

  .app__reopen--right {
    right: 0.75rem;
    left: auto;
  }

  .app__reopen--right :global(.icon) {
    transform: scaleX(-1);
  }

  /* panel: a column of the tile, groups 0.75rem apart; --right adds the top row with a line under it */
  .panel {
    position: relative;
    grid-area: left;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    min-width: 0;
    min-height: 0;
    padding: 0.75rem;
    border-right: 1px solid var(--line);
    border-radius: var(--radius-window) 0 0 var(--radius-window);
    background: var(--chrome);
  }

  .panel[hidden] {
    display: none;
  }
  /* group: a title and its rows; --fill takes the rest of the column and scrolls inside */
  .panel__group {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
  }

  .panel__group--fill {
    flex: 1;
    min-height: 0;
  }

  /* top pane: the canvases, at most ~half the column (the tab below keeps the rest) */
  .panel__top-pane {
    display: flex;
    flex: none;
    flex-direction: column;
    height: var(--split, auto);
    max-height: var(--split, 45%);
    min-height: 0;
    overflow-y: auto;
  }

  /* layers: one scroll for every frame's row and tree */
  .panel__layers {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    min-height: 0;
    overflow-y: auto;
  }

  /* the scrollbars of the left panel sit in its right padding, so the rows keep their width */
  .panel__top-pane,
  .panel__layers {
    margin-right: -0.5rem;
    scrollbar-gutter: stable;
  }

  /* a page's box (.fold): its row, then its breakpoints as the roots of their trees */
  .page-group__frames {
    display: flex;
    flex-direction: column;
  }

  .page-group__frames[hidden] {
    display: none;
  }

  /* a page's row (left.html "layer-row--page"): caret, name in 600 */
  .panel__page {
    display: flex;
    flex: none;
    align-items: center;
    gap: 0.5rem;
    height: 1.875rem;
    padding: 0 0.25rem;
    border-radius: var(--radius-field);
    color: var(--on-chrome);
    font-size: 0.8125rem;
    font-weight: 600;
    white-space: nowrap;
    text-align: left;
    transition: background-color var(--transition);
  }

  .panel__page:hover {
    background: var(--chrome);
  }

  .panel__page .panel__caret {
    width: 0.625rem;
    margin-right: -0.25rem;
    color: var(--on-chrome-weak);
  }

  .panel__caret {
    --icon-size: 0.625rem;
    display: flex;
    flex: none;
    transition: transform var(--transition);
  }

  .panel__caret.is-closed {
    transform: rotate(-90deg);
  }

  /* edges that resize: the line between Canvases and Layers, and the panels' sides; only the
     cursor shows (D4), over a grip wider than the line */
  .panel__edge {
    position: absolute;
    z-index: 2;
    top: 0;
    bottom: 0;
    width: 0.5rem;
    cursor: col-resize;
    touch-action: none;
  }

  .panel__edge--left {
    right: -0.25rem;
  }

  .panel__edge--right {
    left: -0.25rem;
  }

  .panel__edge--split {
    position: relative;
    flex: none;
    width: auto;
    height: 1px;
    background: var(--line);
    cursor: row-resize;
  }

  .panel__edge--split::before {
    position: absolute;
    top: -0.375rem;
    right: 0;
    bottom: -0.375rem;
    left: 0;
    content: "";
  }

  /* tabs as one track, the open one raised */
  .panel__tabs {
    display: flex;
    flex: 1;
    gap: 0.125rem;
    min-width: 0;
    padding: 0.1875rem;
    border-radius: 0.75rem;
    background: var(--control);
  }

  /* the left ones (tabs, D14): icon and name, all three as wide; the names go together, the
     title stays, once "Components" no longer fits (3 × 107 px measured: the panel under ~24rem; at its 16rem, icons) */
  .panel__tabs--icons {
    gap: 0;
    container-type: inline-size;
  }

  .panel__tabs--icons .panel__tab {
    flex: 1 1 0;
    gap: 0.375rem;
    min-width: 0;
  }

  @container (width < 20.125rem) {
    .panel__tab-label {
      display: none;
    }
  }

  /* pane: one tab's content in the column; the closed one leaves the layout */
  .panel__pane {
    display: contents;
  }

  .panel__pane[hidden] {
    display: none;
  }

  /* Read: the pane has no box to fade (contents), so its children fade */
  .panel__pane.is-inert > :global(*) {
    opacity: 40%;
  }

  .panel--right {
    grid-area: right;
    anchor-name: --panel-right; /* the Style lists open to its left (D21) */
    gap: 0;
    padding: 0;
    border-right: 0;
    border-left: 1px solid var(--line);
    border-radius: 0 var(--radius-window) var(--radius-window) 0;
  }

  /* its scrollbar reaches the bottom corner, and a scroller's own radius does not clip a
     scrollbar: the panel clips, 0.25rem out on the left for its edge */
  .panel--right {
    clip-path: inset(0 0 0 -0.25rem round 0 var(--radius-window) var(--radius-window) 0);
  }

  .panel__title {
    display: flex;
    align-items: center;
    gap: 0.125rem;
    padding: 0 0.25rem 0 0.625rem;
    font-size: 0.75rem;
    font-weight: 600;
    line-height: 1.5rem;
  }

  /* a title's icon button: the first one pushes the row to the right */
  .panel__action {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: var(--radius-group);
    color: var(--on-chrome-weak);
    transition: background-color var(--transition), color var(--transition);
  }

  .panel__action:first-of-type {
    margin-left: auto;
  }

  .panel__action:hover {
    background: var(--control);
    color: var(--on-chrome);
  }

  .panel__row {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    height: 1.75rem;
    padding: 0 0.625rem;
    border-radius: var(--radius-pill);
    color: var(--on-chrome);
    white-space: nowrap;
    transition: background-color var(--transition);
  }

  .panel__row :global(.icon) {
    color: var(--on-chrome-weak);
  }

  .panel__row:hover {
    background: var(--control);
  }

  .panel__row[aria-current] {
    font-weight: 500;
  }

  /* a canvas of the list: the open one in grey (only the selection is marked in blue, in Layers) */
  .panel__row--canvas[aria-current] {
    background: var(--control);
    color: var(--on-chrome);
  }

  .panel__row--canvas[aria-current] :global(.icon) {
    color: var(--on-chrome-weak);
  }

  /* the Components canvas (D16): first, magenta icon */
  .panel__row--canvas.is-component :global(.icon) {
    color: var(--component);
  }

  .panel__name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* how many pages, at the end of a row or a title */
  .panel__count {
    margin-left: auto;
    color: var(--on-chrome-weak);
    font-family: var(--font-mono);
    font-size: 0.625rem;
    font-weight: 400;
  }

  .panel__title--weak {
    margin-top: 0.5rem;
    padding-right: 0.625rem;
    color: var(--on-chrome-weak);
    font-weight: 500;
  }

  /* a page on no canvas: grey until hovered, with a + that puts it on the open canvas */
  .panel__row--outside {
    color: var(--on-chrome-weak);
  }

  .panel__row--outside:hover {
    color: var(--on-chrome);
  }

  .panel__add {
    display: flex;
    margin-left: auto;
    color: var(--on-chrome-weak);
    opacity: 0%;
    transition: opacity var(--transition);
  }

  .panel__row--outside:hover .panel__add,
  .panel__add:focus-visible {
    opacity: 100%;
  }

  .panel__row--outside.is-picked {
    background: var(--selection);
    color: var(--on-chrome);
  }

  /* the page selected (D6): its row in blue, as a layer's */
  .panel__page.is-selected {
    background: var(--selection);
  }

  /* a page dragged onto a canvas (canvas-lista.html, 3): it lifts, the canvas under it is outlined
     and says what the drop does, in place of its count */
  .panel__page.is-carried,
  .panel__row--outside.is-carried {
    background: var(--chrome);
    box-shadow: var(--float);
    cursor: grabbing;
  }

  .panel__row--canvas.is-drop {
    background: var(--selection);
    box-shadow: inset 0 0 0 1.5px var(--accent);
  }

  .panel__badge {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    margin-left: auto;
    color: var(--accent);
    font-size: 0.6875rem;
    font-weight: 500;
    --icon-size: 0.75rem;
  }

  .panel__row .panel__badge :global(.icon) {
    color: inherit;
  }

  /* a canvas's name being typed (new, or renamed by a double click) */
  .panel__field {
    flex: 1;
    min-width: 0;
    height: 1.25rem;
    padding: 0 0.25rem;
    border: 0;
    border-radius: var(--radius-group);
    background: var(--control-strong);
    box-shadow: 0 0 0 var(--ring) var(--accent);
    font: inherit;
    color: var(--on-chrome);
    outline: none;
  }

  /* top of a side panel: its tabs and the button that collapses it, on the outer edge */
  .panel__top {
    display: flex;
    flex: none;
    align-items: center;
    gap: 0.375rem;
  }

  .panel--right .panel__top {
    padding: 0.5rem;
    border-bottom: 1px solid var(--line);
  }

  .panel__collapse {
    display: grid;
    flex: none;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: var(--radius-pill);
    color: var(--on-chrome-weak);
    --icon-size: 1rem;
    transition: background-color var(--transition), color var(--transition);
  }

  .panel__collapse:hover {
    background: var(--control);
    color: var(--on-chrome);
  }

  /* the right one mirrored, its panel drawn on the right */
  .panel__collapse--right :global(.icon) {
    transform: scaleX(-1);
  }

  .panel__tab {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    height: 1.75rem;
    padding: 0 0.5rem;
    border-radius: 0.5625rem;
    color: var(--on-chrome-weak);
    font-size: 0.75rem;
    font-weight: 500;
  }

  .panel__tab[aria-selected="true"] {
    background: var(--control-strong);
    box-shadow: var(--float);
    color: var(--on-chrome);
  }
</style>
