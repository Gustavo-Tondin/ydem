<script>
  import { untrack } from "svelte";
  import FloatList from "./FloatList.svelte";
  import Icon from "./Icon.svelte";
  import { format, hsvOf, modeOf, read, rgbOf, typed } from "./color.js";

  // The colour picker (P1a 11; design/ydem-ui/painel-picker.html), beside the right panel, top on
  // `anchor`: the area (saturation, brightness), the hue and opacity bars, the dropper, the value in
  // Hex, RGB or HSL, and a list: the project's `tokens()` ([{label, hint, swatch}], one writes
  // the variable) or the colours of the `page()` ([css], one writes its value).
  // `value`: the CSS as declared; `color`: what it comes to. `onlive(css)` while dragging, null puts
  // it back (Esc); `onchange(css)` once, on release. `note`: what a change goes to, when not this
  // element (a token). `tab` "solid" | "gradient" with `ontab(tab)` shows the two tabs, `gradient` the
  // controls over the area in the second.
  let { anchor, value = "", color, note = "", tokens, page, onlive, onchange, onclose, tab = "", ontab, gradient } = $props();

  let c = $state.raw({ h: 0, s: 0, v: 0, a: 1 });
  let mode = $state(untrack(() => modeOf(value)));
  const rgb = $derived(`rgb(${rgbOf(c).join(" ")})`);
  const shown = $derived(mode === "hex" ? format(c, mode, true).toUpperCase() : format(c, mode, true).slice(4, -1));
  const key = (r) => r && `${r.slice(0, 3)},${r[3].toFixed(2)}`;
  // The colour from outside (the file, Ctrl+Z, a token). One this picker wrote comes back as the page
  // reloads: it is already here, exact, and a drag may be past it.
  let sent = [];
  let held = null; // a drag or a held arrow key: {from: the colour before, box?}
  $effect.pre(() => {
    const now = read(color);
    untrack(() => {
      const i = sent.indexOf(key(now));
      if (i >= 0) sent = sent.slice(i + 1);
      else if (now && !held) c = hsvOf(now, c);
    });
  });
  function write(css) {
    if (key(read(css)) !== key(read(color))) sent.push(key(read(css))); // a gradient's stop shows it already
    onchange(css);
  }
  function release() {
    if (!held) return;
    const [css, before] = [format(c, mode), format(held.from, mode)];
    held = null;
    css === before ? onlive?.(null) : write(css);
  }
  function cancel() {
    c = held.from;
    held = null;
    onlive?.(null);
  }
  // A colour that was fully transparent shows once another is picked.
  function change(part) {
    c = { ...c, ...(!c.a && !("a" in part) && { a: 1 }), ...part };
    onlive?.(format(c, mode));
  }
  const near = (n, max) => Math.min(max, Math.max(0, n));
  const PARTS = {
    area: (x, y) => ({ s: x * 100, v: 100 - y * 100 }),
    hue: (x) => ({ h: x * 360 }),
    alpha: (x) => ({ a: Math.round(x * 100) / 100 }),
  };
  function point(e, part) {
    const b = held?.box;
    if (b) change(PARTS[part](near((e.clientX - b.left) / b.width, 1), near((e.clientY - b.top) / b.height, 1)));
  }
  const slide = (part) => ({
    onpointerdown(e) {
      if (e.button) return;
      e.preventDefault();
      e.currentTarget.focus();
      e.currentTarget.setPointerCapture(e.pointerId);
      held = { from: c, box: e.currentTarget.getBoundingClientRect() };
      point(e, part);
    },
    onpointermove: (e) => point(e, part),
    onpointerup: release,
    onpointercancel: () => held && cancel(),
    // The arrows: 1 a press, 10 with Shift, written when the key goes up.
    onkeydown(e) {
      const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key] ?? [];
      if (x === undefined || held?.box) return;
      e.preventDefault();
      held ??= { from: c };
      const n = e.shiftKey ? 10 : 1, d = (x || y) * n;
      change(part === "area" ? { s: near(c.s + x * n, 100), v: near(c.v + y * n, 100) } : part === "hue" ? { h: near(c.h + d, 360) } : { a: near(Math.round(c.a * 100 + d) / 100, 1) });
    },
    onkeyup: (e) => e.key.startsWith("Arrow") && !held?.box && release(),
    onblur: () => !held?.box && release(),
  });

  // Keys stay in the picker (Delete would take the layer away), but the app's own with Ctrl.
  function keys(e) {
    if (!e.ctrlKey && !e.metaKey && e.key !== "Alt") e.stopPropagation();
    if (e.key === "Escape") held ? cancel() : close();
  }
  const opener = document.activeElement;
  const close = () => (onclose(), opener?.focus());
  const enter = (back) => (e) => {
    if (e.key === "Escape") e.currentTarget.value = back(); // and the picker closes (keys)
    if (e.key === "Enter") e.currentTarget.blur();
  };
  function setValue(input) {
    const now = read(typed(input.value.trim(), mode));
    if (now) (c = hsvOf([...now.slice(0, 3), now[3] < 1 ? now[3] : c.a || 1], c)), write(format(c, mode));
    input.value = shown;
  }
  function setAlpha(input) {
    const n = parseFloat(input.value);
    if (!isNaN(n)) (c = { ...c, a: Math.round(near(n, 100)) / 100 }), write(format(c, mode));
    input.value = Math.round(c.a * 100);
  }

  // The dropper reads a picture of the window taken when it starts (the platform's EyeDropper gives up
  // on Wayland): the colour on screen under the pointer, a click takes it, Esc leaves.
  let shot = $state.raw(null); // {width, height, data: BGRA}
  let drop = $state.raw(null); // {x, y, rgb} under the pointer
  let failed = $state("");
  async function dropper() {
    failed = "";
    try {
      shot = await window.bridge.capture();
    } catch {
      failed = "The window could not be read";
    }
  }
  function look(e) {
    const at = 4 * (Math.floor((e.clientY / innerHeight) * shot.height) * shot.width + Math.floor((e.clientX / innerWidth) * shot.width));
    drop = { x: e.clientX, y: e.clientY, rgb: [shot.data[at + 2], shot.data[at + 1], shot.data[at]] };
  }
  function take(e) {
    look(e);
    c = hsvOf(drop.rgb, c);
    shot = drop = null;
    write(format(c, mode));
  }

  let of = $state(""); // "tokens" | "page": the list shown, Tokens unless the project has none
  let vars = $state.raw([]);
  let used = $state.raw([]);
  $effect(() => {
    void color;
    if (!held) tokens().then((l) => ((vars = l), (of ||= l.length ? "tokens" : "page")));
  });
  $effect(() => {
    void color;
    if (of !== "page" || held) return;
    const seen = new Set();
    used = [color, ...page()].map(read).filter((r) => r && !seen.has(key(r)) && seen.add(key(r))).map((r) => format(hsvOf(r), "hex"));
  });
