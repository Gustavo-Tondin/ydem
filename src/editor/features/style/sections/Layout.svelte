<script>
  import Icon from "../../../ui/Icon.svelte";
  import StyleField from "../StyleField.svelte";
  import Choice from "../Choice.svelte";
  import RemoveTool from "../RemoveTool.svelte";
  import { SPREAD } from "../style.svelte.js";
  import { hint } from "../../../ui/values.js";
  import { pxText } from "../../../../core/format/index.js";

  // Layout (D3, D6, sessão 9): Block, Stack down, Stack right or Grid with Wrap; W and H with their
  // limits; the align pad with Gap and Stretch; padding in one, a pair or per side; Clip content.
  let { s, p } = $props();
  const selected = $derived(s.selected);
  // Layout as Framer's four (sessão 9): Block, Stack down, Stack right, Grid; Wrap is the row's button.
  const stacks = [["block", "square", "Block", "display: block"], ["column", "rows", "Stack down", "display: flex; flex-direction: column"], ["row", "columns", "Stack right", "display: flex"], ["grid", "grid-four", "Grid", "display: grid"]];
  const row = $derived(!selected?.computed["flex-direction"].startsWith("column"));
  const layout = $derived(!selected ? "" : /grid/.test(selected.computed.display) ? "grid" : /flex/.test(selected.computed.display) ? (row ? "row" : "column") : selected.computed.display);
  function stack(v, on) {
    if (on) return s.p.display.tag === "here" && s.write("display", "");
    const unwrap = direction === "wrap" && v !== "row" ? [["flex-wrap", s.p["flex-wrap"].tag === "here" ? "" : "nowrap"]] : []; // a wrap is a row's
    s.writeAll([["display", v === "row" || v === "column" ? "flex" : v], ...unwrap, ...(v === "column" ? [["flex-direction", "column"]] : v === "row" && !row ? [["flex-direction", "row"]] : [])]);
  }
  const direction = $derived(row && selected?.computed["flex-wrap"] === "wrap" ? "wrap" : selected?.computed["flex-direction"]);
  function direct(v, on) {
    const wrapped = direction === "wrap";
    const unwrap = ["flex-wrap", s.p["flex-wrap"].tag === "here" ? "" : "nowrap"];
    if (v === "wrap") return s.writeAll(on ? [unwrap] : [["flex-wrap", "wrap"], ...(row ? [] : [["flex-direction", "row"]])]);
    const turn = !wrapped || v !== selected.computed["flex-direction"];
    s.writeAll([...(wrapped ? [unwrap] : []), ...(turn ? [["flex-direction", on && s.p["flex-direction"].tag === "here" ? "" : v]] : [])]);
  }
  // Align (D3), Figma's pad: its columns are the main axis on a row and the grid's justify-items,
  // its lines the cross one (a column the other way round). Each axis at 0-2 (start, center, end) or
  // -1: spread by Gap's Auto (main) or stretched (cross), drawn across the pad. A click writes only
  // the axis that changes; with a spread the main axis stays.
  const at = (v, main) => ((main ? SPREAD[v] : /^(normal|stretch)$/.test(v)) ? -1 : /center/.test(v) ? 1 : /end|right/.test(v) ? 2 : 0);
  const pad = $derived.by(() => {
    if (!s.flex) return null;
    const c = selected.computed;
    const grid = /grid/.test(c.display);
    const [main, cross] = [grid ? "justify-items" : "justify-content", "align-items"];
    const [m, x] = [at(c[main], !grid), at(c[cross], false)];
    const across = grid || row;
    const tags = [s.p[main].tag, s.p[cross].tag];
    const [col, line] = across ? [m, x] : [x, m];
    const span = (i) => (i === -1 ? [1, 4] : [i + 1, i + 2]); // the bars over the whole line when spread or stretched
    const [[r0, r1], [c0, c1]] = [span(line), span(col)];
    return { grid, main, cross, m, x, across, col, line, area: `${r0} / ${c0} / ${r1} / ${c1}`, words: grid ? ["start", "center", "end"] : ["flex-start", "center", "flex-end"],
      origin: tags.includes("here") ? "here" : tags.includes("inherited") ? "inherited" : "none" };
  });
  const NAMES = ["top left", "top", "top right", "left", "center", "right", "bottom left", "bottom", "bottom right"];
  function align(col, line) {
    const { main, cross, m, x, across, grid, words } = pad;
    const [m1, x1] = across ? [col, line] : [line, col];
    s.writeAll([...(m1 !== m && (grid || m !== -1) ? [[main, words[m1]]] : []), ...(x1 !== x ? [[cross, words[x1]]] : [])]);
  }
  const spread = $derived(pad && !pad.grid ? SPREAD[selected.computed["justify-content"]] : undefined);
  // Gap in a flex: Auto, Around or Evenly is the spread; a number takes the spread away, with the
  // gap in one step: its own one taken out, or flex-start over a spread of a class.
  async function gapTo(e) {
    const input = e.currentTarget;
    const t = input.value.trim();
    const to = Object.keys(SPREAD).find((v) => SPREAD[v].toLowerCase() === t.toLowerCase());
    if (to) return s.write("justify-content", to, input, spread);
    if (spread && !t) return void (input.value = spread);
    if (!spread) return s.write("gap", t, input);
    const below = s.rules.groups.some((g) => !g.inherited && g.origin === "rule" && g.decls.some((d) => d.name === "justify-content" && SPREAD[d.value]));
    await s.writeAll([["justify-content", s.p["justify-content"].tag === "here" && !below ? "" : "flex-start"], ["gap", t]], input);
  }
  const perSide = $derived(p.sidePads[s.el] ?? s.pad.length > 2);
  const clip = $derived(/hidden|clip/.test(selected?.computed.overflow ?? ""));
  // W and H as Figma's (D6): Fill when it fills its parent (or 100%), Hug with no declaration, Fixed a length.
  const size = (name) => ((name === "width" && selected.fill) || s.p[name].value === "100%" ? "Fill" : s.p[name].tag === "none" ? "Hug" : /^-?[\d.]+(rem|px|em)$/.test(s.p[name].value) ? "Fixed" : "");
  // Their list also adds a minimum or a maximum, from the size it has now; a row each, with its remove.
  const LIMITS = ["min-width", "max-width", "min-height", "max-height"];
  const now = (n) => pxText(Math.round(parseFloat(selected.computed[n]) || 0)); // the size it shows, whole px
  const limits = (n) => [`min-${n}`, `max-${n}`].filter((l) => s.p[l].tag === "none").map((l) => ({ label: `Add ${l.replace("-", " ")}…`, text: "", group: "", icon: l.startsWith("min") ? "arrows-in-line-horizontal" : "size-max", turn: n === "height", run: () => s.write(l, now(n)) }));
