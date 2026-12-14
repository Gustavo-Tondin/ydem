<script>
  import { editState, isComponent, library, placing, stateFor } from "../components/index.js";
  import { untrack } from "svelte";
  import { VIEWPORT, fitHeight, TEXT, VOID, distances, dropAt, snap, condAt, parseRange, ranges, layerType, typeIcon, ATTRS } from "../../../core/format/index.js";
  import Icon from "../../ui/Icon.svelte";
  import { kind, mark } from "../../ui/breakpoint.js";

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
  const [kindName, kindIcon] = $derived(kind(width));
  const range = $derived(!source && spec?.widths.includes(width) ? condAt(width, spec) : null); // this width's @media
  const covers = $derived(mark(width, spec)); // ≤ 768, ≥ 768, the source's width alone (D3)
  const alone = $derived(source && !(spec?.widths.length > 1)); // the source with no breakpoint: Primary
  // The frame itself selected (its <body>, as a click on its bar does) or nothing in it: its right
  // border is the breakpoint's (C2), the <body> has no side handles there.
  const whole = $derived(!selected || sel?.node.tag === "body");

  let frame = $state(); // the iframe on screen
  let docs = $state([0]); // iframe ids; a reload loads a new one first in order, so behind
  let next = 0;
  let savedScroll = null; // non-null while a reload is in flight
  let scrolls = $state(false);
  let version = $state(0); // bumped after each applied change (read by smoke/MCP)
  let how = $state("");
  let reloaded; // resolves the reload in flight
  let busy = 0; // changes and MCP calls in flight on this frame
  let waving = $state(false); // stays on until the sweep in course ends

  let layout = $state(0); // bumped when the page scrolls or resizes, to measure the selection again
  const applied = (kind) => ((how = kind), version++);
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
  const HTML = "http://www.w3.org/1999/xhtml";
  const urlOf = (path) => new URL(`/project/${path}`, location.href).pathname;

  // Probes two heights in the same task (same-origin layout is synchronous); Fixed, its height alone.
  function measure(el) {
    if (world) {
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
  // A world's frames as drawn, in frame px: [{left, top, width, height}] by the <body>'s order.
  export const rects = () => [...(frame?.contentDocument?.body.children ?? [])].map((k) => k.getBoundingClientRect());

  async function onload(el) {
    const w = el.contentWindow;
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
    // The new version painted behind the old one; swap in one task, scroll already in place.
    await w.document.fonts.ready;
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

  // Runs `fn` (sync or async) with the page's own transitions held, so its style change lands in one frame.
  async function held(d, fn) {
    const hold = d.createElement("style");
    hold.textContent = "*, *::before, *::after { transition: none !important; }"; // must beat the page's rules
    d.head.append(hold);
    try {
      await fn();
    } finally {
      getComputedStyle(d.documentElement).color; // apply while transitions are off
      hold.remove();
    }
  }

  // The element's own style shown without writing, on the page `page` (the panel's scrub and its
  // write): `own.css` (scopeText) is the text of the <style> that is its first child, emptied
  // with "" (kept: the kids' paths hold until the write's shift); one missing is made as its last
  // child, which moves no path of its kids (with several selected one inside another, the inner
  // one's path still holds); `own.attr` its style="" ("" takes it out). `own` null (a refused
  // write): the element as before its first preview since the page loaded.
  const before = new WeakMap(); // element → {s: its <style>, css, attr} before its first preview
  export function previewOwn(page, path, own) {
    const el = page === src && resolve(path);
    if (!el || (!own && !before.has(el))) return;
    const find = () => [el.firstElementChild, el.lastElementChild].find((c) => c?.localName === "style");
    if (!before.has(el)) before.set(el, { s: find(), css: find()?.textContent, attr: el.getAttribute("style") });
    held(el.ownerDocument, () => {
      if (!own) {
        const b = before.get(el);
        before.delete(el);
        if (find() !== b.s) find().remove();
        if (b.s) b.s.textContent = b.css;
        return b.attr === null ? el.removeAttribute("style") : el.setAttribute("style", b.attr);
      }
      if (own.css !== undefined) {
        const s = find();
        if (s || own.css) (s ?? el.appendChild(el.ownerDocument.createElement("style"))).textContent = own.css;
      }
      if (own.attr !== undefined) own.attr === "" ? el.removeAttribute("style") : el.setAttribute("style", own.attr);
    }).then(() => layout++);
  }

  // The <style> a write gave (`by` 1) or took (-1) from the element at `path`, at once in the live
  // page, so its kids keep the file's paths until the reload brings its text (a page already
  // reloaded has it as the file); one the preview made as the last child goes to the front.
  export function shiftLive(path, by) {
    const el = resolve(path);
    const has = el?.firstElementChild?.localName === "style";
    if (!el || has === by > 0) return;
    if (by > 0) el.prepend(el.lastElementChild?.localName === "style" ? el.lastElementChild : el.ownerDocument.createElement("style"));
    else el.firstElementChild.remove();
    applied("style");
  }

  // A drag on a handle of the selection, as in Figma: the value follows the pointer (page px =
  // screen px ÷ zoom; a band grows toward the content) in the frames, written once on release;
  // Esc puts back the value declared before.
  function drag(e, t, g) {
    if (e.button !== 0) return;
    e.preventDefault(); // no mousedown: the canvas does not select
    e.currentTarget.setPointerCapture(e.pointerId); // the resize cursor stays
    const [x0, y0, sign] = [e.clientX, e.clientY, t.side === 1 || t.side === 2 ? -1 : 1];
    follow([[g, (e) => (sign * (t.v ? e.clientX - x0 : e.clientY - y0)) / zoom]]);
  }

  // A size handle (D7): the side or corner `ax`, `ay` (-1 left/top, 1 right/bottom, 0 that axis
  // stays) with `gw`, `gh` (Style.size); the box measured on press (its content in a content-box)
  // grows by the pointer's way out, past the parent too; a corner writes both, one Ctrl+Z.
  function resize(e, ax, ay, gw, gh) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const el = resolve(selected);
    const [r, cs, x0, y0] = [el.getBoundingClientRect(), frame.contentWindow.getComputedStyle(el), e.clientX, e.clientY];
    const box = (a, b) => (cs.boxSizing !== "content-box" ? 0 : [`padding${a}`, `padding${b}`, `border${a}Width`, `border${b}Width`].reduce((n, k) => n + parseFloat(cs[k]), 0));
    const [w, h] = [r.width - box("Left", "Right"), r.height - box("Top", "Bottom")];
    const lines = targets(el);
    // The growth `d` on `axis` with the handle's side `a` (D12): the moving side or the middle stuck
    // within 4 screen px to a line of the siblings or the parent (Ctrl: none), exact; else as is.
    const pull = (axis, a, base, p0) => (e) => {
      const [lo, hi, c] = axis === "x" ? [r.left, r.right, "clientX"] : [r.top, r.bottom, "clientY"];
      const d = (a * (e[c] - p0)) / zoom;
      const [side, mid] = [a > 0 ? hi + d : lo - d, (lo + hi + a * d) / 2];
      const s = e.ctrlKey ? [] : [[snap(side, lines[axis], 4 / zoom), (v) => a * (v - (a > 0 ? hi : lo))], [snap(mid, lines[axis], 4 / zoom), (v) => 2 * a * (v - (lo + hi) / 2)]]
        .filter(([m]) => m.guide).map(([m, f]) => ({ ...m, d: f(m.value) })).sort((p, q) => Math.abs(p.d - d) - Math.abs(q.d - d));
      const g = s[0]?.guide;
      guides = { ...guides, [axis]: g && (axis === "x" ? { x1: g.at, x2: g.at, y1: Math.min(r.top, g.lo), y2: Math.max(r.bottom, g.hi) } : { y1: g.at, y2: g.at, x1: Math.min(r.left, g.lo), x2: Math.max(r.right, g.hi) }) };
      return g ? [base + s[0].d, true] : [base + d];
    };
    follow([ax && [gw, pull("x", ax, w, x0)], ay && [gh, pull("y", ay, h, y0)]].filter(Boolean));
  }

  // The magnet's lines for `el` (D8), measured on press: the sides and middles of its visible
  // siblings and of its parent's content box, {x: [{at, lo, hi}], y: […]} (`lo`, `hi` the box's
  // span on the other axis, where the guide reaches).
  function targets(el) {
    const p = el.parentElement;
    const lines = { x: [], y: [] };
    const add = (l, t, r, b) => {
      for (const at of [l, r, (l + r) / 2]) lines.x.push({ at, lo: t, hi: b });
      for (const at of [t, b, (t + b) / 2]) lines.y.push({ at, lo: l, hi: r });
    };
    if (!p) return lines;
    for (const k of p.children) if (k !== el && k.checkVisibility()) { const b = k.getBoundingClientRect(); add(b.left, b.top, b.right, b.bottom); }
    const [b, cs] = [p.getBoundingClientRect(), getComputedStyle(p)];
    const n = (k) => parseFloat(cs[`padding${k}`]) + parseFloat(cs[`border${k}Width`]);
    add(b.left + n("Left"), b.top + n("Top"), b.right - n("Right"), b.bottom - n("Bottom"));
    return lines;
  }
  let guides = $state({}); // the magnet's guide on each axis while a handle is held: {x, y} lines in frame px

  // Each [handle, page px of the pointer event (or [px, exact])] follows the pointer in the frames
  // until the release writes them one after the other (one Ctrl+Z step); Esc puts back the values declared before.
  function follow(axes) {
    const values = axes.map(() => null);
    const move = (e) => axes.forEach(([g, at], i) => {
      const [px, exact] = [at(e)].flat();
      const v = g.at(px, e.shiftKey, exact);
      if (v !== values[i]) g.live((values[i] = v));
    });
    const stop = () => ((guides = {}), [["pointermove", move], ["pointerup", up], ["keydown", esc, true]].forEach(([n, f, c]) => removeEventListener(n, f, c)));
    const up = async () => {
      stop();
      for (const [i, [g]] of axes.entries()) if (values[i] !== null) await g.done(values[i]);
    };
    const esc = (e) => e.key === "Escape" && (e.stopPropagation(), stop(), axes.forEach(([g], i) => values[i] !== null && g.live(g.back)));
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("keydown", esc, true); // before the canvas's Esc, which selects the parent
  }
  // A double click on a size handle: Hug, the width (sides) or height (top, bottom) taken out.
  const hug = async (gs) => {
    for (const g of gs) if (g) await g.done("");
  };
  // The size handles: sides, then corners on top of them.
  const SIZES = [[0, -1], [1, 0], [0, 1], [-1, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]];

  // The element under a point of the editor window (no point: the page's <body>) as
  // {path, levels}: `path` = child indices from <html>, `levels` = the path lengths worth a
  // stop when going in. A wrapper with the same box as its parent looks the same on screen,
  // so it is no stop. null outside the page.
  export function pick(cx, cy) {
    const r = frame.getBoundingClientRect();
    const z = r.width / width;
    const d = frame.contentDocument;
    return stops(cx === undefined ? d.body : d.elementFromPoint((cx - r.left) / z, (cy - r.top) / z));
  }

  // The same {path, levels} for an element given by its path (a click on a layer); null if gone.
  export const at = (path) => stops(resolve(path));
  // The classes of the element at `path` (whether it is an instance, D6).
  export const classesAt = (path) => [...(resolve(path)?.classList ?? [])];
  // {tag, classes} of the element at `path` (what html-edit checks), or null.
  export const nodeAt = (path) => ((e) => e && { tag: e.localName, classes: classes(e) })(resolve(path));
  // A world's frame at <body> index `j`, live (the canvas moves it on screen while it is dragged).
  export const kid = (j) => frame?.contentDocument?.body.children[j] ?? null;

  const resolve = (path) => path && frame?.contentDocument && path.reduce((e, i) => e?.children[i], frame.contentDocument.documentElement);

  // The move html-edit just wrote, done at once in the live page (before child `index` of `to`,
  // as the tree was): the reload the write brings comes later and swaps in the same tree.
  export function moveLive(from, to, index) {
    const [el, parent] = [resolve(from), resolve(to)];
    if (!el || !parent) return;
    parent.insertBefore(el, parent.children[index] ?? null);
    applied("move");
  }

  // The element at `path` dragged on the canvas from the point `cx, cy` (D6, D11): only this frame
  // shows it, and `to(cx, cy)` puts it, live, where a drop there sends it: into the box under the
  // pointer that takes children (a box not holding it yet only from its middle, near its edges
  // beside it; a sibling always beside it), at its place among the kids by `dropAt`; on a
  // `variation` only among its siblings of a flex or grid parent, by an `order` of its own on each.
  // An absolute or fixed element moves free instead (`carry`), by the Ctrl and Shift of the event `e`.
  // `to` → false where nothing goes (the drop is refused). `drop()` returns the move as the layers
  // send it ({from, to, index, path: where it is now} or {parent, kids, moved}), read on the page as
  // the file has it, and leaves the page as dropped (no frame painted between: the write's own
  // change comes later); null (put back) where nothing goes. `back()` puts it back (Esc, a refused write).
  // `others`: the paths of what goes with it (several selected); nothing goes into one of them,
  // and an absolute or fixed one does not lead them (its sides are its own).
  export function lift(path, variation, cx, cy, others = []) {
    const el = resolve(path);
    if (!el || path.length < 2) return null;
    const rest = others.map(resolve).filter((o) => o && o !== el);
    const [d, cs] = [frame.contentDocument, (e) => getComputedStyle(e)];
    if (free(el)) return others.length ? null : carry(el, cx, cy);
    const [home, next, start] = [el.parentElement, el.nextElementSibling, el.getBoundingClientRect()];
    const local = (cx, cy) => { const r = frame.getBoundingClientRect(), z = r.width / width; return [(cx - r.left) / z, (cy - r.top) / z]; };
    const [gx, gy] = local(cx, cy).map((v, i) => v - [start.left, start.top][i]);
    const axis = (c) => (/flex/.test(cs(c).display) ? (cs(c).flexDirection.startsWith("column") ? "y" : "x") : /grid/.test(cs(c).display) ? "x" : "y");
    const reverse = (c) => /flex/.test(cs(c).display) && cs(c).flexDirection.endsWith("reverse"); // the file's order runs against the screen's
    const kidsOf = (c) => [...c.children].filter((k) => k !== el && k.checkVisibility() && !free(k));
    const within = (r, x, y, f = 0) => x >= r.left + r.width * f && x <= r.right - r.width * f && y >= r.top + r.height * f && y <= r.bottom - r.height * f;
    const takes = (e) => !VOID.has(e.localName) && !TEXT.has(e.localName) && !holdsText(e);
    const flow = /flex|grid/.test(cs(home).display);
    const seq = variation && flow && [...home.children].filter((k) => k !== el && k.checkVisibility()).sort((a, b) => (+cs(a).order || 0) - (+cs(b).order || 0));
    const own = seq && [...seq, el].map((k) => [k, k.style.order]);
    let place = null; // {parent, before} or, on a variation, {index}
    const show = (into) => (lifting = { ...lifting, slot: el.getBoundingClientRect(), into: into && into.getBoundingClientRect() });
    const put = (index) => [...seq.slice(0, index), el, ...seq.slice(index)].forEach((k, i) => (k.style.order = i));
    let dropped = false; // the layers read the page again when a drop is put back
    const back = () => (own ? own.forEach(([k, v]) => (k.style.order = v)) : home.insertBefore(el, next), (lifting = null), dropped ? applied("move") : layout++);
    lifting = { ghost: [start.width, start.height], slot: start };
    return {
      to(cx, cy) {
        const [x, y] = local(cx, cy);
        lifting = { ...lifting, at: [x - gx, y - gy] };
        if (variation) {
          const index = seq && within(home.getBoundingClientRect(), x, y) ? dropAt(seq.map((k) => k.getBoundingClientRect()), { x, y }, axis(home), reverse(home)) : -1;
          if (seq && index !== (place?.index ?? -1)) index < 0 ? own.forEach(([k, v]) => (k.style.order = v)) : put(index);
          place = index < 0 ? null : { index };
          show();
          return !!place;
        }
        const t = within({ left: 0, top: 0, right: frame.clientWidth, bottom: frame.clientHeight, width: 0, height: 0 }, x, y) && d.elementsFromPoint(x, y).find((e) => !el.contains(e));
        let c = t;
        while (c && c !== d.body && !takes(c)) c = c.parentElement;
        if (c?.parentElement === home) c = home; // a sibling: only the order (into it, the rest would move under the pointer)
        else if (c && c !== d.body && !c.contains(home) && !within(c.getBoundingClientRect(), x, y, 0.25)) c = c.parentElement;
        if (!c || c === d.documentElement || rest.some((o) => o.contains(c))) return home.insertBefore(el, next), (place = null), show(), false;
        const kids = kidsOf(c);
        const before = kids[dropAt(kids.map((k) => k.getBoundingClientRect()), { x, y }, axis(c), reverse(c))] ?? kids.at(-1)?.nextElementSibling ?? null;
        place = { parent: c, before: before === el ? el.nextElementSibling : before };
        if (el.parentElement !== c || el.nextElementSibling !== place.before) c.insertBefore(el, place.before);
        return show(c !== home && c), true;
      },
      drop() {
        const p = place;
        back();
        if (!p) return null;
        const node = (e) => ({ path: pathOf(e), tag: e.localName, classes: classes(e) });
        dropped = true;
        if (!variation) {
          const op = { from: node(el), to: node(p.parent), index: p.before ? [...p.parent.children].indexOf(p.before) : p.parent.children.length };
          p.parent.insertBefore(el, p.before);
          applied("move");
          return { ...op, path: pathOf(el) };
        }
        const op = ordered(el, seq, p.index);
        put(p.index); // until the reload brings each one's order
        return op;
      },
      back,
    };
  }
  const free = (el) => /absolute|fixed/.test(getComputedStyle(el).position);
  // `el` before `seq[index]` of its siblings as they show (`seq`, itself left out), as the layers
  // order them: {parent, kids, moved}, nodes of the tree.
  function ordered(el, seq, index) {
    const home = el.parentElement;
    const parent = pathOf(home).slice(tree.path.length).reduce((n, i) => n?.kids.find((k) => k.path.at(-1) === i), tree);
    const nodeOf = (e) => parent.kids.find((n) => n.path.at(-1) === [...home.children].indexOf(e));
    const kids = parent.kids.filter((n) => n !== nodeOf(el));
    const at = seq[index] ? kids.indexOf(nodeOf(seq[index])) : kids.length;
    kids.splice(at, 0, nodeOf(el));
    return { parent, kids, moved: at };
  }

  // The drag of an absolute or fixed element (D8, D13): the box follows the pointer by the sides
  // the style panel writes ("move", Style.move; none yet or none to write: refused), its sides and
  // middles stuck within 4 screen px to the lines of `targets` (D12; Ctrl: none), live in the
  // frames; `drop()` writes them (nothing for the layers), `back()` shows the declared ones again.
  function carry(el, cx, cy) {
    const [r, lines] = [el.getBoundingClientRect(), targets(el)];
    let [g, values] = [null, null];
    return {
      to(x, y, e) {
        g ??= grip?.("move");
        if (!g) return false;
        const d = [(x - cx) / zoom, (y - cy) / zoom];
        const [gx, gy] = ["x", "y"].map((axis, i) => {
          const [lo, hi] = axis === "x" ? [r.left, r.right] : [r.top, r.bottom];
          const m = e.ctrlKey ? null : [lo, hi, (lo + hi) / 2].map((v) => ({ ...snap(v + d[i], lines[axis], 4 / zoom), from: v })).filter((m) => m.guide)
            .sort((p, q) => Math.abs(p.value - p.from - d[i]) - Math.abs(q.value - q.from - d[i]))[0];
          if (m) d[i] = m.value - m.from;
          return m?.guide;
        });
        guides = { x: gx && { x1: gx.at, x2: gx.at, y1: Math.min(r.top + d[1], gx.lo), y2: Math.max(r.bottom + d[1], gx.hi) },
          y: gy && { y1: gy.at, y2: gy.at, x1: Math.min(r.left + d[0], gy.lo), x2: Math.max(r.right + d[0], gy.hi) } };
        const v = g.at(d, e.shiftKey, [!!gx, !!gy]);
        if (`${v}` !== `${values}`) g.live((values = v));
        return true;
      },
      drop: () => ((guides = {}), values && g.done(values), null),
      back: () => ((guides = {}), values && g.live(g.back)),
    };
  }

  // What an arrow asks for the element at `path` (D8): "free" for an absolute or fixed one (it
  // moves by its sides); else its place changed with the previous (`dir` -1) or the next (1) of
  // its siblings in the flow as they show, the move as `lift`'s drop gives it; null at the ends
  // and, on a `variation`, under a parent that is not flex nor grid.
  export function beside(path, variation, dir) {
    const el = resolve(path);
    if (!el || path.length < 2) return null;
    if (free(el)) return "free";
    const [home, order] = [el.parentElement, (e) => +getComputedStyle(e).order || 0];
    const flow = /flex|grid/.test(getComputedStyle(home).display);
    const all = [...home.children].filter((k) => k === el || (k.checkVisibility() && !free(k)));
    if (flow) all.sort((a, b) => order(a) - order(b));
    const [i, node] = [all.indexOf(el), (e) => ({ path: pathOf(e), tag: e.localName, classes: classes(e) })];
    if (!all[i + dir] || (variation && !flow)) return null;
    if (variation) return ordered(el, all.toSpliced(i, 1), i + dir);
    return { from: node(el), to: node(home), index: [...home.children].indexOf(all[i + dir]) + (dir > 0 ? 1 : 0) };
  }
  let lifting = $state(null); // the drag on screen: {ghost: [w, h], at: [x, y], slot, into} (rects in frame px)
  const pathOf = (e) => { const p = []; for (; e.parentElement; e = e.parentElement) p.unshift([...e.parentElement.children].indexOf(e)); return p; };

  // The insert html-edit just wrote (`html` as the new child at `path`), done at once in the live
  // page; `hidden`: its <style> hides it at this width, and until the reload brings it, it does not show.
  export function insertLive(path, html, hidden = false) {
    const parent = resolve(path.slice(0, -1));
    if (!parent) return;
    const t = parent.ownerDocument.createElement("template");
    t.innerHTML = html.trim();
    if (hidden) t.content.firstElementChild.style.display = "none";
    parent.insertBefore(t.content.firstElementChild, parent.children[path.at(-1)] ?? null);
    applied("insert");
  }

  // The element html-edit just took out of the file, gone at once from the live page.
  export function removeLive(path) {
    resolve(path)?.remove();
    applied("remove");
  }

  // The display `html` would get beside the element at `path` (D14: the natural display of
  // something not in the page yet, put in and out again, unseen); "" if gone.
  export function probe(path, html) {
    const parent = resolve(path)?.parentElement;
    if (!parent) return "";
    const t = parent.ownerDocument.createElement("template");
    t.innerHTML = html.trim();
    const el = parent.appendChild(t.content.firstElementChild);
    const display = getComputedStyle(el).display;
    el.remove();
    return display;
  }
  // Every element of the page with the tag and the name of the one at `path`, itself too, in the
  // file's order (Select matching layers): the name is its data-name, else its classes but the
  // variations' (`card--destaque` matches `card`), else nothing (then only its siblings of that tag).
  // Every element with class `cls` in the page (Select all uses of a Style).
  export const withClass = (cls) => (frame?.contentDocument ? [...frame.contentDocument.getElementsByClassName(cls)].map(pathOf) : []);
  export function matching(path) {
    const el = resolve(path);
    if (!el) return [];
    const name = (e) => e.getAttribute("data-name") ?? [...e.classList].filter((c) => !c.includes("--")).sort().join(".");
    const same = name(el) ? (e) => name(e) === name(el) : (e) => !name(e) && e.parentElement === el.parentElement;
    return [...el.ownerDocument.getElementsByTagName(el.localName)].filter(same).map(pathOf);
  }
  const classes = (el) => [...el.classList];
  // The mode of each collection the element is in (D20), {collection: mode}: the data-<collection>
  // of its nearest container that has one (the canvas's preview on <html> included); `own`: only its
  // own. The selection's `modes(only)`: "own" its own, "parent" its parent's, else where it is.
  function modesOf(el, own) {
    const out = {};
    for (let e = el; e; e = own ? null : e.parentElement)
      for (const { name, value } of e.attributes) {
        const c = name.match(/^data-(.+)$/)?.[1];
        if (c && c !== "name" && !(c in out)) out[c] = value;
      }
    return out;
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

  function stops(el) {
    const chain = [];
    for (let e = el; e?.parentElement; e = e.parentElement) chain.unshift(e);
    const same = (a, b) => ["left", "top", "right", "bottom"].every((k) => Math.abs(a[k] - b[k]) < 0.5);
    const levels = chain.map((e, i) => i + 1).filter((n, i) => !i || !same(chain[i].getBoundingClientRect(), chain[i - 1].getBoundingClientRect()));
    return chain.length ? { path: chain.map((e) => [...e.parentElement.children].indexOf(e)), levels } : null;
  }

  // In Select mode the pages get no pointer; a page that scrolls inside keeps its plain wheel.
  function hitWheel(e) {
    if (!scrolls || e.ctrlKey) return; // the canvas pans or zooms
    e.stopPropagation();
    const k = e.deltaMode === 1 ? 16 : 1;
    frame.contentWindow.scrollBy({ left: e.deltaX * k, top: e.deltaY * k, behavior: "instant" });
  }

  // The selected element measured in the frame (iframe viewport px, as drawn) and in the page
  // (what the MCP reports); a path that no longer resolves (the HTML changed) selects nothing.
  const sel = $derived.by(() => (layout, version, boxOf(selected))); // measure again on scroll, resize and applied changes
  const rest = $derived.by(() => (layout, version, others.map(boxOf).filter(Boolean)));
  function boxOf(path) {
    const el = resolve(path);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cs = frame.contentWindow.getComputedStyle(el);
    const sides = (f) => ["Top", "Right", "Bottom", "Left"].map((s) => Math.round(parseFloat(cs[f(s)]) || 0));
    const [padding, margin, border] = [sides((s) => `padding${s}`), sides((s) => `margin${s}`), sides((s) => `border${s}Width`)];
    const { scrollX, scrollY } = frame.contentWindow;
    // Ticks as in Figma, in px of the element box: one per padding side (`side` 0 top…3 left),
    // parallel to it in the middle of the band; one per gap between in-flow children of a flex or
    // grid container. `bw` × `bh`: the band around it, the handle's area.
    const [w, h] = [r.width, r.height];
    const ticks = [];
    const tick = (kind, x, y, v, bw, bh, side) => ticks.push({ kind, x, y, v, bw, bh, side });
    const [iw, ih] = [w - border[1] - border[3], h - border[0] - border[2]];
    if (padding[0] > 0) tick("pad", w / 2, border[0] + padding[0] / 2, false, iw, padding[0], 0);
    if (padding[2] > 0) tick("pad", w / 2, h - border[2] - padding[2] / 2, false, iw, padding[2], 2);
    if (padding[3] > 0) tick("pad", border[3] + padding[3] / 2, h / 2, true, padding[3], ih, 3);
    if (padding[1] > 0) tick("pad", w - border[1] - padding[1] / 2, h / 2, true, padding[1], ih, 1);
    if (/flex|grid/.test(cs.display) && (parseFloat(cs.rowGap) || parseFloat(cs.columnGap))) {
      const kids = [...el.children].filter((k) => k.checkVisibility() && !["absolute", "fixed"].includes(frame.contentWindow.getComputedStyle(k).position))
        .map((k) => k.getBoundingClientRect());
      const between = (a0, a1, b0, b1) => (a1 <= b0 + 0.5 ? [a1, b0] : b1 <= a0 + 0.5 ? [b1, a0] : null); // the space between two spans
      const mid = (a0, a1, b0, b1) => (Math.max(a0, b0) + Math.min(a1, b1)) / 2; // middle of their overlap
      for (let i = 1; i < kids.length; i++) {
        const [a, b] = [kids[i - 1], kids[i]];
        const x = between(a.left, a.right, b.left, b.right);
        const y = between(a.top, a.bottom, b.top, b.bottom);
        const span = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0); // their overlap
        if (x && span(a.top, a.bottom, b.top, b.bottom) > 0) tick("gap", (x[0] + x[1]) / 2 - r.left, mid(a.top, a.bottom, b.top, b.bottom) - r.top, true, x[1] - x[0], span(a.top, a.bottom, b.top, b.bottom));
        else if (y && span(a.left, a.right, b.left, b.right) > 0) tick("gap", mid(a.left, a.right, b.left, b.right) - r.left, (y[0] + y[1]) / 2 - r.top, false, span(a.left, a.right, b.left, b.right), y[1] - y[0]);
      }
    }
    const label = el.tagName.toLowerCase() + classes(el).map((c) => `.${c}`).join("");
    const data = { page: src, width, label, ...(el.getAttribute("data-name") && { name: el.getAttribute("data-name") }), selector: `:root${path.map((i) => ` > :nth-child(${i + 1})`).join("")}`,
      box: [r.left + scrollX, r.top + scrollY, r.width, r.height].map(Math.round), padding, margin };
    // What the style panel shows when a property has no value of its own.
    const computed = Object.fromEntries(["font-family", "font-size", "font-weight", "line-height", "color", "display", "gap", "margin", "position", "flex-direction", "flex-wrap", "justify-content", "align-items", "justify-items", "width", "height", "max-width", "inset",
      "background-color", "background-image", "object-fit", "object-position", "border-top-width", "border-top-style", "border-top-color", "border-radius", "opacity", "box-shadow",
      "left", "top", "rotate", "z-index", "letter-spacing", "text-align", "overflow", "min-width", "min-height", "max-height",
      "border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius"].map((p) => [p, cs.getPropertyValue(p)]));
    // Fill, as in Figma: as wide as the parent's content box.
    const up = el.parentElement && frame.contentWindow.getComputedStyle(el.parentElement);
    const fill = !!up && Math.abs(r.width - (el.parentElement.clientWidth - parseFloat(up.paddingLeft) - parseFloat(up.paddingRight))) < 1;
    return { rect: r, ticks, data, info: JSON.stringify(data), computed, fill, node: { tag: el.tagName.toLowerCase(), classes: classes(el), html: el.namespaceURI === HTML, name: el.getAttribute("data-name") ?? "", type: typeOf(el, cs.display), attrs: Object.fromEntries(ATTRS.map((n) => [n, el.getAttribute(n)])) }, path,
      text: `${label} · ${Math.round(r.width)} × ${Math.round(r.height)}` };
  }

  // The selection for the style panel: data-selection's fields, the computed values, the live
  // {tag, classes} (html-edit checks the file against them), and the version of the page, which
  // changes after each applied change (the panel reads the rules again).
  // `value(prop)` is the element's computed value now (a variable with its var() resolved);
  // `fill` as wide as its parent's content; `within()` the paths of it and of its kids shown
  // (Selection colors). `selectionInfos()`: the same for each of the `others`.
  const infoOf = (s) => ({ ...s.data, computed: s.computed, fill: s.fill, node: s.node, version, key, path: s.path,
    value: (prop) => { const e = resolve(s.path); return e ? getComputedStyle(e).getPropertyValue(prop).trim() : ""; },
    modes: (only) => (only === "parent" ? modesOf(resolve(s.path)?.parentElement) : modesOf(resolve(s.path), only === "own")),
    within: () => within(s.path) });
  export const selectionInfo = () => sel && infoOf(sel);
  export const selectionInfos = () => rest.map(infoOf);

  // The element at `path` and its kids that draw (no <style>, <script>… as in the layers, none
  // hidden), as [{path, el: {tag, classes}}] (the main checks each against the file).
  function within(path) {
    const e = resolve(path);
    const of = (k, p) => ({ path: p, el: { tag: k.tagName.toLowerCase(), classes: classes(k) } });
    return e ? [of(e, path), ...[...e.children].flatMap((k, i) => (hidden.has(k.tagName) || !k.checkVisibility() ? [] : [of(k, [...path, i])]))] : [];
  }

  // The live tree under <body> for the layers panel, read again after each applied change:
  // {tag, classes, path, name (data-name, "" if none), type, icon, sample (a Text's start), kids, hidden, order, flow, text, styled}; elements that never draw (script, style…) are
  // left out; `hidden`: display none at this width (D4); `flow`: a flex or grid parent, whose kids
  // come as they show, by their computed `order` (D6); `text`: `holdsText`, nothing goes into it; `styled`: its first child is its <style>.
  const hidden = new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT", "LINK", "META"]);
  // An HTML box with text of its own that takes no element beside it (format.js's looseText): the
  // main refuses to put one in ("<div> holds text"). MIXED is format.js's list (parse5, not for the browser).
  const MIXED = new Set([...TEXT, ..."li td th dt dd figcaption blockquote caption summary".split(" ")]);
  const holdsText = (e) => e.namespaceURI === HTML && !MIXED.has(e.localName) && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
  // The text an element shows: its text nodes and its kids', not a <style>'s or a <script>'s.
  const textOf = (e) => [...e.childNodes].map((n) => (n.nodeType === 3 ? n.data : n.nodeType === 1 && n.localName !== "style" && n.localName !== "script" ? textOf(n) : "")).join("");
  // The layer's type (F1; core layers.js), null for <body> (its breakpoint's row stands for it).
  const typeOf = (el, display) => (el.localName === "body" ? null : layerType({ tag: el.localName, display, text: holdsText(el) }));
  const tree = $derived.by(() => {
    version;
    const body = frame?.contentDocument?.body;
    const node = (el, path) => {
      const { display, order, flexDirection } = getComputedStyle(el);
      const type = typeOf(el, display);
      const flow = /flex|grid/.test(display);
      const kids = [...el.children].flatMap((k, i) => (hidden.has(k.tagName) ? [] : [node(k, [...path, i])]));
      if (flow) kids.sort((a, b) => a.order - b.order || a.path.at(-1) - b.path.at(-1));
      return { tag: el.tagName.toLowerCase(), classes: classes(el), path, name: el.getAttribute("data-name") ?? "", type, icon: typeIcon(type, flexDirection.startsWith("row")),
        sample: type === "Text" ? textOf(el).trim().replace(/\s+/g, " ").slice(0, 60) : "", hidden: display === "none", order: +order || 0, flow, text: holdsText(el), styled: el.firstElementChild?.localName === "style", modes: modesOf(el, true), kids };
    };
    return body ? node(body, [[...body.parentElement.children].indexOf(body)]) : null;
  });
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
    if (!alt || !sel || lifting || others.length) return null;
    const el = resolve(selected);
    let t = resolve(hovered);
    const hit = !t && point && stops(frame.contentDocument.elementFromPoint(...point));
    if (hit) t = resolve(hit.path.slice(0, hit.levels[hit.levels.findLastIndex((n) => n <= selected.length)] ?? hit.levels[0]));
    if (!t || t === el || t === t.ownerDocument.documentElement) t = el.parentElement;
    const box = t?.getBoundingClientRect();
    return box && { box, lines: distances(sel.rect, box) };
  });
  const local = (e) => { const r = frame.getBoundingClientRect(), z = r.width / width; return [(e.clientX - r.left) / z, (e.clientY - r.top) / z]; };

  // A file changed on disk: act only if it is this page or something this page loaded. The
  // wave shows only when someone else (the AI) changed it, not on the panel's own write.
  export function changed(path, own = false) {
    if (savedScroll !== null || !frame?.contentDocument) return; // a reload in flight reads the disk anyway
    const url = urlOf(path);
    const used = path === src ||
      frame.contentWindow.performance.getEntriesByType("resource").some((r) => new URL(r.name).pathname === url);
    // A main of the Components canvas reloads: its panel's preview is a <style> of its own (D16).
    const done = used && (path.endsWith(".css") && !library.groups.some((g) => g.file === src) ? swapCss(url) : reload());
    if (used && !own) wave(done);
  }
