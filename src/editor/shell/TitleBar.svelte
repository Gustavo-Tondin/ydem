<script>
  import Icon from "../ui/Icon.svelte";
  import { ExportDialog } from "../features/export/index.js";

  let info = $state({ name: "", project: "", buttons: { left: [], right: [] } });
  window.bridge.getInfo().then((i) => (info = i));
  // The folder's menu (design/ydem-ui/formato-exportar.html): Export… and Organize… only in the format;
  // Organize… opens the Organize of the Styles tab (`onorganize`).
  let { onorganize } = $props();
  let menu, exporter;
  let editable = $state(false);
  const access = async () => (editable = (await window.bridge.getAccess()).access === "edit");
  access();
  const toggle = (e) => e.newState === "open" && access();

  // The window's buttons as in jott: where and in what order the desktop says (info.buttons), a
  // glyph at rest, a disc under the pointer, red only on close.
  const BUTTONS = { minimize: ["minus", "Minimize"], maximize: ["square", "Maximize"], close: ["x", "Close"] };
</script>

{#snippet buttons(names)}
  {#if names.length}
    <div class="titlebar__buttons">
      {#each names as action (action)}
        <button class="titlebar__button titlebar__button--{action}" aria-label={BUTTONS[action][1]} title={BUTTONS[action][1]} onclick={() => window.bridge.windowAction(action)}>
          <Icon name={BUTTONS[action][0]} />
        </button>
      {/each}
    </div>
  {/if}
{/snippet}

<header class="titlebar">
  {@render buttons(info.buttons.left)}
  <p class="titlebar__project">
    <b>{info.name}</b>
    <!-- the open projects will sit behind this icon (a list, in the roadmap); only the current one is named -->
    <span class="titlebar__projects" role="img" aria-label="Open projects" title="Open projects"><Icon name="tabs" /></span>
    <button class="titlebar__folder" popovertarget="folder-menu" aria-haspopup="menu" data-folder-menu><Icon name="folder-simple" />{info.project}<Icon name="caret-down" /></button>
  </p>
  {@render buttons(info.buttons.right)}
</header>
<!-- outside the bar: its drag region would take their clicks -->
<div class="dock__menu titlebar__menu" id="folder-menu" popover role="menu" aria-label={info.project} bind:this={menu} ontoggle={toggle}>
  <button class="dock__item" role="menuitem" disabled={!editable} title={editable ? undefined : "View only: convert the folder first"} data-export onclick={() => (menu.hidePopover(), exporter.open())}><span></span><Icon name="export" /><span class="dock__name">Export…</span></button>
  <button class="dock__item" role="menuitem" disabled={!editable} title={editable ? undefined : "View only: convert the folder first"} data-organize-menu onclick={() => (menu.hidePopover(), onorganize())}><span></span><Icon name="broom" /><span class="dock__name">Organize…</span></button>
  <span class="ctx__divider"></span>
  <button class="dock__item" role="menuitem" onclick={() => (menu.hidePopover(), window.bridge.showFolder("project"))}><span></span><Icon name="folder-open" /><span class="dock__name">Show in folder</span></button>
</div>
<ExportDialog name={info.project} bind:this={exporter} />

<style>
  /* The window is frameless: this bar, on the black floor, moves it and holds its buttons. */
  .titlebar {
    display: flex;
    align-items: center;
    height: 3rem;
    padding: 0 0.625rem;
    color: var(--on-island);
    -webkit-app-region: drag;
  }

  .titlebar__project {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 0.5rem;
  }

  .titlebar__projects {
    display: grid;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
    margin-left: 0.5rem;
    color: var(--on-island-weak);
    --icon-size: 1rem;
  }

  .titlebar__project b {
    font-weight: 600;
  }

  /* the folder's name opens its menu, below it */
  .titlebar__folder {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    height: 1.75rem;
    padding: 0 0.375rem;
    border-radius: 0.5rem;
    color: var(--on-island-weak);
    anchor-name: --folder;
    -webkit-app-region: no-drag;
    --icon-size: 0.875rem;
    transition: background-color var(--transition);
  }

  .titlebar__folder:hover,
  .titlebar__folder:focus-visible {
    background: var(--veil);
  }

  .titlebar__menu {
    position-anchor: --folder;
    inset: auto;
    top: anchor(bottom);
    left: anchor(left);
    margin: 0.25rem 0 0;
  }

  /* the buttons as jott's (window-controls): 24 px, 8 px apart */
  .titlebar__buttons {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    -webkit-app-region: no-drag;
  }

  .titlebar__buttons:first-child {
    margin-right: 0.75rem;
  }

  .titlebar__button {
    display: grid;
    place-items: center;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: var(--radius-pill);
    color: var(--on-island);
    --icon-size: 0.875rem;
    transition: background-color var(--transition), color var(--transition);
  }

  .titlebar__button:hover {
    background: var(--veil);
  }

  .titlebar__button:active {
    background: color-mix(in srgb, var(--on-island) 20%, transparent);
  }

  .titlebar__button--close:hover {
    background: var(--danger);
    color: var(--on-accent);
  }
</style>
