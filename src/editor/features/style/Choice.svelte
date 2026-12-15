<script>
  import Icon from "../../ui/Icon.svelte";

  // Segments of glyphs for a property (Display, Text align): `list` [[value, icon, label, css?]], the
  // computed value `now` pressed; another one, as inline or contents, presses none and shows as the
  // hint. A click writes it, on the pressed one declared here takes it away; `pick(v, on)` instead.
  let { s, name, list, now, pick } = $props();
  const press = (v, on) => s.write(name, on && s.p[name].tag === "here" ? "" : v);
</script>

<div class="style__segments style__segments--icons" data-prop={name} title={list.some(([v]) => v === now) ? s.p[name].note : `${now} · ${s.p[name].note}`}>
  {#each list as [v, icon, label, css] (v)}
    <button class="style__segment" aria-pressed={v === now} aria-label={label} title={css ?? `${name}: ${v}`} data-value={v} disabled={!s.can} onclick={() => (pick ?? press)(v, v === now)}><Icon name={icon} /></button>
  {/each}
  {#if !list.some(([v]) => v === now)}<span class="style__hint">{now}</span>{/if}
</div>
