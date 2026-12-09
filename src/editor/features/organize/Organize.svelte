<script>
  import Icon from "../../ui/Icon.svelte";
  import { clean, summary } from "../../ui/values.js";

  // Organize (design/ydem-ui/formato-exportar.html › 4): the top of the Styles tab. What was written
  // by hand on the elements, as proposals (src/core/organize/organize.js), each accepted on its own: Link N
  // (a variable that exists) or Create (a token, a Style, a component), one Ctrl+Z each; × skips one
  // until the next Organize (the section closed and opened again, or the folder's menu). `list` =
  // bridge.organize(); `onplace(place)` selects a place on the canvas, `onhover(place | null)` shows it.
  let { list, open = $bindable(false), onplace, onhover } = $props();
  let skipped = $state(new Set());
  let names = $state({}); // id → the name typed before Create
  let naming = $state(null);
  let where = $state(null); // the id whose places are listed
  let all = $state(null); // … with every place, not the first 3
  let failed = $state(null); // {id, message}
  let busy = $state(null);
  const GROUPS = [["link", "Same as a variable"], ["token", "New tokens"], ["style", "New Styles"], ["component", "New components"]];
  const ICONS = { space: "arrows-horizontal", text: "text-t", style: "circles-four", component: "diamonds-four" };
  const shown = $derived(list.filter((p) => !skipped.has(p.id)));
  const groups = $derived(GROUPS.map(([k, label]) => [k, label, shown.filter((p) => p.kind === k)]).filter(([, , l]) => l.length));
  const places = (n) => `${n} ${n === 1 ? "place" : "places"}`;
  const from = (p) => (p.kind === "style" ? summary({ decls: p.value.split("; ").map((d) => ((i) => ({ name: d.slice(0, i), value: d.slice(i + 2) }))(d.indexOf(": "))) }) : p.value);
  // The next Organize: what was skipped comes back.
  export function show() {
    skipped = new Set();
    open = true;
  }
  const toggle = () => (open ? (open = false) : show());
  async function go(p) {
    busy = p.id;
    const r = await window.bridge.editOrganize({ id: p.id, name: names[p.id] });
    busy = null;
    failed = r.error ? { id: p.id, message: clean(r.error) } : null;
  }
  const rename = (p, input) => {
    const to = input.value.trim();
    naming = null;
    if (to && to !== p.name) names[p.id] = to;
  };
</script>

