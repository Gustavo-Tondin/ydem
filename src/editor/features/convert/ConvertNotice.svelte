<script>
  import Icon from "../../ui/Icon.svelte";

  // A folder out of the format opens to view only (decision 5; design/ydem-ui/formato-converter.html):
  // in the dock's place, the notice and one way out, Convert to a copy. The dialog converts, the
  // button saying the step and how far it is (D10), then shows the result (step 3 of the drawing):
  // how many frames match the site, the worst that does not, and what was not converted, with
  // why; Open the copy opens it in this window (the editor loads again). Convert this folder (D11)
  // asks once more, then converts the folder itself, its original kept in .<app>/original.
  // `count`: the lint's problems.
  let { count = 0 } = $props();
  let dialog;
  let here = $state(false);
  let busy = $state(false);
  let step = $state(null);
  let error = $state("");
  let result = $state(null);
  let app = $state("");
  const ICON = { state: "hand-pointing", "pseudo-element": "text-t", script: "prohibit", request: "prohibit" };
  const WORD = { convert: "Converting", compare: "Comparing" };
  window.bridge.getInfo().then((i) => (app = i.name));
  $effect(() => window.bridge.onProgress((s) => void (step = s)));

  async function go() {
    [busy, error, step] = [true, "", null];
    const r = await (here ? window.bridge.convertHere() : window.bridge.convert()).catch((e) => ({ error: e.message }));
    busy = false;
    if (r.error) error = r.error;
    else if (r.copy) result = r;
  }
  const label = (idle) => (!busy ? idle : step ? `${WORD[step.phase]} ${step.at} of ${step.total}` : "Converting…");
  const copyList = () => navigator.clipboard.writeText(result.losses.map((l) => `${l.what}: ${l.why}`).join("\n"));
</script>

<div class="view-only" data-view-only>
  <p class="view-only__notice" title="{count} problem{count === 1 ? "" : "s"}"><Icon name="eye" />View only<span class="view-only__why">· not in the format</span></p>
  <button class="view-only__go" data-convert onclick={() => ((here = false), (error = ""), (result = null), dialog.showModal())}><Icon name="copy" />Convert to a copy</button>
</div>

<dialog class="modal modal--wide" bind:this={dialog} aria-labelledby="convert-title" data-convert-dialog>
  {#if !result && !here}
    <h2 class="modal__title" id="convert-title"><Icon name="copy" />Convert to a copy</h2>
    <p>The site stays as it is; the copy is converted to the format.</p>
    {#if error}<p class="modal__error" role="alert">{error}</p>{/if}
    <div class="modal__actions">
      <button class="modal__button modal__button--start" disabled={busy} data-here onclick={() => ((here = true), (error = ""))}>Convert this folder</button>
      <button class="modal__button" disabled={busy} onclick={() => dialog.close()}>Cancel</button>
      <button class="modal__button modal__button--primary modal__button--go" disabled={busy} data-go onclick={go}>{label("Convert")}</button>
    </div>
  {:else if !result}
    <h2 class="modal__title" id="convert-title"><Icon name="warning" />Convert this folder</h2>
    <p>Its files are replaced by the converted ones; the original is kept in <span class="modal__mono">.{app}/original</span>.</p>
    {#if error}<p class="modal__error" role="alert">{error}</p>{/if}
    <div class="modal__actions">
      <button class="modal__button" disabled={busy} onclick={() => dialog.close()}>Cancel</button>
      <button class="modal__button modal__button--primary modal__button--go" disabled={busy} data-go onclick={go}>{label("Convert")}</button>
    </div>
  {:else}
    {@const all = result.same === result.frames && !result.lint}
    <h2 class="modal__title" id="convert-title"><Icon name="check" />{result.name}</h2>
    <p class="modal__status" style:--status={all ? "var(--ok)" : "var(--warn)"} data-convert-status>
      <Icon name={all ? "check" : "warning"} />{result.same} of {result.frames} frames match{all ? " the site" : ""}
    </p>
    {#if result.worst}<p class="modal__why">{result.worst.page} {result.worst.width} · {result.worst.share} % of the pixels differ</p>{/if}
    {#if result.lint}<p class="modal__why">{result.lint} problem{result.lint === 1 ? "" : "s"}: the copy opens View only</p>{/if}
    {#if result.here}<p class="modal__why">The original is in <span class="modal__mono">.{app}/original</span></p>{/if}
    {#if result.losses.length}
      <div class="modal__lost">
        <p class="modal__lost-title">Not converted · {result.losses.length}</p>
        <ul class="modal__list" data-convert-lost>
          {#each result.losses as l (l.kind + l.what)}
            <li><Icon name={ICON[l.kind] ?? "warning"} /><span><span class="modal__mono">{l.what}</span><span class="modal__why">{l.why}</span></span></li>
          {/each}
        </ul>
      </div>
    {/if}
    <div class="modal__actions">
      {#if result.losses.length}<button class="modal__button" onclick={copyList}>Copy list</button>{/if}
      <button class="modal__button modal__button--primary" data-open-copy onclick={() => window.bridge.openCopy()}>{result.here ? "Edit the folder" : "Open the copy"}</button>
    </div>
  {/if}
</dialog>

<style>
  /* the dock's place in view only: the notice and its one button */
  .view-only {
    position: absolute;
    bottom: 0.75rem;
    left: 50%;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.375rem 0.375rem 0.375rem 0.875rem;
    border-radius: var(--radius-window);
    background: var(--chrome);
    box-shadow: var(--float);
    transform: translateX(-50%);
    white-space: nowrap;
  }

  .view-only__notice {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    color: var(--on-chrome);
    font-size: 0.75rem;
    font-weight: 500;
    --icon-size: 0.875rem;
  }

  .view-only__why {
    color: var(--on-chrome-weak);
    font-weight: 400;
  }

  .view-only__go {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    height: 2rem;
    padding: 0 0.75rem;
    border-radius: var(--radius-field);
    background: var(--accent);
    color: var(--on-accent);
    font-size: 0.75rem;
    font-weight: 500;
    --icon-size: 0.875rem;
  }

  .view-only__go:focus-visible {
    outline: var(--ring) solid var(--accent);
    outline-offset: 0.125rem;
  }

</style>
