<script>
  // A design canvas's chrome on the plane (CL, D9): each frame's name above its top left corner, as
  // in Figma, at the file's coordinates (the world puts them there); a press selects the frame (the
  // canvas's `select` reads `data-index`, its index in the <body>), a double click names it
  // (`onrename(path, name)`; Enter keeps, Esc drops). `selected`: the index of the frame selected.
  let { frames = [], selected = null, onrename = null } = $props();
  let naming = $state(null); // the index of the frame whose name is typed
  function done(f, value) {
    if (naming !== f.path[1]) return; // Enter named it already; this is the blur after
    naming = null;
    const v = value.trim();
    if (v && v !== f.name) onrename?.(f.path, v);
  }
</script>

{#each frames as f (f.path[1])}
  <p class="design__name" class:is-selected={selected === f.path[1]} data-index={f.path[1]} style:left="{f.x}px" style:top="{f.y}px" style:width="{f.w}px"
    title={f.name ?? "Frame"} ondblclick={() => onrename && (naming = f.path[1])}>
    {#if naming === f.path[1]}
      <input class="design__field" value={f.name ?? ""} aria-label="Frame name" spellcheck="false" {@attach (el) => (el.focus(), el.select())}
        onmousedown={(e) => e.stopPropagation()} onkeydown={(e) => (e.stopPropagation(), e.key === "Enter" ? done(f, e.currentTarget.value) : e.key === "Escape" && (naming = null))}
        onblur={(e) => done(f, e.currentTarget.value)} />
    {:else}{f.name ?? "Frame"}{/if}
  </p>
{/each}

