<script>
  import Icon from "../../ui/Icon.svelte";
  import { clean, modeName } from "../../ui/values.js";

  // The variables by collection (D20; formato-modos.html, 1), in the Styles tab and in the right
  // panel with nothing selected. Each collection folds; its picker shows its variables in that mode
  // and the canvas with them, on screen only (`modes` {collection: mode}, data-<collection> on every
  // frame's <html>); a collection of one mode has none. A value typed, Enter: that one cell, a line
  // of tokens.css; a grey one is the default's. A token's value per width (@media) under "By width".
  // `tokens` = bridge.tokens(); `vars` = bridge.modes(); `ontable()`: the table over the canvas.
  let { tokens, vars, modes = $bindable({}), ontable, query = "" } = $props();

  const kinds = $derived(Object.fromEntries(tokens.filter((t) => t.base).map((t) => [t.name, t.kind])));
  const widths = $derived(tokens.filter((t) => t.media));
  // The search of the Assets tab: the variables whose name has it; a collection with none leaves.
  const found = $derived(vars.collections.map((c) => ({ ...c, vars: c.vars.filter((v) => v.name.includes(query.trim())) })).filter((c) => c.vars.length || !query.trim()));
  const shownOf = (c) => modes[c.name] ?? c.modes[0].name;
  const valueOf = (c, v, m) => v.values[m] ?? v.values[c.modes[0].name];
  // A var() is what it points to, for the swatch (its default).
  const resolve = (v, n = 0) => {
    const ref = v.match(/^var\(\s*(--[\w-]+)/)?.[1];
    const t = ref && n < 8 && tokens.find((x) => x.name === ref && x.base);
    return t ? resolve(t.value, n + 1) : v;
  };
  function pick(c, m) {
    if (m === c.modes[0].name) delete modes[c.name];
    else modes[c.name] = m;
  }

  // A long collection shows its first LIMIT rows until "Show all"; one closed shows its count.
  const LIMIT = 12;
  let all = $state({});
  let closed = $state({});

  let failed = $state(null); // {key, message} of the last refused write
  async function write(edit, key, input, back) {
    const value = input.value.trim();
    if (!value || value === back) return void (input.value = back);
    const r = edit(value).then((x) => x ?? {}, (e) => ({ error: e.message }));
    const { error } = await r;
    failed = error ? { key, message: clean(error) } : null;
    if (error) input.value = back;
  }
  const cellEdit = (c, v, m) => (value) => window.bridge.editModes({ op: "set", collection: c.name, mode: m, name: v.name, value });
  const widthEdit = (t) => (value) => window.bridge.setStyle({ where: `${t.file}:${t.line}`, selector: t.selector, prop: t.name, value, media: t.media });
  const keys = (e, back) => (e.key === "Escape" && (e.currentTarget.value = back), ["Enter", "Escape"].includes(e.key) && e.currentTarget.blur());
</script>

<section class="tokens" aria-label="Variables">
  <div class="tokens__section">
    <h2 class="section-head">Variables
      <button class="tokens__action" aria-label="Open the table" title="Open the table" data-table onclick={() => ontable?.()}><Icon name="table" /></button>
    </h2>
    {#each found as c (c.name)}
      {@const m = shownOf(c)}
      <div class="fold" data-collection={c.name}>
        <div class="fold__row fold__row--head">
          <button class="tokens__fold" aria-expanded={!closed[c.name]} onclick={() => (closed[c.name] = !closed[c.name])}>
            <Icon name={closed[c.name] ? "caret-right" : "caret-down"} /><span class="fold__name">{c.name || "No collection"}</span>
          </button>
          {#if closed[c.name] || c.modes.length < 2}
            <i class="fold__end">{c.vars.length}</i>
          {:else}
            <label class="tokens__pick" title="the canvas in this mode, on screen only; the files do not change">
              <Icon name="circle-half" />
              <select class="tokens__select" data-mode-pick={c.name} value={m} onchange={(e) => pick(c, e.currentTarget.value)}>
                {#each c.modes as x (x.name)}<option value={x.name}>{modeName(x.name)}</option>{/each}
              </select>
              <Icon name="caret-down" />
            </label>
          {/if}
        </div>
        {#if !closed[c.name]}
          {#each all[c.name] ? c.vars : c.vars.slice(0, LIMIT) as v (v.name)}
            {@const cell = valueOf(c, v, m)}
            {@const key = `${c.name}|${v.name}`}
            <label class="fold__row tokens__row" class:is-failed={failed?.key === key} class:is-default={!v.values[m]}
              title={failed?.key === key ? failed.message : `${v.name} · ${modeName(m)}${v.values[m] ? "" : " (the default's)"}`}>
              {#if kinds[v.name] === "color"}<i class="style__swatch tokens__swatch" style:background={resolve(cell?.value ?? "")}></i>
              {:else}<Icon name={kinds[v.name] === "font" ? "text-t" : "hash"} />{/if}
              <span class="fold__name">{v.name.slice(2)}</span>
              <input class="tokens__value" data-token={v.name} data-mode={m} value={cell?.value ?? ""} spellcheck="false"
                onchange={(e) => write(cellEdit(c, v, m), key, e.currentTarget, cell?.value ?? "")} onkeydown={(e) => keys(e, cell?.value ?? "")} />
            </label>
          {/each}
          {#if c.vars.length > LIMIT}<button class="fold__row tokens__more" data-more={c.name} onclick={() => (all[c.name] = !all[c.name])}>{all[c.name] ? "Show less" : `Show all ${c.vars.length}`}</button>{/if}
        {/if}
      </div>
    {:else}
      <p class="tokens__note tokens__note--empty">{query.trim() ? "No variable with that name." : "No variables: custom properties on :root show here."}</p>
    {/each}
  </div>
  {#if widths.length}
    <div class="tokens__section" data-group="By width">
      <h2 class="tokens__title">By width<span class="tokens__note">{widths.length}</span></h2>
      {#each widths as t (`${t.name}|${t.media}`)}
        {@const key = `${t.name}|${t.media}`}
        <label class="style__field tokens__row" class:is-failed={failed?.key === key} title={failed?.key === key ? failed.message : `${t.media} · ${t.file}:${t.line}`}>
          <span class="tokens__name">{t.name.slice(2)}</span>
          <span class="style__hint">{t.media.replace(/^@media\s*/, "")}</span>
          <input class="style__input tokens__value" data-token={t.name} data-media={t.media} value={t.value} spellcheck="false"
            onchange={(e) => write(widthEdit(t), key, e.currentTarget, t.value)} onkeydown={(e) => keys(e, t.value)} />
        </label>
      {/each}
    </div>
  {/if}
</section>
