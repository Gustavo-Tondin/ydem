<script>
  import Icon from "../../ui/Icon.svelte";

  // A select of a few values with their names (Image's Fit and Focus, Form field's Type); one not
  // listed shows as it is. `origin`: the property's when not given.
  let { s, p, prop, names, now, onpick, origin } = $props();
</script>

<label class="style__field style__field--pick" data-origin={origin ?? s.p[prop]?.tag ?? "none"} title={prop}>
  <select class="style__select" data-prop={prop} aria-label={prop} disabled={!s.can || p.many > 1} value={now} onchange={(e) => onpick(e.currentTarget.value)}>
    {#each [...new Set([...Object.keys(names), now])] as v (v)}<option value={v}>{names[v] ?? v}</option>{/each}
  </select>
  <Icon name="caret-down" />
</label>