</script>

{#snippet padField(i, icon)}
  <div class="prop-row__cell"><StyleField {s} name="padding" tokens="length" {icon} side={i} value={s.sideOf(i)} placeholder={`${selected.padding[+i]}`} onchange={(e) => s.writePad(i, e.currentTarget.value, e.currentTarget)} /></div>
{/snippet}

<div class="style__section" data-section="Layout">
  <h2 class="style__title">Layout</h2>
  <div class="prop-row prop-row--fields">
    <div class="prop-row__controls"><Choice {s} name="display" list={stacks} now={layout} pick={stack} /></div>
    {#if pad && !pad.grid}
      <button class="style__action style__action--panel prop-row__tool" class:is-on={direction === "wrap"} data-prop="flex-wrap" aria-pressed={direction === "wrap"} aria-label="Wrap" title="flex-wrap: wrap · {s.p['flex-wrap'].note}"
        disabled={!s.can} onclick={() => direct("wrap", direction === "wrap")}><Icon name="arrow-u-down-left" /></button>
    {/if}
  </div>
  <div class="prop-row prop-row--fields">
    <div class="prop-row__controls">
      {#each ["width", "height"] as n (n)}
        <div class="prop-row__cell"><StyleField {s} name={n} label={n === "width" ? "W" : "H"} tokens="size" menu extra={size(n)} more={limits(n)} /></div>
      {/each}
    </div>
  </div>
  {#each LIMITS.filter((n) => s.p[n].tag !== "none") as n (n)}
    <div class="prop-row" data-limit={n}>
      <span class="prop-row__label">{n[0].toUpperCase() + n.slice(1).replace("-", " ")}</span>
      <div class="prop-row__controls"><div class="prop-row__cell"><StyleField {s} name={n} tokens="length" /></div></div>
      <RemoveTool {s} {p} label={`Remove ${n.replace("-", " ")}`} names={[n]} />
    </div>
  {/each}
  {#if pad}
    <!-- the pad at the left; Gap and Stretch at the right (D3) -->
    <div class="prop-row prop-row--fields">
      <div class="prop-row__controls">
        <div class="style__pad" class:style__pad--column={!pad.across} data-prop="align" data-origin={pad.origin} role="group" aria-label="Align" title="{pad.main} · {pad.cross}">
          {#each NAMES as label, i (label)}
            {@const [col, line] = [i % 3, Math.floor(i / 3)]}
            {@const [m, x] = pad.across ? [col, line] : [line, col]}
            <button class="style__cell" style:grid-area="{line + 1} / {col + 1}" aria-label={label} aria-pressed={(pad.col === -1 || pad.col === col) && (pad.line === -1 || pad.line === line)} data-value="{col},{line}"
              title="{pad.grid || pad.m !== -1 ? `${pad.main}: ${pad.words[m]} · ` : ""}{pad.cross}: {pad.words[x]}" disabled={!s.can} onclick={() => align(col, line)}></button>
          {/each}
          <span class="style__bars" class:is-stretch={pad.x === -1} aria-hidden="true" style:grid-area={pad.area}
            style:justify-content={pad.m === -1 && !pad.grid ? selected.computed["justify-content"] : "center"} style:align-items={["flex-start", "center", "flex-end"][pad.x] ?? "stretch"}><i></i><i></i><i></i></span>
        </div>
        <div class="prop-row__cell">
          {#if pad.grid}<StyleField {s} name="gap" icon="gap-vertical" tokens="length" extra={hint(selected.computed.gap, s.p.gap.value)} />
          {:else}<StyleField {s} name="gap" icon="gap-vertical" tokens="gap" menu value={spread} origin={spread && s.p["justify-content"].tag} extra={spread ? "" : hint(selected.computed.gap, s.p.gap.value)} onchange={gapTo} />{/if}
          <div class="style__segments">
            <button class="style__segment" class:is-computed={s.p["align-items"].tag === "none"} aria-pressed={pad.x === -1} title="align-items: stretch" data-prop="align-items" data-value="stretch"
              disabled={!s.can} onclick={() => s.write("align-items", pad.x === -1 ? pad.words[0] : "stretch")}><Icon name={pad.across ? "arrows-out-line-vertical" : "arrows-out-line-horizontal"} />Stretch</button>
          </div>
        </div>
      </div>
    </div>
  {/if}
  {#each selected?.pushes ?? [] as k (k.name + k.sides)}
    <!-- a kid with an auto margin (P1a 8): what pushes it, not the gap -->
    <div class="prop-row" data-pushes={k.name} title={k.sides.map((d) => `margin-${d}: auto`).join("; ")}>
      <span class="prop-row__label">Auto margin</span>
      <p class="style__note layout__pushes"><span class="layout__pushed">{k.name}</span> · {k.sides.join(", ")}</p>
    </div>
  {/each}
  <div class="prop-row prop-row--fields" data-padding={perSide ? "sides" : s.split ? "pair" : "one"}>
    <div class="prop-row__controls">
      {#if perSide}
        {#each [["0", "padding-top"], ["1", "padding-right"]] as [i, icon] (i)}{@render padField(i, icon)}{/each}
      {:else if s.split}
        <div class="prop-row__cell"><StyleField {s} name="padding" tokens="length" icon="padding-y" side="v" value={s.sideOf("v")} placeholder={`${selected.padding[0]}`} onchange={(e) => s.writePad("v", e.currentTarget.value, e.currentTarget)} /></div>
        <div class="prop-row__cell"><StyleField {s} name="padding" tokens="length" icon="padding-x" side="h" value={s.sideOf("h")} placeholder={`${selected.padding[3]}`} onchange={(e) => s.writePad("h", e.currentTarget.value, e.currentTarget)} /></div>
      {:else}
        <div class="prop-row__cell"><StyleField {s} name="padding" icon="padding-x" tokens="length" /></div>
      {/if}
    </div>
    <button class="style__action style__action--panel prop-row__tool" class:is-on={perSide} data-sides="padding" aria-pressed={perSide} aria-label="Padding per side" title="Padding per side" onclick={() => (p.sidePads[s.el] = !perSide)}><Icon name="frame-corners" /></button>
  </div>
  {#if perSide}
    <div class="prop-row prop-row--fields"><div class="prop-row__controls">{#each [["2", "padding-bottom"], ["3", "padding-left"]] as [i, icon] (i)}{@render padField(i, icon)}{/each}</div></div>
  {/if}
  <div class="prop-row prop-row--fields">
    <div class="prop-row__controls">
      <button class="check" role="checkbox" aria-checked={clip} data-prop="overflow" title="overflow: hidden · {s.p.overflow.note}" disabled={!s.can}
        onclick={() => s.write("overflow", clip && s.p.overflow.tag === "here" ? "" : clip ? "visible" : "hidden")}><span class="check__box"><Icon name="check" /></span>Clip content</button>
    </div>
  </div>
</div>
