<script>
  import StyleField from "./StyleField.svelte";

  // A row of fields over the first two columns: `list` [[name, StyleField's props]].
  let { s, list } = $props();
</script>

<div class="prop-row prop-row--fields">
  <div class="prop-row__controls">
    {#each list as [n, o] (n)}<div class="prop-row__cell"><StyleField {s} name={n} {...o} /></div>{/each}
  </div>
</div>
