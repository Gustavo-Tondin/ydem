<script>
  import { ExportSection } from "../export/index.js";
  import { Variants } from "../components/index.js";
  import Icon from "../../ui/Icon.svelte";
  import FloatList from "../../ui/FloatList.svelte";
  import StyleField from "./StyleField.svelte";
  import StyleGroup from "./StyleGroup.svelte";
  import ModeList from "./ModeList.svelte";
  import StyleList from "./StyleList.svelte";
  import Selection from "./sections/Selection.svelte";
  import Page from "./sections/Page.svelte";
  import Position from "./sections/Position.svelte";
  import Layout from "./sections/Layout.svelte";
  import Appearance from "./sections/Appearance.svelte";
  import FormField from "./sections/FormField.svelte";
  import Image from "./sections/Image.svelte";
  import Typography from "./sections/Typography.svelte";
  import Fill from "./sections/Fill.svelte";
  import Border from "./sections/Border.svelte";
  import Effects from "./sections/Effects.svelte";
  import Colors from "./sections/Colors.svelte";
  import Other from "./sections/Other.svelte";
  import Accessibility from "./sections/Accessibility.svelte";
  import { HEADS, Panel, projectUrl } from "./panel.svelte.js";
  import { Style, namedOf } from "./style.svelte.js";
  import { mark } from "../../ui/breakpoint.js";
  import { refusal } from "../../ui/refusal.js";
  import { tagsFor, urlFrom } from "../../../core/format/index.js";

  // Style panel of the selection (D7: text size, weight, line height and color; gap, padding
  // and margin), written on the element: its <style>@scope, at the width of the frame it was
  // clicked in (docs/formato.md), through `bridge.editHtml`; a token through `bridge.setStyle`.
  // The reading and writing live in `Style` (style.svelte.js), what the sections share and the panel
  // keeps between selections in `Panel` (panel.svelte.js); each section is a component of sections/,
  // in the panel's order, and the lists over the panel stay here, after them.
  // `selected` = Frame.selectionInfo(), with several selected the one clicked last (`others`: the
  // rest of them, each read by a Style of its own behind the panel's; one write goes to all);
  // `source` = the source width of its frame's page, `spec` its breakpoints {widths, source, sense}.
  // `previewOwn(page, path, {css} | {attr})` shows the element's own CSS in the frames without writing.
  // `onpaths(paths, shifts)`: the selection's paths after a write that moved them (the others, then
  // this one; null when none moved) and the <style>s it gave or took ({page, at, by}).
  // `onmatch()`: Select matching layers. `onrules(rules)`: what the panel read for the selection
  // (null while reading another), for the Code tab. `tokens` = bridge.tokens().
  const props = $props();
  // The other selected elements by page, width and selector: their Styles are made again only when they are other elements.
  const idOf = (o) => `${o.page}|${o.width}|${o.selector}`;
  const ids = $derived((props.others ?? []).map(idOf).join("\n"));
  let rest = $state.raw([]);
  $effect(() => {
    rest = !ids ? [] : ids.split("\n").map((k) => {
      const of = () => props.others.find((o) => idOf(o) === k) ?? null;
      return new Style(() => ({ selected: of(), source: props.source, spec: props.spec, tokens: props.tokens, previewOwn: props.previewOwn, onpaths: props.onpaths, onrules() {} }));
    });
  });
  const s = new Style(() => props, () => rest); // a closure: the props object as it is now
  const selected = $derived(props.selected);
  // The elements selected, each once: the same one in several breakpoints (C4) is one.
  const many = $derived(new Set([selected, ...(props.others ?? [])].filter(Boolean).map((o) => `${o.page}|${o.path.join()}`)).size);
  const p = new Panel({ get selected() { return selected; }, get many() { return many; } });

  // The lists over the panel close with another element (Panel).
  $effect(() => void (s.el, p.close(), (s.picker = "")));
  // Modes (D20; formato-modos.html, 3): Appearance's rows and the list its + or a row opens
  // (`p.modeList` {collection: name | null, anchor}); − is Auto.
  const modal = $derived((props.vars?.collections ?? []).filter((c) => c.name && c.modes.length > 1));
  const ownModes = $derived(selected ? (selected.version, selected.modes("own")) : {});
  const pickMode = (collection, mode) => (mode === null ? (p.modeList = { ...p.modeList, collection }) : s.modeOp(collection, mode).then(() => (p.modeList = null)));
  // Tag (D27, D6): Typography's heading level (a Paragraph made a Heading 1 to 6 and back) and
  // Accessibility's tag, another of its group (headings are Typography's); one element at a time, only
  // the tag changes in the file (html-edit's `setTag`), the page reloads with the selection where it was.
  const tags = $derived(selected ? tagsFor(selected.node.tag).filter((t) => !HEADS[t] || t === "p" || t === selected.node.tag) : []);
  // The chip's Apply to… (C4): its list open, the other breakpoints of the page widest first, then All.
  const applyTo = (w) => ((p.applyList = false), (p.chip = null), s.applyTo(w));
  async function retag(tag) {
    p.tagList = false;
    if (tag === selected.node.tag) return;
    const r = await window.bridge.editHtml({ page: selected.page, op: "tag", path: [...selected.path], el: { tag: selected.node.tag, classes: [...selected.node.classes] }, tag, ...namedOf(selected) });
    p.tagFailed = r.error ? refusal(r.error) : "";
  }
  const fromPage = (file) => urlFrom(selected.page, file);
  // The project's images (Fill's layer, Image's Source): a pick or an import put where `p.imageFor` says.
  const putPic = (file) => ((p.images = null), p.imageFor.put(fromPage(file)));
  async function importPics() {
    const r = await window.bridge.importImages();
    p.imageFailed = r.error ? refusal(r.error) : "";
    if (r.length) await putPic(r[0].file);
  }
  // The canvas's handles of gap, padding, width and height and its move of an absolute element write through the panel's own `Style`.
  export const grip = (name, i) => (name === "move" ? s.move() : name === "width" || name === "height" ? s.size(name) : s.grip(name, i));
