<script>
  import { KINDS } from "../../../core/format/index.js";
  import Icon from "../../ui/Icon.svelte";
  import { clean, summary } from "../../ui/values.js";

  // The Styles tab's Styles (D17; formato-estilos.html): by section, each with its summary and how
  // many layers use it (none: grey). A click edits it in the right panel (`onedit(name)`), a double
  // click renames it (every page), the right button: Edit, Rename, Select all uses, Delete (only
  // unused). `styles` = bridge.styles(); `open` the one being edited; `onselect(name)` selects its
  // uses; `onmenu(e, name, actions)` opens the app's menu.
  // In the Assets tab (left.html "left-panel assets"): a grey box per section that folds, the rows
  // filtered by `query`.
  let { styles, query = "", open = null, onedit, onselect, onmenu } = $props();
  let closed = $state({});
  const ICONS = { Typography: "text-t", Fill: "circle", Border: "square", Effects: "star" };
  let renaming = $state(null);
  let failed = $state(null); // {name, message}
  const groups = $derived(Object.keys(KINDS).map((k) => [k, styles.filter((st) => st.kind === k && st.name.includes(query.trim()))]).filter(([, l]) => l.length));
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

{#if groups.length}<h2 class="section-head">Styles</h2>{/if}
{#each groups as [kind, list] (kind)}
  <div class="fold" data-styles-group={kind}>
    <button class="fold__row fold__row--head" aria-expanded={!closed[kind]} onclick={() => (closed[kind] = !closed[kind])}>
      <Icon name={closed[kind] ? "caret-right" : "caret-down"} /><span class="fold__name">{kind === "Typography" ? "Text" : kind}</span><i class="fold__end">{list.length}</i>
    </button>
    {#if !closed[kind]}
      {#each list as st (st.name)}
        {#if renaming === st.name}
          <label class="fold__row"><input class="style__input styles__field" aria-label="Style name" value={st.name} {@attach (i) => (i.focus(), i.select())}
            onchange={(e) => rename(st, e.currentTarget)} onblur={(e) => rename(st, e.currentTarget)}
            onkeydown={(e) => (e.key === "Escape" && (renaming = null), e.key === "Enter" && e.currentTarget.blur())} /></label>
        {:else}
          <button class="fold__row styles__row" class:is-unused={!st.used} class:is-open={open === st.name} data-style-row={st.name}
            title={failed?.name === st.name ? failed.message : `.${st.name} · styles.css:${st.line} · ${uses(st)} on ${st.pages} ${st.pages === 1 ? "page" : "pages"}`}
            onclick={() => onedit(st.name)} ondblclick={() => (renaming = st.name)} oncontextmenu={(e) => menu(e, st)}>
            <Icon name={ICONS[kind]} /><span class="fold__name">{st.name}</span><span class="fold__end styles__summary">{summary(st)}</span>
          </button>
        {/if}
      {/each}
      {#if failed && list.some((st) => st.name === failed.name)}<p class="styles__failed">{failed.message}</p>{/if}
    {/if}
  </div>
{/each}

<style>
  /* a Style: its section's icon, name, its values in mono at the right; unused in grey, the one
     the right panel edits lit */
  .styles__row > :global(.icon:first-child) {
    color: var(--accent);
  }

  .styles__row.is-open {
    background: var(--selection);
  }

  .styles__row.is-unused,
  .styles__row.is-unused > :global(.icon:first-child) {
    color: var(--on-chrome-weak);
  }

  .styles__summary {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .styles__field {
    flex: 1;
  }

  .styles__failed {
    padding: 0 0.5rem;
    color: var(--danger);
    font-size: 0.6875rem;
  }
</style>
