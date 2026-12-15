<script>
  import Icon from "../../ui/Icon.svelte";
  import { summary } from "../../ui/values.js";

  // The section's Style (D17): its name on top, Detach copies its values onto the element and takes it off.
  let { s, kind } = $props();
  const st = $derived(s.applied[kind]);
</script>

{#if st}
  <div class="style__applied" data-applied={st.name} title="{st.name}: {summary(st)}">
    <span class="style__applied-name">{st.name}</span>
    <button class="style__action style__action--panel" data-detach aria-label="Detach Style" title="Detach Style" disabled={!s.can} onclick={() => s.styleOp("detach", { name: st.name })}><Icon name="link-break" /></button>
  </div>
{/if}
