<script>
  import { editState, isComponent, library, placing, stateFor } from "../components/index.js";
  import { untrack } from "svelte";
  import { VIEWPORT, fitHeight, TEXT, VOID, distances, dropAt, snap, condAt, parseRange, ranges } from "../../../core/format/index.js";
  import { live, treeOf, stops, held, pathOf, classes, holdsText } from "./live.js";
  import FrameBar from "./FrameBar.svelte";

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
  export const { pick, at, classesAt, nodeAt, kid, rects, previewOwn, shiftLive, moveLive, insertLive, removeLive, probe, withClass, matching } = page;
  const { resolve, local, boxOf, infoOf } = page;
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
    if (!alt || !sel || lifting || others.length) return null;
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
