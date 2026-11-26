<script>
  import Icon from "./Icon.svelte";
  import ExportDialog from "./ExportDialog.svelte";

  let info = $state({ name: "", project: "" });
  window.bridge.getInfo().then((i) => (info = i));
  // The folder's menu (design/ydem-ui/formato-exportar.html): Export… and Organize… only in the format;
  // Organize… opens the Organize of the Styles tab (`onorganize`).
  let { onorganize } = $props();
  let menu, exporter;
  let editable = $state(false);
  const access = async () => (editable = (await window.bridge.getAccess()).access === "edit");
  access();
  const toggle = (e) => e.newState === "open" && access();

  const buttons = [
    ["minimize", "minus", "Minimize"],
    ["maximize", "square", "Maximize"],
    ["close", "x", "Close"],
  ];
</script>

<header class="titlebar">
  <p class="titlebar__project">
    <b>{info.name}</b>
    <!-- the open projects will sit behind this icon (a list, in the roadmap); only the current one is named -->
    <span class="titlebar__projects" role="img" aria-label="Open projects" title="Open projects"><Icon name="tabs" /></span>
    <button class="titlebar__folder" popovertarget="folder-menu" aria-haspopup="menu" data-folder-menu><Icon name="folder-simple" />{info.project}<Icon name="caret-down" /></button>
  </p>
  <div class="titlebar__buttons">
    {#each buttons as [action, icon, label] (action)}
      <button class="titlebar__button" aria-label={label} title={label} onclick={() => window.bridge.windowAction(action)}>
        <Icon name={icon} />
      </button>
    {/each}
  </div>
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
    justify-content: space-between;
    height: 3rem;
    padding: 0 0.375rem 0 0.625rem;
    color: var(--on-island);
    -webkit-app-region: drag;
  }

  .titlebar__project {
    display: flex;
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

  .titlebar__buttons {
    display: flex;
    -webkit-app-region: no-drag;
  }

  /* A 14px dot with a 22px hit area; the glyph shows on hover or focus. */
  .titlebar__button {
    display: grid;
    place-items: center;
    width: 1.375rem;
    height: 1.375rem;
    padding: 0.25rem;
    border-radius: var(--radius-pill);
    background: var(--veil) content-box;
    color: transparent;
    --icon-size: 0.5rem;
    transition: color var(--transition);
  }

  .titlebar__buttons:hover .titlebar__button,
  .titlebar__button:focus-visible {
    color: var(--on-island-weak);
  }
</style>
