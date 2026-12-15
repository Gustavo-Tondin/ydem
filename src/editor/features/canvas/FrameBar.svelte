<script>
  import Icon from "../../ui/Icon.svelte";
  import { kind, mark } from "../../ui/breakpoint.js";

  // A breakpoint frame's bar (D3): kind icon and ≤ 768 always, the name when it fits, what it covers on
  // the active one only (Primary for a source alone); a press on it selects the page's <body>.
  // `overrides`: the count of this width's own values (Frame's); `scrolls`: the page scrolls inside.
  let { src, width, spec, source, span, active, picked, scrolls, overrides, onadd } = $props();
  const [kindName, kindIcon] = $derived(kind(width));
  const covers = $derived(mark(width, spec)); // ≤ 768, ≥ 768, the source's width alone (D3)
  const alone = $derived(source && !(spec?.widths.length > 1)); // the source with no breakpoint: Primary
</script>

<p class="frame__bar" class:is-active={active || picked} class:is-source={source} title="{src} · {kindName} {covers}{source ? " · primary" : ""} · {span}{scrolls ? " · scrolls inside" : ""}">
  <Icon name={kindIcon} /><span class="frame__kind">{kindName}</span><b>{covers}</b>
  {#if active}<span class="frame__span">{alone ? "Primary" : span}</span>{/if}
  {#if overrides}<span class="frame__overrides" title="values of this breakpoint's own, in its @media">{overrides} override{overrides > 1 ? "s" : ""}</span>{/if}
  {#if active}<button class="frame__add" class:is-inert={!onadd} inert={!onadd} aria-haspopup="menu" title="Add a breakpoint to {src}" onclick={(e) => onadd?.(e.currentTarget)}><span class="frame__add-name">Breakpoint</span><span class="frame__plus"><Icon name="plus" /></span></button>{/if}
</p>
