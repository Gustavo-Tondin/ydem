<script module>
  // The variation being renamed: kept while the panel remounts on the new selection.
  const ui = $state({ naming: null, device: false });
</script>

<script>
  import Icon from "../../ui/Icon.svelte";
  import { componentAt, editState, heldStates, inInstance, library, placing, stateName, STATES } from "./library.svelte.js";

  // A component's variations in the Design panel (D16; formato-componentes-painel.html). On the
  // Components canvas, a variation's own element selected (the whole component): Variants, one row
  // each (a click selects it, a double click renames it, × deletes one no instance uses), + New
  // variant. An instance in a page of a component with 2+ variations: Variant, its choice. Each
  // write one undo step; `onpick(page, path)` selects an element of a group page.
  // An instance or a part of one (D6): Component, its name with Make component variable (with
  // overrides: `own` the element's own CSS), Reset (the whole instance) and New variant (made in
  // place, D13; `source` the plate's source width, for the values it moves).
  let { selected, onpick, onhold, own, source } = $props();

  const here = $derived(componentAt(selected));
  const inst = $derived(inInstance(selected) && !placing.at);
  const names = $derived(library.groups.flatMap((g) => g.components.map((c) => c.name)));
  const block = $derived(inst && selected.node.classes.map((c) => c.split("__")[0]).find((c) => names.includes(c)));
  const overrides = $derived((own?.decls ?? []).some((d) => !d.name.startsWith("--")));
  const at = () => ({ page: selected.page, path: [...selected.path], el: { tag: selected.node.tag, classes: [...selected.node.classes] }, source });
  async function inPlace() {
    const r = await edit("instance-open", at());
    if (r) placing.at = r;
  }
  let failed = $state("");
  async function edit(op, e) {
    const r = await window.bridge.editComponents({ op, ...e });
    failed = r.error ?? "";
    return r.error ? null : r;
  }
  async function add() {
    const r = await edit("variant-new", { block: here.c.name, from: here.variant.name || undefined });
    if (r) onpick(here.g.file, r.path), (ui.naming = r.name);
  }
  async function rename(v, to) {
    if (ui.naming !== v.name) return; // Enter renamed it already; this is the blur after
    ui.naming = null;
    if (to && to !== v.name) await edit("variant-rename", { block: here.c.name, from: v.name, to });
  }
  const addState = (st) => st && edit("variant-state", { block: here.c.name, state: st }).then((r) => r && (editState.name = st));
  // The Device property (D30): "Name: Default, Other 768, …"; "" takes it off.
  async function device(text) {
    ui.device = false;
    const was = here.c.device ? deviceText(here.c.device) : "";
    if (text !== was) await edit("variant-device", { block: here.c.name, text });
  }
  const deviceText = (d) => `${d.name}: ${d.values.map((v) => (v.width ? `${v.name} ${v.width}` : v.name)).join(", ")}`;
  // Enter renames (a blur may not come in a window without focus), Esc gives up.
  const keys = (e, v) => (e.key === "Enter" ? rename(v, e.currentTarget.value.trim()) : e.key === "Escape" && (ui.naming = null));
  const set = (variant) => edit("variant-set", { page: selected.page, path: [...selected.path], el: { tag: selected.node.tag, classes: [...selected.node.classes] }, variant });
</script>

