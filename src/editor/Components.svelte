<script>
  import Icon from "./Icon.svelte";
  import { library } from "./library.svelte.js";

  // The Components tab (D16, D22; formato-componentes.html): every component drawn small, by group
  // (a plate of the Components canvas), its instances counted; a search by name. A click on one
  // inserts an instance inside the selection or right after it (`oninsert(text)`, as Insert did);
  // its hover and its right button Go to component (`ongo(group, component)`), the right button also
  // Select all instances (`onmenu(event, name, actions)`). `+`: Create component from the selection
  // (`oncreate({name, group})` → {error} | anything), the name from its layer, the group the last
  // one used. `selected` = Frame.selectionInfo().
  let { selected = null, oninsert, ongo, oncreate, onmenu, onselect } = $props();

  let query = $state("");
  let form = $state(null); // {name, group} while Create component is open
  let last = $state(null); // the group last created in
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
  <div class="components__head">
    <input class="components__search" type="search" placeholder="Search" aria-label="Search components" bind:value={query} spellcheck="false" />
    <button class="components__add" aria-label="Create component" title={selected ? "Create component from the selection" : "Select an element first"} disabled={!selected} data-create onclick={open}><Icon name="plus" /></button>
  </div>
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
    <section class="components__group" aria-label={g.name}>
      <h2 class="components__title">{g.name}<i class="components__count">{g.components.length}</i></h2>
      <div class="components__grid">
        {#each g.components as c (c.name)}
          <div class="components__tile" data-component={c.name}>
            <button class="components__thumb" disabled={!selected} title={selected ? `Insert ${c.name} after the selection` : c.name}
              onclick={() => oninsert(c.text)} oncontextmenu={(e) => (e.preventDefault(), onmenu(e, c.name, actions(g, c)))}>
              <iframe class="components__frame" sandbox="allow-same-origin" tabindex="-1" title={c.name} srcdoc={doc(g, c)}></iframe>
            </button>
            <button class="components__go" aria-label="Go to component" title="Go to component" data-go onclick={() => ongo(g, c)}><Icon name="arrow-right" /></button>
            <span class="components__name">{c.name}<i class="components__count" title="instances">{c.instances}</i></span>
          </div>
        {/each}
      </div>
    </section>
  {/each}
  {#if !library.groups.length}<p class="components__note">No component yet: select an element and press +.</p>{/if}
  {#if library.loose.length}<p class="components__note" title="in components.css, with no main on the Components canvas">Without a main: {library.loose.map((c) => c.name).join(", ")}</p>{/if}
</div>

<style>
  /* components: search and +, the form, then a grid of two tiles per group */
  .components {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 0.75rem;
    min-height: 0;
    overflow-y: auto;
  }

  .components__head,
  .components__row {
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }

  .components__search,
  .components__field {
    flex: 1;
    min-width: 0;
    height: 1.75rem;
    padding: 0 0.625rem;
    border-radius: var(--radius-field);
    background: var(--control);
    color: var(--on-chrome);
  }

  .components__add,
  .components__go {
    display: grid;
    flex: none;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: var(--radius-pill);
    color: var(--on-chrome);
    transition: background-color var(--transition);
  }

  .components__add:not(:disabled):hover {
    background: var(--control);
  }

  .components__add:disabled {
    color: var(--on-chrome-weak);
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

  .components__title {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0 0.625rem;
    font-size: 0.75rem;
    font-weight: 600;
    line-height: 1.5rem;
  }

  .components__count {
    color: var(--on-chrome-weak);
    font-size: 0.6875rem;
    font-style: normal;
    font-weight: 400;
  }

  .components__grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }

  .components__tile {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    min-width: 0;
  }

  .components__thumb {
    position: relative;
    overflow: hidden;
    height: 4.5rem;
    border-radius: var(--radius-group);
    background: var(--canvas);
    transition: box-shadow var(--transition);
  }

  .components__tile:hover .components__thumb:not(:disabled) {
    box-shadow: inset 0 0 0 1.5px var(--component);
  }

  /* the plate's 320 px, at a third */
  .components__frame {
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

  .components__go {
    position: absolute;
    top: 0.25rem;
    right: 0.25rem;
    display: none;
    width: 1.25rem;
    height: 1.25rem;
    background: var(--chrome);
    --icon-size: 0.625rem;
  }

  .components__tile:hover .components__go,
  .components__go:focus-visible {
    display: grid;
  }

  .components__name {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    overflow: hidden;
    padding: 0 0.125rem;
    color: var(--component);
    font-size: 0.6875rem;
    font-weight: 500;
    white-space: nowrap;
  }

  .components__name .components__count {
    margin-left: auto;
  }

  .components__note {
    padding: 0 0.625rem;
    color: var(--on-chrome-weak);
    font-size: 0.6875rem;
  }
</style>
