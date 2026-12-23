<script>
  import Icon from "../ui/Icon.svelte";
  import TitleBar from "./TitleBar.svelte";

  // The folders opened before, read again each time the tabs change (one opened is the first), each
  // with the picture kept of it (the main takes the old ones again while Home is in front: onThumb).
  let recents = $state(null);
  let thumbs = $state({}); // path → data: URL | null
  const picture = async (path) => (thumbs[path] = await window.bridge.getThumb(path));
  const read = async () => {
    recents = await window.bridge.getRecents();
    for (const { path } of recents) if (!(path in thumbs)) picture(path);
  };
  read();
  window.bridge.onTabs(read);
  window.bridge.onThumb(picture);

  const day = (ms) => {
    const [d, now] = [new Date(ms), new Date()];
    return d.toDateString() === now.toDateString() ? "Today" : d.toLocaleDateString("en", { day: "numeric", month: "short", ...(d.getFullYear() !== now.getFullYear() && { year: "numeric" }) });
  };

  // A project's menu: under its ⋯, or at the pointer (right button).
  let menu, at = $state({ x: 0, y: 0, path: null });
  function openMenu(path, x, y) {
    menu.hidePopover();
    at = { path, x: Math.min(x, innerWidth - 176), y: Math.min(y, innerHeight - 112) };
    menu.showPopover();
  }
  const under = (path, e) => (({ left, bottom }) => openMenu(path, left, bottom + 4))(e.currentTarget.getBoundingClientRect());
  function remove(path) {
    delete thumbs[path];
    window.bridge.recent("remove", path);
  }
</script>

{#snippet item(icon, name, run, attrs = {})}
  <button class="dock__item" role="menuitem" {...attrs} onclick={() => (menu.hidePopover(), run(at.path))}><span></span><Icon name={icon} /><span class="dock__name">{name}</span></button>
{/snippet}

<div class="home">
  <TitleBar />
  <main class="home__page">
    <div class="home__content">
      <header class="home__head">
        <h1 class="home__title">Recent</h1>
        <button class="modal__button" data-open-folder onclick={() => window.bridge.openFolder()}>Open folder…</button>
        <button class="modal__button modal__button--primary" data-new-project onclick={() => window.bridge.newProject()}>New project…</button>
      </header>
      <div class="home__grid">
        {#each recents ?? [] as { name, path, opened } (path)}
          <article class="home__card" oncontextmenu={(e) => (e.preventDefault(), openMenu(path, e.clientX, e.clientY))}>
            <button class="home__item" data-recent={path} title={path} onclick={() => window.bridge.openFolder(path)}>
              <span class="home__thumb">{#if thumbs[path]}<img src={thumbs[path]} alt="">{:else}<Icon name="folder-simple" />{/if}</span>
              <span class="home__name">{name}</span>
              <time class="home__date">{day(opened)}</time>
            </button>
            <button class="home__more" class:is-open={at.path === path} aria-haspopup="menu" aria-label="{name} menu" title="Menu" data-more onclick={(e) => under(path, e)}><Icon name="dots-three" /></button>
          </article>
        {/each}
      </div>
      {#if recents && !recents.length}<p class="home__empty">Projects you open show up here.</p>{/if}
    </div>
  </main>
</div>
<div class="dock__menu home__menu" popover role="menu" aria-label="Project" bind:this={menu} style:left="{at.x}px" style:top="{at.y}px" ontoggle={(e) => e.newState === "closed" && (at.path = null)}>
  {@render item("arrow-right", "Open", (path) => window.bridge.openFolder(path))}
  {@render item("folder-open", "Show in folder", (path) => window.bridge.recent("show", path), { "data-show": "" })}
  <span class="ctx__divider"></span>
  {@render item("x", "Remove from list", remove, { "data-remove": "" })}
</div>
