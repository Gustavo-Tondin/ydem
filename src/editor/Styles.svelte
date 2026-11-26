<script>
  import { KINDS } from "../core/style-kinds.js";
  import { clean, summary } from "./style.svelte.js";

  // The Styles tab's Styles (D17; formato-estilos.html): by section, each with its summary and how
  // many layers use it (none: grey). A click edits it in the right panel (`onedit(name)`), a double
  // click renames it (every page), the right button: Edit, Rename, Select all uses, Delete (only
  // unused). `styles` = bridge.styles(); `open` the one being edited; `onselect(name)` selects its
  // uses; `onmenu(e, name, actions)` opens the app's menu.
  let { styles, open = null, onedit, onselect, onmenu } = $props();
  let renaming = $state(null);
  let failed = $state(null); // {name, message}
  const groups = $derived(Object.keys(KINDS).map((k) => [k, styles.filter((st) => st.kind === k)]).filter(([, l]) => l.length));
  const uses = (st) => (st.used ? `${st.used} ${st.used > 1 ? "layers" : "layer"}` : "unused");
  async function edit(op, st, extra = {}) {
    const r = await window.bridge.editStyles({ op, name: st.name, ...extra });
    failed = r.error ? { name: st.name, message: clean(r.error) } : null;
  }
  const rename = (st, input) => {
    const to = input.value.trim();
    renaming = null;
    if (to && to !== st.name) edit("rename", st, { to });
  };
  const menu = (e, st) => {
    e.preventDefault();
    onmenu(e, st.name, [
      { icon: "text-t", name: "Edit", run: () => onedit(st.name) },
      { icon: "tabs", name: "Rename", run: () => (renaming = st.name) },
      { icon: "selection-all", name: "Select all uses", run: () => onselect(st.name) },
      { icon: "x", name: st.used ? `Delete (${st.used} ${st.used > 1 ? "places" : "place"})` : "Delete", disabled: !!st.used, run: () => edit("drop", st) },
    ]);
  };
</script>

{#each groups as [kind, list] (kind)}
  <div class="tokens__section" data-styles-group={kind}>
    <h2 class="tokens__title">{kind === "Typography" ? "Text" : kind}<span class="tokens__note">{list.length}</span></h2>
    {#each list as st (st.name)}
      {#if renaming === st.name}
        <label class="style__field styles__row"><input class="style__input" aria-label="Style name" value={st.name} {@attach (i) => (i.focus(), i.select())}
          onchange={(e) => rename(st, e.currentTarget)} onblur={(e) => rename(st, e.currentTarget)}
          onkeydown={(e) => (e.key === "Escape" && (renaming = null), e.key === "Enter" && e.currentTarget.blur())} /></label>
      {:else}
        <button class="styles__row" class:is-unused={!st.used} class:is-open={open === st.name} data-style-row={st.name}
          title={failed?.name === st.name ? failed.message : `.${st.name} · styles.css:${st.line} · ${uses(st)} on ${st.pages} ${st.pages === 1 ? "page" : "pages"}`}
          onclick={() => onedit(st.name)} ondblclick={() => (renaming = st.name)} oncontextmenu={(e) => menu(e, st)}>
          <span class="styles__name">{st.name}</span><span class="styles__summary">{summary(st)}</span><span class="styles__uses">{st.used || ""}</span>
        </button>
      {/if}
    {/each}
    {#if failed && list.some((st) => st.name === failed.name)}<p class="styles__failed">{failed.message}</p>{/if}
  </div>
{/each}

<style>
  /* a Style: name, its values in one line, the uses at the right; unused in grey */
  .styles__row {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    width: 100%;
    min-height: 1.75rem;
    padding: 0.25rem 0.5rem;
    border: none;
    border-radius: var(--radius-group);
    background: none;
    color: var(--on-chrome);
    font: inherit;
    font-size: 0.75rem;
    text-align: left;
  }

  .styles__row:hover,
  .styles__row.is-open {
    background: var(--control);
  }

  .styles__row.is-unused {
    color: var(--on-chrome-weak);
  }

  .styles__name {
    flex: none;
  }

  .styles__summary {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--on-chrome-weak);
    font-size: 0.6875rem;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .styles__uses {
    color: var(--on-chrome-weak);
    font-size: 0.6875rem;
  }

  .styles__failed {
    padding: 0 0.5rem;
    color: var(--danger);
    font-size: 0.6875rem;
  }

  .styles__row:focus-visible {
    outline: var(--ring) solid var(--accent);
  }
</style>
