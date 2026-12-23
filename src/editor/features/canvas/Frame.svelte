<script>
  import { editState, library, placing, stateFor } from "../components/index.js";
  import { untrack } from "svelte";
  import { VIEWPORT, fitHeight, distances, condAt, parseRange, ranges } from "../../../core/format/index.js";
  import { live, treeOf, stops, held } from "./live.js";
  import { handles } from "./handles.svelte.js";
  import FrameBar from "./FrameBar.svelte";
  import FrameOverlay from "./FrameOverlay.svelte";

  // `selected`: child-index path from <html> of the selected element, or null; `using`: the
  // pages get the pointer (Use mode) and the selection is hidden.
  // `hovered`: path of the layer under the pointer in the layers panel, or null.
  // `source`: this width is its page's source (Primary); `span`: the widths it covers ("769–1024");
  // `active`: the frame selected last, its bar in black, with what it covers and "Breakpoint +"
  // (`onadd(button)`; muted without it). `spec`: the page's breakpoints {widths, source, sense};
  // the bar says ≤ or ≥ by the page's sense, the source its width alone (D3). `modes`: {collection: mode}, the
  // data-<collection> the Variables put on the page's <html>, on screen only (D20).
  // `grip(name, side)`: the style panel's handle for "gap" or a "padding" side (Style.grip), "width" or
  // "height" (Style.size) or the "move" of an absolute element (Style.move), or null.
  // `alt`: Alt held, the distances from the selection shown (D8, D14).
  // `others`: the paths of the other selected elements, `selected` being the one clicked last; with
  // any, each shows its outline alone (no handles, no label, no distances).
  // `picked`: the frame is one of the breakpoints picked with the selection's (C4): its bar black, its
  // selection outlined there (data-picked, not data-selection), no handles.
  // `edge`: the right border takes the pointer (C2: the canvas drags this width's value).
  // `fixed`: the width's Height Fixed (H3), the window's px, the frame cut there; null: Auto.
  // `world` {dx, dy, pad}: the frame is a design canvas's world (CL, D7): no bar, its <body> moved
  // by dx, dy on screen only (so frames at negative coordinates show), as tall as its frames + pad.
  let { src, width, x, y, key, fixed = null, world = null, height = $bindable(), onwheel, onkey, selected = null, others = [], hovered = null, using = false, zoom = 1,
    source = false, span = "", active = false, picked = false, onadd, spec = null, modes = {}, grip, alt = false, edge = false, sizing = false } = $props();
  const range = $derived(!source && spec?.widths.includes(width) ? condAt(width, spec) : null); // this width's @media
  // The frame itself selected (its <body>, as a click on its bar does) or nothing in it: its right
  // border is the breakpoint's (C2), the <body> has no side handles there.
  const whole = $derived(!selected || sel?.node.tag === "body");

  let frame = $state(); // the iframe on screen
  let docs = $state([0]); // iframe ids; a reload loads a new one first in order, so behind
  let next = 0;
  let savedScroll = null; // non-null while a reload is in flight
  let stale = false; // a file it uses changed while it was on its way: it may have read the disk before
  let scrolls = $state(false);
  let version = $state(0); // bumped after each applied change (read by smoke/MCP)
  let how = $state("");
  let reloaded; // resolves the reload in flight
  let busy = 0; // changes and MCP calls in flight on this frame
  let waving = $state(false); // stays on until the sweep in course ends

  let layout = $state(0); // bumped when the page scrolls or resizes, to measure the selection again
  const applied = (kind) => ((how = kind), version++);
  // The live page: found, measured and changed in place (live.js); the canvas calls these by the frame's key.
  const page = live({ get frame() { return frame; }, get src() { return src; }, get width() { return width; }, get key() { return key; }, get version() { return version; }, applied, moved: () => layout++ });
  export const { pick, at, classesAt, nodeAt, kid, rects, rectOf, crossing, previewOwn, shiftLive, moveLive, insertLive, removeLive, copyLive, wrapLive, unwrapLive, displayAt, probe, withClass, matching, resolve, local } = page;
  const { boxOf, infoOf } = page;
  // The gestures on the page (handles.svelte.js): the selection's handles and the drag of an element, live until the write.
  const h = handles({ page, get frame() { return frame; }, get zoom() { return zoom; }, get selected() { return selected; }, get grip() { return grip; }, get tree() { return tree; }, applied, moved: () => layout++ });
  export const { lift, beside } = h;
  const { drag, resize, hug } = h;
  // A variation's overrides (D15): the declarations in its width's range of every element's
  // <style>@scope, as the loaded page has them (the condition compared as a range: Chrome may
  // write it its own way); the source has none.
  const same = (text, cond) => {
    const r = parseRange(text.replace(/\s+/g, " ").replace(/\( /g, "(").replace(/ \)/g, ")").trim());
    return !!r && JSON.stringify(r) === JSON.stringify(parseRange(cond));
  };
  const overrides = $derived.by(() => {
    void version;
    const d = range && frame?.contentDocument;
    if (!d) return 0;
    return [...d.querySelectorAll("style")].flatMap((s) => [...(s.sheet?.cssRules ?? [])]).flatMap((r) => [...(r.cssRules ?? [])])
      .filter((r) => r.media && same(r.conditionText, range)).flatMap((m) => [...m.cssRules])
      .reduce((n, r) => n + (r.style?.cssText.split(";").filter((t) => t.trim()).length ?? 0), 0);
  });
  // While its border is dragged (C2): each @media range of the page's <style>s as the list with
  // `from` become `to` would write it, on screen only, so the frame shows its own values at the
  // new width (`to` the far end the drag can reach: one rewrite holds for the whole drag); no `to`
  // puts back what was loaded. `spec`: the page's list before the drag.
  let ranged = []; // [rule, its media as loaded]
  export function rerange(spec, from, to) {
    for (const [r, t] of ranged) r.media.mediaText = t;
    ranged = [];
    const d = frame?.contentDocument;
    if (to == null || !d) return;
    const swap = (w) => (w === from ? to : w), next = { ...spec, widths: spec.widths.map(swap), source: swap(spec.source) };
    const [was, now] = [ranges(spec.widths, spec), new Map(ranges(next.widths, next))];
    const walk = (rules) => [...rules].forEach((r) => {
      const hit = r.media && was.find(([, c]) => same(r.conditionText, c));
      if (hit && now.get(swap(hit[0])) !== hit[1]) ranged.push([r, r.media.mediaText]), (r.media.mediaText = now.get(swap(hit[0])));
      if (r.cssRules) walk(r.cssRules);
    });
    for (const st of d.querySelectorAll("style")) walk(st.sheet?.cssRules ?? []);
    version++;
  }
  $effect(() => void (!sizing && frame && (fixed, untrack(() => (measure(frame), layout++))))); // let go (Esc), or another Height: its height again
  const urlOf = (path) => new URL(`/project/${path}`, location.href).pathname;

  // Probes two heights in the same task (same-origin layout is synchronous); Fixed, its height alone.
  function measure(el) {
    if (world) {
      el.style.height = `${VIEWPORT}px`; // a class sized in vh would grow with the world it makes grow, with no end
      const bottom = Math.max(0, ...[...el.contentDocument.body.children].map((k) => k.getBoundingClientRect().bottom));
      return ((height = Math.max(fixed ?? 0, Math.ceil(bottom + world.pad))), (scrolls = false), (el.style.height = `${height}px`));
    }
    if (fixed) return ((height = fixed), (scrolls = false), (el.style.height = `${fixed}px`));
    const doc = el.contentDocument.documentElement;
    const probe = (h) => ((el.style.height = `${h}px`), doc.scrollHeight);
    ({ height, scrolls } = fitHeight(probe(VIEWPORT), probe(VIEWPORT + 100)));
    el.style.height = `${height}px`;
  }

  // No scrollbar on the canvas (M1): the frame's width is the page's, as the render's (on screen
  // only); a world's <body> moved by its offset (`sheets`: each document's, set again when it changes).
  const sheets = new WeakMap();
  const screenCss = (wd) => `:root { scrollbar-width: none }${wd ? ` :root, body { background: none } body { translate: ${wd.dx}px ${wd.dy}px }` : ""}`;
  const bare = (w) => {
    const sheet = new w.CSSStyleSheet();
    sheet.replaceSync(screenCss(untrack(() => world)));
    sheets.set(w.document, sheet);
    w.document.adoptedStyleSheets = [...w.document.adoptedStyleSheets, sheet];
  };
  $effect(() => {
    const css = screenCss(world), d = frame?.contentDocument;
    if (d && sheets.get(d)) untrack(() => (sheets.get(d).replaceSync(css), measure(frame), layout++));
  });

  async function onload(el) {
    const w = el.contentWindow;
    if (w.location.href === "about:blank") return; // a new iframe's empty document loads first: swapping in it showed a blank frame
    bare(w);
    w.performance.setResourceTimingBufferSize(10000);
    // Wheel and keys inside the page drive the canvas; a page that scrolls inside keeps
    // its plain wheel. Coordinates go back to the editor window.
    w.addEventListener("wheel", (e) => {
      if (scrolls && !e.ctrlKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const z = r.width / width;
      onwheel({ deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode, ctrlKey: e.ctrlKey,
        clientX: r.left + e.clientX * z, clientY: r.top + e.clientY * z });
    }, { passive: false });
    w.addEventListener("keydown", onkey);
    w.addEventListener("keyup", onkey);
    w.addEventListener("scroll", () => layout++);
    // The page's own ResizeObserver: the editor's, on a body of another document, reports a loop error at each measure.
    const resized = () => el === frame && !sizing && (measure(el), layout++); // the height stays while its border is held
    if (el === frame || !frame) {
      frame = el;
      watch(w, resized);
      return measure(el);
    }
    // The new version painted behind the old one; swap in one task, scroll already in place. One
    // read before a later change is dropped for another, unseen.
    await w.document.fonts.ready;
    if (stale) return ((stale = false), (docs = [++next, ...docs.slice(1)]));
    watch(w, resized);
    measure(el);
    w.scrollTo(0, savedScroll);
    frame = el;
    docs = docs.slice(0, 1);
    savedScroll = null;
    applied("reload");
    reloaded();
  }

  // A world's <body> holds only absolute frames (no height of its own): each frame is watched.
  const watch = (w, fn) => {
    const o = new w.ResizeObserver(fn);
    for (const k of world ? w.document.body.children : [w.document.body]) o.observe(k);
  };

  function reload() {
    savedScroll = frame.contentWindow.scrollY;
    docs.unshift(++next);
    return new Promise((r) => (reloaded = r));
  }

  // The wave crosses the frame while `done` is pending, at least once.
  export async function wave(done) {
    busy++;
    waving = true;
    try {
      await done;
    } finally {
      busy--;
    }
  }

  // Applies a stylesheet change in place: only the rules that changed are replaced, so
  // fonts and images of untouched rules do not load again, and the page's own transitions
  // are held so the change lands in one frame. Anything else reloads behind the page.
  async function swapCss(url) {
    const [d, w] = [frame.contentDocument, frame.contentWindow];
    const sheet = [...d.styleSheets].find((s) => s.href && new URL(s.href).pathname === url);
    if (!sheet) return reload();
    const text = await (await fetch(url, { cache: "no-store" })).text();
    const fresh = new w.CSSStyleSheet({ baseURL: sheet.href });
    fresh.replaceSync(text); // drops @import, so a sheet with one reloads
    const [a, b] = [sheet.cssRules, fresh.cssRules].map((l) => [...l].map((r) => r.cssText));
    if (/@import/i.test(text) || d !== frame.contentDocument) return reload();
    let [s, e] = [0, 0];
    while (s < a.length && s < b.length && a[s] === b[s]) s++;
    while (e < a.length - s && e < b.length - s && a.at(-1 - e) === b.at(-1 - e)) e++;
    try {
      await held(d, () => {
        for (let i = a.length - e - 1; i >= s; i--) sheet.deleteRule(i);
        for (let i = s; i < b.length - e; i++) sheet.insertRule(b[i], i);
      });
    } catch {
      return reload();
    }
    applied("css");
  }

  // The mode of each collection the canvas previews (D20), data-<collection> on each new document's
  // <html>; taken off, the page's own value comes back. The version moves: the selection's computed
  // values are read again.
  $effect(() => {
    const html = frame?.contentDocument?.documentElement;
    const set = Object.entries(modes).filter(([, m]) => m);
    if (!html || !set.length) return;
    const own = set.map(([c]) => [`data-${c}`, html.getAttribute(`data-${c}`)]);
    const done = () => untrack(() => applied("theme"));
    for (const [c, m] of set) html.setAttribute(`data-${c}`, m);
    done();
    return () => (own.forEach(([a, v]) => (v === null ? html.removeAttribute(a) : html.setAttribute(a, v))), done());
  });

  // A state seen on the canvas (D23): on the Components canvas the one being edited, on every
  // variation of the components that have it; on a page the instances held in one (the canvas
  // file's data-states). A class (".is-open") put on in the DOM, a pseudo-class through the
  // editor window's DevTools Protocol; again on each new document of the frame, only on screen.
  $effect(() => {
    const d = frame?.contentDocument; // reads `frame`: runs again after a reload
    const list = d ? stateFor(src, editState.name) : [];
    if (!list.length) return;
    const each = (on) => list.forEach(({ path, state }) => {
      const el = resolve(path);
      if (!el) return;
      if (state.startsWith(".")) el.classList.toggle(state.slice(1), on);
      else window.bridge.forceState({ src, path: [...path], state: on ? state : null }).catch((e) => console.warn(e.message)); // a copy: a $state proxy cannot cross the bridge
    });
    each(true);
    return () => frame?.contentDocument === d && each(false);
  });

  // In Select mode the pages get no pointer; a page that scrolls inside keeps its plain wheel.
  function hitWheel(e) {
    if (!scrolls || e.ctrlKey) return; // the canvas pans or zooms
    e.stopPropagation();
    const k = e.deltaMode === 1 ? 16 : 1;
    frame.contentWindow.scrollBy({ left: e.deltaX * k, top: e.deltaY * k, behavior: "instant" });
  }

  // The selected element measured (live.js `boxOf`); a path that no longer resolves (the HTML
  // changed) selects nothing. `selectionInfo()` for the style panel (`infoOf`), `selectionInfos()`
  // the same for each of the `others`.
  const sel = $derived.by(() => (layout, version, boxOf(selected))); // measure again on scroll, resize and applied changes
  const rest = $derived.by(() => (layout, version, others.map(boxOf).filter(Boolean)));
  export const selectionInfo = () => sel && infoOf(sel);
  export const selectionInfos = () => rest.map(infoOf);

  // The live tree under <body> for the layers panel (live.js `treeOf`), read again after each applied change.
  const tree = $derived.by(() => (version, treeOf(frame?.contentDocument?.body)));
  export const layers = () => tree;

  // The layer under the pointer, outlined on the page.
  const hov = $derived.by(() => (layout, version, resolve(hovered)?.getBoundingClientRect()));
  // The instance made a variation in place (D13), on this page.
  const placed = $derived.by(() => (layout, version, placing.at?.page === src ? resolve(placing.at.path)?.getBoundingClientRect() : null));

  // Alt held with the selection (D8, D14): the distances to the layer under the pointer in the
  // Layers or, on the page, to the one at the selection's depth (as a click picks it); over the
  // selection, off the page or with neither, to its parent. → {box: the target's rect, lines}.
  let point = $state(null); // the pointer over the page, in frame px
  const measured = $derived.by(() => {
    if (!alt || !sel || h.lifting || others.length) return null;
    const el = resolve(selected);
    let t = resolve(hovered);
    const hit = !t && point && stops(frame.contentDocument.elementFromPoint(...point));
    if (hit) t = resolve(hit.path.slice(0, hit.levels[hit.levels.findLastIndex((n) => n <= selected.length)] ?? hit.levels[0]));
    if (!t || t === el || t === t.ownerDocument.documentElement) t = el.parentElement;
    const box = t?.getBoundingClientRect();
    return box && { box, lines: distances(sel.rect, box) };
  });

  // A file changed on disk: act only if it is this page or something this page loaded. The
  // wave shows only when someone else (the AI) changed it, not on the panel's own write.
  export function changed(path, own = false) {
    if (!frame?.contentDocument) return;
    const url = urlOf(path);
    const used = path === src ||
      frame.contentWindow.performance.getEntriesByType("resource").some((r) => new URL(r.name).pathname === url);
    if (used && savedScroll !== null) return void (stale = true);
    // A main of the Components canvas reloads: its panel's preview is a <style> of its own (D16).
    const done = used && (path.endsWith(".css") && !library.groups.some((g) => g.file === src) ? swapCss(url) : reload());
    if (used && !own) wave(done);
  }
</script>

<div class="frame" data-key={key} style:left="{x}px" style:top="{y}px" style:width="{width}px">
  {#if !world}<FrameBar {src} {width} {spec} {source} {span} {active} {picked} {scrolls} {overrides} {onadd} />{/if}
  {#each docs as id (id)}
    <iframe
      class="frame__doc"
      class:is-world={world}
      src={urlOf(src)}
      sandbox="allow-same-origin"
      title="{src} at {width}"
      onload={(e) => onload(e.currentTarget)}
      style:height="{height ?? VIEWPORT}px"
      data-src={src}
      data-width={width}
      data-scrolls={scrolls}
      data-version={version}
      data-how={how}
      data-busy={waving ? "" : undefined}
    ></iframe>
  {/each}
  <!-- svelte-ignore a11y_no_static_element_interactions (the pointer's place, for Alt's distances) -->
  <div class="frame__hit" class:is-off={using} style:height="{height ?? VIEWPORT}px" onwheel={hitWheel} onpointermove={(e) => (point = local(e.clientX, e.clientY))} onpointerleave={() => (point = null)}>
    <FrameOverlay {sel} {rest} {others} {hov} {placed} {measured} lifting={h.lifting} guides={h.guides} {whole} {picked} top={world && selected?.length === 2} {zoom} {grip} {drag} {resize} {hug} />
  </div>
  {#if edge && !library.groups.some((g) => g.file === src)}<div class="frame__edge" class:is-over={whole} class:is-held={sizing} style:height="{height ?? VIEWPORT}px" title="Drag to change {width}"></div>{/if}
  {#if waving}
    <div class="frame__wave" style:height="{height ?? VIEWPORT}px" style:--w={width} style:--h={height ?? VIEWPORT} style:--x={x}>
      <i class="frame__band" onanimationiteration={() => busy || (waving = false)}></i>
    </div>
  {/if}
</div>
