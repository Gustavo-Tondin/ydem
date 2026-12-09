<script>
  import { untrack } from "svelte";
  import Icon from "../../ui/Icon.svelte";
  import { fluid, fluidAt } from "../../../core/format/index.js";
  import { clean, shown } from "../../ui/values.js";

  // A Style edited in the right panel (D17, D19; formato-estilos.html): only its section's fields;
  // a change goes to `.name` in styles.css and every layer with it follows, the ones with a value
  // of their own keep it. Size can be Fluid: a size at one width, another at another, written as a
  // clamp() between them (no formula on screen). `st` = one of bridge.styles(); `widths` the
  // canvas's frame widths; `onselect(name)` = Select all uses; `onclose()`.
  let { st, widths, onselect, onclose } = $props();
  const FIELDS = { Typography: [["font-family", "Family"], ["font-weight", "Weight"], ["font-size", "Size"], ["line-height", "Line height"], ["letter-spacing", "Letter spacing"]],
    Fill: [["background-color", "Color"], ["background-image", "Image"]], Border: [["border", "Border"]], Effects: [["box-shadow", "Shadow"]] };
  const value = (prop) => st.decls.find((d) => d.name === prop)?.value ?? "";
  let failed = $state(null); // {prop, message}
  async function set(prop, v, input) {
    const r = await window.bridge.editStyles({ op: "set", name: st.name, prop, value: v });
    failed = r.error ? { prop, message: clean(r.error) } : null;
    if (r.error && input) input.value = shown(value(prop));
  }
  const css = (t) => (/^--[\w-]+$/.test(t) ? `var(${t})` : t);

  // Fluid: two rows {w, v}, the widest and the narrowest frame by default.
  const wide = $derived(Math.max(...widths)), narrow = $derived(Math.min(...widths));
  const size = $derived(value("font-size"));
  let fluidOn = $state(false);
  let rows = $state([]);
  $effect(() => {
    const on = fluidAt(size, wide) !== null;
    if (on || !untrack(() => fluidOn)) (fluidOn = on), (rows = [wide, narrow].map((w) => ({ w, v: fluidAt(size, w) ?? size })));
  });
  const writeFluid = () => {
    try {
      set("font-size", fluid([rows[0].w, rows[0].v.trim()], [rows[1].w, rows[1].v.trim()]));
    } catch (e) {
      failed = { prop: "font-size", message: e.message };
    }
  };
  const toggle = () => (fluidOn ? ((fluidOn = false), set("font-size", rows.toSorted((a, b) => b.w - a.w)[0].v)) : (fluidOn = true));
</script>

<section class="style" aria-label="Style" data-style-edit={st.name}>
  <div class="style__section">
    <h2 class="style__title styles-edit__title"><span class="styles-edit__name">{st.name}</span>
      <button class="style__action" data-select-uses aria-label="Select all uses" title="Select all uses" onclick={() => onselect(st.name)}><Icon name="selection-all" /></button>
      <button class="style__action" aria-label="Close" title="Close" onclick={onclose}><Icon name="x" /></button>
    </h2>
    <p class="style__note">{st.kind === "Typography" ? "Text" : st.kind} Style · {st.used} {st.used === 1 ? "layer" : "layers"} on {st.pages} {st.pages === 1 ? "page" : "pages"}</p>
  </div>
  <div class="style__section">
    {#each FIELDS[st.kind] ?? [] as [prop, label] (prop)}
      <div class="style__group">
        <span class="style__tag">{label}{#if prop === "font-size"}<button class="styles-edit__fluid" aria-pressed={fluidOn} data-fluid title="Fluid: one size at a width, another at another" onclick={toggle}>Fluid</button>{/if}</span>
        {#if prop === "font-size" && fluidOn}
          {#each rows as r, i (i)}
            <div class="style__row styles-edit__fluid-row" data-fluid-row={i}>
              <label class="style__field" class:is-failed={failed?.prop === prop}><input class="style__input" aria-label="Size at {r.w}" value={r.v} spellcheck="false" onchange={(e) => ((r.v = e.currentTarget.value), writeFluid())}
                onkeydown={(e) => ["Enter", "Escape"].includes(e.key) && e.currentTarget.blur()} /></label>
              <label class="style__field style__field--pick"><select class="style__select" aria-label="Width" value={r.w} onchange={(e) => ((r.w = +e.currentTarget.value), writeFluid())}>
                {#each widths as w (w)}<option value={w}>at {w}</option>{/each}
              </select><Icon name="caret-down" /></label>
            </div>
          {/each}
        {:else}
          <label class="style__field" class:is-failed={failed?.prop === prop} title={failed?.prop === prop ? failed.message : `${prop} of .${st.name}`}>
            <input class="style__input" data-style-prop={prop} value={shown(value(prop))} spellcheck="false" onchange={(e) => set(prop, css(e.currentTarget.value.trim()), e.currentTarget)}
              onkeydown={(e) => (e.key === "Escape" && (e.currentTarget.value = shown(value(prop))), ["Enter", "Escape"].includes(e.key) && e.currentTarget.blur())} />
          </label>
        {/if}
      </div>
    {/each}
    {#if failed}<p class="style__note style__note--failed">{failed.message}</p>{/if}
  </div>
</section>

<style>
  .styles-edit__title {
    gap: 0.25rem;
  }

  .styles-edit__name {
    flex: 1;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .styles-edit__fluid {
    margin-left: 0.5rem;
    padding: 0 0.375rem;
    border-radius: var(--radius-pill);
    color: var(--on-chrome-weak);
    font-size: 0.625rem;
  }

  .styles-edit__fluid[aria-pressed="true"] {
    background: var(--selection);
    color: var(--on-chrome);
  }

  .styles-edit__fluid-row > .style__field {
    flex: 1;
    min-width: 0;
  }

  .styles-edit__fluid-row + .styles-edit__fluid-row {
    margin-top: 0.25rem;
  }

  .styles-edit__fluid:focus-visible {
    outline: var(--ring) solid var(--accent);
  }
</style>
