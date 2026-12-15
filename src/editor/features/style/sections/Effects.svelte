<script>
  import Icon from "../../../ui/Icon.svelte";
  import StyleField from "../StyleField.svelte";
  import FloatList from "../../../ui/FloatList.svelte";
  import ListSection from "../ListSection.svelte";
  import { BLURS, blurOf, layersOf } from "../../../../core/format/index.js";
  import { shown } from "../../../ui/values.js";

  // Effects: the section and the list its + opens under it (`p.effectList`), a type each.
  let { s, p } = $props();
  const selected = $derived(s.selected);
  const firstShadow = async () => (await s.choices("shadow")).items[0]?.text ?? "0 0.25rem 1rem rgb(0 0 0 / 15%)";
  // Effects (D6, sessão 9): a row per effect, Drop and Inner shadow the items of box-shadow, Layer
  // and Background blur a filter or backdrop-filter that is one blur(); + opens the list under it.
  const EFFECTS = { drop: "Drop shadow", inner: "Inner shadow", filter: BLURS.filter, "backdrop-filter": BLURS["backdrop-filter"] };
  const shadows = $derived(selected ? layersOf(s.p["box-shadow"].value).filter((x) => x !== "none") : []);
  const blurs = $derived(selected ? Object.keys(BLURS).filter((n) => blurOf(s.p[n]?.value ?? "") !== null) : []);
  const inset = (x) => /(^|\s)inset(\s|$)/.test(x);
  const putShadows = (list, input) => s.write("box-shadow", list.join(", "), input);
  async function addEffect(k) {
    p.effectList = false;
    p.added = `${s.el}|Effects`;
    if (k === "drop") return putShadows([...shadows, s.css(await firstShadow())]);
    if (k === "inner") return putShadows([...shadows, "inset 0 0.125rem 0.25rem rgb(0 0 0 / 15%)"]);
    await s.write(k, k === "filter" ? "blur(0.25rem)" : "blur(0.5rem)");
  }
  function setShadow(i, input) {
    const v = s.css(input.value.trim());
    if (!v) return void (input.value = shown(shadows[i]));
    putShadows(shadows.with(i, v), input);
  }
  function setBlur(n, input) {
    const v = input.value.trim();
    if (!v) return void (input.value = blurOf(s.p[n].value));
    s.write(n, `blur(${s.css(v)})`, input);
  }
</script>

{#snippet effects()}
  {#each shadows as x, i (i)}
    <div class="prop-row prop-row--default" data-effect={inset(x) ? "inner" : "drop"}>
      <span class="prop-row__label">{inset(x) ? EFFECTS.inner : EFFECTS.drop}</span>
      <div class="prop-row__controls"><div class="prop-row__cell"><StyleField {s} name="box-shadow" tokens="shadow" value={x} placeholder="" title="box-shadow · {s.p['box-shadow'].note}" onchange={(e) => setShadow(i, e.currentTarget)} /></div></div>
      <button class="style__action style__action--panel prop-row__tool" aria-label="Remove effect" title="Remove effect" data-remove="Remove effect" disabled={!s.can || s.p["box-shadow"].tag !== "here"} onclick={() => ((p.added = ""), putShadows(shadows.toSpliced(i, 1)))}><Icon name="minus" /></button>
    </div>
  {/each}
  {#each blurs as n (n)}
    <div class="prop-row prop-row--default" data-effect={n}>
      <span class="prop-row__label">{BLURS[n]}</span>
      <div class="prop-row__controls"><div class="prop-row__cell"><StyleField {s} name={n} icon="drop-half" tokens="length" value={blurOf(s.p[n].value)} placeholder="" title="{n} · {s.p[n].note}" onchange={(e) => setBlur(n, e.currentTarget)} /></div></div>
      <button class="style__action style__action--panel prop-row__tool" aria-label="Remove effect" title="Remove effect" data-remove="Remove effect" disabled={!s.can || s.p[n].tag !== "here"} onclick={() => ((p.added = ""), s.write(n, ""))}><Icon name="minus" /></button>
    </div>
  {/each}
{/snippet}

<ListSection {s} {p} title="Effects" names={["box-shadow", ...blurs]} first={["box-shadow", firstShadow]} plus={{ label: "Add effect", title: "Add effect", run: () => (p.effectList = !p.effectList) }}>{@render effects()}</ListSection>
{#if p.effectList}
  <FloatList name="effect-list" anchor="--add-Effects" label="Effects" below onclose={() => (p.effectList = false)}>
    {#each Object.entries(EFFECTS) as [k, name] (k)}
      <button class="style__option style__option--pick" data-add-effect={k} disabled={(k === "filter" || k === "backdrop-filter") && !!s.p[k]?.value} title={k === "drop" || k === "inner" ? "box-shadow" : `${k}: blur()`} onclick={() => addEffect(k)}><span class="style__option-name">{name}</span></button>
    {/each}
  </FloatList>
{/if}
