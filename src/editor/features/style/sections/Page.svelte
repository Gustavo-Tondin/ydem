<script>
  import Icon from "../../../ui/Icon.svelte";
  import StyleField from "../StyleField.svelte";
  import { kind, mark } from "../../../ui/breakpoint.js";
  import { refusal } from "../../../ui/refusal.js";
  import { color } from "../panel.svelte.js";

  // Page (D6): the page selected (`page`, its frame: {key, src, section, spec, width, fixed}) shows
  // its Title (<title>), Language (<html lang>), Background (the <body>'s) and Height (H3), then its
  // breakpoints, each edit the frame's menu's (`onwidth(op, width, button)`), in place of the sections.
  let { s, p, page, pageHeight, onwidth } = $props();
  const selected = $derived(s.selected);
  const spec = $derived(page.spec);
  // Height (H3) of the page's width: Auto, as tall as the page; Fixed, the window an app screen stands
  // for (900 by default), the frame cut there. A bare number is px (the field writes it so); a value in rem reads too.
  const heightItems = $derived([
    { label: `Fixed height (${page?.fixed ?? 900})`, text: String(page?.fixed ?? 900), group: "", mode: "Fixed", icon: "size-fixed", turn: true, title: "the window's height: 100vh is it, the frame cut there" },
    { label: "Auto", text: "", group: "", mode: "Auto", icon: "size-hug", turn: true, title: "as tall as the page" },
  ]);
  function setHeight(v, el) {
    const m = v.trim().match(/^(-?\d*\.?\d+)(px|rem)?$/);
    const h = m ? Math.round(m[2] === "rem" ? m[1] * 16 : +m[1]) : null;
    if ((v.trim() && !/^auto$/i.test(v.trim()) && !m) || (m && !(h >= 100 && h <= 16000)))
      return void ((p.pageFailed = `${m ? h : `"${v}"`} is not a height: 100 to 16000 px, or Auto`), (el.value = page.fixed ?? Math.round(pageHeight ?? 0)));
    p.pageFailed = "";
    onwidth("height", page.width, h);
  }
  // The page's <title> and <html lang>, from its file.
  $effect(() => {
    const src = page?.src;
    void selected?.version; // read again once the frame shows a change
    if (src) fetch(new URL(`/project/${src}`, location.href)).then((r) => r.text()).then((t) => {
      const d = new DOMParser().parseFromString(t, "text/html");
      if (page?.src === src) p.head = { title: d.title, lang: d.documentElement.lang };
    }, (e) => console.warn(e.message));
  });
  async function writeHead(name, value) {
    const edit = name === "title" ? { op: "title", value } : { op: "attr", path: [], el: { tag: "html" }, name, value };
    const r = await window.bridge.editHtml({ page: page.src, ...edit });
    p.pageFailed = r.error ? refusal(r.error) : "";
  }
</script>

<!-- Title and Language: Enter writes, Esc puts the file's back -->
{#snippet headField(name, value)}
  <label class="style__field" data-origin={value ? "here" : "none"} title={name === "title" ? "<title>" : "<html lang>"}>
    <input class="style__input" data-head={name} {value} placeholder="None" spellcheck="false" disabled={!s.can}
      onkeydown={(e) => (e.key === "Enter" ? e.currentTarget.blur() : e.key === "Escape" && ((e.currentTarget.value = value), e.currentTarget.blur()))}
      onchange={(e) => writeHead(name, e.currentTarget.value.trim())} />
  </label>
{/snippet}
<div class="style__section" data-section="Page">
  <h2 class="style__title">Page</h2>
  <div class="prop-row prop-row--default" data-page="title">
    <span class="prop-row__label">Title</span>
    <div class="prop-row__controls">{@render headField("title", p.head.title)}</div>
  </div>
  <div class="prop-row prop-row--default" data-page="lang">
    <span class="prop-row__label">Language</span>
    <div class="prop-row__controls">{@render headField("lang", p.head.lang)}</div>
  </div>
  <div class="prop-row prop-row--default" data-page="background">
    <span class="prop-row__label">Background</span>
    <div class="prop-row__controls"><div class="prop-row__cell"><StyleField {s} name="background-color" tokens="color" swatch={color(selected.computed["background-color"])} placeholder={color(selected.computed["background-color"])} /></div></div>
  </div>
  <div class="prop-row prop-row--default" data-page="height">
    <span class="prop-row__label" title="Height at {page.width}">Height</span>
    <div class="prop-row__controls"><div class="prop-row__cell">
      <StyleField {s} name="height" tokens="height" menu items={heightItems} value={page.fixed ? String(page.fixed) : ""} origin={page.fixed ? "here" : "none"}
        placeholder={String(Math.round(pageHeight ?? 0) || "")} extra={page.fixed ? "Fixed" : "Auto"} onchange={(e) => setHeight(e.currentTarget.value, e.currentTarget)} />
    </div></div>
  </div>
  {#if p.pageFailed}<p class="style__note style__note--failed">{p.pageFailed}</p>{/if}
</div>
<div class="style__section" data-section="Breakpoints">
  <h2 class="style__title">Breakpoints<span class="style__tools">
    <button class="style__action style__action--panel" data-add-breakpoint aria-label="Add breakpoint" title="Add breakpoint" disabled={!s.can} onclick={(e) => onwidth("add", null, e.currentTarget)}><Icon name="plus" /></button>
  </span></h2>
  {#each [...spec.widths].sort((a, b) => b - a) as w (w)}
    {@const primary = w === spec.source}
    <div class="prop-row prop-row--default" data-breakpoint={w}>
      <span class="prop-row__label style__breakpoint"><Icon name={kind(w)[1]} />{kind(w)[0]}</span>
      <div class="prop-row__controls"><span class="style__breakpoint-width">{mark(w, spec)}
        <button class="style__action style__action--panel" class:is-on={primary} data-primary={w} aria-pressed={primary} aria-label={primary ? "The primary" : "Make primary"} title={primary ? "The primary" : "Make primary"}
          disabled={!s.can} onclick={() => primary || onwidth("source", w)}><Icon name="star" /></button>
      </span></div>
      <button class="style__action style__action--panel prop-row__tool" data-remove="Remove breakpoint" aria-label="Remove breakpoint" title={primary ? "The primary stays: make another width primary first" : "Remove breakpoint"}
        disabled={!s.can || primary} onclick={() => onwidth("remove", w)}><Icon name="minus" /></button>
    </div>
  {/each}
</div>