</script>

<div class="frame" data-key={key} style:left="{x}px" style:top="{y}px" style:width="{width}px">
  <!-- bar (D3): kind icon and ≤ 768 always, the name when it fits, what it covers on the active
       one only (Primary for a source alone); a press on it selects the page's <body> -->
  {#if !world}
  <p class="frame__bar" class:is-active={active || picked} class:is-source={source} title="{src} · {kindName} {covers}{source ? " · primary" : ""} · {span}{scrolls ? " · scrolls inside" : ""}">
    <Icon name={kindIcon} /><span class="frame__kind">{kindName}</span><b>{covers}</b>
    {#if active}<span class="frame__span">{alone ? "Primary" : span}</span>{/if}
    {#if overrides}<span class="frame__overrides" title="values of this breakpoint's own, in its @media">{overrides} override{overrides > 1 ? "s" : ""}</span>{/if}
    {#if active}<button class="frame__add" class:is-inert={!onadd} inert={!onadd} aria-haspopup="menu" title="Add a breakpoint to {src}" onclick={(e) => onadd?.(e.currentTarget)}><span class="frame__add-name">Breakpoint</span><span class="frame__plus"><Icon name="plus" /></span></button>{/if}
  </p>
  {/if}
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
  <div class="frame__hit" class:is-off={using} style:height="{height ?? VIEWPORT}px" onwheel={hitWheel} onpointermove={(e) => (point = local(e))} onpointerleave={() => (point = null)}>
    {#if placed}
      <div class="placing"><div class="placing__box" style:left="{placed.left}px" style:top="{placed.top}px" style:width="{placed.width}px" style:height="{placed.height}px"></div></div>
    {/if}
    {#if hov}
      <div class="hov" style:left="{hov.left}px" style:top="{hov.top}px" style:width="{hov.width}px" style:height="{hov.height}px"></div>
    {/if}
    {#if lifting}
      {@const [w, h] = lifting.ghost}
      {#if lifting.into}<div class="hov" style:left="{lifting.into.left}px" style:top="{lifting.into.top}px" style:width="{lifting.into.width}px" style:height="{lifting.into.height}px"></div>{/if}
      <div class="slot" style:left="{lifting.slot.left}px" style:top="{lifting.slot.top}px" style:width="{lifting.slot.width}px" style:height="{lifting.slot.height}px"></div>
      {#if lifting.at}<div class="ghost" style:left="{lifting.at[0]}px" style:top="{lifting.at[1]}px" style:width="{w}px" style:height="{h}px"></div>{/if}
    {:else if sel && others.length}
      {#each [sel, ...rest] as s, i (s.data.selector)}
        {@const r = s.rect}
        <div class="sel" data-selection={i || picked ? undefined : s.info} data-also={i && !picked ? s.info : undefined} data-picked={picked ? s.info : undefined} style:left="{r.left}px" style:top="{r.top}px" style:width="{r.width}px" style:height="{r.height}px"></div>
      {/each}
    {:else if sel}
      {@const r = sel.rect}
      <div class="sel" class:is-component={isComponent(sel.node.classes)} data-selection={picked ? undefined : sel.info} data-picked={picked ? sel.info : undefined} style:left="{r.left}px" style:top="{r.top}px" style:width="{r.width}px" style:height="{r.height}px">
        {#each sel.ticks as t, i (i)}
          {@const g = grip?.(t.kind === "gap" ? "gap" : "padding", t.side)}
          <!-- svelte-ignore a11y_no_static_element_interactions (pointer only: the keys are the panel's Gap and Padding fields) -->
          {#if g}<i class="sel__grip sel__grip--{t.kind}" class:is-v={t.v} data-side={t.side} style:left="{t.x}px" style:top="{t.y}px" style:--bw="{t.bw}px" style:--bh="{t.bh}px" onpointerdown={(e) => drag(e, t, g)}></i>{/if}
          <i class="sel__tick sel__tick--{t.kind}" class:is-v={t.v} style:left="{t.x}px" style:top="{t.y}px"></i>
        {/each}
        {#if sel.computed.display !== "inline"}
          {@const [gw, gh] = [grip?.("width"), grip?.("height")]}
          {#each SIZES as [ax, ay] (`${ax} ${ay}`)}
            {#if (!ax || (gw && !whole)) && (!ay || gh)}
              <!-- svelte-ignore a11y_no_static_element_interactions (pointer only: the keys are the panel's Width and Height fields) -->
              <i class="sel__size" class:is-corner={ax && ay} data-size="{ax} {ay}" style:left="{(ax + 1) * 50}%" style:top="{(ay + 1) * 50}%"
                style:cursor={ax && ay ? (ax === ay ? "nwse-resize" : "nesw-resize") : ax ? "ew-resize" : "ns-resize"}
                onpointerdown={(e) => resize(e, ax, ay, gw, gh)} ondblclick={() => hug([ax && gw, ay && gh])}></i>
            {/if}
          {/each}
        {/if}
        <span class="sel__label" class:is-inside={r.top * zoom < 24}>{sel.text}</span>
      </div>
      {#each Object.values(guides).filter(Boolean) as g, i (i)}{@render line(g)}{/each}
      {#if measured}
        {@const b = measured.box}
        <div class="hov hov--measure" style:left="{b.left}px" style:top="{b.top}px" style:width="{b.width}px" style:height="{b.height}px"></div>
        {#each measured.lines as l, i (i)}
          {@render line(l)}
          {#if l.dash}{@render line(l.dash, true)}{/if}
          <span class="measure" style:left="{(l.x1 + l.x2) / 2}px" style:top="{(l.y1 + l.y2) / 2}px">{l.v}</span>
        {/each}
      {/if}
    {/if}
  </div>
  {#snippet line(l, dashed = false)}
    <i class="line" class:is-v={l.x1 === l.x2} class:is-dashed={dashed} style:left="{Math.min(l.x1, l.x2)}px" style:top="{Math.min(l.y1, l.y2)}px"
      style:width="{Math.abs(l.x2 - l.x1)}px" style:height="{Math.abs(l.y2 - l.y1)}px"></i>
  {/snippet}
  {#if edge && !library.groups.some((g) => g.file === src)}<div class="frame__edge" class:is-over={whole} class:is-held={sizing} style:height="{height ?? VIEWPORT}px" title="Drag to change {width}"></div>{/if}
  {#if waving}
    <div class="frame__wave" style:height="{height ?? VIEWPORT}px" style:--w={width} style:--h={height ?? VIEWPORT} style:--x={x}>
      <i class="frame__band" onanimationiteration={() => busy || (waving = false)}></i>
    </div>
  {/if}
</div>

<style>
  .frame {
    position: absolute;
  }

  /* bar over the frame, in --u (a rem of chrome, set by the canvas); .is-active in black, with
     what it covers and "Breakpoint +". It never widens the frame: the bar is the container, its
     em the bar's font (so the steps hold at any zoom). The mark never gives way to the rest: what it
     covers and the word Breakpoint go first, then the overrides, then the name, then the + (Add
     breakpoint stays on the right button); only then the mark ends in … */
  .frame__bar {
    position: absolute;
    bottom: 100%;
    left: 0;
    display: flex;
    align-items: center;
    gap: calc(0.375 * var(--u));
    width: 100%;
    height: calc(1.75 * var(--u));
    margin: 0 0 calc(0.375 * var(--u));
    padding: 0 calc(0.25 * var(--u)) 0 calc(0.5 * var(--u));
    border-radius: calc(0.5 * var(--u));
    color: var(--text-weak);
    font: 500 calc(0.75 * var(--u)) / 1 var(--font-ui);
    white-space: nowrap;
    overflow: hidden;
    container-type: inline-size;
    --icon-size: calc(0.875 * var(--u));
  }

  .frame__bar > :global(.icon) {
    flex: none;
  }

  .frame__bar.is-active {
    background: var(--inverse);
    color: var(--on-inverse);
  }

  .frame__bar b {
    flex: none;
    overflow: hidden;
    min-width: 0;
    font: 500 calc(0.6875 * var(--u)) / 1 var(--font-mono);
    text-overflow: ellipsis;
  }

  .frame__kind,
  .frame__span,
  .frame__add-name {
    overflow: hidden;
    min-width: 0;
    text-overflow: ellipsis;
  }

  .frame__kind {
    flex: 0 9 auto;
  }

  @container (width < 22em) {
    .frame__span,
    .frame__add-name {
      display: none;
    }
  }

  @container (width < 16em) {
    .frame__overrides {
      display: none;
    }
  }

  @container (width < 11em) {
    .frame__kind {
      display: none;
    }
  }

  @container (width < 7em) {
    .frame__bar b {
      flex: 0 1 auto;
    }

    .frame__add {
      display: none;
    }
  }

  /* a variation's overrides: a pill in the selection blue, as the panel's tags of its own values */
  .frame__overrides {
    flex: 0 99 auto;
    overflow: hidden;
    padding: calc(0.125 * var(--u)) calc(0.375 * var(--u));
    border-radius: var(--radius-pill);
    background: var(--selection);
    font-weight: 500;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .frame__span {
    flex: 0 999 auto;
    font: 400 calc(0.6875 * var(--u)) / 1 var(--font-mono);
    opacity: 0.6;
  }

  .frame__add {
    display: flex;
    flex: 0 99 auto;
    min-width: 0;
    margin-left: auto;
    align-items: center;
    gap: calc(0.375 * var(--u));
  }

  /* small filled square holding a +, as Framer's "Breakpoint +" */
  .frame__plus {
    display: grid;
    flex: none;
    place-items: center;
    width: calc(1.125 * var(--u));
    height: calc(1.125 * var(--u));
    border-radius: calc(0.3125 * var(--u));
    background: var(--on-inverse);
    color: var(--inverse);
    --icon-size: calc(0.625 * var(--u));
  }

  /* The outline keeps its screen size at any zoom. */
  .frame__doc {
    position: absolute;
    top: 0;
    left: 0;
    display: block;
    width: 100%;
    border: 0;
    outline: calc(1px / var(--z)) solid var(--line);
    background: white;
  }

  /* a design canvas's world: the canvas shows between its frames */
  .frame__doc.is-world {
    outline: 0;
    background: none;
  }

  /* Hit area over the page: in Select mode it takes the pointer, so the page gets no click
     or hover; Use mode (.is-off) lets them through and outlines the frame in accent-2. */
  .frame__hit {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    overflow: hidden;
  }

  /* The right border (C2): a strip just outside it, so the page's own handles keep theirs. */
  .frame__edge {
    position: absolute;
    top: 0;
    left: 100%;
    width: calc(0.5 * var(--u));
    cursor: ew-resize;
  }

  .frame__edge.is-over {
    left: calc(100% - 0.25 * var(--u));
  }

  /* Under the pointer or held: the border itself in the accent, as Figma's */
  .frame__edge::after {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: calc(2px / var(--z));
    background: var(--accent);
    opacity: 0;
    transform: translateX(-50%);
    content: "";
  }

  .frame__edge.is-over::after {
    left: 50%;
  }

  .frame__edge:hover::after,
  .frame__edge.is-held::after {
    opacity: 1;
  }

  .frame__hit.is-off {
    pointer-events: none;
    outline: calc(1.5px / var(--z)) solid var(--accent-2);
  }

  .frame__hit.is-off :is(.sel, .hov) {
    display: none;
  }

  /* Selection: a hairline in the accent, ticks for padding (accent) and gap (magenta) as in
     Figma, label with the element and its size; all at screen size, placed in page px.
     .hov: the same hairline, for the layer under the pointer. */
  .sel,
  .hov {
    position: absolute;
    outline: calc(1px / var(--z)) solid var(--accent);
    pointer-events: none;
  }

  /* the instance made a variation in place (D13): dashed magenta, the page around it dimmed */
  .placing {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  }

  .placing__box {
    position: absolute;
    outline: 1.5px dashed var(--component);
    box-shadow: 0 0 0 100vmax color-mix(in srgb, var(--canvas) 65%, transparent);
  }

  /* A component's element (an instance, a main, a part of one): magenta, as in Figma (D16) */
  .sel.is-component {
    outline-color: var(--component);
  }

  /* A drag on the canvas: .slot where the element goes (it is there, live), .ghost its box under
     the pointer; .hov outlines the box it goes into. */
  .slot,
  .ghost {
    position: absolute;
    outline: calc(1.5px / var(--z)) solid var(--accent);
    pointer-events: none;
  }

  .ghost {
    background: color-mix(in oklch, var(--accent) 12%, transparent);
    outline-style: dashed;
  }

  /* vars: --tick-color; horizontal by default, .is-v vertical */
  .sel__tick {
    --tick-color: var(--accent);
    position: absolute;
    width: calc(0.75rem / var(--z));
    height: calc(1px / var(--z));
    background: var(--tick-color);
    transform: translate(-50%, -50%);
  }

  .sel__tick.is-v {
    width: calc(1px / var(--z));
    height: calc(0.75rem / var(--z));
  }

  .sel__tick--gap {
    --tick-color: var(--gap);
  }

  /* handle over a padding band or a gap: its area, at least 0.5rem of screen thick; the pointer only
     here (the outline has none); its band tinted under the pointer, as in Figma; vars: --bw, --bh */
  .sel__grip {
    --tick-color: var(--accent);
    position: absolute;
    width: var(--bw);
    height: max(var(--bh), calc(0.5rem / var(--z)));
    transform: translate(-50%, -50%);
    pointer-events: auto;
    cursor: ns-resize;
  }

  .sel__grip.is-v {
    width: max(var(--bw), calc(0.5rem / var(--z)));
    height: var(--bh);
    cursor: ew-resize;
  }

  .sel__grip--gap {
    --tick-color: var(--gap);
  }

  .sel__grip:hover {
    background: rgb(from var(--tick-color) r g b / 20%);
  }

  /* size handles (D7, D9 as in Figma): a side is only its cursor over a strip on the line; a
     corner a white square with the accent outline; all at screen size, a strip at most half the
     box thick (a small box keeps its middle for the click that goes in) */
  .sel__size {
    position: absolute;
    width: 100%;
    height: min(calc(0.5rem / var(--z)), 50%);
    transform: translate(-50%, -50%);
    pointer-events: auto;
  }

  .sel__size[data-size^="-1 0"],
  .sel__size[data-size^="1 0"] {
    width: min(calc(0.5rem / var(--z)), 50%);
    height: 100%;
  }

  .sel__size.is-corner {
    width: calc(0.5rem / var(--z));
    height: calc(0.5rem / var(--z));
    outline: calc(1px / var(--z)) solid var(--accent);
    background: var(--on-accent);
  }

  /* The magnet's guides and Alt's distances (D9, as in Figma): a hairline in --guide, .is-dashed
     on to the target's side, the number in a pill on its middle; .hov--measure the target. */
  .line {
    position: absolute;
    border: 0 solid var(--guide);
    border-top-width: calc(1px / var(--z));
    pointer-events: none;
  }

  .line.is-v {
    border-top-width: 0;
    border-left-width: calc(1px / var(--z));
  }

  .line.is-dashed {
    border-style: dashed;
  }

  .hov--measure {
    outline-color: var(--guide);
  }

  .measure {
    position: absolute;
    padding: calc(0.125rem / var(--z)) calc(0.3125rem / var(--z));
    border-radius: var(--radius-pill);
    background: var(--guide);
    color: var(--on-accent);
    font: 600 calc(0.625rem / var(--z)) / 1.2 var(--font-ui);
    white-space: nowrap;
    transform: translate(-50%, -50%);
    pointer-events: none;
  }

  .sel__label {
    position: absolute;
    bottom: 100%;
    left: 0;
    margin-bottom: calc(0.25rem / var(--z));
    padding: calc(0.1875rem / var(--z)) calc(0.5rem / var(--z));
    border-radius: var(--radius-pill);
    background: var(--accent);
    color: var(--on-accent);
    font: 600 calc(0.625rem / var(--z)) / 1.2 var(--font-ui);
    white-space: nowrap;
  }

  /* No room above the element (top of the frame): the label goes inside. */
  .sel__label.is-inside {
    top: calc(0.25rem / var(--z));
    bottom: auto;
    left: calc(0.25rem / var(--z));
    margin: 0;
  }

  /* Wave: a diagonal band of the accent sweeping the frame while it changes or the AI looks
     at it. Frames further right start later, so it reads as one wave over the canvas. */
  .frame__wave {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    overflow: hidden;
    pointer-events: none;
  }

  /* --b band width, --hx half the horizontal reach of the band once tilted 30°. */
  .frame__band {
    --b: calc(var(--w) * 0.5px);
    --hx: calc(var(--h) * 0.289px + var(--b) * 0.577);
    position: absolute;
    top: 50%;
    left: 0;
    width: var(--b);
    height: calc(var(--h) * 1.155px + var(--b) * 0.577);
    background: linear-gradient(90deg, transparent, rgb(from var(--accent) r g b / 40%), transparent);
    animation: sweep 1.4s cubic-bezier(0.45, 0, 0.55, 1) min(calc(var(--x) * 0.25ms), 1s) infinite backwards;
    will-change: transform;
  }

  @keyframes sweep {
    from {
      transform: translate(calc(-1 * var(--hx) - var(--b) / 2), -50%) rotate(30deg);
    }

    to {
      transform: translate(calc(var(--w) * 1px + var(--hx) - var(--b) / 2), -50%) rotate(30deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .frame__band {
      top: 0;
      width: 100%;
      height: 100%;
      background: rgb(from var(--accent) r g b / 15%);
      animation-name: glow;
    }
  }

  @keyframes glow {
    50% {
      opacity: 1;
    }

    from,
    to {
      opacity: 0;
    }
  }
</style>
