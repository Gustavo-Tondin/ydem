<script>
  import Icon from "../../ui/Icon.svelte";

  // Export, the last section of Design (design/ydem-ui/formato-exportar.html, step 2; as Figma's):
  // + adds a row, format × scale, one file per row (card-1440@2x.png); an element exports only
  // itself, a frame (<html>, <body>) the page at its width. SVG only for an <svg>. The rows
  // stay while the panel is open. `selected` {page, width, path, node, selector}.
  let { selected } = $props();
  const FORMATS = [["html", "HTML", "+ CSS"], ["png", "PNG"], ["jpeg", "JPG"], ["webp", "WebP"], ["pdf", "PDF"], ["svg", "SVG", "svg only"]];
  const SCALED = new Set(["png", "jpeg", "webp"]);
  let rows = $state([]);
  let busy = $state(false);
  let note = $state("");
  const slug = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const name = $derived(selected.path.length <= 1 ? selected.page.replace(/^.*\//, "").replace(/\.html$/, "") : slug(selected.node.name) || selected.node.classes[0] || selected.node.tag);
  const svg = $derived(selected.node.tag === "svg");

  async function go() {
    [busy, note] = [true, ""];
    const { page, width, path, node, selector } = selected;
    const r = await window.bridge.exportShots({ page, width, selector, name, path: [...path], el: { tag: node.tag, classes: [...node.classes] }, rows: rows.map((x) => ({ ...x })) }).catch((e) => ({ error: e.message }));
    busy = false;
    note = r.error ?? (r.canceled ? "" : `${r.files.length} ${r.files.length === 1 ? "file" : "files"} in ${r.dir}`);
  }
</script>

<div class="style__section" data-export-section>
  <h2 class="style__title">Export<button class="style__action style__action--end" data-export-add aria-label="Add an export" title="Add an export"
    onclick={() => (rows = [...rows, { format: "png", scale: 1 }])}><Icon name="plus" /></button></h2>
  {#each rows as r, i (i)}
    <div class="style__row export__row" data-export-row={i}>
      <label class="style__field">
        <select class="style__select" aria-label="Format" value={r.format} onchange={(e) => (r.format = e.currentTarget.value)}>
          {#each FORMATS as [v, label, end] (v)}<option value={v} disabled={v === "svg" && !svg}>{label}{end ? ` ${end}` : ""}</option>{/each}
        </select>
      </label>
      <label class="style__field export__scale">
        {#if SCALED.has(r.format)}
          <select class="style__select" aria-label="Scale" value={r.scale} onchange={(e) => (r.scale = +e.currentTarget.value)}>
            {#each [1, 2, 3] as x (x)}<option value={x}>{x}x</option>{/each}
          </select>
        {:else}<span class="export__none">—</span>{/if}
      </label>
      <button class="style__action" aria-label="Remove" title="Remove" onclick={() => (rows = rows.toSpliced(i, 1))}><Icon name="minus" /></button>
    </div>
  {/each}
  {#if rows.length}
    <button class="export__go" data-export-go disabled={busy} onclick={go}><Icon name="export" />{busy ? "Exporting…" : `Export ${name}`}</button>
    {#if note}<p class="style__note" data-export-note>{note}</p>{/if}
  {/if}
</div>

<style>
  .style__action--end {
    margin-left: auto;
  }

  .export__row {
    align-items: center;
  }

  /* the format takes what is left; its <select> would ask for its longest option */
  .export__row > .style__field:first-child {
    flex: 1;
    min-width: 0;
  }

  .export__scale {
    flex: none;
    width: 4.5rem;
  }

  .export__none {
    color: var(--on-chrome-weak);
    font-size: 0.6875rem;
  }

  /* the one button under the rows, the width of the panel */
  .export__go {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.375rem;
    height: 1.75rem;
    border-radius: var(--radius-field);
    background: var(--control);
    font-size: 0.75rem;
    font-weight: 500;
    --icon-size: 0.875rem;
    transition: background-color var(--transition);
  }

  .export__go:hover:not(:disabled) {
    background: var(--control-strong);
  }

  .export__go:focus-visible {
    outline: var(--ring) solid var(--accent);
    outline-offset: 0.125rem;
  }

  .export__go:disabled {
    opacity: 50%;
  }
</style>
