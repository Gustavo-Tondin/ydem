<script>
  // Phosphor (regular) glyph by name, painted in currentColor. Files in ./icons.
  const urls = import.meta.glob("./icons/*.svg", { eager: true, query: "?url", import: "default" });
  let { name } = $props();
</script>

<span class="icon" style:--icon={`url("${urls[`./icons/${name}.svg`]}")`} aria-hidden="true"></span>
