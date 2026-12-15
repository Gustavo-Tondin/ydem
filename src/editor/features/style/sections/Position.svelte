<script>
  import Icon from "../../../ui/Icon.svelte";
  import Fields from "../Fields.svelte";

  // Position (D6): the position, X and Y, rotation and Z.
  let { s } = $props();
  const selected = $derived(s.selected);
</script>

<!-- a select in a field (Position): the value pressed, capitalized -->
{#snippet pick(name, list, now, onpick)}
  <label class="style__field style__field--pick" data-origin={s.p[name].tag} title="{name} · {s.p[name].note}">
    <select class="style__select" data-prop={name} aria-label={name} disabled={!s.can} value={now} onchange={(e) => onpick(e.currentTarget.value)}>
      {#each [...new Set([...list, now])] as v (v)}<option value={v}>{v[0].toUpperCase() + v.slice(1)}</option>{/each}
    </select>
    <Icon name="caret-down" />
  </label>
{/snippet}
<div class="style__section" data-section="Position">
  <h2 class="style__title">Position</h2>
  <div class="prop-row">
    <span class="prop-row__label">Position</span>
    <div class="prop-row__controls">{@render pick("position", ["static", "relative", "absolute", "fixed", "sticky"], selected.computed.position, (v) => s.write("position", v))}</div>
  </div>
  <Fields {s} list={[["left", { label: "X", tokens: "length" }], ["top", { label: "Y", tokens: "length" }]]} />
  <Fields {s} list={[["rotate", { icon: "arrow-clockwise" }], ["z-index", { label: "Z" }]]} />
</div>
