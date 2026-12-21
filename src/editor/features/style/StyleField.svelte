<script module>
  // Google families whose name is drawn in the list already: each loads once, only its letters,
  // after its row stays 150 ms in view (a fast scroll loads none); swap, so the row never waits.
  const loaded = new Set();
  const preview = (family) => () => {
    if (loaded.has(family)) return;
    const t = setTimeout(() => {
      loaded.add(family);
      const q = encodeURIComponent(family);
      document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: `https://fonts.googleapis.com/css2?family=${q}&text=${q}&display=swap` }));
    }, 150);
    return () => clearTimeout(t);
  };
  // The list is drawn by rows of one height (2000+ families, each in its own font, froze the
  // editor when all were in the DOM): only the ones in view, and a few around them.
  const ROW = 1.75; // rem, as .style__suggest--tokens rows
  const AROUND = 6;
  const SHOWN = Math.ceil(20 / ROW) + 2 * AROUND; // its max-height, 20rem, in rows, and the ones around
  let warm = false;
</script>

<script>
  import { tick } from "svelte";
  import ColorPicker from "../../ui/ColorPicker.svelte";
  import Icon from "../../ui/Icon.svelte";
  import { round, shown, tokenName, variable } from "../../ui/values.js";
  import { pxText } from "../../../core/format/index.js";

  // A style panel field: `label` a draggable prefix (`side` of the padding), swatch, input, `extra`
  // hint; `value` (as declared: a variable shows by its name), `placeholder` (the computed value,
  // the hint of an empty field, which shows —), `swatch`, `onchange` default to the property's
  // (`s` = the Style). `tokens` ("color" | "length" | "radius" | "font") gives it a list, as
  // Figma's (D8): the mark at its end (violet with a variable in it, grey on hover) or an arrow key
  // opens it, what is typed then filters it, a choice writes var(--x) or the family (one from
  // outside the project copied into it first, `s.install`). A field outside the cascade (a
  // Selection color) gives its own `origin`, `title` and `can`; `pick` opens the list on a click.
  // `menu`: a value with its own choices (W, H, Gap), as Figma's: the value shows as text even
  // when it is the computed one (grey, `data-computed`), so it selects; a click selects all of it,
  // a bare number is px (written so, D9 of the P1a); the caret replaces the hint on hover and opens a dark
  // menu: a check on the current choice (`item.mode` = `extra`, or the value), an icon per row
  // (`turn`: a quarter turn, for H), a line between the choices, the `more` rows and the variables.
  // A field that shows a token (D1) changes the token: while a value is typed, the violet ring and
  // the line "Changes x"; Detach, the list's 1st row, writes what the token comes to here.
  // Black = its own value at this width; grey = from the source, a class or an ancestor (`s.p[name].note`).
  // With several selected, a property that is not the same in all of them (`s.mixed`) shows empty
  // with the hint "Mixed", as Figma's, and each one's value on hover (`s.spread`); what is typed goes to all.
  // `icon`: the prefix as a glyph (opacity's drop, padding's sides); `more`: rows of the list before the variables,
  // each {label, hint, run} doing its own (W's Add min width…); `items`: the menu's rows in place of the
  // property's choices (the Page's Height, which is no CSS property).
  // The swatch opens the colour picker (P1a 11), one at a time (`s.picker`), which writes as the field
  // does; `onlive(css)` shows a drag of a field that is not the property itself (null: as it was);
  // `onswatch()`: the section opens its own (Fill, with its tabs).
  let { s, name, label = "", icon = "", side = "", extra = "", tokens = "", pick = false, menu = false, ...o } = $props();
  const can = $derived(o.can ?? s.can);
  // Off the source, a value of its own at this width has ↺ on hover: the width follows the source
  // again; on an instance, at any width: the component's value shows again (an override, D6).
  const reset = $derived(!o.origin && can && (s.instance || (s.off && !s.attr)) && s.p[name].tag === "here");
  const mixed = $derived((o.value === undefined || !!side) && s.mixed(name));
  const raw = $derived(mixed ? "" : (o.value ?? s.p[name].value));
  const placeholder = $derived(mixed ? "Mixed" : (o.placeholder ?? round(s.selected.computed[name])));
  const computed = $derived(menu && !raw && !mixed && !!placeholder);
  const value = $derived(computed ? placeholder : shown(raw));
  const tip = $derived(mixed ? "" : extra);
  const swatch = $derived(!mixed && (o.swatch ?? (name === "color" && s.selected.computed.color)));
  const bound = $derived(!mixed && o.value === undefined && !o.onchange && s.token(name));
  let text = $state(null); // what is typed, until the field is let go
  // While a choice from the list goes in, the blur (the field disabled while a font is copied, or
  // let go after) must not write what was typed.
  let picking = false;
  const change = (e) => {
    text = null;
    if (picking) return;
    const t = e.currentTarget;
    if (menu && /^-?\d*\.?\d+$/.test(t.value.trim())) t.value = pxText(t.value);
    (o.onchange ?? ((e) => s.write(name, t.value, t)))(e);
  };
  // The first press selects the whole value (a later one places the caret, a drag selects part).
  const grab = (e) => e.button || document.activeElement === input || (e.preventDefault(), input.focus(), input.select());
  // The menu's rows in sections, a line between them: Detach, the choices, the `more` rows, the variables.
  const section = (i) => (i.detach ? 0 : i.run ? 2 : i.group ? 3 : 1);
  const on = (i) => (i.mode ? i.mode === extra : !!raw && i.text === shown(raw));

  const id = $props.id();
  // The computer's and Google's families read ahead (the main keeps them): the 1st list opens at once.
  if (tokens === "font" && !warm) (warm = true), window.bridge.fonts().catch((e) => ((warm = false), console.warn(e.message)));
  let input = $state();
  let list = $state();
  let top = $state(0);
  let open = $state(false);
  let query = $state("");
  let active = $state(0);
  let all = $state([]);
  let note = $state("");
  // Filtered by what is typed: in each group the exact name first, then the ones that start with it.
  const items = $derived.by(() => {
    const q = query.replace(/^--/, "").toLowerCase();
    if (!q) return all;
    const groups = [...new Set(all.map((i) => i.group))];
    const rank = (i) => (i.label.toLowerCase() === q ? 0 : i.label.toLowerCase().startsWith(q) ? 1 : 2);
    return all.filter((i) => i.label.toLowerCase().includes(q)).sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group) || rank(a) - rank(b));
  });
  // Not while the list offers what is typed: Enter picks from it.
  const changes = $derived(bound && text && !(open && items.length) && !variable(s.css(text.trim())) && tokenName(bound));
  // Group names and the note are rows too; `i` is the item's index in `items`.
  const rows = $derived.by(() => {
    const r = [];
    items.forEach((item, i) => (tokens === "font" && item.group && item.group !== items[i - 1]?.group && r.push({ group: item.group }), r.push({ item, i })));
    if (note) r.push({ group: note });
    return r;
  });
  const px = () => ROW * parseFloat(getComputedStyle(document.documentElement).fontSize);
  const first = $derived(Math.max(0, Math.floor(top / px()) - AROUND));
  const view = $derived(rows.slice(first, first + SHOWN));
  // The active row into view, for the keys only (the pointer over a row must not scroll).
  function reveal() {
    const y = rows.findIndex((r) => r.i === active) * px();
    if (!list || y < 0) return;
    if (y < list.scrollTop) list.scrollTop = y;
    else if (y + px() > list.scrollTop + list.clientHeight) list.scrollTop = y + px() - list.clientHeight;
  }

  // The mark or an arrow selects the value: what is typed then replaces it and filters.
  async function show(select = true) {
    open = true;
    query = "";
    top = 0;
    if (select) input.select();
    if (!all.length) note = "carregando…"; // the computer's and Google's fonts: seconds the first time
    ({ items: all, note } = o.items ? { items: o.items, note: "" } : await s.choices(tokens, name));
    if (o.more) all = [...all.filter((i) => !i.group), ...o.more, ...all.filter((i) => i.group)];
    const to = bound && s.resolve(raw);
    if (to) all = [{ label: "Detach", text: to, group: "", hint: shown(to), icon: "link-break", detach: true, title: "the value here, without the variable" }, ...all];
    active = Math.max(0, items.findIndex(menu ? on : (i) => i.text === input.value || i.label === input.value));
    await tick();
    reveal();
  }
  async function choose(item) {
    open = false;
    picking = true;
    try {
      if (item.run) return void (input.blur(), await item.run());
      if (item.detach) return void (await s.write(name, item.text, input, value, true), input.blur());
      const text = item.source ? await s.install(name, item) : item.text;
      input.value = text ?? value;
      if (text != null) (picking = false), change({ currentTarget: input }), (picking = true);
      input.blur();
    } finally {
      picking = false;
    }
  }

  const picker = $derived(s.picker === id);
  const live = (css) => (o.onlive ? o.onlive(css) : o.onchange || s.live(name, css ?? (s.p[name].tag === "here" ? raw : "")));
  const recolor = (css) => ((input.value = css), change({ currentTarget: input }));

  // Enter applies (through change), Escape gives the value back; with the list open they choose
  // and close it.
  function keys(e) {
    const arrow = e.key === "ArrowDown" || e.key === "ArrowUp";
    if (open && arrow) e.preventDefault(), (active = (active + (e.key === "ArrowDown" ? 1 : items.length - 1)) % Math.max(items.length, 1)), reveal();
    else if (tokens && arrow) e.preventDefault(), show();
    else if (open && e.key === "Enter" && items[active]) e.preventDefault(), choose(items[active]);
    else if (open && e.key === "Escape") open = false;
    else if (e.key === "Enter") e.currentTarget.blur();
    else if (e.key === "Escape") (e.currentTarget.value = value), e.currentTarget.blur();
  }
  function typed(e) {
    text = e.currentTarget.value;
    if (!tokens) return;
    if (menu && /^-?\d/.test(text)) return void (open = false); // a number typed is the value, not a row's filter
    if (!open && text.startsWith("--")) show(false);
    query = text;
    active = 0;
    if (list) list.scrollTop = 0;
  }
