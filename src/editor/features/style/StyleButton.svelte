<script>
  import Icon from "../../ui/Icon.svelte";

  // A section's Styles (D17, D21): opens the list of its kind's Styles, to apply one or make one.
  let { s, p, kind } = $props();
</script>

<button class="style__add style__styles" aria-label="{kind} Styles" title="Apply or create a {kind === 'Typography' ? 'text' : kind.toLowerCase()} Style" data-styles={kind}
  style:anchor-name="--styles-{kind}" disabled={!s.can} onclick={() => (p.listOf = p.listOf === kind ? null : kind)}><Icon name="grid-four" /></button>
