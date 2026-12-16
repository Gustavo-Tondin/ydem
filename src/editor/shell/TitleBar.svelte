<script>
  import Icon from "../ui/Icon.svelte";
  import { ExportDialog } from "../features/export/index.js";

  let info = $state({ name: "", project: "", buttons: { left: [], right: [] } });
  window.bridge.getInfo().then((i) => (info = i));
  // The folder's menu (design/ydem-ui/formato-exportar.html): Export… and Organize… only in the format;
  // Organize… opens the Organize of the Styles tab (`onorganize`).
  // `access` (App's): the format's problems beside the folder's name, when the folder still edits (D11).
  let { onorganize, access = null } = $props();
  let menu, exporter;
  let editable = $state(false);
  const readEditable = async () => (editable = (await window.bridge.getAccess()).access === "edit");
  readEditable();
  const toggle = (e) => e.newState === "open" && readEditable();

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
    {#if access?.access === "edit" && access.count}
      {@const shut = access.locked.join(", ")}
      <span class="titlebar__format" class:is-locked={shut} title="{access.count} problem{access.count === 1 ? "" : "s"} of the format{shut ? `; ${shut}: view only until fixed` : ""}" data-format>
        <Icon name={shut ? "eye" : "warning"} />{shut ? `${shut} · view only` : `${access.count} warning${access.count === 1 ? "" : "s"}`}
      </span>
    {/if}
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