</script>

<FloatList name="color-picker" {anchor} label="Color" {onclose}>
  <!-- svelte-ignore a11y_no_static_element_interactions (it only keeps the keys from the canvas) -->
  <div class="color-picker__box" style:--hue="hsl({c.h} 100% 50%)" style:--color={rgb} data-color={format(c, "hex")} onkeydown={keys}>
    <header class="color-picker__head">
      {#if tab}
        <div class="color-picker__tabs" role="tablist">
          {#each ["solid", "gradient"] as t (t)}
            <button class="color-picker__tab" role="tab" aria-selected={tab === t} data-tab={t} onclick={() => tab === t || ontab(t)}>{t === "solid" ? "Solid" : "Gradient"}</button>
          {/each}
        </div>
      {:else}<h2 class="color-picker__title">Color</h2>{/if}
      <button class="style__action" aria-label="Close" title="Close" data-close onclick={close}><Icon name="x" /></button>
    </header>
    {#if tab === "gradient"}{@render gradient()}{/if}
    <div class="color-picker__area" role="slider" tabindex="0" data-focus data-part="area" aria-label="Saturation and brightness" aria-valuenow={Math.round(c.s)} aria-valuetext="{Math.round(c.s)}% saturation, {Math.round(c.v)}% brightness" {...slide("area")}>
      <span class="color-picker__knob" style:left="{c.s}%" style:top="{100 - c.v}%"></span>
    </div>
    <div class="color-picker__bars">
      <button class="color-picker__drop" aria-label="Pick from the canvas" title="Pick from the canvas" data-dropper onclick={dropper}><Icon name="eyedropper" /></button>
      <div class="color-picker__sliders">
        <div class="color-picker__bar color-picker__bar--hue" role="slider" tabindex="0" data-part="hue" aria-label="Hue" aria-valuemin="0" aria-valuemax="360" aria-valuenow={Math.round(c.h)} {...slide("hue")}>
          <span class="color-picker__knob color-picker__knob--hue" style:left="{(c.h / 360) * 100}%"></span>
        </div>
        <div class="color-picker__bar color-picker__bar--alpha" role="slider" tabindex="0" data-part="alpha" aria-label="Opacity" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(c.a * 100)} {...slide("alpha")}>
          <span class="color-picker__knob" style:left="{c.a * 100}%"></span>
        </div>
      </div>
    </div>
    <div class="color-picker__fields">
      <label class="style__field style__field--pick color-picker__mode">
        <select class="style__select" aria-label="Format" data-part="mode" bind:value={mode}>
          {#each [["hex", "Hex"], ["rgb", "RGB"], ["hsl", "HSL"]] as [m, name] (m)}<option value={m}>{name}</option>{/each}
        </select><Icon name="caret-down" />
      </label>
      <label class="style__field color-picker__text"><input class="style__input color-picker__value" aria-label="Value" data-part="value" value={shown} spellcheck="false" onkeydown={enter(() => shown)} onchange={(e) => setValue(e.currentTarget)} /></label>
      <label class="style__field color-picker__opacity"><input class="style__input" aria-label="Opacity" data-part="opacity" value={Math.round(c.a * 100)} spellcheck="false" onkeydown={enter(() => Math.round(c.a * 100))} onchange={(e) => setAlpha(e.currentTarget)} /><span class="style__hint">%</span></label>
    </div>
    {#if note}<p class="color-picker__note" data-changes><Icon name="diamond" />Changes <b>{note}</b></p>{/if}
    {#if failed}<p class="style__note style__note--failed">{failed}</p>{/if}
    <div class="style__segments">
      {#each [["tokens", "Tokens"], ["page", "Page"]] as [l, name] (l)}
        <button class="style__segment" aria-pressed={of === l} data-list={l} onclick={() => (of = l)}>{name}</button>
      {/each}
    </div>
    {#if of === "tokens"}
      <div class="color-picker__list">
        {#each vars as t (t.label)}
          <button class="color-picker__token" class:is-active={value === `var(--${t.label})`} data-token={t.label} title={t.hint} onclick={() => onchange(`var(--${t.label})`)}>
            <i class="color-picker__swatch" style:--swatch={t.swatch}></i><span class="color-picker__name">{t.label}</span><span class="color-picker__hint">{t.hint}</span>
          </button>
        {:else}<p class="style__note">No color variables yet</p>{/each}
      </div>
    {:else if of === "page"}
      <div class="color-picker__list color-picker__list--grid">
        {#each used as u, i (u)}
          <button class="color-picker__swatch" class:is-active={!i} style:--swatch={u} aria-label={u} title={u} data-page-color={u} onclick={() => ((c = hsvOf(read(u), c)), write(format(c, mode)))}></button>
        {/each}
      </div>
    {/if}
  </div>
  {#if shot}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (it takes the pointer and the keys while it covers the window) -->
    <div class="color-picker__shot" role="application" aria-label="Pick a color" tabindex="0" popover="manual" data-shot {@attach (d) => (d.showPopover(), d.focus())}
      onpointermove={look} onclick={take} onkeydown={(e) => (e.stopPropagation(), e.key === "Escape" && (shot = drop = null))}>
      {#if drop}<span class="color-picker__loupe" style:left="{drop.x}px" style:top="{drop.y}px" style:--color="rgb({drop.rgb.join(' ')})"></span>{/if}
    </div>
  {/if}
</FloatList>
