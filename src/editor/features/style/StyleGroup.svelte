<script>
  // A property's group in the style panel: its label over its field(s); the label scrubs the
  // number when `scrubs` (`s` = the panel's Style). The field shows the origin (StyleField). `names`: several properties under one tag
  // (Align), which takes the strongest origin of them and their notes.
  let { s, name, names = [name], label, scrubs = true, children } = $props();
  const all = $derived(names.map((n) => s.p[n]));
  const p = $derived(["here", "source", "class", "inherited"].map((t) => all.find((q) => q.tag === t)).find(Boolean) ?? all[0]);
  const note = $derived(names.length > 1 ? names.map((n, i) => `${n}: ${all[i].note}`).join("\n") : p.note);
</script>

<div class="style__group">
  <span class="style__tag style__tag--{p.tag}" class:style__scrub={scrubs} title={note} {@attach scrubs && s.scrub(name)}>{label}</span>
  {@render children()}
</div>
