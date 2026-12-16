<script>
  import Icon from "../../../ui/Icon.svelte";
  import { componentAt, multiEdit } from "../../components/index.js";
  import { kind } from "../../../ui/breakpoint.js";
  import { typeIcon } from "../../../../core/format/index.js";

  // The panel's head: the layer's type icon, name and breakpoint, or the page; off the source, the
  // width chip (D15) with Apply to… (C4) and ↺; Multi-edit variants (D16) and Select matching layers.
  // `world`: on a design canvas, which has no device (P1a 3).
  let { s, p, page, world = false, onmatch } = $props();
  const selected = $derived(s.selected);
  const row = $derived(!selected?.computed["flex-direction"].startsWith("column"));
</script>

<div class="style__section" data-section="Selection">
  <!-- the layer: its type's icon, name and breakpoint; off the source, the chip counts this width's own values and opens in place -->
  {#if page}
  <h2 class="style__title style__title--selection" title="the page"><span class="style__type"><Icon name="file" /></span><span class="style__name">{page.src}</span></h2>
  {:else}
  <h2 class="style__title style__title--selection" title={selected.node.type ?? selected.node.tag}><span class="style__type"><Icon name={typeIcon(selected.node.type, row)} /></span>
    <span class="style__name">{p.many > 1 ? `${p.many} selected` : selected.label}</span>{#if !world}<span class="style__weak" title={s.mark}>{kind(s.width)[0]}</span>{/if}
    {#if s.overrides.length}
      {@const n = s.overrides.length}
      <span class="style__chip" class:is-open={p.chip === s.el || p.applyList} data-chip={n} role="group" aria-label="{n} {n > 1 ? 'values' : 'value'} at {s.mark}" onpointerleave={() => (p.chip = null)}>
        <button class="style__chip-count" title="{n} {n > 1 ? 'values' : 'value'} at {s.mark}" onclick={() => (p.chip = s.el)}>{s.mark} · {n}</button>
        <span class="style__chip-open">{n} {n > 1 ? "values" : "value"} at <b>{s.mark}</b>
          <button class="style__apply" data-apply style:anchor-name="--apply-to" aria-haspopup="dialog" aria-expanded={p.applyList} onclick={() => (p.applyList = !p.applyList)}>Apply to…</button>
          <button class="style__action style__action--panel" data-reset-width aria-label="Reset this width" title="Reset this width" onclick={() => s.resetWidth()}><Icon name="arrow-counter-clockwise" /></button>
        </span>
      </span>
    {/if}
    <span class="style__tools">
      {#if componentAt(selected) && !componentAt(selected).instance && componentAt(selected).c.variants.length > 1}
        <button class="style__action style__action--panel" class:is-on={multiEdit.on} data-multi aria-pressed={multiEdit.on} aria-label="Multi-edit variants"
          title="Multi-edit variants: the same part in every variant" onclick={() => (multiEdit.on = !multiEdit.on)}><Icon name="stack" /></button>
      {/if}
      <button class="style__action style__action--panel" data-match aria-label="Select matching layers" title="Select matching layers" onclick={() => onmatch()}><Icon name="selection-all" /></button>
    </span>
  </h2>
  {/if}
  {#if s.failed?.prop === ""}<p class="style__note style__note--failed">{s.failed.message}</p>{/if}
  {#if s.own.error}<p class="style__note style__note--failed">{s.own.error}</p>{/if}
</div>
