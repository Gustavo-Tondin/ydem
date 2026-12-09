<script>
  import FloatList from "../../ui/FloatList.svelte";
  import Icon from "../../ui/Icon.svelte";
  import { modeName } from "../../ui/values.js";

  // The list of Modes (D20, D21; formato-modos.html, 3), to the left of the panel. With a
  // `collection`: Auto (the parent's mode, `auto`) and its modes, the element's own (`own`)
  // checked (a converted site's default has no name: only Auto reaches it); without, the
  // `collections` it can set. `onpick(collection, mode)`: mode "" is Auto,
  // null a collection picked (its modes come next).
  let { collection = null, collections = [], own = "", auto = "", anchor, onpick, onclose } = $props();
</script>

<FloatList name="modes-list" {anchor} label="Modes" {onclose}>
  {#if collection}
    <p class="modes-list__group">{collection.name}</p>
    <button class="style__option style__option--pick" data-pick="" onclick={() => onpick(collection.name, "")}>
      <span class="style__option-name">Auto</span><span class="style__hint">{modeName(auto)}</span>
    </button>
    {#each collection.modes.filter((m) => m.name) as m (m.name)}
      <button class="style__option style__option--pick" class:is-active={own === m.name} data-pick={m.name} onclick={() => onpick(collection.name, m.name)}>
        <span class="style__option-name">{modeName(m.name)}</span>{#if own === m.name}<Icon name="check" />{/if}
      </button>
    {/each}
  {:else}
    <p class="modes-list__group">Collection</p>
    {#each collections as c (c.name)}
      <button class="style__option style__option--pick" data-pick-collection={c.name} onclick={() => onpick(c.name, null)}>
        <span class="style__option-name">{c.name}</span><span class="style__hint">{c.modes.length} modes</span>
      </button>
    {/each}
  {/if}
</FloatList>

<style>
  /* a group's name over its rows */
  .modes-list__group {
    padding: 0.25rem 0.5rem;
    color: var(--on-chrome-weak);
    font-size: 0.6875rem;
  }
</style>
