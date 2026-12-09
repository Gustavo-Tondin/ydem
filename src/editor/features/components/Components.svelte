<script>
  import Icon from "../../ui/Icon.svelte";
  import { componentAt, library } from "./library.svelte.js";

  // The Components tab (D16, D22; left.html "left-panel components"): every component drawn small,
  // by group (a plate of the Components canvas, a grey box that folds), its instances counted; a
  // search by name. A click on one goes to it (`ongo(group, component)`); on hover, its + inserts an
  // instance inside the selection or right after it (`oninsert(text)`) and its ⋯ (or the right
  // button) opens Go to component and Select all instances (`onmenu(event, name, actions)`); the
  // one the selection is (or is an instance of) is lit. `+` of the head: Create component from the selection
  // (`oncreate({name, group})` → {error} | anything), the name from its layer, the group the last
  // one used. `selected` = Frame.selectionInfo().
  let { selected = null, oninsert, ongo, oncreate, onmenu, onselect } = $props();

  let query = $state("");
  let form = $state(null); // {name, group} while Create component is open
  let last = $state(null); // the group last created in
  let closed = $state({}); // group file → folded
  const at = $derived(componentAt(selected)?.c.name);
  const kebab = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const groups = $derived(library.groups.map((g) => ({ ...g, components: g.components.filter((c) => c.name.includes(kebab(query) || query.trim())) })).filter((g) => g.components.length));
  const open = () => selected && (form = { name: kebab(selected.node.name || "") || selected.node.tag, group: last ?? library.groups[0]?.name ?? "Components" });
  async function create() {
    const f = form;
    if (!f?.name.trim()) return;
    const r = await oncreate({ name: f.name.trim(), group: f.group.trim() || "Components" });
    if (r?.error) return;
    last = f.group.trim() || "Components";
    form = null;
  }
  const keys = (e) => (e.key === "Enter" ? create() : e.key === "Escape" && (form = null));
  // The main drawn small: the page of its group with it alone, at the plate's width, scaled to the tile.
  const doc = (g, c) => `<!DOCTYPE html><html><head><base href="${new URL("/project/", location.href)}">
<link rel="stylesheet" href="tokens.css"><link rel="stylesheet" href="components.css"><link rel="stylesheet" href="styles.css">
</head><body class="${g.body.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}" style="display: grid; place-items: center; min-height: 100vh; padding: 1rem; overflow: hidden">${c.text}</body></html>`;
  const actions = (g, c) => [
    { icon: "arrow-right", name: "Go to component", run: () => ongo(g, c) },
    { icon: "selection-all", name: "Select all instances", run: () => onselect(c.name) },
  ];
</script>