<div class="tokens__section organize" data-organize>
  <!-- section-head--fold (left.html "left-panel organize"): caret, Organize, how many -->
  <button class="section-head organize__head" aria-expanded={open} onclick={toggle}>
    <span class="organize__fold" class:is-open={open}><Icon name="caret-right" /></span>Organize<span class="section-head__count tokens__note">{shown.length}</span>
  </button>
  {#if open}
    <p class="organize__lead">{shown.length ? "Values written by hand that repeat. Link them to a variable, or turn them into one." : "Nothing to organize."}</p>
  {/if}
</div>
{#if open}
  {#each groups as [kind, label, items] (kind)}
    <div class="tokens__section organize__group" data-organize-group={kind}>
      <h3 class="organize__label">{label} · {items.length}</h3>
      {#each items as p (p.id)}
        <div class="organize__item" data-proposal={p.kind} title={failed?.id === p.id ? failed.message : undefined}>
          <p class="organize__line">
            <span class="organize__thumb">{#if p.icon === "color"}<span class="style__swatch" style:background={p.value}></span>{:else}<Icon name={ICONS[p.icon] ?? "text-t"} />{/if}</span>
            <button class="organize__from" class:is-mono={p.kind === "link" || p.kind === "token"} title={from(p)} onclick={() => ((where = where === p.id ? null : p.id), (all = null))}>{from(p)}</button>
            <button class="organize__where" class:is-open={where === p.id} data-places onclick={() => ((where = where === p.id ? null : p.id), (all = null))}>{places(p.places.length)}<Icon name="caret-down" /></button>
          </p>
          <p class="organize__line">
            <span class="organize__thumb organize__arrow"><Icon name="arrow-elbow-down-right" /></span>
            {#if p.kind === "link"}
              <span class="organize__to organize__to--var" title="--{p.name}, a variable of tokens.css"><Icon name="diamond" />{p.name}</span>
            {:else if naming === p.id}
              <input class="organize__to is-editing" aria-label="Name" value={names[p.id] ?? p.name} {@attach (i) => (i.focus(), i.select())}
                onchange={(e) => rename(p, e.currentTarget)} onblur={(e) => rename(p, e.currentTarget)}
                onkeydown={(e) => (e.key === "Escape" && (naming = null), e.key === "Enter" && e.currentTarget.blur())} />
            {:else}
              <button class="organize__to" title="Rename" data-name-of={p.id} onclick={() => (naming = p.id)}>{names[p.id] ?? p.name}</button>
            {/if}
            <button class="modal__button organize__go" class:modal__button--primary={p.kind === "link"} disabled={!!busy} data-accept onclick={() => go(p)}>{p.kind === "link" ? `Link ${p.places.length}` : "Create"}</button>
            <button class="organize__skip" aria-label="Skip" title="Skip" data-skip onclick={() => (skipped = new Set([...skipped, p.id]))}><Icon name="x" /></button>
          </p>
          {#if failed?.id === p.id}<p class="organize__failed">{failed.message}</p>{/if}
          {#if where === p.id}
            <ul class="organize__places">
              {#each all === p.id ? p.places : p.places.slice(0, 3) as x, i (i)}
                <li><button class="organize__place" onclick={() => onplace(x)} onpointerenter={() => onhover(x)} onpointerleave={() => onhover(null)}>
                  <span class="organize__file">{x.file}</span><span class="organize__layer">{x.layer}{x.prop ? ` · ${x.prop}` : ""}</span></button></li>
              {/each}
              {#if all !== p.id && p.places.length > 3}<li><button class="organize__place organize__more" onclick={() => (all = p.id)}>{p.places.length - 3} more</button></li>{/if}
            </ul>
          {/if}
        </div>
      {/each}
    </div>
  {/each}
{/if}

<style>
  /* the title is the fold: the count on the right, then the caret */
  .organize__head {
    width: 100%;
  }

  .organize__head .tokens__note {
    margin-left: 0;
    font-size: 0.75rem;
  }

  .organize__fold {
    display: grid;
    color: var(--on-chrome-weak);
    --icon-size: 0.625rem;
  }

  .organize__fold.is-open {
    rotate: 90deg;
  }

  .organize__lead {
    color: var(--on-chrome-weak);
    font-size: 0.75rem;
    line-height: 1.45;
  }

  .organize__group {
    gap: 0.75rem;
  }

  .organize__label {
    margin-bottom: -0.25rem;
    color: var(--on-chrome-weak);
    font-size: 0.6875rem;
    font-weight: 500;
  }

  /* two lines on one grid: icon | value, places; arrow | name, action, skip. The names start on one line */
  .organize__item {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .organize__line {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    height: 1.75rem;
    font-size: 0.75rem;
  }

  .organize__thumb {
    display: grid;
    flex: none;
    place-items: center;
    width: 1rem;
    --icon-size: 0.875rem;
  }

  .organize__arrow {
    color: var(--on-chrome-weak);
    --icon-size: 0.75rem;
  }

  .organize__from {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .organize__from.is-mono {
    font-family: var(--font-mono);
  }

  .organize__where {
    display: flex;
    flex: none;
    align-items: center;
    gap: 0.25rem;
    color: var(--on-chrome-weak);
    --icon-size: 0.625rem;
  }

  .organize__where :global(.icon) {
    rotate: -90deg;
  }

  .organize__where.is-open {
    color: var(--on-chrome);
  }

  .organize__where.is-open :global(.icon) {
    rotate: none;
  }

  /* the name it becomes: a box you click to rename; --var = a variable that exists, not renamed */
  .organize__to {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 0.25rem;
    min-width: 0;
    height: 1.75rem;
    padding: 0 0.5rem;
    overflow: hidden;
    border-radius: var(--radius-field);
    box-shadow: inset 0 0 0 1px var(--line);
    font: inherit;
    font-weight: 500;
    text-align: left;
    white-space: nowrap;
    --icon-size: 0.75rem;
  }

  .organize__to--var {
    background: var(--selection);
    box-shadow: none;
  }

  .organize__to.is-editing {
    box-shadow: inset 0 0 0 1.5px var(--accent);
  }

  /* Link N and Create: one width, so the names end on one line */
  .organize__go {
    display: grid;
    flex: none;
    place-items: center;
    width: 4rem;
    height: 1.75rem;
    padding: 0;
    border-radius: var(--radius-field);
  }

  .organize__skip {
    display: grid;
    flex: none;
    place-items: center;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: var(--radius-field);
    color: var(--on-chrome-weak);
    --icon-size: 0.75rem;
  }

  .organize__skip:hover {
    background: var(--control);
    color: var(--on-chrome);
  }

  .organize__failed {
    padding-left: 1.5rem;
    color: var(--danger);
    font-size: 0.6875rem;
  }

  .organize__places {
    display: flex;
    flex-direction: column;
    padding: 0;
    list-style: none;
    margin: 0.125rem 0 0.25rem 1rem;
    font-size: 0.6875rem;
  }

  .organize__place {
    display: flex;
    gap: 0.5rem;
    width: 100%;
    padding: 0.25rem 0.5rem;
    border-radius: var(--radius-field);
    text-align: left;
  }

  .organize__place:hover {
    background: var(--selection);
  }

  .organize__file {
    flex: none;
    font-family: var(--font-mono);
    color: var(--on-chrome-weak);
  }

  .organize__place:hover .organize__file {
    color: var(--on-chrome);
  }

  .organize__layer {
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .organize__more {
    color: var(--on-chrome-weak);
  }

  .organize :focus-visible,
  .organize__group :focus-visible {
    outline: var(--ring) solid var(--accent);
    outline-offset: 0.125rem;
  }
</style>
