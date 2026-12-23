<script>
  import Icon from "../ui/Icon.svelte";
  import { ExportDialog } from "../features/export/index.js";

  // The bar of a tab's view: the app's menu, Home, the open projects, this one lit (`here`; on Home
  // none is). `onorganize` (App's) opens the Organize of the Styles tab; without it this is Home.
  // `access` (App's): the format's problems, when the folder still edits (D11).
  let { onorganize, access = null } = $props();
  let info = $state({ name: "", project: "", buttons: { left: [], right: [] } });
  // The tile's corners concentric to the window's, when the compositor says its radius (niri);
  // anything but a number (an older main under a hot-reloaded editor) keeps the design's.
  window.bridge.getInfo().then((i) => {
    info = i;
    if (Number.isFinite(i.radius)) document.documentElement.style.setProperty("--app-radius-window", `max(0px, calc(${i.radius}px - var(--app-gutter)))`);
  });
  let tabs = $state([]);
  window.bridge.getTabs().then((t) => (tabs = t));
  window.bridge.onTabs((t) => (tabs = t));

  // A newer version (D8): asked for here, downloaded and swapped only by these two buttons.
  let updates = $state({ version: "", can: false, daily: true, found: null });
  window.bridge.getUpdates().then((u) => (updates = u));
  window.bridge.onUpdates((u) => (updates = u));
  const UPDATE = {
    available: { text: (f) => `${f.version} available`, run: "download", button: "Update" },
    downloading: { text: (f) => `Downloading ${f.percent}%` },
    ready: { text: (f) => `${f.version} ready`, run: "restart", button: "Restart", title: "Your tabs open again" },
    failed: { text: () => "Update failed", run: "download", button: "Try again" },
  };

  // The app's menu (design/ydem-ui/formato-exportar.html): Export… and Organize… only in the format.
  let menu, exporter = $state();
  let editable = $state(false);
  const readEditable = async () => (editable = (await window.bridge.getAccess()).access === "edit");
  if (onorganize) readEditable();
  const toggle = (e) => e.newState === "open" && onorganize && readEditable();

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

{#snippet item(icon, name, run, attrs = {})}
  <button class="dock__item" role="menuitem" title={attrs.disabled ? "View only: convert the folder first" : undefined} {...attrs} onclick={() => (menu.hidePopover(), run())}><span></span><Icon name={icon} /><span class="dock__name">{name}</span></button>
{/snippet}

<header class="titlebar">
  {@render buttons(info.buttons.left)}
  <button class="titlebar__app" popovertarget="folder-menu" aria-haspopup="menu" aria-label="{info.name} menu" title="Menu" data-folder-menu>{info.name[0]}</button>
  <nav class="titlebar__tabs" aria-label="Open projects">
    <button class="titlebar__home" class:is-here={!onorganize} aria-current={onorganize ? undefined : "page"} aria-label="Home" title="Home" data-home onclick={() => window.bridge.tab("home")}><Icon name="house" /></button>
    {#each tabs as { id, name, path, here } (id)}
      <div class="titlebar__tab" class:is-here={here} data-tab={path}>
        <button class="titlebar__name" aria-current={here ? "page" : undefined} title={path} onclick={() => window.bridge.tab("activate", id)} onauxclick={(e) => e.button === 1 && window.bridge.tab("close", id)}>{name}</button>
        <button class="titlebar__close" aria-label="Close {name}" title="Close (Ctrl+W)" onclick={() => window.bridge.tab("close", id)}><Icon name="x" /></button>
      </div>
    {/each}
  </nav>
  {#if access?.access === "edit" && access.count}
    {@const shut = access.locked.join(", ")}
    <span class="titlebar__format" class:is-locked={shut} title="{access.count} problem{access.count === 1 ? "" : "s"} of the format{shut ? `; ${shut}: view only until fixed` : ""}" data-format>
      <Icon name={shut ? "eye" : "warning"} />{shut ? `${shut} · view only` : `${access.count} warning${access.count === 1 ? "" : "s"}`}
    </span>
  {/if}
  {#if updates.found}
    {@const { text, run, button, title } = UPDATE[updates.found.step]}
    <div class="titlebar__update" role="status" data-update={updates.found.step}>
      <span class="titlebar__update-text">{text(updates.found)}</span>
      {#if run}
        <button class="titlebar__update-button titlebar__update-button--main" {title} data-update-run onclick={() => window.bridge.update(run)}>{button}</button>
        <button class="titlebar__update-button" data-update-later onclick={() => window.bridge.update("later")}>Not now</button>
      {/if}
    </div>
  {/if}
  {@render buttons(info.buttons.right)}
</header>
<!-- outside the bar: its drag region would take their clicks -->
<div class="dock__menu titlebar__menu" id="folder-menu" popover role="menu" aria-label={info.name} bind:this={menu} ontoggle={toggle}>
  {@render item("plus", "New project…", () => window.bridge.newProject())}
  {@render item("folder-simple", "Open folder…", () => window.bridge.openFolder())}
  {#if onorganize}
    <span class="ctx__divider"></span>
    {@render item("export", "Export…", () => exporter.open(), { disabled: !editable, "data-export": "" })}
    {@render item("broom", "Organize…", onorganize, { disabled: !editable, "data-organize-menu": "" })}
    {@render item("folder-open", "Show in folder", () => window.bridge.showFolder("project"))}
  {/if}
  <span class="ctx__divider"></span>
  {#if updates.can}
    <button class="dock__item" role="menuitemcheckbox" aria-checked={updates.daily} data-daily onclick={() => window.bridge.update("daily", !updates.daily)}>
      <span class="dock__check">{#if updates.daily}<Icon name="check" />{/if}</span><Icon name="arrow-clockwise" /><span class="dock__name">Check for updates daily</span>
    </button>
  {/if}
  <span class="titlebar__version" data-version>{info.name} {updates.version}</span>
</div>
{#if onorganize}<ExportDialog name={info.project} bind:this={exporter} />{/if}