<div class="components">
  <label class="search"><Icon name="magnifying-glass" /><input class="search__input" type="search" placeholder="Search" aria-label="Search components" bind:value={query} spellcheck="false" /></label>
  <div class="components__list">
    <h2 class="section-head">Components
      <button class="components__add" aria-label="Create component" title={selected ? "Create component from the selection" : "Select an element first"} disabled={!selected} data-create onclick={open}><Icon name="plus" /></button>
    </h2>
    {#if form}
      <div class="components__form" role="group" aria-label="New component">
        <span class="components__note">New component</span>
        <div class="components__row">
          <input class="components__field" aria-label="Component name" bind:value={form.name} spellcheck="false" data-name-field {@attach (el) => (el.focus(), el.select())} onkeydown={keys} />
          <button class="components__create" data-create-go onclick={create}>Create</button>
        </div>
        <label class="components__row"><span class="components__label">Group</span>
          <input class="components__field" bind:value={form.group} list="component-groups" spellcheck="false" data-group-field onkeydown={keys} /></label>
        <datalist id="component-groups">{#each library.groups as g (g.file)}<option value={g.name}></option>{/each}</datalist>
      </div>
    {/if}
    {#each groups as g (g.file)}
      <section class="fold" aria-label={g.name}>
        <button class="fold__row fold__row--head" aria-expanded={!closed[g.file]} onclick={() => (closed[g.file] = !closed[g.file])}>
          <Icon name={closed[g.file] ? "caret-right" : "caret-down"} /><span class="fold__name">{g.name}</span><i class="fold__end">{g.components.length}</i>
        </button>
        {#if !closed[g.file]}
          <div class="components__grid">
            {#each g.components as c (c.name)}
              <!-- component-tile: the main drawn small, ⋯ and + on hover, icon, name, instances -->
              <div class="tile" class:is-selected={at === c.name} data-component={c.name}>
                <button class="tile__thumb components__thumb" title="Go to {c.name}" data-go onclick={() => ongo(g, c)}
                  oncontextmenu={(e) => (e.preventDefault(), onmenu(e, c.name, actions(g, c)))}>
                  <iframe class="tile__frame" sandbox="allow-same-origin" tabindex="-1" title={c.name} srcdoc={doc(g, c)}></iframe>
                </button>
                <button class="tile__more" aria-label="More" title="More" onclick={(e) => onmenu(e, c.name, actions(g, c))}><Icon name="dots-three" /></button>
                <button class="tile__insert" aria-label="Insert {c.name}" title={selected ? `Insert ${c.name} after the selection` : "Select an element first"} disabled={!selected} data-insert
                  onclick={() => oninsert(c.text)}><Icon name="plus" /></button>
                <span class="tile__foot"><Icon name={c.variants?.length > 1 ? "diamonds-four" : "diamond"} /><span class="tile__name">{c.name}</span><i class="tile__uses components__count" title="instances">{c.instances}</i></span>
              </div>
            {/each}
          </div>
        {/if}
      </section>
    {/each}
    {#if !library.groups.length}<p class="components__note">No component yet: select an element and press +.</p>{/if}
    {#if library.loose.length}<p class="components__note" title="in components.css, with no main on the Components canvas">Without a main: {library.loose.map((c) => c.name).join(", ")}</p>{/if}
  </div>
</div>

<style>
  /* components: the search, then the head with + and the groups' boxes, each a grid of tiles
     (2 columns at 16rem, 1 at 12rem; .search, .section-head, .fold in base.css) */
  .components {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 0.75rem;
    min-height: 0;
  }

  /* its scrollbar in the panel's right padding, so the tiles keep their width */
  .components__list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    min-height: 0;
    margin-right: -0.5rem;
    overflow-y: auto;
    scrollbar-gutter: stable;
  }

  .components__list > :global(*) {
    flex: none;
  }

  .components__row {
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }

  .components__field {
    flex: 1;
    min-width: 0;
    height: 1.75rem;
    padding: 0 0.625rem;
    border-radius: var(--radius-field);
    background: var(--control);
    color: var(--on-chrome);
  }

  .components__add {
    display: grid;
    flex: none;
    place-items: center;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: var(--radius-group);
    color: var(--on-chrome-weak);
    transition: background-color var(--transition), color var(--transition);
  }

  .components__add:not(:disabled):hover {
    background: var(--control);
    color: var(--on-chrome);
  }

  .components__add:disabled {
    opacity: 40%;
  }

  .components__form {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    padding: 0.5rem;
    border-radius: var(--radius-group);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .components__create {
    flex: none;
    height: 1.75rem;
    padding: 0 0.75rem;
    border-radius: var(--radius-pill);
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 500;
  }

  .components__label {
    flex: none;
    width: 3rem;
    color: var(--on-chrome-weak);
  }

  .components__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(5.5rem, 1fr));
    gap: 0.125rem;
  }

  .tile {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    min-width: 0;
    border-radius: var(--radius-field);
    font-size: 0.75rem;
  }

  .tile.is-selected {
    background: var(--selection);
  }

  .tile__thumb {
    position: relative;
    overflow: hidden;
    height: 4.5rem;
    border-radius: var(--radius-field);
    background: var(--chrome);
  }

  /* its hairline over the drawing */
  .tile__thumb::after {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    box-shadow: inset 0 0 0 1px var(--line);
    content: "";
    transition: box-shadow var(--transition);
  }

  .tile:hover .tile__thumb::after {
    box-shadow: inset 0 0 0 1.5px var(--outline);
  }

  .tile.is-selected .tile__thumb::after {
    box-shadow: inset 0 0 0 1.5px var(--accent);
  }

  /* the plate's 320 px, at a third */
  .tile__frame {
    position: absolute;
    top: 0;
    left: 50%;
    width: 20rem;
    height: 13.5rem;
    border: 0;
    pointer-events: none;
    transform: translateX(-50%) scale(0.333);
    transform-origin: 50% 0;
  }

  /* ⋯ (its menu) on the left and + (Insert) on the right, on hover */
  .tile__more,
  .tile__insert {
    position: absolute;
    top: 0.25rem;
    left: 0.25rem;
    display: grid;
    place-items: center;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: var(--radius-group);
    background: var(--chrome);
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--on-chrome);
    opacity: 0%;
    transition: opacity var(--transition);
  }

  .tile__insert {
    right: 0.25rem;
    left: auto;
    background: var(--inverse);
    box-shadow: none;
    color: var(--on-inverse);
  }

  .tile:hover :is(.tile__more, .tile__insert:not(:disabled)),
  .tile :is(.tile__more, .tile__insert):focus-visible {
    opacity: 100%;
  }

  .tile__foot {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0 0.25rem 0.125rem;
    color: var(--on-chrome);
    --icon-size: 0.75rem;
  }

  .tile__foot > :global(.icon) {
    color: var(--component);
  }

  .tile__name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .tile__uses {
    color: var(--on-chrome-weak);
    font: 400 0.625rem / 1 var(--font-mono);
  }

  .components__note {
    padding: 0 0.625rem;
    color: var(--on-chrome-weak);
    font-size: 0.6875rem;
  }
</style>
