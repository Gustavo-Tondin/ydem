<script>
  import Icon from "../../../ui/Icon.svelte";
  import Applied from "../Applied.svelte";
  import Choice from "../Choice.svelte";
  import Fields from "../Fields.svelte";
  import StyleButton from "../StyleButton.svelte";
  import { SECTIONS } from "../../../../core/format/index.js";
  import { hint } from "../../../ui/values.js";
  import { HEADS } from "../panel.svelte.js";

  // Typography (D6, D27): folded on a container; family, weight, size, line height, letter spacing,
  // text align with the heading level, color.
  let { s, p } = $props();
  const selected = $derived(s.selected);
  // Text align: the computed one pressed (start is left).
  const ALIGNS = [["left", "text-align-left", "Left"], ["center", "text-align-center", "Center"], ["right", "text-align-right", "Right"]];
  const aligned = $derived({ start: "left", end: "right" }[selected?.computed["text-align"]] ?? selected?.computed["text-align"]);
  // Typography open by itself on a text element or an inline one, or one that sets a text property
  // itself; folded on a container (its text inherits it); a click decides for that element while the app is open.
  const TEXT = ["h1", "h2", "h3", "h4", "h5", "h6", "p", "a", "span", "li", "label", "button", "strong", "em", "small", "blockquote", "figcaption"];
  const spot = $derived(selected && `${selected.page}|${selected.selector}`);
  const typography = $derived(p.folds[spot] ?? (!!selected && (TEXT.includes(selected.node.tag) || /^inline(-block)?$/.test(selected.computed.display) || SECTIONS.Typography.some((n) => /here|source/.test(s.p[n].tag)))));
</script>

<div class="style__section" data-section="Typography" data-typography={typography ? "open" : "closed"}>
  <h2 class="style__title"><button class="style__fold" aria-expanded={typography} onclick={() => (p.folds[spot] = !typography)}><Icon name={typography ? "caret-down" : "caret-right"} />Typography</button>
    <span class="style__tools"><StyleButton {s} {p} kind="Typography" /></span></h2>
  {#if typography}
    <Applied {s} kind="Typography" />
    <Fields {s} list={[["font-family", { tokens: "font" }]]} />
    <Fields {s} list={[["font-weight", {}], ["font-size", { icon: "text-aa", tokens: "length", extra: hint(selected.computed["font-size"], s.p["font-size"].value) }]]} />
    <Fields {s} list={[["line-height", { icon: "arrows-vertical", tokens: "length", extra: hint(selected.computed["line-height"], s.p["line-height"].value) }], ["letter-spacing", { icon: "arrows-horizontal", tokens: "length" }]]} />
    <div class="prop-row prop-row--fields" data-tag-row>
      <div class="prop-row__controls">
        <Choice {s} name="text-align" list={ALIGNS} now={aligned} />
        {#if HEADS[selected.node.tag]}
          <button class="style__field style__tag-pick" style:anchor-name="--tag-pick" title="heading level" disabled={!s.can || p.many > 1} data-tag={selected.node.tag} onclick={() => (p.tagList = p.tagList === "heading" ? false : "heading")}>
            <span class="style__mode-name">{HEADS[selected.node.tag]}</span><Icon name="caret-down" />
          </button>
        {/if}
      </div>
    </div>
    {#if p.tagFailed}<p class="style__note style__note--failed">{p.tagFailed}</p>{/if}
    <Fields {s} list={[["color", { tokens: "color" }]]} />
  {/if}
</div>
