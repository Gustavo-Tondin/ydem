<script>
  import Icon from "../../../ui/Icon.svelte";
  import AttrField from "../AttrField.svelte";
  import { tagsFor } from "../../../../core/format/index.js";
  import { HEADS } from "../panel.svelte.js";

  // Accessibility (D6), folded until opened (`p.a11y`): the tag in its group and the aria-label.
  let { s, p } = $props();
  const selected = $derived(s.selected);
</script>

<div class="style__section" data-section="Accessibility" data-open={p.a11y}>
  <h2 class="style__title"><button class="style__fold" aria-expanded={p.a11y} onclick={() => (p.a11y = !p.a11y)}><Icon name={p.a11y ? "caret-down" : "caret-right"} />Accessibility</button></h2>
  {#if p.a11y}
    {@const tags = tagsFor(selected.node.tag).filter((t) => !HEADS[t] || t === "p" || t === selected.node.tag)}
    <div class="prop-row" data-a11y="tag">
      <span class="prop-row__label">Tag</span>
      <div class="prop-row__controls">
        <button class="style__field style__tag-pick" style:anchor-name="--a11y-tag" title="the element" disabled={!s.can || p.many > 1 || tags.length < 2} data-a11y-tag={selected.node.tag} onclick={() => (p.tagList = p.tagList === "a11y" ? false : "a11y")}>
          <span class="style__mode-name">{selected.node.tag}</span>{#if tags.length > 1}<Icon name="caret-down" />{/if}
        </button>
      </div>
    </div>
    <div class="prop-row" data-a11y="name">
      <span class="prop-row__label">Name</span>
      <div class="prop-row__controls"><AttrField {s} {p} name="aria-label" none="None" /></div>
    </div>
    {#if p.attrFailed}<p class="style__note style__note--failed">{p.attrFailed}</p>{/if}
  {/if}
</div>
