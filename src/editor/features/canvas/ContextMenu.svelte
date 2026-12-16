<script>
  import Icon from "../../ui/Icon.svelte";
  import { refusal } from "../../ui/refusal.js";
  import { kind, mark } from "../../ui/breakpoint.js";
  import { library } from "../components/index.js";
  import { senseIn, spans } from "../../../core/format/index.js";

  // Right button on a plate's head or on a frame (not in Use), or the active bar's "Breakpoint +"
  // (straight to the widths): add a breakpoint (a listed width or one typed; the sense, ≤ or ≥, on
  // a toggle always there: the first breakpoint's, or the page's switched, D3), make this one the
  // source (Primary), switch the page's sense, remove it. The <section> of
  // .canvas.html changes (canvas-edit), the watcher redraws, Ctrl+Z goes back. Or a list of
  // actions under a note (Canvas.actionMenu). `isOpen`: the menu on screen (the canvas's keys
  // leave it its own); `onadded(section, width)`: a breakpoint added.
  let { frames, canvasFile, say, onadded, isOpen = $bindable(false) } = $props();
  const WIDTHS = [1440, 1024, 768, 540, 360];
  let ctx = $state(null); // {section, key (null on the head), x, y, sub, only, sense (the first breakpoint's)}
  let menu = $state();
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
  export function open(at) {
    ctx = { sub: false, only: false, sense: "max", ...at, x: Math.min(at.x, innerWidth - 400), y: Math.min(at.y, innerHeight - 280) };
    menu.showPopover();
  }
  async function editCanvas(op, width, sense = op === "add" && first ? ctx.sense : undefined, close = true) {
    const { line, src, section } = ctxFrames[0];
    if (close) menu.hidePopover();
    const r = await window.bridge.editCanvas({ file: canvasFile, op, line, src, width, ...(sense && { sense }) });
    if (r.error) return say(refusal(r.error));
    if (op === "add") onadded(section, width);
  }
  // The toggle: the first breakpoint's sense, or the page's switched with the menu kept open.
  const sensed = $derived(first ? ctx?.sense : ctxSpec && senseIn(ctxSpec));
  const sense = (to) => (first ? (ctx.sense = to) : to !== sensed && editCanvas("sense", undefined, to, false));
  function other(e) {
    if (e.key !== "Enter") return;
    const w = Number(e.currentTarget.value);
    if (Number.isInteger(w) && w >= 200 && w <= 3840 && !ctxFrames.some((f) => f.width === w)) editCanvas("add", w);
    else say(ctxFrames.some((f) => f.width === w) ? `${ctxFrames[0].src} has ${w} already` : "a width from 200 to 3840");
  }
  // Duplicate page (B3): `<src>-copy.html` beside it, its frames like the original's.
  async function duplicate(src) {
    menu.hidePopover();
    const r = await window.bridge.editCanvases({ op: "duplicate", file: canvasFile, src });
    if (r.error) say(refusal(r.error));
    else if (r.moved) say(`${r.moved.from ?? "The canvas"} moved to ${r.moved.created}`);
  }
</script>

<!-- right-button menu: the frame's or the plate's actions, and the widths to add beside it -->
<div class="ctx" popover role="presentation" bind:this={menu} style:left="{ctx?.x ?? 0}px" style:top="{ctx?.y ?? 0}px"
  ontoggle={(e) => (isOpen = e.newState === "open")}>
  {#if ctx?.actions}
    {#snippet item(a, sub)}
      {#if a.divide}<span class="ctx__divider"></span>{/if}
      {#if a.items}
        <button class="dock__item" class:is-open={ctx.open === a.name} role="menuitem" aria-haspopup="menu" aria-expanded={ctx.open === a.name} onclick={() => (ctx.open = a.name)} onpointerenter={() => (ctx.open = a.name)}>
          <span></span><Icon name={a.icon} /><span class="dock__name">{a.name}</span><Icon name="caret-right" />
        </button>
      {:else}
        <button class="dock__item" role="menuitem" disabled={a.disabled} onclick={() => (menu.hidePopover(), a.run())} onpointerenter={() => sub || (ctx.open = null)}>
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
        {#if first}<p class="ctx__note">First breakpoint of {ctxFrames[0].src}</p>{/if}
        {#if !ctxGroup}
          <div class="ctx__sense" role="group" aria-label="Sense">
            {#each [["max", "≤ Max width"], ["min", "≥ Min width"]] as [v, name] (v)}
              <button class="ctx__sense-option" aria-pressed={sensed === v} onclick={() => sense(v)}>{name}</button>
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
        <input class="ctx__other" type="number" min="200" max="3840" step="1" placeholder="Other width, Enter" aria-label="Other width" onkeydown={other} />
        {#if first}<p class="ctx__note ctx__foot">The next breakpoints follow this sense.</p>{/if}
      </div>
    {/if}
  {/if}
</div>
