<script>
  import { untrack } from "svelte";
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
  import { Canvases } from "./canvases.svelte.js";
  import { Panels, UI } from "./panels.svelte.js";
  import { kind, mark } from "../ui/breakpoint.js";
  import { spans } from "../../core/format/index.js";
  import { LEFT, RIGHT } from "../registry.js";

  // The tile's corners concentric to the window's, when the compositor says its radius (niri);
  // anything but a number (an older main under a hot-reloaded editor) keeps the design's.
  window.bridge.getInfo().then(({ radius }) => Number.isFinite(radius) && document.documentElement.style.setProperty("--app-radius-window", `max(0px, calc(${radius}px - var(--app-gutter)))`));

  // A folder edits unless a sheet is out of the format (D11; decision 5: then only viewed: pages,
  // layers, selection, zoom and Code, nothing written, no script run); a page with a blocking problem
  // is not written (`locked`), the rest of the problems only warn. Asked again at each change on disk
  // (the AI may fix the folder or break it). {access, count, locked} | null until known.
  let access = $state(null);
  const editing = $derived(access?.access === "edit");
  const readAccess = () => window.bridge.getAccess().then((a) => (access = a), (e) => console.warn(e.message));
  readAccess();

  let canvas = $state();
  // The canvases list of the left panel, with its menus and the drag of a page onto a canvas.
  const canvases = new Canvases({ get canvas() { return canvas; }, get editing() { return editing; } });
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
  const right = $derived(panels.open.right && content); // collapsed by hand, its reopen button shows only when there is something to show
  let twins = $state([]); // the same in the other breakpoints picked with it (C4)
  // The width of the selection's frame when it is not its plate's source, else 0.
  const variation = $derived(selected && !frames.find((f) => f.key === selected.key)?.source ? selected.width : 0);
  let tab = $state("pages"); // left panel's lower part: "pages" (Layers) | "components" | "assets"; Canvas stays above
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
  const organize = () => ((tab = "assets"), (panels.open.left = true), assets ? assets.organize() : (organizing = true));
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
  const goToComponent = (g, c) => canvas.goTo(canvases.list.canvases.find((x) => x.reserved).file, g.file, c.path);
  // An element of a group page selected (a variation from the Variants list, a new one).
  const pickInGroup = (file, path) => (readLibrary(), canvas.goTo(canvases.list.canvases.find((x) => x.reserved).file, file, path));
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
  const world = $derived(!!frames.find((f) => f.key === selected?.key)?.world); // a design canvas: no device, no breakpoint
  const panels = new Panels();
  // How much of the canvas each open panel covers (rem): the fit and the canvas's own chrome keep clear of it.
  const cover = $derived([panels.open.left ? panels.ui.left : 0, right ? panels.ui.right : 0]);
</script>

