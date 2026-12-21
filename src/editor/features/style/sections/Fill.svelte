<script>
  import ColorPicker from "../../../ui/ColorPicker.svelte";
  import Icon from "../../../ui/Icon.svelte";
  import StyleField from "../StyleField.svelte";
  import ListSection from "../ListSection.svelte";
  import RemoveTool from "../RemoveTool.svelte";
  import { gradient, layersOf, parseGradient, positions, SECTIONS } from "../../../../core/format/index.js";
  import { shown, tokenName } from "../../../ui/values.js";
  import { color, hex } from "../panel.svelte.js";

  // Fill (D2, D28, sessão 9): the background's layers, top first, the picked one's controls under
  // them (a linear gradient's bar, angle and stops, or one of the project's images), the color at the
  // bottom. `s`: the selection's Style; `p`: the panel's Panel.
  let { s, p } = $props();
  const selected = $derived(s.selected);
  const FILL = SECTIONS.Fill;
  const firstColor = async () => (await s.choices("color")).items[0]?.text ?? "transparent";
  // The background's image (D2): the declaration that holds it (`background-image`, or a `background`
  // with no image longhand), read as a linear gradient's controls (`g`); `g` null = shown as its text.
  const image = $derived.by(() => {
    if (!selected || selected.computed["background-image"] === "none") return null;
    const name = !s.p["background-image"].value && s.p.background.value ? "background" : "background-image";
    const text = s.p[name].value || selected.computed["background-image"];
    return { name, text, g: parseGradient(text) };
  });
  // The image's layers (sessão 9: Fill in layers, the color under them), top first; one picked
  // (`layerPick`) is the one the controls edit. A `background` shorthand is one layer, as written.
  const layers = $derived(!image ? [] : image.name === "background" ? [image.text] : layersOf(image.text));
  const li = $derived(p.layerPick?.el === s.el ? Math.min(p.layerPick.i, layers.length - 1) : 0);
  const layer = $derived(layers[li] ?? "");
  const shownLayers = $derived(selected ? layersOf(selected.computed["background-image"]) : []); // as the frame resolves them (urls whole)
  const withLayer = (text) => (layers.length ? layers.with(li, text) : [text]).join(", ");
  // The write of the picked layer as `text`: a shorthand's image goes to background-image, as before layers.
  const layerWrite = (text) => (image?.name === "background" ? ["background-image", text] : [image?.name ?? "background-image", withLayer(text)]);
  const layerName = (t) => (parseGradient(t) ? "Linear" : t.match(/^url\(\s*["']?([^"')]+)/)?.[1].split("/").at(-1) ?? t.split("(")[0]);
  // + on an open Fill: a layer on top, the color to transparent, picked; − on a row takes it away
  // (with no layer left, the image's declaration goes, or none hides one from elsewhere).
  async function addLayer() {
    const g = gradient({ angle: 180, stops: [{ color: await fromColor(), at: null }, { color: "transparent", at: null }] });
    p.layerPick = { el: s.el, i: 0 };
    await s.write(image?.name ?? "background-image", [g, ...layers].join(", "));
  }
  function dropLayer(i) {
    p.layerPick = { el: s.el, i: Math.max(0, i - 1) };
    const rest = layers.toSpliced(i, 1);
    if (rest.length) return s.write(image.name, rest.join(", "));
    const urls = !!image.text.match(/url\(/);
    return s.p[image.name].tag === "here" ? s.writeAll([[image.name, ""], ...(urls ? [["background-size", ""], ["background-position", ""]] : [])]) : s.write("background-image", "none");
  }
  // What the controls show: a drag's or a write's gradient until the file brings the new text.
  let draft = $state(null); // {el, from, g}
  $effect(() => void (draft && image?.text !== draft.from && (draft = null))); // the file's from here on (Ctrl+Z may bring `from` back)
  const lin = $derived(draft?.el === s.el && draft.from === image?.text ? draft.g : parseGradient(layer));
  const spots = $derived(lin ? positions(lin.stops) : []);
  const picked = $derived(p.chosen?.el === s.el ? p.chosen.i : -1);
  const bar = $derived(lin && `linear-gradient(90deg, ${lin.stops.map((st, i) => `${p.paint(st.color)} ${spots[i]}%`).join(", ")})`);
  const live = (g) => ((draft = { el: s.el, from: image.text, g }), s.live(image.name, withLayer(gradient(g))));
  const unlive = () => ((draft = null), s.live(image.name, s.p[image.name].tag === "here" ? image.text : "")); // the file's again
  // One write, the declaration that holds the gradient, the other layers as they are.
  async function put(g) {
    draft = { el: s.el, from: image.text, g };
    await s.write(image.name, withLayer(gradient(g)));
    if (s.failed) draft = null;
  }
  // A new gradient's first color: the Fill's, else the first color token.
  async function fromColor() {
    const bg = color(selected.computed["background-color"]);
    return s.p["background-color"].value || (bg === "transparent" ? s.css(await firstColor()) : hex(bg));
  }
  // Linear: the picked layer made a gradient of the color to transparent (the first layer with none).
  async function linear() {
    if (lin) return;
    await s.write(...layerWrite(gradient({ angle: 180, stops: [{ color: await fromColor(), at: null }, { color: "transparent", at: null }] })));
  }
  // An image as Fill (D28): one of the project's, as `url()` from the page (a page of the
  // Components canvas has its <base> at the root), covering the box; Import puts new ones into img/.
  const pic = $derived(image && !lin && layer.match(/^url\(\s*["']?([^"')]+)/)?.[1]);
  // What the images' list puts (Panel.openImages): the picked layer's url(), covering the box.
  const fillImage = { anchor: "--fill-image", now: () => pic,
    put: (url) => s.writeAll([layerWrite(`url("${url}")`), ["background-size", s.p["background-size"].value || "cover"], ["background-position", s.p["background-position"].value || "center"]]) };
  const angled = (a) => ({ ...lin, angle: ((Math.round(a) % 360) + 360) % 360 });
  function angleTo(input) {
    const n = parseFloat(input.value);
    if (isNaN(n)) return void (input.value = `${lin.angle}°`);
    put(angled(n));
  }
  // The angle scrubbed from the dial or the label: 1° per 2 px, Shift 10°; written on release.
  const turnScrub = (handle) => {
    const down = (e) => {
      if (e.button !== 0 || !s.can) return;
      e.preventDefault();
      const [x0, g0] = [e.clientX, lin];
      let g = g0;
      const move = (e) => live((g = angled(g0.angle + Math.trunc((e.clientX - x0) / 2) * (e.shiftKey ? 10 : 1))));
      const up = () => {
        removeEventListener("pointermove", move);
        removeEventListener("pointerup", up);
        if (g !== g0) put(g);
      };
      addEventListener("pointermove", move);
      addEventListener("pointerup", up);
    };
    handle.addEventListener("pointerdown", down);
    return () => handle.removeEventListener("pointerdown", down);
  };
  // A stop: dragged on the bar between its neighbours (written on release, Esc puts it back), a click
  // on the bar adds one with the color before it, Delete or its − takes the picked one away, down to two.
  const stopAt = (stops, i, v) => stops.with(i, { ...stops[i], at: v });
  const percent = (e, box) => Math.round(Math.min(100, Math.max(0, ((e.clientX - box.left) / box.width) * 100)));
  function grab(e, i) {
    if (e.button !== 0 || !s.can) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.focus();
    p.chosen = { el: s.el, i };
    const [box, g0, x0] = [e.currentTarget.parentElement.getBoundingClientRect(), lin, e.clientX];
    const [lo, hi] = [spots[i - 1] ?? 0, spots[i + 1] ?? 100];
    let g = g0;
    const move = (e) => Math.abs(e.clientX - x0) > 2 && live((g = { ...g0, stops: stopAt(g0.stops, i, Math.min(hi, Math.max(lo, percent(e, box)))) }));
    const stop = (e) => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", stop);
      removeEventListener("keydown", esc, true);
      if (e.type === "keydown") return void unlive();
      if (g !== g0) put(g);
    };
    const esc = (e) => e.key === "Escape" && (e.preventDefault(), e.stopPropagation(), stop(e));
    addEventListener("pointermove", move);
    addEventListener("pointerup", stop);
    addEventListener("keydown", esc, true);
  }
  function addStop(e) {
    if (e.button !== 0 || !s.can) return;
    const x = percent(e, e.currentTarget.getBoundingClientRect());
    const i = spots.findIndex((v) => v > x);
    const k = i === -1 ? lin.stops.length : i;
    p.chosen = { el: s.el, i: k };
    put({ ...lin, stops: lin.stops.toSpliced(k, 0, { color: lin.stops[Math.max(0, k - 1)].color, at: x }) });
  }
  function dropStop(i) {
    if (lin.stops.length <= 2) return;
    p.chosen = { el: s.el, i: Math.max(0, i - 1) };
    put({ ...lin, stops: lin.stops.toSpliced(i, 1) });
  }
  function stopKey(e, i) {
    if (e.key !== "Delete" && e.key !== "Backspace") return;
    e.preventDefault();
    e.stopPropagation(); // not the canvas's Delete, which takes the element away
    dropStop(i);
  }
  function placeTo(i, input) {
    const t = input.value.trim();
    const n = parseFloat(t);
    if (t && isNaN(n)) return void (input.value = lin.stops[i].at === null ? "" : `${lin.stops[i].at}%`);
    put({ ...lin, stops: stopAt(lin.stops, i, t ? Math.min(100, Math.max(0, n)) : null) });
  }
  // The colour picker (P1a 11), in two tabs: Solid is the color, Gradient the picked stop of the
  // picked layer, made linear when it is not (as the Linear button does).
  const bg = $derived(s.p["background-color"]);
  const solid = { live: (css) => s.live("background-color", css ?? (bg.tag === "here" ? bg.value : "")), change: (css) => s.write("background-color", css) };
  const stop = $derived(lin ? Math.min(Math.max(picked, 0), lin.stops.length - 1) : 0);
  const recolored = (css) => ({ ...lin, stops: lin.stops.with(stop, { ...lin.stops[stop], color: css }) });
  const stopped = { live: (css) => (css ? live(recolored(css)) : unlive()), change: (css) => put(recolored(css)) };
  const bound = $derived(s.token("background-color"));
  async function openPicker(tab, i = stop) {
    if (tab === "gradient") {
      await linear();
      for (let n = 0; !lin && !s.failed && n < 100; n++) await new Promise((r) => setTimeout(r, 30)); // the panel reads the new one
      if (!lin) return;
      p.chosen = { el: s.el, i };
    }
    s.picker = tab;
  }
  function recolorStop(i, input) {
    const v = s.css(input.value.trim());
    if (!v) return void (input.value = shown(lin.stops[i].color));
    put({ ...lin, stops: lin.stops.with(i, { ...lin.stops[i], color: v }) });
  }
</script>

<!-- the gradient's bar, its angle and a stop's place: in the panel and in the picker -->
{#snippet stops()}
  <!-- svelte-ignore a11y_no_static_element_interactions (a click adds a stop; the stops are the buttons) -->
  <div class="style__grad" data-grad style:--grad={bar} title="click to add a stop" onpointerdown={addStop}>
    {#each lin.stops as st, i (i)}
      <button class="style__stop" class:is-active={i === picked} style:left="{spots[i]}%" style:--stop={p.paint(st.color)} aria-label="Stop {i + 1}, {shown(st.color)} {spots[i]}%" data-stop={i} disabled={!s.can}
        onpointerdown={(e) => grab(e, i)} onfocus={() => (p.chosen = { el: s.el, i })} onkeydown={(e) => stopKey(e, i)}></button>
    {/each}
  </div>
{/snippet}
{#snippet angle()}
  <label class="style__field" data-origin={s.p[image.name].tag} title="0° up, 90° right, as CSS measures">
    <span class="style__dial style__scrub" style:--angle="{lin.angle}deg" {@attach turnScrub}></span>
    <input class="style__input" data-prop="angle" value="{lin.angle}°" disabled={!s.can} spellcheck="false" onchange={(e) => angleTo(e.currentTarget)}
      onkeydown={(e) => (e.key === "Enter" ? e.currentTarget.blur() : e.key === "Escape" && ((e.currentTarget.value = `${lin.angle}°`), e.currentTarget.blur()))} />
  </label>
{/snippet}
{#snippet place(i)}
  <label class="style__field style__field--pos" data-origin={s.p[image.name].tag}>
    <input class="style__input" data-prop="stop-at" value={lin.stops[i].at === null ? "" : `${lin.stops[i].at}%`} placeholder="{spots[i]}%" disabled={!s.can} spellcheck="false" onfocus={() => (p.chosen = { el: s.el, i })}
      onchange={(e) => placeTo(i, e.currentTarget)} onkeydown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
  </label>
{/snippet}
{#snippet gradientControls()}
  {#if lin}
    {@render stops()}
    <div class="style__row style__row--panel">{@render angle()}{@render place(stop)}</div>
  {/if}
{/snippet}
<!-- the color under the Fill's image or gradient, with the row's − that takes the whole Fill away -->
{#snippet fillColor()}
  <div class="prop-row prop-row--fields">
    <div class="prop-row__controls"><div class="prop-row__cell"><StyleField {s} name="background-color" tokens="color" onswatch={() => (s.picker === "solid" ? (s.picker = "") : openPicker("solid"))} swatch={color(selected.computed["background-color"])} placeholder={color(selected.computed["background-color"])} /></div></div>
    <RemoveTool {s} {p} label="Remove fill" names={FILL} />
  </div>
{/snippet}
{#snippet fill()}
  <!-- the layers, top first (sessão 9), the picked one's controls under them, the color at the bottom -->
  {#each layers as t, i (i)}
    <div class="prop-row prop-row--fields fill-layer" class:is-active={i === li && layers.length > 1} data-layer={i}>
      <div class="prop-row__controls">
        <button class="style__field style__tag-pick" aria-pressed={i === li} title={t} onclick={() => (p.layerPick = { el: s.el, i })}>
          <span class="style__thumb" style:background-image={shownLayers[i] ?? p.paint(t)}></span><span class="style__mode-name">{decodeURIComponent(layerName(t))}</span>
        </button>
      </div>
      <button class="style__action style__action--panel prop-row__tool" aria-label="Remove layer" title="Remove layer" data-remove-layer={i} disabled={!s.can} onclick={() => dropLayer(i)}><Icon name="minus" /></button>
    </div>
  {/each}
  <!-- the picked layer: Linear (D2) · Image (D28); none lit for one the controls do not read, shown as its text -->
  <div class="style__segments" style:anchor-name="--fill-picker" data-fill={lin ? "linear" : pic ? "image" : image ? "text" : "solid"}>
    <button class="style__segment" aria-pressed={!!lin} title="background-image: linear-gradient(…)" disabled={!s.can} onclick={linear}>Linear</button>
    <button class="style__segment" aria-pressed={!!pic} style:anchor-name="--fill-image" title="background-image: url(…), one of the project's images" data-fill-image disabled={!s.can} onclick={() => p.openImages(fillImage)}>Image</button>
  </div>
  {#if p.imageFailed}<p class="style__note style__note--failed">{p.imageFailed}</p>{/if}
  {#if lin}
    {@const tag = s.p[image.name].tag}
    {@const can = s.can}
    {@render stops()}
    <div class="style__group">
      <span class="style__tag style__scrub" title="{image.name} · {s.p[image.name].note}" {@attach turnScrub}>Angle</span>
      <div class="style__row style__row--panel">
        {@render angle()}
        <div class="style__segments style__segments--fit">
          <button class="style__segment" aria-label="Rotate 90°" title="+90°" data-prop="rotate" disabled={!can} onclick={() => put(angled(lin.angle + 90))}><Icon name="arrow-clockwise" /></button>
        </div>
      </div>
    </div>
    <div class="style__group">
      <span class="style__tag">Stops</span>
      {#each lin.stops as st, i (i)}
        <div class="style__row style__row--panel style__stop-row" class:is-active={i === picked} data-stop={i}>
          {@render place(i)}
          <StyleField {s} name={image.name} tokens="color" value={st.color} swatch={p.paint(st.color)} placeholder="" origin={tag} {can} title="stop {i + 1}: {st.color}" onswatch={() => openPicker("gradient", i)} onchange={(e) => recolorStop(i, e.currentTarget)} />
          <button class="style__add style__remove" aria-label="Remove stop {i + 1}" title="remove the stop" disabled={!can || lin.stops.length <= 2} onclick={() => dropStop(i)}><Icon name="minus" /></button>
        </div>
      {/each}
    </div>
    {@render fillColor()}
  {:else if pic}
    <div class="style__group">
      <span class="style__tag">Image</span>
      <button class="style__field style__tag-pick" data-image-pick={pic} title={pic} disabled={!s.can} onclick={() => p.openImages(fillImage)}>
        <span class="style__thumb" style:background-image={selected.computed["background-image"]}></span><span class="style__mode-name">{decodeURIComponent(pic.split("/").at(-1))}</span><Icon name="caret-down" />
      </button>
    </div>
    <div class="style__segments" data-fit={s.p["background-size"].value || selected.computed["background-size"]}>
      {#each [["cover", "Fill", "covers the box, cut to fit"], ["contain", "Fit", "all of it inside the box"]] as [v, name, note] (v)}
        <button class="style__segment" aria-pressed={selected.computed["background-size"] === v} title="background-size: {v}: {note}" disabled={!s.can} onclick={() => s.write("background-size", v)}>{name}</button>
      {/each}
    </div>
    {@render fillColor()}
  {:else}
    {#if image}<p class="style__note style__note--mono" data-image title="background image or gradient: edit it in the code">{layer}</p>{/if}
    {@render fillColor()}
  {/if}
  {#if s.picker === "solid" || (s.picker === "gradient" && lin)}
    {@const grad = s.picker === "gradient"}
    {@const to = grad ? stopped : solid}
    <ColorPicker anchor="--fill-picker" value={grad ? lin.stops[stop].color : bg.value} color={grad ? p.paint(lin.stops[stop].color) : selected.computed["background-color"]} note={!grad && bound ? tokenName(bound) : ""}
      tokens={() => s.choices("color").then((r) => r.items)} page={selected.colors} onlive={to.live} onchange={to.change} onclose={() => (s.picker = "")} tab={s.picker} ontab={openPicker} gradient={gradientControls} />
  {/if}
{/snippet}

<ListSection {s} {p} title="Fill" names={FILL.slice(0, 3)} first={["background-color", firstColor]} plus={{ label: "Add layer", title: "a layer on top: the color to transparent", run: (e, open, add) => (open ? addLayer() : add(e)) }}>{@render fill()}</ListSection>
