<script>
  import { isComponent } from "../components/index.js";

  // What a frame draws over its page, inside `.frame__hit` (rects in frame px): the instance made a
  // variation in place (`placed`), the layer under the pointer in the layers (`hov`), the drag on
  // screen (`lifting`: the box it goes into, the slot and the ghost), else the selection: with
  // `others`, each one's outline alone (`sel` and `rest`); else `sel` with a tick per padding side and
  // gap (`drag` on its grip), each auto margin dashed with "auto" (P1a 8), the size handles (`resize`, `hug` on a double click; none at the sides
  // when `whole`), its label (inside when `zoom` leaves no room above, or when `top`: a design canvas's frame, whose name
  // is above it, D17 of the P1a), the magnet's `guides` and Alt's
  // `measured` distances. `grip(name, side)` as Frame's; `picked`: outlined as data-picked, no handles.
  let { sel, rest, others, hov, placed, measured, lifting, guides, whole, picked, top, zoom, grip, drag, resize, hug } = $props();
  // The size handles: sides, then corners on top of them.
  const SIZES = [[0, -1], [1, 0], [0, 1], [-1, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]];
</script>

{#if placed}
  <div class="placing"><div class="placing__box" style:left="{placed.left}px" style:top="{placed.top}px" style:width="{placed.width}px" style:height="{placed.height}px"></div></div>
{/if}
{#if hov}
  <div class="hov" style:left="{hov.left}px" style:top="{hov.top}px" style:width="{hov.width}px" style:height="{hov.height}px"></div>
{/if}
{#if lifting}
  {@const [w, h] = lifting.ghost}
  {#if lifting.into}<div class="hov" style:left="{lifting.into.left}px" style:top="{lifting.into.top}px" style:width="{lifting.into.width}px" style:height="{lifting.into.height}px"></div>{/if}
  <div class="slot" style:left="{lifting.slot.left}px" style:top="{lifting.slot.top}px" style:width="{lifting.slot.width}px" style:height="{lifting.slot.height}px"></div>
  {#if lifting.at}<div class="ghost" style:left="{lifting.at[0]}px" style:top="{lifting.at[1]}px" style:width="{w}px" style:height="{h}px"></div>{/if}
{:else if sel && others.length}
  {#each [sel, ...rest] as s, i (s.data.selector)}
    {@const r = s.rect}
    <div class="sel" data-selection={i || picked ? undefined : s.info} data-also={i && !picked ? s.info : undefined} data-picked={picked ? s.info : undefined} style:left="{r.left}px" style:top="{r.top}px" style:width="{r.width}px" style:height="{r.height}px"></div>
  {/each}
{:else if sel}
  {@const r = sel.rect}
  <div class="sel" class:is-component={isComponent(sel.node.classes)} data-selection={picked ? undefined : sel.info} data-picked={picked ? sel.info : undefined} style:left="{r.left}px" style:top="{r.top}px" style:width="{r.width}px" style:height="{r.height}px">
    {#each sel.ticks as t, i (i)}
      {@const g = grip?.(t.kind === "gap" ? "gap" : "padding", t.side)}
      <!-- svelte-ignore a11y_no_static_element_interactions (pointer only: the keys are the panel's Gap and Padding fields) -->
      {#if g}<i class="sel__grip sel__grip--{t.kind}" class:is-v={t.v} data-side={t.side} style:left="{t.x}px" style:top="{t.y}px" style:--bw="{t.bw}px" style:--bh="{t.bh}px" onpointerdown={(e) => drag(e, t, g)}></i>{/if}
      <i class="sel__tick sel__tick--{t.kind}" class:is-v={t.v} style:left="{t.x}px" style:top="{t.y}px"></i>
    {/each}
    {#if sel.computed.display !== "inline"}
      {@const [gw, gh] = [grip?.("width"), grip?.("height")]}
      {#each SIZES as [ax, ay] (`${ax} ${ay}`)}
        {#if (!ax || (gw && !whole)) && (!ay || gh)}
          <!-- svelte-ignore a11y_no_static_element_interactions (pointer only: the keys are the panel's Width and Height fields) -->
          <i class="sel__size" class:is-corner={ax && ay} data-size="{ax} {ay}" style:left="{(ax + 1) * 50}%" style:top="{(ay + 1) * 50}%"
            style:cursor={ax && ay ? (ax === ay ? "nwse-resize" : "nesw-resize") : ax ? "ew-resize" : "ns-resize"}
            onpointerdown={(e) => resize(e, ax, ay, gw, gh)} ondblclick={() => hug([ax && gw, ay && gh])}></i>
        {/if}
      {/each}
    {/if}
    {#each sel.autos as l, i (i)}
      {@render line(l, true, true)}
      <span class="measure measure--auto" style:left="{(l.x1 + l.x2) / 2}px" style:top="{(l.y1 + l.y2) / 2}px">auto</span>
    {/each}
    <span class="sel__label" class:is-inside={top || r.top * zoom < 24}>{sel.text}</span>
  </div>
  {#each Object.values(guides).filter(Boolean) as g, i (i)}{@render line(g)}{/each}
  {#if measured}
    {@const b = measured.box}
    <div class="hov hov--measure" style:left="{b.left}px" style:top="{b.top}px" style:width="{b.width}px" style:height="{b.height}px"></div>
    {#each measured.lines as l, i (i)}
      {@render line(l)}
      {#if l.dash}{@render line(l.dash, true)}{/if}
      <span class="measure" style:left="{(l.x1 + l.x2) / 2}px" style:top="{(l.y1 + l.y2) / 2}px">{l.v}</span>
    {/each}
  {/if}
{/if}
{#snippet line(l, dashed = false, auto = false)}
  <i class="line" class:is-v={l.x1 === l.x2} class:is-dashed={dashed} class:is-auto={auto} style:left="{Math.min(l.x1, l.x2)}px" style:top="{Math.min(l.y1, l.y2)}px"
    style:width="{Math.abs(l.x2 - l.x1)}px" style:height="{Math.abs(l.y2 - l.y1)}px"></i>
{/snippet}
