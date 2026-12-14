<script>
  import Icon from "../../ui/Icon.svelte";

  // Export the folder as a plain site (design/ydem-ui/formato-exportar.html, step 3): where it goes
  // (beside the folder, Change… picks another place), what changes, then the result: how many
  // frames match the design and the worst that does not; Show in folder opens the site. While it
  // compares, the button says how far (D10). `name`: the folder's.
  let { name = "" } = $props();
  let dialog;
  let to = $state({ path: "", shown: "" });
  let busy = $state(false);
  let error = $state("");
  let result = $state(null);
  let step = $state(null);
  $effect(() => window.bridge.onProgress((s) => void (step = s)));

  export async function open() {
    [error, result, busy] = ["", null, false];
    to = await window.bridge.exportTarget(false);
    dialog.showModal();
  }
  async function change() {
    to = (await window.bridge.exportTarget(true)) ?? to;
  }
  async function go() {
    [busy, error, step] = [true, "", null];
    const r = await window.bridge.exportFolder().catch((e) => ({ error: e.message }));
    busy = false;
    if (r.error) error = r.error;
    else result = r;
  }
</script>

<dialog class="modal" bind:this={dialog} aria-labelledby="export-title" data-export-dialog>
  {#if !result}
    <h2 class="modal__title" id="export-title"><Icon name="export" />Export {name}</h2>
    <p>Plain HTML and CSS, for any browser. The design stays as it is.</p>
    <p class="export__to"><Icon name="folder-simple" /><span class="modal__mono" title={to.path} data-export-to><bdi>{to.shown}</bdi></span><button class="modal__button" disabled={busy} onclick={change}>Change…</button></p>
    <ul class="modal__list">
      <li><Icon name="monitor" /><span>Each width becomes an <span class="modal__mono">@media</span></span></li>
      <li><Icon name="circles-four" /><span>Equal local styles become one class</span></li>
      <li><Icon name="diamond" /><span>Styles, components and tokens keep their names</span></li>
    </ul>
    {#if error}<p class="modal__error" role="alert">{error}</p>{/if}
    <div class="modal__actions">
      <button class="modal__button" disabled={busy} onclick={() => dialog.close()}>Cancel</button>
      <button class="modal__button modal__button--primary modal__button--go" disabled={busy} data-go onclick={go}>{!busy ? "Export" : step?.phase === "compare" ? `Comparing ${step.at} of ${step.total}` : "Exporting…"}</button>
    </div>
  {:else}
    {@const all = result.same === result.frames}
    <h2 class="modal__title" id="export-title"><Icon name="check" />{result.name}</h2>
    <p class="modal__status" style:--status={all ? "var(--app-ok)" : "var(--app-warn)"} data-export-status>
      <Icon name={all ? "check" : "warning"} />{result.same} of {result.frames} frames match{all ? " the design" : ""}
    </p>
    {#if result.worst}<p class="modal__why">{result.worst.page} {result.worst.width} · {result.worst.share} % of the pixels differ</p>{/if}
    <div class="modal__actions">
      <button class="modal__button" onclick={() => window.bridge.showFolder("site")}>Show in folder</button>
      <button class="modal__button modal__button--primary" data-done onclick={() => dialog.close()}>Done</button>
    </div>
  {/if}
</dialog>