</script>

{#if selected && s.ready}
  <section class="style" aria-label="Design" data-for={s.rules.for} data-width={s.width} data-source={props.source}>
    <Selection {s} {p} page={props.page} world={props.world} onmatch={props.onmatch} />
    {#if props.page}<Page {s} {p} page={props.page} pageHeight={props.pageHeight} onwidth={props.onwidth} />{:else}
    <Variants {selected} onpick={props.onpick} onhold={props.onhold} own={s.own} source={props.source} />

    {#if s.vars.list.length}
      <div class="style__section style__section--vars">
        <h2 class="style__title">Component<span class="style__where">{s.vars.blocks.join(" ")}</span></h2>
        {#each s.vars.list as v (v.name)}
          <StyleGroup {s} name={v.name} label={v.name} scrubs={v.number}><StyleField {s} name={v.name} placeholder="" swatch={v.swatch} tokens={v.swatch ? "color" : v.number ? "length" : ""} /></StyleGroup>
        {/each}
      </div>
    {/if}

    <Position {s} />

    <Layout {s} {p} />

    <Appearance {s} {p} {modal} {ownModes} onhide={props.onhide} />

    <FormField {s} {p} />

    {#if selected.node.tag === "img"}
      <Image {s} {p} />
    {:else}
    <Typography {s} {p} />
    {/if}
    <Fill {s} {p} />
    <Border {s} {p} />
    <Effects {s} {p} />
    <Colors {s} {p} tokens={props.tokens} source={props.source} others={props.others} onpaths={props.onpaths} />

    <Other {s} {p} />

    <Accessibility {s} {p} />
    {/if}
    <datalist id="style-weights">{#each [100, 200, 300, 400, 500, 600, 700, 800, 900] as w (w)}<option value={w}></option>{/each}</datalist>
    {#if p.modeList}
      {@const c = modal.find((x) => x.name === p.modeList.collection)}
      <ModeList collection={c} collections={modal.filter((x) => !ownModes[x.name])} own={c ? ownModes[c.name] : ""} auto={c ? (selected.modes("parent")[c.name] ?? c.modes[0].name) : ""}
        anchor={p.modeList.anchor} onpick={pickMode} onclose={() => (p.modeList = null)} />
    {/if}
    <ExportSection {selected} />
    {#if p.images}
      <FloatList name="image-list" anchor={p.imageFor.anchor} label="Images" onclose={() => (p.images = null)}>
        <button class="style__option style__option--pick" data-import onclick={importPics}><Icon name="plus" /><span class="style__option-name">Import…</span></button>
        {#if !p.images.length}<p class="style__note image-list__none">No images in the folder yet</p>{/if}
        <div class="image-list__grid">
          {#each p.images as f (f)}
            <button class="image-list__item" class:is-active={fromPage(f) === p.imageFor.now()} data-pick-image={f} title={f} onclick={() => putPic(f)}>
              <img class="image-list__img" src={projectUrl(f)} alt="" loading="lazy" draggable="false" />
            </button>
          {/each}
        </div>
      </FloatList>
    {/if}
    {#if p.applyList && s.overrides.length}
      <FloatList name="apply-list" anchor="--apply-to" label="Apply to" onclose={() => (p.applyList = false)}>
        {#each (props.spec?.widths ?? []).filter((w) => w !== s.width).toSorted((a, b) => b - a) as w (w)}
          <button class="style__option style__option--pick" data-apply-to={w} onclick={() => applyTo(w)}><span class="style__option-name">{mark(w, props.spec)}</span></button>
        {/each}
        <button class="style__option style__option--pick" data-apply-to="all" title="The source's value; no breakpoint keeps its own" onclick={() => applyTo(0)}><span class="style__option-name">All</span></button>
      </FloatList>
    {/if}
    {#if p.tagList}
      <FloatList name="tag-list" anchor={p.tagList === "a11y" ? "--a11y-tag" : "--tag-pick"} label="Tag" onclose={() => (p.tagList = false)}>
        {#each p.tagList === "a11y" ? tags.map((t) => [t, t]) : Object.entries(HEADS) as [t, name] (t)}
          <button class="style__option style__option--pick" class:is-active={selected.node.tag === t} data-pick-tag={t} onclick={() => retag(t)}>
            <span class="style__option-name">{name}</span>{#if selected.node.tag === t}<Icon name="check" />{/if}
          </button>
        {/each}
      </FloatList>
    {/if}
    {#if p.listOf}<StyleList {s} kind={p.listOf} styles={props.styles ?? []} anchor="--styles-{p.listOf}" onclose={() => (p.listOf = null)} />{/if}
  </section>
{/if}
