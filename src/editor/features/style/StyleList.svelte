<script>
  import { untrack } from "svelte";
  import FloatList from "../../ui/FloatList.svelte";
  import Icon from "../../ui/Icon.svelte";
  import { summary } from "../../ui/values.js";

  // A section's Style button list (D17, D21; formato-estilos.html): to the left of the panel, at
  // the button's height. Search, + (a new Style from the selection's values of the section), the
  // Styles of the section; a click applies one (in place of the section's other). `s` = the
  // panel's Style; `kind` the section; `styles` = bridge.styles(); `anchor` the button's
  // anchor-name; `onclose()`.
  let { s, kind, styles, anchor, onclose } = $props();
  let find = $state("");
  let making = $state(false);
  const slug = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").replace(/^(?=\d)/, "s-");
  let name = $state(untrack(() => slug(s.selected.node.name || s.selected.node.tag)) || "style"); // the layer's name (the list opens anew per selection)
  const list = $derived(styles.filter((st) => st.kind === kind && st.name.includes(find.trim().toLowerCase())));
  const on = $derived(s.applied[kind]?.name);
  const run = async (op, extra) => (await s.styleOp(op, extra)) && onclose();
</script>

<FloatList name="styles-list" {anchor} label="{kind} Styles" {onclose}>
  {#if making}
    <form class="styles-list__new" onsubmit={(e) => (e.preventDefault(), run("create", { kind, name: name.trim() }))}>
      <p class="styles-list__title">New {kind === "Typography" ? "text" : kind.toLowerCase()} Style</p>
      <input class="styles-list__input" aria-label="Style name" bind:value={name} onfocus={(e) => e.currentTarget.select()} />
      <button class="styles-list__create" type="submit" disabled={!name.trim()}>Create</button>
      {#if s.failed && !s.failed.prop}<p class="styles-list__failed">{s.failed.message}</p>{/if}
    </form>
  {:else}
    <div class="styles-list__head">
      <input class="styles-list__input" placeholder="Search" aria-label="Search Styles" bind:value={find} />
      <button class="styles-list__add" aria-label="Create Style" title="Create {kind === 'Typography' ? 'text' : kind.toLowerCase()} Style from the selection" onclick={() => (making = true)}><Icon name="plus" /></button>
    </div>
    {#each list as st (st.name)}
      <button class="style__option styles-list__row" class:is-active={st.name === on} data-style={st.name} disabled={st.name === on} onclick={() => run("apply", { name: st.name })}>
        <span class="style__option-name">{st.name}</span><span class="style__hint">{summary(st)}</span>
      </button>
    {:else}
      <p class="styles-list__empty">No {kind === "Typography" ? "text" : kind.toLowerCase()} Styles</p>
    {/each}
    {#if s.failed && !s.failed.prop}<p class="styles-list__failed">{s.failed.message}</p>{/if}
  {/if}
</FloatList>
