<script>
  import Icon from "../ui/Icon.svelte";
  import TitleBar from "./TitleBar.svelte";

  // The folders opened before, read again each time the tabs change (one opened is the first).
  let recents = $state(null);
  const read = async () => (recents = await window.bridge.getRecents());
  read();
  window.bridge.onTabs(read);

  const day = (ms) => {
    const [d, now] = [new Date(ms), new Date()];
    return d.toDateString() === now.toDateString() ? "Today" : d.toLocaleDateString("en", { day: "numeric", month: "short", ...(d.getFullYear() !== now.getFullYear() && { year: "numeric" }) });
  };
</script>

<div class="home">
  <TitleBar />
  <main class="home__page">
    <div class="home__list">
      <header class="home__head">
        <h1 class="home__title">Recent</h1>
        <button class="modal__button modal__button--primary" data-open-folder onclick={() => window.bridge.openFolder()}>Open folder…</button>
      </header>
      {#each recents ?? [] as { name, path, opened } (path)}
        <button class="home__item" data-recent={path} onclick={() => window.bridge.openFolder(path)}>
          <Icon name="folder-simple" />
          <span class="home__name">{name}</span>
          <span class="home__path" title={path}>{path}</span>
          <time class="home__date">{day(opened)}</time>
        </button>
      {/each}
      {#if recents && !recents.length}<p class="home__empty">Folders you open show up here.</p>{/if}
    </div>
  </main>
</div>
