<script module>
  export const ADDS = { KeyA: [1, 0], KeyR: [2, 0], KeyO: [2, 1], KeyT: [3, 0] }; // key → [button, tool] (Canvas's keys)
</script>

<script>
  import Icon from "../../ui/Icon.svelte";
  import { placing } from "../components/index.js";

  // `mode`, `side` (Side by side), `menuOpen` (the tools menu on screen): the canvas's; `space`: held, the
  // hand; `design`: a design canvas. `onadd(t, all)`: a tool that adds at the selection; `onevery(e, t,
  // name)`: the right button on one; `onclose(done, name)`: Cancel or Done of a variation made in place.
  let { mode = $bindable(), side = $bindable(), menuOpen = $bindable(false), space, design, editing, onadd, onevery, onclose } = $props();
  // The dock as Figma's (D22): a button per list of tools [tool, icon, name, key], each showing the
  // one picked last and a caret with its menu. Select, Use, Hand, Page and Text (P1a 9) are modes; Frame,
  // the shapes and Image (files picked in a dialog) add theirs at the selection (`onadd`), as the Insert list did.
  const DOCK = [
    [["select", "cursor", "Select", "V"], ["use", "hand-pointing", "Use", "P"], ["hand", "hand", "Hand", "H"]],
    [["frame", "hash", "Frame", "A"], ["page", "file", "Page", ""]],
    [["rectangle", "rectangle", "Rectangle", "R"], ["ellipse", "circle", "Ellipse", "O"], ["image", "image", "Image", ""]],
    [["text", "text-t", "Text", "T"]],
  ];
  const MODES = ["select", "use", "hand", "page", "text"];
  const chosen = $state(DOCK.map(() => 0)); // per button, the tool picked last
  const now = $derived(space ? "hand" : mode);
  // A design canvas (D9 of the CL): no Page; Frame draws a frame (a mode) instead of adding one at the selection.
  const dock = $derived(design ? DOCK.map((list) => list.filter(([t]) => t !== "page")) : DOCK);
  const tools = $derived(dock.map((list, g) => list.find(([t]) => t === now) ?? list[chosen[g]] ?? list[0]));
  $effect(() => dock.forEach((list, g) => { const i = list.findIndex(([t]) => t === mode); if (i >= 0) chosen[g] = i; }));
  let menu = $state(); // the tools menu (a popover), of button `menuOf`
  let menuOf = $state(0);
  export function use(g, i = chosen[g]) {
    const [t] = dock[g][i] ?? dock[g][0];
    chosen[g] = dock[g][i] ? i : 0;
    MODES.includes(t) || (design && t === "frame") ? (mode = t) : onadd(t);
  }
  let placeName = $state();
  const close = (done) => onclose(done, placeName?.value);
</script>

<!-- tool dock, only for a folder in the format (D22): per button the tool picked last, named over
     it on hover, and a caret that opens its menu (as Figma's); then the views -->
{#if editing && placing.at}
<!-- a variation made in place (D13): its name, Cancel and Done, in the dock's place -->
<div class="place" role="toolbar" aria-label="New variant" data-place={placing.at.block}>
  <Icon name="diamonds-four" />
  <span class="place__block">{placing.at.block} /</span>
  <input class="place__name" data-place-name value={placing.at.name} aria-label="Variant name" spellcheck="false" bind:this={placeName}
    onkeydown={(e) => e.key === "Enter" && close(true)} />
  <button class="place__button" data-place-cancel onclick={() => close(false)}>Cancel</button>
  <button class="place__button place__button--done" data-place-done onclick={() => close(true)}>Done</button>
</div>
{:else if editing}
<div class="dock" role="toolbar" aria-label="Tools">
  {#each tools as [t, icon, name, k], g (g)}
    <button class="dock__tool" style:anchor-name="--dock-{g}" data-tool={t} aria-pressed={t === now} aria-label={k ? `${name} (${k})` : name}
      onclick={() => use(g)} oncontextmenu={(e) => (e.preventDefault(), MODES.includes(t) || onevery(e, t, name))}>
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
