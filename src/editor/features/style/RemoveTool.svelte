<script>
  import Icon from "../../ui/Icon.svelte";

  // The row's button that takes a list's item away: its declarations here, one write.
  let { s, p, label, names } = $props();
  const own = $derived(names.filter((n) => s.p[n].tag === "here"));
  const drop = () => ((p.added = ""), s.writeAll(own.map((n) => [n, ""])));
</script>

<button class="style__action style__action--panel prop-row__tool" aria-label={label} title={own.length ? `${label}: ${own.join(", ")}` : "nothing set here"} data-remove={label} disabled={!own.length || !s.can} onclick={drop}><Icon name="minus" /></button>