{#snippet edge(key, label)}
  <div class="panel__edge panel__edge--{key}" role="separator" aria-label={label} aria-orientation={key === "split" ? "horizontal" : "vertical"}
    onpointerdown={(e) => panels.resize(e, key)} ondblclick={() => (panels.set(key, UI[key]), panels.keep())}></div>
{/snippet}

{#snippet collapse(side, label)}
  <button class="panel__collapse panel__collapse--{side}" aria-label={label} title={label} aria-expanded={panels.open[side]} onclick={() => panels.toggle(side)}><Icon name="sidebar-simple" /></button>
{/snippet}

<!-- The parts the registry's tabs and views show (registry.js), by id: `tabs` below Canvas, `views` in the right panel. -->
{#snippet layersTab()}
  <h2 class="panel__title">Layers
    <button class="panel__action" aria-label="Collapse all" title="Collapse all (the path to the selection stays open)" onclick={() => foldAll(false)}><Icon name="arrows-in-line-vertical" /></button>
    <button class="panel__action" aria-label="Expand all" title="Expand all" onclick={() => foldAll(true)}><Icon name="arrows-out-line-vertical" /></button>
    {#if editing}<button class="panel__action" data-add-frame aria-label="Add a frame" title="Frame as wide as the selected, inside it" onclick={() => canvas.add("fill")}><Icon name="plus" /></button>{/if}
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
        onrename={editing ? (n, name) => canvas.renameLayer(f.key, n, name) : null} onfocus={(path) => canvas.focus(f.key, path)} oneye={editing ? (n) => canvas.eyeLayer(f.key, n) : null} />
    {/each}
    {#each groups.filter((g) => !g.all[0].world) as g (g.section)}
      {@const closed = !!folded[g.section]}
      <div class="page-group fold">
        <button class="panel__page" class:is-selected={page?.section === g.section} class:is-carried={canvases.carry?.on && canvases.carry.srcs[0] === g.src} data-src={g.src} aria-expanded={!closed} onclick={() => (canvas.show(g.src), canvas.selectPage(g.section))}
          onpointerdown={(e) => canvases.carryDown(e, [g.src], "move")} oncontextmenu={(e) => (e.preventDefault(), editing && canvases.pageMenu(g.src, e))}>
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
              onrename={editing ? (n, name) => canvas.renameLayer(f.key, n, name) : null} onfocus={(path) => canvas.focus(f.key, path)} oneye={editing ? (n) => canvas.eyeLayer(f.key, n) : null} />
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
  {@const off = !editing || access.locked.includes(selected?.page)}
  <div class="panel__pane" class:is-inert={off} inert={off} hidden={!shown}>
    <StylePanel bind:this={design} {selected} others={[...selection.filter((o) => o.path.join() !== selected?.path.join()), ...twins]} onrules={(r) => (rules = r)}
      previewOwn={(...a) => canvas.previewOwn(...a)} onpaths={(paths, shifts) => (canvas.shiftAll(shifts), paths && canvas.selectPaths(selected.key, paths))}
      onmatch={() => canvas.selectMatching(selected.key, selected.path)} onpick={pickInGroup} onhold={(st) => canvas.holdState(selected.page, selected.path, st)}
      onhide={() => canvas.eyeLayer(selected.key, { path: selected.path, tag: selected.node.tag, classes: selected.node.classes, hidden: selected.computed.display === "none" })} {source} {spec} {world} {tokens} {vars} {styles}
      {page} pageHeight={page && canvas?.heightOf(page.key)} onwidth={(op, width, more) => (op === "add" ? canvas.addMenu(page.key, more) : canvas.pageWidth(page.section, op, width, more))} />
    {#if !selected && styles.find((st) => st.name === styleOpen)}
      <StyleEdit st={styles.find((st) => st.name === styleOpen)} widths={[...new Set(frames.map((f) => f.width).filter(Boolean))].sort((a, b) => b - a)} onselect={(name) => canvas.selectClass(name)} onclose={() => (styleOpen = null)} />
    {/if}
  </div>
{/snippet}

{#snippet codeView(shown)}
  {#if shown && selected}<CodeView {rules} {selected} />{/if}
{/snippet}

<svelte:window onkeydowncapture={canvases.carryKey} onkeyupcapture={canvases.carryKey} />

<div class="app" style:--left-w="{panels.ui.left}rem" style:--right-w="{panels.ui.right}rem" style:--cover-left="{cover[0]}rem" style:--cover-right="{cover[1]}rem" style:--split={panels.ui.split == null ? null : `${panels.ui.split}%`}>
  <TitleBar onorganize={organize} {access} />

  <!-- the drag of a page onto a canvas, from any of its rows (carryDown) -->
  <nav class="panel" aria-label="Pages and layers" hidden={!panels.open.left} onpointermove={canvases.carryMove} onpointerup={canvases.carryUp} onpointercancel={() => (canvases.carry = null)}>
    <div class="panel__top">
      {@render collapse("left", "Collapse left panel")}
      <div class="panel__tabs panel__tabs--icons" role="tablist">
        {#each LEFT as { id, label, icon, when = () => true } (id)}
          {@const off = !when({ editing })}
          <button class="panel__tab" class:is-inert={off} inert={off} role="tab" aria-selected={tab === id} title={label} onclick={() => (tab = id)}><Icon name={icon} /><span class="panel__tab-label">{label}</span></button>
        {/each}
      </div>
    </div>
    <!-- Canvas stays on top; the tabs switch the part below (D14, left.html "left-panel"). -->
    <div class="panel__top-pane">
      <!-- the canvases by name (D13; canvas-lista.html): a click opens one, its pages are in Layers -->
      {#snippet nameField()}
        <div class="panel__row panel__row--canvas">
          <Icon name={(canvases.naming.file ? canvases.list.canvases.find((c) => c.file === canvases.naming.file)?.design : !canvases.naming.then) ? "hash" : "frame-corners"} />
          <input class="panel__field" value={canvases.naming.value} aria-label="Canvas name" spellcheck="false" {@attach (el) => (el.focus(), el.select())}
            onkeydown={(e) => (e.key === "Enter" ? canvases.nameDone(e.currentTarget.value) : e.key === "Escape" && (canvases.naming = null))} onblur={(e) => canvases.nameDone(e.currentTarget.value)} />
        </div>
      {/snippet}
      <section class="panel__group" aria-label="Canvas">
        <h2 class="panel__title">Canvas
          <button class="panel__action" class:is-inert={!editing} inert={!editing} aria-label="New canvas" title="New canvas" data-new-canvas onclick={() => canvases.nameCanvas(null)}><Icon name="plus" /></button>
        </h2>
        {#each canvases.list.canvases as c (c.file)}
          {#if canvases.naming?.file === c.file}
            {@render nameField()}
          {:else}
            <button class="panel__row panel__row--canvas" class:is-drop={canvases.carry?.to?.file === c.file} aria-current={c.file === canvases.file ? "true" : undefined} data-file={c.file} title={c.file}
              class:is-component={c.reserved} onclick={() => canvas.open(c.file)} ondblclick={() => editing && !c.reserved && canvases.nameCanvas(c)}>
              <Icon name={c.reserved ? "diamonds-four" : c.design ? "hash" : "frame-corners"} /><span class="panel__name">{c.name}</span>
              {#if canvases.carry?.to?.file === c.file}<span class="panel__badge"><Icon name={canvases.carry.op === "move" && !canvases.carry.copy ? "arrow-right" : "plus"} />{canvases.carryLabel(c)}</span>
              {:else}<span class="panel__count">{c.design ? c.frames : c.pages.length}</span>{/if}
            </button>
          {/if}
        {/each}
        {#if canvases.naming && !canvases.naming.file}{@render nameField()}{/if}
        {#if canvases.list.outside.length}
          <h2 class="panel__title panel__title--weak">Not on a canvas<span class="panel__count">{canvases.list.outside.length}</span></h2>
          {#each canvases.list.outside as src (src)}
            <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events (pointer only; the + and the menu are the keyboard's way) -->
            <div class="panel__row panel__row--outside" class:is-picked={editing && canvases.picked.includes(src)} class:is-carried={canvases.carry?.on && canvases.carry.srcs.includes(src)} data-src={src}
              onclick={(e) => editing && canvases.pick(src, e)} onpointerdown={(e) => canvases.carryDown(e, canvases.group(src), "add")}
              oncontextmenu={(e) => (e.preventDefault(), editing && canvases.outsideMenu(src, e))}>
              <Icon name="file" /><span class="panel__name">{src}</span>
              {#if editing && canvases.current}<button class="panel__add" aria-label="Add {src} to {canvases.current.name}" title="Add to {canvases.current.name}" onpointerdown={(e) => e.stopPropagation()}
                onclick={(e) => (e.stopPropagation(), canvases.pageOp("add", canvases.group(src), canvases.current))}><Icon name="plus" /></button>{/if}
            </div>
          {/each}
        {/if}
      </section>
    </div>
    {@render edge("split", "Resize Canvas and the tab below")}
    <section class="panel__group panel__group--fill">
      {@render tabs[tab]()}
    </section>
    {@render edge("left", "Resize left panel")}
  </nav>

  <main class="app__canvas">
    <Canvas bind:this={canvas} {cover} bind:canvasFile={canvases.file} bind:list={canvases.list} bind:frames bind:view bind:selected bind:selectedAll={selection} bind:selectedWidths={twins} bind:selectedPage={pageKey} {modes} {editing} grip={editing ? (name, i) => design?.grip(name, i) : null} />
    {#if !panels.open.left}<button class="app__reopen" aria-label="Show left panel" title="Show left panel" onclick={() => panels.toggle("left")}><Icon name="sidebar-simple" /></button>{/if}
    {#if table && editing}<VariablesTable {vars} {tokens} bind:box={panels.ui.vars} onbox={panels.keep} onclose={() => (table = false)} />{/if}
    {#if access?.access === "read"}<ConvertNotice count={access.count} />{/if}
    {#if !panels.open.right && content}<button class="app__reopen app__reopen--right" aria-label="Show right panel" title="Show right panel" onclick={() => panels.toggle("right")}><Icon name="sidebar-simple" /></button>{/if}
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
