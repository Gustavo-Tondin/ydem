<script>
  import Icon from "./Icon.svelte";
  import { clean, modeName } from "./style.svelte.js";

  // The table of the variables (D20; formato-modos.html, 2), over the canvas as Figma's Variables:
  // the collections on the left (+ a new one), the open one's variables as rows and its modes as
  // columns, the first the default. A grey cell has no value of its own and shows the default's;
  // a value typed, Enter: that cell, one line of tokens.css (emptied: the default's again). + on the
  // header: a mode; New variable: a row; the ⋯ of a column: Rename, Duplicate, Make default,
  // Delete. Each change is one undo step. `vars` = bridge.modes(); `tokens` for the swatches.
  let { vars, tokens, onclose } = $props();

  let open = $state(null); // the collection shown, by name
  const c = $derived(vars.collections.find((x) => x.name === open) ?? vars.collections.find((x) => x.name) ?? vars.collections[0]);
  let find = $state("");
  const rows = $derived(c ? c.vars.filter((v) => v.name.includes(find.trim().toLowerCase())) : []);
  const kinds = $derived(Object.fromEntries(tokens.filter((t) => t.base).map((t) => [t.name, t.kind])));
  const resolve = (v, n = 0) => {
    const ref = v.match(/^var\(\s*(--[\w-]+)/)?.[1];
    const t = ref && n < 8 && tokens.find((x) => x.name === ref && x.base);
    return t ? resolve(t.value, n + 1) : v;
  };

  let failed = $state(null);
  let naming = $state(null); // the name field open: {what: "collection" | "mode" | "rename" | "variable", mode?}
  let menu = $state(null); // the mode whose ⋯ is open
  async function run(edit) {
    const r = await window.bridge.editModes(edit).catch((e) => ({ error: e.message }));
    failed = r.error ? clean(r.error) : null;
    return !r.error;
  }
  const free = (base) => {
    for (let i = 2; ; i++) if (!c.modes.some((m) => m.name === `${base}-${i}`)) return `${base}-${i}`;
  };
  async function named(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name")).trim();
    const done = await ({
      collection: () => run({ op: "collection", name, mode: "mode-1" }).then((ok) => ok && (open = name)),
      mode: () => run({ op: "mode", collection: c.name, name }),
      rename: () => run({ op: "rename", collection: c.name, mode: naming.mode, to: name }),
      variable: () => run({ op: "variable", collection: c.name, name: `--${name.replace(/^--/, "")}`, value: String(f.get("value")).trim() }),
    })[naming.what]();
    if (done) naming = null;
  }
  async function cell(v, m, input) {
    const [value, back] = [input.value.trim(), v.values[m.name]?.value ?? ""];
    if (value === back || (!value && m.base)) return void (input.value = back);
    if (!(await run({ op: "set", collection: c.name, mode: m.name, name: v.name, value }))) input.value = back;
  }
  const columns = $derived(c ? `minmax(8rem, 12rem) repeat(${c.modes.length}, minmax(8rem, 1fr)) 2rem` : "");
  const focus = (n) => void (n.focus(), n.select());
</script>

<div class="vars" role="dialog" aria-label="Variables" tabindex="-1" onkeydown={(e) => e.key === "Escape" && (naming || menu ? ((naming = null), (menu = null)) : onclose())}>
  <div class="vars__side">
    <p class="vars__head">Collections<button class="vars__btn" aria-label="New collection" title="New collection" data-new-collection onclick={() => (naming = { what: "collection" })}><Icon name="plus" /></button></p>
    {#if naming?.what === "collection"}
      <form class="vars__form" onsubmit={named}><input class="vars__input" name="name" aria-label="Collection name" value="collection" {@attach focus} /></form>
    {/if}
    {#each vars.collections as x (x.name)}
      <button class="vars__item" class:is-active={x === c} data-collection={x.name} onclick={() => ((open = x.name), (naming = null), (menu = null))}>{x.name || "No collection"}<i class="vars__count">{x.vars.length}</i></button>
    {/each}
  </div>
  <div class="vars__main">
    <div class="vars__top">
      <h2 class="vars__title">{c?.name || "No collection"}{#if c}<span class="vars__sub">{c.modes.length} {c.modes.length > 1 ? "modes" : "mode"}</span>{/if}</h2>
      <input class="vars__input vars__search" placeholder="Search" aria-label="Search variables" bind:value={find} />
      <button class="vars__btn" aria-label="Close" title="Close" onclick={() => onclose()}><Icon name="x" /></button>
    </div>
    {#if c}
      <div class="vars__table" style:grid-template-columns={columns}>
        <span class="vars__th">Name</span>
        {#each c.modes as m (m.name)}
          <span class="vars__th" data-mode={m.name}>
            {#if naming?.what === "rename" && naming.mode === m.name}
              <form class="vars__form" onsubmit={named}><input class="vars__input" name="name" aria-label="Mode name" value={m.name} {@attach focus} /></form>
            {:else}
              <span class="vars__mode">{modeName(m.name)}</span>{#if m.base}<i class="vars__default">Default</i>{/if}
              {#if c.name}<button class="vars__btn vars__more" aria-label="{modeName(m.name)} options" data-mode-menu={m.name} onclick={() => (menu = menu === m.name ? null : m.name)}><Icon name="dots-three" /></button>{/if}
            {/if}
            {#if menu === m.name}
              {@const n = vars.used[`${c.name}=${m.name}`] ?? 0}
              <span class="vars__menu" role="menu">
                <button class="vars__menu-item" role="menuitem" onclick={() => ((naming = { what: "rename", mode: m.name }), (menu = null))}>Rename</button>
                <button class="vars__menu-item" role="menuitem" disabled={!m.name} onclick={() => ((menu = null), run({ op: "mode", collection: c.name, name: free(m.name || "mode"), from: m.name }))}>Duplicate</button>
                <button class="vars__menu-item" role="menuitem" disabled={m.base} onclick={() => ((menu = null), run({ op: "default", collection: c.name, mode: m.name }))}>Make default</button>
                <button class="vars__menu-item vars__menu-item--danger" role="menuitem" disabled={m.base} onclick={() => ((menu = null), run({ op: "drop", collection: c.name, mode: m.name }))}>Delete{#if n}<i class="vars__end">{n} {n > 1 ? "containers" : "container"}</i>{/if}</button>
              </span>
            {/if}
          </span>
        {/each}
        <span class="vars__th">
          {#if c.name}<button class="vars__btn" aria-label="New mode" title="New mode" data-new-mode onclick={() => (naming = { what: "mode" })}><Icon name="plus" /></button>{/if}
        </span>
        {#if naming?.what === "mode"}
          <form class="vars__form vars__form--row" onsubmit={named}><input class="vars__input" name="name" aria-label="Mode name" value={free("mode")} {@attach focus} /><button class="vars__create" type="submit">Create</button></form>
        {/if}
        {#each rows as v (v.name)}
          <span class="vars__name" title={v.name}>{v.name.slice(2)}</span>
          {#each c.modes as m (m.name)}
            {@const own = v.values[m.name]?.value}
            {@const shown = own ?? v.values[c.modes[0].name]?.value ?? ""}
            <label class="vars__cell" class:is-empty={own === undefined}>
              {#if kinds[v.name] === "color"}<i class="style__swatch" style:background={resolve(shown)}></i>{/if}
              <input class="vars__value" data-cell="{v.name}|{m.name}" value={own ?? ""} placeholder={shown} spellcheck="false" aria-label="{v.name} in {modeName(m.name)}"
                onchange={(e) => cell(v, m, e.currentTarget)} onkeydown={(e) => (e.key === "Escape" && ((e.currentTarget.value = own ?? ""), e.stopPropagation()), ["Enter", "Escape"].includes(e.key) && e.currentTarget.blur())} />
            </label>
          {/each}
          <span></span>
        {/each}
        {#if naming?.what === "variable"}
          <form class="vars__form vars__form--row" onsubmit={named}>
            <input class="vars__input" name="name" aria-label="Variable name" value="new" {@attach focus} />
            <input class="vars__input" name="value" aria-label="Value in {modeName(c.modes[0].name)}" placeholder="value" />
            <button class="vars__create" type="submit">Create</button>
          </form>
        {:else}
          <button class="vars__new" data-new-variable onclick={() => (naming = { what: "variable" })}><Icon name="plus" />New variable</button>
        {/if}
      </div>
    {/if}
    {#if failed}<p class="vars__failed">{failed}</p>{/if}
  </div>
</div>

<style>
  /* the table over the canvas: collections on the left, the open one's grid on the right */
  .vars {
    position: absolute;
    z-index: 5;
    top: 3rem;
    left: 50%;
    display: grid;
    grid-template-columns: 10rem 1fr;
    width: min(60rem, 100% - 2rem);
    max-height: calc(100% - 6rem);
    overflow: hidden;
    border-radius: var(--radius-field);
    background: var(--chrome);
    color: var(--on-chrome);
    font-size: 0.75rem;
    box-shadow: 0 0 0 1px var(--line), 0 1rem 3rem rgb(0 0 0 / 30%);
    transform: translateX(-50%);
  }

  .vars__side {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    padding: 0.5rem;
    border-right: 1px solid var(--line);
  }

  .vars__head,
  .vars__top {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .vars__head {
    justify-content: space-between;
    padding: 0.25rem 0.25rem 0.5rem;
    font-weight: 600;
  }

  .vars__item {
    display: flex;
    justify-content: space-between;
    padding: 0.375rem 0.5rem;
    border: none;
    border-radius: var(--radius-group);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
  }

  .vars__item:hover,
  .vars__item.is-active {
    background: var(--control);
  }

  .vars__count,
  .vars__sub,
  .vars__end {
    color: var(--on-chrome-weak);
    font-style: normal;
  }

  .vars__main {
    display: flex;
    flex-direction: column;
    min-width: 0;
    overflow: auto;
    padding: 0.5rem 0.75rem 0.75rem;
  }

  .vars__top {
    padding-bottom: 0.5rem;
  }

  .vars__title {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    margin-right: auto;
    font-size: 0.8125rem;
    font-weight: 600;
  }

  .vars__sub {
    font-size: 0.6875rem;
    font-weight: 400;
  }

  .vars__table {
    display: grid;
    align-items: center;
    border-top: 1px solid var(--line);
  }

  .vars__th,
  .vars__name,
  .vars__cell {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    min-width: 0;
    min-height: 2rem;
    padding: 0 0.5rem;
    border-bottom: 1px solid var(--line);
  }

  .vars__th {
    position: relative;
    color: var(--on-chrome-weak);
  }

  .vars__default {
    padding: 0 0.25rem;
    border-radius: var(--radius-group);
    background: var(--control);
    font-size: 0.625rem;
    font-style: normal;
  }

  .vars__more {
    margin-left: auto;
    opacity: 0;
  }

  .vars__th:hover .vars__more,
  .vars__more:focus-visible {
    opacity: 1;
  }

  .vars__name {
    overflow: hidden;
    font-family: var(--font-mono);
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .vars__value {
    width: 100%;
    min-width: 0;
    padding: 0.25rem;
    border: none;
    border-radius: var(--radius-group);
    background: none;
    color: inherit;
    font-family: var(--font-mono);
    font-size: 0.6875rem;
  }

  .vars__value::placeholder {
    color: var(--on-chrome-weak);
  }

  .vars__value:hover,
  .vars__value:focus {
    background: var(--control);
  }

  .vars__btn,
  .vars__new,
  .vars__create {
    --icon-size: 0.875rem;
    display: flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.25rem;
    border: none;
    border-radius: var(--radius-group);
    background: none;
    color: inherit;
    font: inherit;
  }

  .vars__btn:hover,
  .vars__new:hover {
    background: var(--control);
  }

  .vars__new {
    grid-column: 1 / -1;
    width: fit-content;
    margin-top: 0.25rem;
    color: var(--on-chrome-weak);
  }

  .vars__create {
    padding: 0.25rem 0.5rem;
    background: var(--accent);
    color: var(--on-accent);
  }

  .vars__form {
    display: flex;
    gap: 0.25rem;
    min-width: 0;
  }

  .vars__form--row {
    grid-column: 1 / -1;
    padding: 0.25rem 0;
  }

  .vars__input {
    min-width: 0;
    height: 1.75rem;
    padding: 0 0.5rem;
    border: none;
    border-radius: var(--radius-group);
    background: var(--control);
    color: inherit;
    font: inherit;
  }

  .vars__search {
    width: 10rem;
  }

  .vars__menu {
    position: absolute;
    z-index: 1;
    top: 100%;
    right: 0;
    display: flex;
    flex-direction: column;
    min-width: 10rem;
    padding: 0.25rem;
    border-radius: var(--radius-field);
    background: var(--control-strong);
    box-shadow: 0 0 0 1px var(--line), 0 0.5rem 1.5rem rgb(0 0 0 / 30%);
  }

  .vars__menu-item {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.375rem 0.5rem;
    border: none;
    border-radius: var(--radius-group);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
  }

  .vars__menu-item:hover:not(:disabled) {
    background: var(--control);
  }

  .vars__menu-item:disabled {
    color: var(--on-chrome-weak);
  }

  .vars__menu-item--danger {
    color: var(--danger);
  }

  .vars__failed {
    padding-top: 0.5rem;
    color: var(--danger);
  }

  .vars :focus-visible {
    outline: var(--ring) solid var(--accent);
  }
</style>
