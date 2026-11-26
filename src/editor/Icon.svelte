<script>
  // Phosphor (regular) glyph by name, painted in currentColor. Files in ./icons.
  const urls = import.meta.glob("./icons/*.svg", { eager: true, query: "?url", import: "default" });
  let { name } = $props();
</script>

<span class="icon" style:--icon={`url("${urls[`./icons/${name}.svg`]}")`} aria-hidden="true"></span>

<style>
  /* vars: --icon-size */
  .icon {
    flex: none;
    width: var(--icon-size, 0.875rem);
    height: var(--icon-size, 0.875rem);
    background: currentColor;
    mask: var(--icon) center / contain no-repeat;
  }
</style>
