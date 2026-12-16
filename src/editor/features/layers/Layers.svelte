<script>
  import { componentName, isInstance, partName } from "../components/index.js";
  import { tick } from "svelte";
  import Icon from "../../ui/Icon.svelte";
  import { movedPath, movesOf, pickRows, tops, VOID } from "../../../core/format/index.js";
  import { modeName } from "../../ui/values.js";

  // Navigation tree of one frame (Frame.layers: {tag, classes, path, kids}); `path` = the
  // selected element's path in it, or null. A selection opens its ancestors and scrolls to its row;
  // `onselect(path)` on a click, `onhover(path | null)` under the pointer; a row dragged onto
  // another calls `onmove(node, parent, index)` (index among the parent's kids as they are now),
  // which returns the reason when nothing moved (Esc while dragging cancels). `fold(all)` opens or
  // closes the whole tree. The arrow keys walk the rows, selecting (`keys`). A layer hidden at this
  // width (D4) is muted with an eye-slash; the right button on a row calls `onmenu(node, event)`.
  // Without `onmove` (view only) no row drags.
  // `paths`: every selected element's path in it (`path` the one clicked last); a click with Ctrl
  // adds a row or takes it out, with Shift takes the range from the row clicked last, among the
  // rows shown: `onpick(paths)`, the clicked one last. A drag of one of several selected rows takes
  // them all (none inside another, in the file's order): `onmove(nodes, parent, index)` puts them
  // side by side there, `onorder(parent, kids, moved)` gets the list of their indexes.
  // On a `variation` (D6) a row goes only before or after a sibling of a flex or grid parent:
  // `onorder(parent, kids, moved)` gets the kids as they must show (`moved`: the dragged one's
  // index) and returns the reason when nothing changed; elsewhere the drop is refused.
  // Each row shows the layer's name (F1, layer-row): its data-name; with none, an instance its
  // component's, a part its own, a Text its start, else its type, in grey (D5). On a page of a group
  // (`group`) a box of <body> holding instances is the component's variations (magenta, D16).
  // A double click on a row's name or Enter renames it: `onrename(node, name)` (Esc keeps the name);
  // on the rest of the row it frames the layer on the canvas (`onfocus(path)`). The eye at the end
  // hides or shows the layer at this width (`oneye(node)`).
  // The root row is the frame's breakpoint (left.html "layer-row--breakpoint"), standing for <body>:
  // `head` = {icon, name, end, title, shown}; it shows before the tree is read too (a click selects
  // <body>). Every row starts closed; a selection opens its path, <body> included.
  // `bare`: no root row, its kids at the top (a design canvas's frames, CL).
  let { tree = null, head = null, bare = false, key = null, collections = [], path = null, paths = [], variation = false, group = false, onselect, onpick, onhover, onmove, onorder, onmenu, onrename, oneye, onfocus } = $props();
  let list = $state();
  const open = $state({}); // path id → open
  const id = (p) => p.join(" ");
  const isOpen = (n) => !!open[id(n.path)];
  const current = $derived(path && id(path));
  const picked = $derived(new Set(paths.map(id)));
  let anchor = null; // id of the row clicked last without Shift
  let renaming = $state(null); // id of the row whose name is being typed
  const nameOf = (n) => (n.name ? [n.name, false] : [componentName(n.classes) ?? partName(n.classes) ?? (n.sample || n.type || n.tag), true]);
  const kindOf = (n, parent) =>
    group && parent === tree && n.kids.some((k) => isInstance(k.classes)) ? "variants" : isInstance(n.classes) ? "instance" : !n.name && !componentName(n.classes) && !partName(n.classes) ? "unnamed" : "default";
  function startRename(n) {
    if (!onrename || n === tree) return;
    renaming = id(n.path);
  }
  const focusRow = (n) => tick().then(() => list?.querySelector(`[data-path="${id(n.path)}"]`)?.focus());
  async function named(n, value) {
    if (renaming !== id(n.path)) return; // Enter renamed it already; this is the blur after
    renaming = null;
    const v = value.trim();
    if (v && v !== n.name) await onrename(n, v);
    focusRow(n);
  }
  function pick(e, n) {
    const mods = { shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey };
    if (!mods.shift) anchor = id(n.path);
    if (!mods.shift && !mods.ctrl) return onselect(n.path);
    onpick(pickRows(rows.map((r) => id(r.n.path)), [...picked], id(n.path), anchor ?? current, mods).map((p) => p.split(" ").map(Number)));
  }

  const rows = $derived.by(() => {
    const out = [];
    const walk = (n, depth, parent) => (out.push({ n, depth, parent }), n.kids.length && isOpen(n) && n.kids.forEach((k) => walk(k, depth + 1, n)));
    if (tree && bare) tree.kids.forEach((k) => walk(k, 0, tree));
    else if (tree) walk(tree, 0, null);
    return out;
  });

  $effect(() => {
    const p = path;
    if (!p) return;
    for (let n = 1; n < p.length; n++) open[id(p.slice(0, n))] = true;
    if (p.length === 1) open[id(p)] = true; // <body>: its breakpoint row opens
    tick().then(() => list?.querySelector(`[data-path="${id(p)}"]`)?.scrollIntoView({ block: "nearest" }));
  });

  // Drag: past 4 px a row follows the pointer; over another row, its top quarter drops before
  // it, the bottom quarter after it (into an open row: first), and the middle half inside, at
  // the end (top and bottom halves for void elements); a box with text of its own takes nothing
  // inside (as the canvas and the main): its middle half drops nothing.
  const isPrefix = (a, b) => a.length <= b.length && a.every((v, i) => b[i] === v);
  let drag = $state.raw(null); // {row, nodes: what goes, x, y, on, drop: {row, zone, top, depth, parent, index}}; raw: rows compare by identity
  const nodeAt = (p) => p.slice(tree.path.length).reduce((n, i) => n?.kids.find((k) => k.path.at(-1) === i), tree);
  let dragged = false; // after a drag, until the next press: the click selects nothing
  let refused = $state(null); // {id, why}: the last drop that left the file as it was

  function down(e, row) {
    dragged = false;
    const nodes = picked.size > 1 && picked.has(id(row.n.path)) ? tops(paths).map(nodeAt).filter(Boolean) : [row.n];
    if (e.button === 0 && row.n !== tree && onmove) drag = { row, nodes, x: e.clientX, y: e.clientY, on: false, drop: null };
  }
  function over(e) {
    if (!drag || (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4)) return;
    if (!drag.on) e.currentTarget.setPointerCapture(e.pointerId);
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest(".layers__row");
    const row = el && rows.find((r) => id(r.n.path) === el.dataset.path);
    const f = row && (e.clientY - el.getBoundingClientRect().top) / el.offsetHeight;
    const drop = !row ? null : variation ? orderAt(row, el, f) : !drag.nodes.some((n) => isPrefix(n.path, row.n.path)) ? dropAt(row, el, f) : null;
    drag = { ...drag, on: true, drop };
    onhover(drop?.parent.path ?? null);
  }
  function dropAt(row, el, f) {
    const { n, depth, parent } = row;
    const i = n.path.at(-1);
    const zone = !parent ? "inside" : VOID.has(n.tag) ? (f < 0.5 ? "before" : "after") : f < 0.25 ? "before" : f > 0.75 ? "after" : "inside";
    const top = el.offsetTop + (zone === "after" ? el.offsetHeight : 0);
    if (zone === "before") return { row, zone, top, depth, parent, index: i };
    if (zone === "inside" && n.text) return null;
    if (zone === "inside") return { row, zone, top, depth, parent: n, index: n.kids.length ? n.kids.at(-1).path.at(-1) + 1 : +n.styled }; // after its <style>, the file's index
    return n.kids.length && isOpen(n) ? { row, zone, top, depth: depth + 1, parent: n, index: n.kids[0].path.at(-1) } : { row, zone, top, depth, parent, index: i + 1 };
  }
  // On a variation: before (top half) or after a sibling, under a flex or grid parent only.
  function orderAt(row, el, f) {
    const parent = drag.row.parent;
    if (!parent?.flow || drag.nodes.includes(row.n) || row.parent !== parent || drag.nodes.some((n) => !parent.kids.includes(n))) return null;
    const zone = f < 0.5 ? "before" : "after";
    return { row, zone, top: el.offsetTop + (zone === "after" ? el.offsetHeight : 0), depth: row.depth, parent };
  }
  async function up() {
    const d = drag;
    drag = null;
    if (!d?.on) return;
    dragged = true;
    onhover(null);
    refused = null;
    if (!d.drop) return;
    if (variation) {
      const [kids, mine] = [d.drop.parent.kids.filter((k) => !d.nodes.includes(k)), d.drop.parent.kids.filter((k) => d.nodes.includes(k))];
      const at = kids.indexOf(d.drop.row.n) + (d.drop.zone === "after");
      kids.splice(at, 0, ...mine);
      const why = await onorder(d.drop.parent, kids, mine.length > 1 ? mine.map((_, j) => at + j) : at);
      return void (why && (refused = { id: id(d.row.n.path), why }));
    }
    const [from, to, index] = [d.row.n.path, d.drop.parent.path, d.drop.index];
    const was = Object.entries(open); // as before the move: the new selection opens rows meanwhile
    const why = await onmove(d.nodes.length > 1 ? d.nodes : d.row.n, d.drop.parent, index);
    if (why) return void (refused = { id: id(from), why });
    // Open and closed rows go with the elements, not with the places they left; the moved
    // element's new ancestors open, as for any selection.
    const { steps, paths } = movesOf(d.nodes.map((n) => n.path), to, index);
    for (const k of Object.keys(open)) delete open[k];
    for (const [k, v] of was) open[id(steps.reduce((p, s) => movedPath(p, s.from, s.to, s.index), k.split(" ").map(Number)))] = v;
    for (const now of paths) for (let n = 1; n < now.length; n++) open[id(now.slice(0, n))] = true;
  }

  // Esc while dragging drops nothing (captured on the window: the canvas' Esc selects the parent).
  function cancel(e) {
    if (e.key !== "Escape" || !drag?.on) return;
    e.stopPropagation();
    drag = null;
    dragged = true;
    onhover(null);
  }

  // Keys on a focused row, as in a tree view; each move selects the row it lands on: ↑ ↓ the row
  // before or after, → opens a closed row or goes to its first child, ← closes an open row or goes
  // to the parent, Home and End the first and last row.
  function keys(e) {
    const i = rows.findIndex((r) => id(r.n.path) === e.target.dataset?.path);
    if (i < 0 || drag || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const { n, parent } = rows[i];
    if (e.key === "Enter") return void (e.preventDefault(), startRename(n));
    const opened = n.kids.length > 0 && isOpen(n);
    const to = { ArrowDown: rows[i + 1], ArrowUp: rows[i - 1], Home: rows[0], End: rows.at(-1),
      ArrowRight: opened && rows[i + 1], ArrowLeft: !opened && rows.find((r) => r.n === parent) }[e.key];
    if (e.key === "ArrowRight" && n.kids.length && !opened) open[id(n.path)] = true;
    else if (e.key === "ArrowLeft" && opened) open[id(n.path)] = false;
    else if (to) onselect(to.n.path), tick().then(() => list?.querySelector(`[data-path="${id(to.n.path)}"]`)?.focus());
    else if (!(e.key in { ArrowDown: 1, ArrowUp: 1, ArrowRight: 1, ArrowLeft: 1 })) return;
    e.preventDefault(); // an arrow at the end of the tree must not scroll the panel either
  }

  // Every row with kids opened (`all`), or closed but the selection and its ancestors.
  export function fold(all) {
    if (!tree) return;
    const keep = new Set(path ? path.map((_, n) => id(path.slice(0, n + 1))) : []);
    const walk = (n) => n.kids.length && ((open[id(n.path)] = all || keep.has(id(n.path))), n.kids.forEach(walk));
    walk(tree);
    if (path) tick().then(() => list?.querySelector(`[data-path="${id(path)}"]`)?.scrollIntoView({ block: "nearest" }));
  }

  function toggle(e, n) {
    e.stopPropagation();
    open[id(n.path)] = !isOpen(n);
  }
</script>

<svelte:window onkeydowncapture={cancel} />

{#snippet headEnd()}
  <b class="layers__end">{head?.end}</b>
{/snippet}

{#if !tree && !bare}
  <div class="layers" data-key={key}>
    <button class="layers__row layers__row--breakpoint" class:is-off={head?.shown === false} title={head?.title} onclick={() => onselect(null)}>
      <span class="layers__caret"></span><span class="layers__type"><Icon name={head?.icon} /></span><span class="layers__name">{head?.name}</span>{@render headEnd()}
    </button>
  </div>
{:else}
  <div class="layers" data-key={key} class:is-dragging={drag?.on} class:is-refused={variation && drag?.on && !drag.drop} role="tree" tabindex="-1" aria-label="Layers" bind:this={list} onpointerleave={() => drag || onhover(null)}
    onpointermove={over} onpointerup={up} onpointercancel={() => (drag = null)} onkeydown={keys}>
    {#each rows as row (id(row.n.path))}
      {@const { n, depth } = row}
      {@const [label, unnamed] = nameOf(n)}
      {@const kind = n === tree ? "breakpoint" : kindOf(n, row.parent)}
      {@const editingName = renaming === id(n.path)}
      <svelte:element this={editingName ? "div" : "button"} class="layers__row layers__row--{kind}" class:is-dragged={drag?.on && drag.nodes.includes(n)} class:is-drop={drag?.drop?.zone === "inside" && drag.drop.row.n === n} class:is-hidden={n.hidden}
        class:is-off={n === tree && head?.shown === false} class:is-renaming={editingName} role="treeitem" tabindex={editingName ? -1 : undefined} aria-selected={current === id(n.path) || picked.has(id(n.path))} aria-expanded={n.kids.length ? isOpen(n) : undefined}
        title={refused?.id === id(n.path) ? refused.why : n === tree ? head?.title : unnamed ? `${n.type ?? n.tag} with no name (double click on the name: name it)` : undefined}
        data-path={id(n.path)} style:--depth={depth} onpointerenter={() => drag || onhover(n.path)} onpointerdown={(e) => editingName || down(e, row)}
        onclick={(e) => dragged || editingName || pick(e, n)} ondblclick={(e) => e.target.closest(".layers__caret, .layers__eye") || (e.target.closest(".layers__name") && onrename && n !== tree ? startRename(n) : onfocus?.(n.path))} oncontextmenu={(e) => (e.preventDefault(), onmenu?.(n, e))}>
        {#each { length: depth } as _, i (i)}<i class="layers__guide" style:--i={i}></i>{/each}
        {#if n.kids.length}
          <span class="layers__caret" class:is-closed={!isOpen(n)} role="presentation" onclick={(e) => toggle(e, n)}><Icon name="caret-down" /></span>
        {:else}
          <span class="layers__caret"></span>
        {/if}
        <span class="layers__type"><Icon name={n === tree ? head?.icon : kind === "variants" ? "diamonds-four" : kind === "instance" ? "diamond" : n.icon} /></span>
        {#if editingName}
          <input class="layers__field" value={n.name || label} aria-label="Layer name" spellcheck="false" {@attach (el) => (el.focus(), el.select())}
            onkeydown={(e) => (e.stopPropagation(), e.key === "Enter" ? named(n, e.currentTarget.value) : e.key === "Escape" && ((renaming = null), focusRow(n)))}
            onblur={(e) => named(n, e.currentTarget.value)} />
        {:else}
          <span class="layers__name">{n === tree ? (head?.name ?? "Body") : label}</span>
        {/if}
        {#if collections.some((c) => n.modes?.[c])}<span class="layers__mode" title="its mode; what is inside follows it"><Icon name="circle-half" />{collections.filter((c) => n.modes?.[c]).map((c) => modeName(n.modes[c])).join(" · ")}</span>{/if}
        {#if n === tree}{@render headEnd()}{/if}
        {#if n !== tree && oneye && !editingName}
          <span class="layers__eye" role="presentation" title={n.hidden ? "Hidden at this width: show" : "Hide at this width"} onpointerdown={(e) => e.stopPropagation()}
            onclick={(e) => (e.stopPropagation(), oneye(n))}><Icon name={n.hidden ? "eye-slash" : "eye"} /></span>
        {:else if n.hidden}<span class="layers__eye" title="Hidden at this width (right button: show)"><Icon name="eye-slash" /></span>{/if}
      </svelte:element>
    {/each}
    {#if drag?.drop && drag.drop.zone !== "inside"}<i class="layers__line" style:top="{drag.drop.top}px" style:--depth={drag.drop.depth}></i>{/if}
  </div>
{/if}
