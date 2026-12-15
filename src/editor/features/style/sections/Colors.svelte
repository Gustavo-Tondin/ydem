<script>
  import StyleField from "../StyleField.svelte";
  import { untrack } from "svelte";
  import { shiftPath, valueAt } from "../../../../core/format/index.js";
  import { refusal } from "../../../ui/refusal.js";
  import { clean, shown, variable } from "../../../ui/values.js";
  import { giver } from "../style.svelte.js";
  import { hex } from "../panel.svelte.js";

  // `tokens` = bridge.tokens(): a var() counts when it is a color token; `source`, `others` and `onpaths` the panel's props.
  let { s, p, tokens, source, others, onpaths } = $props();
  const selected = $derived(s.selected);
  // Selection colors, as in Figma: each color the selection and its visible children declare in
  // their own CSS, as it holds at this frame's width (a color from a class or from outside is not
  // listed). `uses`: where each declares it, at the width that gives it.
  const NOT = /^(transparent|currentcolor|inherit|initial|unset|revert|revert-layer|none)$/i;
  const isColor = (w) => (w.startsWith("var(") ? (tokens ?? []).some((t) => t.kind === "color" && `var(${t.name})` === w) : !NOT.test(w) && CSS.supports("color", w));
  // The colors of a value, each {value, at} (where it starts): a function that is not a color (a
  // gradient, calc()) is walked inside; var(--x) counts when --x is a color token.
  const COLOR_FN = /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)$/i;
  function colorsIn(text, from = 0, to = text.length, out = []) {
    for (let i = from; i < to; ) {
      const m = /^[\w#-]+/.exec(text.slice(i, to));
      if (!m) {
        i++;
        continue;
      }
      let end = i + m[0].length;
      if (text[end] === "(") {
        for (let depth = 0; end < to; end++) if (text[end] === "(") depth++; else if (text[end] === ")" && !--depth) break;
        const whole = text.slice(i, ++end);
        if (m[0] === "var" || COLOR_FN.test(m[0])) isColor(whole) && out.push({ value: whole, at: i });
        else colorsIn(text, i + m[0].length + 1, end - 1, out);
      } else if (isColor(m[0])) out.push({ value: m[0], at: i });
      i = end;
    }
    return out;
  }
  // `text` with each `from` of its colors as `to`, the rest of it as it is.
  const swap = (text, from, to) => colorsIn(text).filter((c) => c.value === from).reduceRight((t, c) => t.slice(0, c.at) + to + t.slice(c.at + from.length), text);
  const colorsKey = $derived(s.ready && `${s.el}|${selected.version}`);
  $effect(() => {
    if (!colorsKey) return;
    const [el, page, width, from] = [s.el, selected.page, s.width, source];
    const items = untrack(() => selected.within()).map((x) => ({ path: [...x.path], el: { tag: x.el.tag, classes: [...x.el.classes] } }));
    window.bridge.own({ page, paths: items.map((x) => x.path) }).then((owns) => {
      const out = new Map();
      owns.forEach((o, i) => {
        for (const d of o.decls ?? []) {
          const text = valueAt(d.value, width);
          const w = text && giver(d.value, width, from);
          if (w) for (const c of new Set(colorsIn(text).map((c) => c.value)))
            (out.get(c) ?? out.set(c, { value: c, uses: [] }).get(c)).uses.push({ path: items[i].path, el: items[i].el, prop: d.name, width: w, text });
        }
      });
      if (s.el === el) p.palette = { el, list: [...out.values()] };
    }, (e) => console.warn(e.message));
  });
  const colors = $derived(p.palette?.el === s.el ? p.palette.list : []);
  // A color picked (D4): swapped where the selection and its children declare it, each at the width
  // that gives it, one batch (one undo step).
  let recoloring = $state(false);
  async function recolor(c, input) {
    const value = s.css(input.value.trim());
    if (!value || value === c.value) return void (input.value = shown(c.value));
    const el = s.el;
    recoloring = true;
    try {
      const edits = c.uses.map((u) => ({ op: "style", path: u.path, el: u.el, prop: u.prop, width: u.width, source: source,
        value: swap(u.text, c.value, value) }));
      const r = await window.bridge.editHtml({ page: selected.page, op: "batch", edits });
      if (r.error) throw new Error(r.error);
      p.recolored = null;
      // A use that gained or lost its <style> moves the paths under it, as the panel's writes.
      const shifts = (r.all ?? [r]).flatMap((a) => (a.shift ? [{ page: selected.page, at: a.path, by: a.shift }] : []));
      const all = [...(others ?? []), selected];
      const paths = all.map((o) => shifts.reduce((path, x) => (o.page === x.page ? shiftPath(path, x.at, x.by) : path), [...o.path]));
      if (shifts.length) onpaths(paths.some((path, i) => path.join() !== all[i].path.join()) ? paths : null, shifts);
    } catch (e) {
      p.recolored = { el, message: refusal(clean(e.message)) };
      input.value = shown(c.value);
    } finally {
      recoloring = false;
    }
  }
</script>

{#if colors.length}
  <div class="style__section" data-colors>
    <h2 class="style__title">Selection colors</h2>
    {#each colors as c (c.value)}
      {@const resolved = p.paint(c.value)}
      <div data-color={c.value}>
        <StyleField {s} name="color" tokens="color" pick value={c.value} swatch={resolved} placeholder="" extra={variable(c.value) ? hex(resolved) : ""} origin="here" can={!recoloring && s.can}
          title="{shown(c.value)}{variable(c.value) ? ` · ${hex(resolved)}` : ''} · {c.uses.length} {c.uses.length > 1 ? 'uses' : 'use'}" onchange={(e) => recolor(c, e.currentTarget)} />
      </div>
    {/each}
    {#if p.recolored?.el === s.el}<p class="style__note style__note--failed">{p.recolored.message}</p>{/if}
  </div>
{/if}