</script>

<label class="style__field" class:is-menu={menu} class:is-token={changes} data-origin={o.origin ?? s.p[name].tag} style:anchor-name={tokens ? `--list-${id}` : null} class:is-failed={s.failed?.prop === name} title={s.failed?.prop === name ? s.failed.message : (o.title ?? s.p[name].note)}>
  {#if label || icon}<span class="style__prefix style__scrub" {@attach s.scrub(name, side)}>{#if icon}<Icon name={icon} />{:else}{label}{/if}</span>{/if}
  {#if swatch}<button type="button" class="style__swatch" style:background={swatch} aria-label="Pick a color" aria-expanded={picker} data-swatch={name} disabled={!can} onclick={() => (o.onswatch ? o.onswatch() : (s.picker = picker ? "" : id))}></button>{/if}
  <input
    class="style__input"
    bind:this={input}
    data-prop={name}
    data-side={side || null}
    data-computed={computed ? "" : undefined}
    title={mixed ? s.spread(name) : undefined}
    {value}
    placeholder={placeholder || "—"}
    disabled={!can || s.busy === name}
    list={name === "font-weight" ? "style-weights" : undefined}
    spellcheck="false"
    role={tokens ? "combobox" : undefined}
    aria-expanded={tokens ? open : undefined}
    aria-controls={tokens ? id : undefined}
    aria-activedescendant={open && items.length ? `${id}-${active}` : undefined}
    onkeydown={keys}
    onmousedown={menu ? grab : undefined}
    onclick={pick && tokens ? () => open || show() : undefined}
    oninput={typed}
    onblur={(e) => ((open = false), (text = null), (e.currentTarget.scrollLeft = 0))}
    onchange={change}
  />
  {#if s.busy === name}<span class="style__hint">copying…</span>{:else if tip}<span class="style__hint">{tip}</span>{/if}
  {#if reset}<button class="style__reset" data-reset={name} tabindex="-1" aria-label={s.instance && !s.off ? "Reset" : "Reset this width"} title={s.instance && !s.off ? "Reset: the component's value" : "Reset this width"} onpointerdown={(e) => e.preventDefault()} onclick={() => s.write(name, "")}><Icon name="arrow-counter-clockwise" /></button>{/if}
  {#if tokens && can}
    <button class="style__var" class:is-on={variable(raw)} class:is-menu={menu} tabindex="-1" aria-label="list of {tokens === 'font' ? 'fonts' : 'variables'}" title={variable(raw) ? `variable ${value} · pick another` : tokens === "font" ? "fonts: variables, project, computer, Google" : "pick a variable"}
      onpointerdown={(e) => e.preventDefault()} onclick={() => (input.focus(), open ? (open = false) : show())}><Icon name={menu && !variable(raw) ? "caret-down" : "diamond"} /></button>
  {:else if variable(raw)}<span class="style__var is-on" title="variable {value}"><Icon name="diamond" /></span>{/if}
</label>
{#if changes}<p class="style__token-line" data-changes={bound.name}><Icon name="diamond" />Changes <b>{changes}</b></p>{/if}
{#if picker}
  <ColorPicker anchor="--list-{id}" value={raw} color={swatch || ""} note={bound ? tokenName(bound) : ""} tokens={() => s.choices("color").then((r) => r.items)} page={s.selected.colors} onlive={live} onchange={recolor} onclose={() => (s.picker = "")} />
{/if}
{#if open && (items.length || note)}
  <ul class="style__suggest style__suggest--tokens" class:style__suggest--menu={menu} {id} role="listbox" popover="manual" style:position-anchor="--list-{id}" bind:this={list} onscroll={(e) => (top = e.currentTarget.scrollTop)} {@attach (ul) => ul.showPopover()}>
    <li class="style__suggest-space" role="presentation" style:height="{first * ROW}rem"></li>
    {#each view as row (row.item ? `${row.item.group}|${row.item.label}` : `group|${row.group}`)}
      {#if !row.item}<li class="style__suggest-group" role="presentation">{row.group}</li>
      {:else}
        {@const { item, i } = row}
        <!-- svelte-ignore a11y_click_events_have_key_events (the keys are the combobox's, on the field) -->
        <li id="{id}-{i}" role="option" aria-selected={i === active} aria-setsize={items.length} aria-posinset={i + 1} class="style__option" class:is-active={i === active} class:is-detach={item.detach} class:is-split={menu && i > 0 && section(items[i - 1]) !== section(item)} class:is-turned={item.turn} title={item.title ?? item.hint}
          onpointerdown={(e) => e.preventDefault()} onclick={() => choose(item)} onpointerenter={() => (active = i)} {@attach item.source === "google" && preview(item.label)}>
          {#if menu}<span class="style__check">{#if on(item)}<Icon name="check" />{/if}</span>{/if}
          {#if item.icon || (menu && item.group)}<Icon name={item.icon ?? "diamond"} />{:else if menu}<i></i>{/if}
          {#if item.swatch}<i class="style__swatch" style:background={item.swatch}></i>{/if}
          <span class="style__option-name" style:font-family={item.font || null}>{item.label}</span>
          {#if item.hint}<span class="style__hint">{item.hint}</span>{/if}
        </li>
      {/if}
    {/each}
    <li class="style__suggest-space" role="presentation" style:height="{(rows.length - first - view.length) * ROW}rem"></li>
  </ul>
{/if}
