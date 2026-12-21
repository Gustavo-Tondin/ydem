<script>
  import Icon from "../../../ui/Icon.svelte";
  import StyleField from "../StyleField.svelte";
  import Applied from "../Applied.svelte";
  import StyleButton from "../StyleButton.svelte";
  import { SIDES } from "../style.svelte.js";
  import { parts, round, shown } from "../../../ui/values.js";

  // Border (D6, sessão 9): always open; `border` as width, style and color, per side with its button.
  let { s, p } = $props();
  const selected = $derived(s.selected);
  // `border` in 1-3 words as width, style and color; with more, a word of a kind twice or a side's
  // own border (SIDES), a text field for each declared one.
  const STYLES = ["none", "hidden", "dotted", "dashed", "solid", "double", "groove", "ridge", "inset", "outset"];
  const sides = $derived(SIDES.filter((n) => s.p[n]?.tag !== "none"));
  const border = $derived.by(() => {
    const w = parts(s.p.border.value);
    if (sides.length || w.length > 3) return null;
    const b = { width: "", style: "", color: "" };
    for (const x of w) {
      const k = STYLES.includes(x) ? "style" : /^(-?[\d.]|thin$|medium$|thick$|(calc|clamp|min|max)\()/.test(x) ? "width" : "color";
      if (b[k]) return null;
      b[k] = x;
    }
    return b;
  });
  // One part changed, `border` whole; a width or color with no style gets solid.
  function withPart(part, text) {
    const b = { ...border, [part]: s.css(text.trim()) };
    if (part !== "width" && b[part] && !b.width) b.width = "1px";
    return [b.width, b.style || (b.width || b.color ? "solid" : ""), b.color].filter(Boolean).join(" ");
  }
  const setBorder = (part, text, input) => s.write("border", withPart(part, text), input, shown(border[part]));
  const liveColor = (css) => s.live("border", css ? withPart("color", css) : s.p.border.tag === "here" ? s.p.border.value : "");
</script>

{#snippet stroke()}
  {#if border}
    {@const none = selected.computed["border-top-style"] === "none"}
    <div class="prop-row prop-row--fields"><div class="prop-row__controls"><div class="prop-row__cell">
      <StyleField {s} name="border" side="color" tokens="color" value={border.color} swatch={none ? "" : selected.computed["border-top-color"]} placeholder={none ? "None" : selected.computed["border-top-color"]} onlive={liveColor} onchange={(e) => setBorder("color", e.currentTarget.value, e.currentTarget)} />
    </div></div></div>
    <div class="prop-row prop-row--fields">
      <div class="prop-row__controls">
        <div class="prop-row__cell"><StyleField {s} name="border" side="width" icon="line-vertical" tokens="length" value={border.width} placeholder={round(selected.computed["border-top-width"])} onchange={(e) => setBorder("width", e.currentTarget.value, e.currentTarget)} /></div>
        <label class="style__field style__field--pick" data-origin={s.p.border.tag} title="border style · {s.p.border.note}">
          <select class="style__select" data-prop="border" data-side="style" disabled={!s.can} value={border.style || selected.computed["border-top-style"]} onchange={(e) => setBorder("style", e.currentTarget.value)}>
            {#each [...new Set(["solid", "dashed", "dotted", "double", "none", border.style || selected.computed["border-top-style"]])] as v (v)}<option value={v}>{v[0].toUpperCase() + v.slice(1)}</option>{/each}
          </select>
          <Icon name="caret-down" />
        </label>
      </div>
      <button class="style__action style__action--panel prop-row__tool" class:is-on={p.sideBorders[s.el]} data-sides="border" aria-pressed={!!p.sideBorders[s.el]} aria-label="Border per side" title="Border per side" onclick={() => (p.sideBorders[s.el] = !p.sideBorders[s.el])}><Icon name="frame-corners" /></button>
    </div>
  {/if}
  {#if !border || p.sideBorders[s.el]}
    {#each border ? SIDES.slice(0, 4) : [...(s.p.border.tag === "none" ? [] : ["border"]), ...sides] as n (n)}
      <div class="prop-row" data-border={n}>
        <span class="prop-row__label">{n}</span>
        <div class="prop-row__controls"><div class="prop-row__cell"><StyleField {s} name={n} placeholder="" /></div></div>
      </div>
    {/each}
  {/if}
{/snippet}

<div class="style__section" data-section="Border" data-open="true">
  <h2 class="style__title">Border<span class="style__tools"><StyleButton {s} {p} kind="Border" /></span></h2>
  <Applied {s} kind="Border" />
  {@render stroke()}
</div>
