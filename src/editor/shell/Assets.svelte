<script>
  import Icon from "../ui/Icon.svelte";
  import { Tokens } from "../features/tokens/index.js";
  import { Styles } from "../features/style/index.js";
  import { Organize } from "../features/organize/index.js";

  // The Assets tab (D8; left.html "left-panel assets"): a search over the names, then Variables,
  // Styles and, closed and last, Organize. `organize()` opens Organize (the folder's menu).
  let { tokens, vars, modes = $bindable({}), styles, styleOpen, proposals, organizing = $bindable(false), ontable, onedit, onselect, onmenu, onplace, onhover } = $props();
  let query = $state("");
  let organizer;
  export const organize = () => organizer.show();
</script>

<div class="assets">
  <label class="search"><Icon name="magnifying-glass" /><input class="search__input" type="search" placeholder="Search" aria-label="Search variables and styles" bind:value={query} spellcheck="false" /></label>
  <div class="assets__list">
    <Tokens {tokens} {vars} bind:modes {ontable} {query} />
    <Styles {styles} {query} open={styleOpen} {onedit} {onselect} {onmenu} />
    <Organize bind:this={organizer} bind:open={organizing} list={proposals} {onplace} {onhover} />
  </div>
</div>

<style>
  .assets {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 0.75rem;
    min-height: 0;
  }

  /* its scrollbar in the panel's right padding, so the rows keep their width */
  .assets__list {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    min-height: 0;
    margin-right: -0.5rem;
    overflow-y: auto;
    scrollbar-gutter: stable;
  }

  .assets__list > :global(*) {
    flex: none;
  }

  .assets :global(.tokens__section) {
    padding: 0;
    border: 0;
  }
</style>