{#if inst && block}
  {@const now = heldStates.list.find((h) => h.src === selected.page && h.path.join() === selected.path.join())?.state ?? ""}
  <div class="style__section" data-instance={block}>
    <div class="style__group">
      <span class="style__tag">Component</span>
      <span class="variants__row variants__comp">
        <span class="variants__name">{block}</span>
        {#if overrides}<button class="style__action" data-make-variable aria-label="Make component variable" title="Make component variable" onclick={() => edit("instance-variable", at())}><Icon name="diamond" /></button>{/if}
        <button class="style__action" data-reset-instance aria-label="Reset" title="Reset: every override of the instance" onclick={() => edit("instance-reset", at())}><Icon name="arrow-counter-clockwise" /></button>
        {#if here?.instance}<button class="style__action" data-new-variant-here aria-label="New variant" title="New variant: made from this instance, here" onclick={inPlace}><Icon name="plus" /></button>{/if}
      </span>
    </div>
    {#if here?.instance && here.c.variants.length > 1}
      <div class="style__group">
        <span class="style__tag">Variant</span>
        <label class="style__field">
          <select class="style__select" data-variant-set aria-label="Variant" value={here.variant?.name ?? ""} onchange={(e) => set(e.currentTarget.value)}>
            {#each here.c.variants as v, i (i)}<option value={v.name}>{v.name || "(no name)"}</option>{/each}
          </select>
        </label>
      </div>
      <!-- P11: a variant is never a width -->
      <p class="style__note style__note--icon" data-variant-note><Icon name="info" />Applies at every breakpoint</p>
    {/if}
    {#if here?.instance && here.c.states?.length}
      <!-- State (D23): the instance held in one on this canvas only, to see it or the page around it -->
      <div class="style__group">
        <span class="style__tag" title="On this canvas only; the page does not change">State</span>
        <label class="style__field">
          <select class="style__select" data-state-hold aria-label="State" value={now} onchange={(e) => onhold(e.currentTarget.value)}>
            <option value="">Default</option>
            {#each here.c.states as st (st)}<option value={st}>{stateName(st)}</option>{/each}
          </select>
        </label>
      </div>
    {/if}
    {#if failed}<p class="style__note style__note--failed">{failed}</p>{/if}
  </div>
{:else if here?.root}
  <div class="style__section" data-variants={here.c.name}>
    <h2 class="style__title">Variants<span class="variants__count">{here.c.variants.length}</span>
      <button class="style__action variants__end" data-new-variant aria-label="New variant" title="New variant: a copy of {here.variant.name || 'this one'}" onclick={add}><Icon name="plus" /></button>
    </h2>
    <ul class="variants">
      {#each here.c.variants as v, i (i)}
        <li class="variants__row" class:is-current={v === here.variant} data-variant={v.name}>
          {#if ui.naming === v.name && v.name}
            <input class="variants__name-field" value={v.name} aria-label="Variant name" spellcheck="false" {@attach (el) => (el.focus(), el.select())}
              onblur={(e) => rename(v, e.currentTarget.value.trim())} onkeydown={(e) => keys(e, v)} />
          {:else}
            <button class="variants__name" title={v.name ? "Double click to rename" : "Give it a name with New variant"} onclick={() => onpick(here.g.file, v.path)} ondblclick={() => (ui.naming = v.name)}>{v.name || "(no name)"}</button>
          {/if}
          <span class="variants__count" title="instances">{v.instances}</span>
          {#if v.name && !v.instances && here.c.variants.length > 1}
            <button class="style__action" data-delete-variant aria-label="Delete {v.name}" title="Delete {v.name}" onclick={() => edit("variant-delete", { block: here.c.name, name: v.name })}><Icon name="x" /></button>
          {/if}
        </li>
      {/each}
    </ul>
    <!-- Properties (D30): a Device value per width; each is edited in its frame on the Components canvas -->
    <div class="variants__row" data-device={here.c.device ? deviceText(here.c.device) : ""}>
      {#if ui.device}
        <input class="variants__name-field" value={here.c.device ? deviceText(here.c.device) : "Device: Desktop, Mobile 768"} aria-label="Device property" spellcheck="false" {@attach (el) => (el.focus(), el.select())}
          onkeydown={(e) => (e.key === "Enter" ? device(e.currentTarget.value.trim()) : e.key === "Escape" && (ui.device = false))} onblur={(e) => ui.device && device(e.currentTarget.value.trim())} />
      {:else if here.c.device}
        <button class="variants__prop" title="Double click to edit; each value is its frame on the Components canvas" ondblclick={() => (ui.device = true)}>
          <b>{here.c.device.name}</b>{#each here.c.device.values as v (v.name)}<span>{v.name}{v.width ? ` ≤ ${v.width}` : ""}</span>{/each}</button>
      {:else}
        <button class="variants__prop variants__prop--add" data-add-device title="A value per width, as Figma's Variant property" onclick={() => (ui.device = true)}><Icon name="device-mobile" />Device property</button>
      {/if}
    </div>
    {#if failed}<p class="style__note style__note--failed">{failed}</p>{/if}
  </div>
  <!-- States (D23): added to every variation; a click edits the component in it (forced on the canvas), again goes back to Default -->
  <div class="style__section" data-states={here.c.name}>
    <h2 class="style__title">States
      <label class="style__action variants__end" title="Add a state">
        <Icon name="plus" />
        <select class="variants__add" data-add-state aria-label="Add a state" value="" onchange={(e) => (addState(e.currentTarget.value), (e.currentTarget.value = ""))}>
          <option value="" disabled>Add a state</option>
          {#each Object.entries(STATES).filter(([k]) => !here.c.states?.includes(k)) as [k, name] (k)}<option value={k}>{name}</option>{/each}
        </select>
      </label>
    </h2>
    {#if here.c.states?.length}
      <ul class="variants">
        {#each here.c.states as st (st)}
          <li class="variants__row" class:is-current={editState.name === st} data-state={st}>
            <button class="variants__name" title={editState.name === st ? "Back to Default" : `Edit ${stateName(st)}: held on the canvas`} onclick={() => (editState.name = editState.name === st ? "" : st)}>{stateName(st)}</button>
            <button class="style__action" aria-label="Remove {stateName(st)}" title="Remove {stateName(st)} and its values" onclick={() => ((editState.name === st && (editState.name = "")), edit("variant-state", { block: here.c.name, state: st, on: false }))}><Icon name="x" /></button>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
{/if}

<style>
  /* the instance's component: its name, then its actions */
  .variants__comp {
    flex: 1;
    min-width: 0;
    color: var(--component);
  }

  /* variants: one row per variation of the component, the current one lit */
  .variants {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .variants__row {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    height: 1.75rem;
    padding: 0 0.25rem 0 0.5rem;
    border-radius: var(--radius-field);
  }

  .variants__row.is-current {
    background: var(--control);
  }

  .variants__name,
  .variants__name-field {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--component);
    font-weight: 500;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .variants__name-field {
    height: 1.5rem;
    padding: 0 0.25rem;
    border-radius: var(--radius-field);
    background: var(--control);
  }

  .variants__count {
    color: var(--on-chrome-weak);
    font-size: 0.6875rem;
    font-weight: 400;
  }

  .variants__prop {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
    color: var(--on-chrome-weak);
    text-align: left;
  }

  .variants__prop b {
    color: var(--on-chrome);
    font-weight: 500;
  }

  .variants__prop--add {
    --icon-size: 0.875rem;
    gap: 0.375rem;
  }

  /* + of States: a transparent select over the icon */
  .variants__add {
    position: absolute;
    inset: 0;
    opacity: 0;
  }

  .variants__end {
    position: relative;
    margin-left: auto;
  }
</style>
