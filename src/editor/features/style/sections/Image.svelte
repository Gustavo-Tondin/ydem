<script>
  import Icon from "../../../ui/Icon.svelte";
  import AttrField from "../AttrField.svelte";
  import Named from "../Named.svelte";
  import { projectUrl } from "../panel.svelte.js";

  // Image (D6, only an <img>): Source (its src, from the project's images), Fit, Focus and Alt.
  let { s, p } = $props();
  const selected = $derived(s.selected);
  const src = $derived(selected.node.attrs.src ?? "");
  const FITS = { cover: "Cover", contain: "Contain", fill: "Stretch", none: "None" };
  const FOCI = { center: "Center", top: "Top", bottom: "Bottom", left: "Left", right: "Right", "left top": "Top left", "right top": "Top right", "left bottom": "Bottom left", "right bottom": "Bottom right" };
  const focus = (v) => ({ "50% 50%": "center", "50% 0%": "top", "50% 100%": "bottom", "0% 50%": "left", "100% 50%": "right", "0% 0%": "left top", "100% 0%": "right top", "0% 100%": "left bottom", "100% 100%": "right bottom" })[v] ?? v;
  // What the images' list puts for an <img> (Panel.openImages): its src.
  const srcImage = { anchor: "--image-src", now: () => selected.node.attrs.src, put: (url) => p.writeAttr("src", url) };
</script>

<div class="style__section" data-section="Image">
  <h2 class="style__title">Image</h2>
  <div class="prop-row prop-row--default" data-image-row="src">
    <span class="prop-row__label">Source</span>
    <div class="prop-row__controls">
      <button class="style__field style__tag-pick" style:anchor-name="--image-src" data-image-src={src} title={src} disabled={!s.can || p.many > 1} onclick={() => p.openImages(srcImage)}>
        <span class="style__thumb" style:background-image={src && `url("${new URL(src, location.origin + projectUrl(selected.page)).href}")`}></span><span class="style__mode-name">{decodeURIComponent(src.split("/").at(-1)) || "None"}</span><Icon name="caret-down" />
      </button>
    </div>
  </div>
  <div class="prop-row prop-row--default" data-image-row="fit">
    <span class="prop-row__label">Fit</span>
    <div class="prop-row__controls"><Named {s} {p} prop="object-fit" names={FITS} now={s.p["object-fit"].value || selected.computed["object-fit"]} onpick={(v) => s.write("object-fit", v)} /></div>
  </div>
  <div class="prop-row prop-row--default" data-image-row="focus">
    <span class="prop-row__label">Focus</span>
    <div class="prop-row__controls"><Named {s} {p} prop="object-position" names={FOCI} now={focus(s.p["object-position"].value || selected.computed["object-position"])} onpick={(v) => s.write("object-position", v)} /></div>
  </div>
  <div class="prop-row prop-row--stacked" data-image-row="alt">
    <span class="prop-row__label">Alt</span>
    <div class="prop-row__controls"><AttrField {s} {p} name="alt" prefix="Aa" none="Decorative" /></div>
  </div>
  {#if p.attrFailed}<p class="style__note style__note--failed">{p.attrFailed}</p>{/if}
</div>
