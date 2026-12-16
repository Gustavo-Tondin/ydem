<script>
  import Icon from "../../../ui/Icon.svelte";
  import StyleField from "../StyleField.svelte";
  import { modeName } from "../../../ui/values.js";

  // Appearance (D6, D20): Hide at this width, opacity and radius (per corner with its button), the
  // Modes the element sets, a row per collection (`modal`: the collections with modes; `ownModes`).
  let { s, p, modal, ownModes, onhide } = $props();
  const selected = $derived(s.selected);
  // Radius per corner (sessão 9): on for an element while the app is open (Panel); in the order they are seen, row by row.
  const CORNERS = ["border-top-left-radius", "border-top-right-radius", "border-bottom-left-radius", "border-bottom-right-radius"];
  const perCorner = $derived(p.corners[s.el] ?? CORNERS.some((n) => s.p[n].tag !== "none"));
  const setModes = $derived(modal.filter((c) => ownModes[c.name]));
</script>

<div class="style__section" data-section="Appearance">
  <h2 class="style__title">Appearance<span class="style__tools">
    <button class="style__action style__action--panel" data-hide aria-pressed={selected.computed.display === "none"} aria-label={selected.computed.display === "none" ? "Show" : "Hide"} title="{selected.computed.display === 'none' ? 'Hidden at this width: show' : 'Hide at this width'}" disabled={!s.can || !onhide} onclick={() => onhide()}><Icon name={selected.computed.display === "none" ? "eye-slash" : "eye"} /></button>
  </span></h2>
  <div class="prop-row prop-row--fields">
    <div class="prop-row__controls">
      <div class="prop-row__cell"><StyleField {s} name="opacity" icon="drop-half" /></div>
      <div class="prop-row__cell"><StyleField {s} name="border-radius" icon="radius" tokens="radius" /></div>
    </div>
    <button class="style__action style__action--panel prop-row__tool" class:is-on={perCorner} data-sides="radius" aria-pressed={perCorner} aria-label="Radius per corner" title="Radius per corner" onclick={() => (p.corners[s.el] = !perCorner)}><Icon name="corners-out" /></button>
  </div>
  {#if perCorner}
    {#each [CORNERS.slice(0, 2), CORNERS.slice(2)] as pair, j (j)}
      <div class="prop-row prop-row--fields"><div class="prop-row__controls">
        {#each pair as n, i (n)}<div class="prop-row__cell"><StyleField {s} name={n} label={["↖", "↗", "↙", "↘"][j * 2 + i]} tokens="radius" title="{n} · {s.p[n].note}" /></div>{/each}
      </div></div>
    {/each}
  {/if}
  {#if modal.length}
    <div class="style__modes" data-modes>
      <span class="style__tag style__modes-label">Modes<button class="style__add" aria-label="Set a mode" title="Set a mode" data-mode-add style:anchor-name="--modes-add"
        disabled={!s.can || setModes.length === modal.length} onclick={() => (p.modeList = p.modeList ? null : { collection: null, anchor: "--modes-add" })}><Icon name="plus" /></button></span>
      {#each setModes as c (c.name)}
        <div class="style__mode" data-mode-row={c.name}>
          <span class="style__mode-coll">{c.name}</span>
          <button class="style__field style__mode-pick" style:anchor-name="--modes-{c.name}" disabled={!s.can} onclick={() => (p.modeList = { collection: c.name, anchor: `--modes-${c.name}` })}>
            <Icon name="circle-half" /><span class="style__mode-name">{modeName(ownModes[c.name])}</span><Icon name="caret-down" />
          </button>
          <button class="style__add" aria-label="Back to Auto" title="Back to Auto" data-mode-auto={c.name} disabled={!s.can} onclick={() => s.modeOp(c.name, "")}><Icon name="minus" /></button>
        </div>
      {/each}
    </div>
  {/if}
</div>
