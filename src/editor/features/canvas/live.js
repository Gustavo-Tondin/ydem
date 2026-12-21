import { TEXT, layerType, typeIcon, ATTRS } from "../../../core/format/index.js";

// The page in a frame, read and changed live (the iframe's DOM, same origin). A path is the child
// indices from <html>. `live(c)` works on the frame `c` gives: `frame` (the iframe on screen), `src`,
// `width`, `key`, `version`, `applied(kind)` (a change done: the version moves) and `moved()` (the
// selection measured again); the rest here are plain functions of an element.

const HTML = "http://www.w3.org/1999/xhtml";
export const pathOf = (e) => { const p = []; for (; e.parentElement; e = e.parentElement) p.unshift([...e.parentElement.children].indexOf(e)); return p; };
export const classes = (el) => [...el.classList];

// The element `el` as {path, levels}: `path` = child indices from <html>, `levels` = the path lengths
// worth a stop when going in. A wrapper with the same box as its parent looks the same on screen, so
// it is no stop. null outside the page.
const same = (a, b) => ["left", "top", "right", "bottom"].every((k) => Math.abs(a[k] - b[k]) < 0.5);
export function stops(el) {
  const chain = [];
  for (let e = el; e?.parentElement; e = e.parentElement) chain.unshift(e);
  const levels = chain.map((e, i) => i + 1).filter((n, i) => !i || !same(chain[i].getBoundingClientRect(), chain[i - 1].getBoundingClientRect()));
  return chain.length ? { path: chain.map((e) => [...e.parentElement.children].indexOf(e)), levels } : null;
}

// Runs `fn` (sync or async) with the page's own transitions held, so its style change lands in one frame.
export async function held(d, fn) {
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

// The live tree under <body> for the layers panel, read again after each applied change:
// {tag, classes, path, name (data-name, "" if none), type, icon, sample (a Text's start), kids, hidden, order, flow, text, styled}; elements that never draw (script, style…) are
// left out; `hidden`: display none at this width (D4); `flow`: a flex or grid parent, whose kids
// come as they show, by their computed `order` (D6); `text`: `holdsText`, nothing goes into it; `styled`: its first child is its <style>.
const hidden = new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT", "LINK", "META"]);
// An HTML box with text of its own that takes no element beside it (format.js's looseText): the
// main refuses to put one in ("<div> holds text"). MIXED is format.js's list (parse5, not for the browser).
const MIXED = new Set([...TEXT, ..."li td th dt dd figcaption blockquote caption summary".split(" ")]);
export const holdsText = (e) => e.namespaceURI === HTML && !MIXED.has(e.localName) && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
// The text an element shows: its text nodes and its kids', not a <style>'s or a <script>'s.
const textOf = (e) => [...e.childNodes].map((n) => (n.nodeType === 3 ? n.data : n.nodeType === 1 && n.localName !== "style" && n.localName !== "script" ? textOf(n) : "")).join("");
// The layer's type (F1; core layers.js), null for <body> (its breakpoint's row stands for it).
const typeOf = (el, display) => (el.localName === "body" ? null : layerType({ tag: el.localName, display, text: holdsText(el) }));
export function treeOf(body) {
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
}

export function live(c) {
  const resolve = (path) => path && c.frame?.contentDocument && path.reduce((e, i) => e?.children[i], c.frame.contentDocument.documentElement);
  // A point of the editor window in frame px.
  const local = (cx, cy) => { const r = c.frame.getBoundingClientRect(), z = r.width / c.width; return [(cx - r.left) / z, (cy - r.top) / z]; };

  // The element under a point of the editor window (no point: the page's <body>) as `stops` gives it.
  function pick(cx, cy) {
    const d = c.frame.contentDocument;
    return stops(cx === undefined ? d.body : d.elementFromPoint(...local(cx, cy)));
  }
  // The same {path, levels} for an element given by its path (a click on a layer); null if gone.
  const at = (path) => stops(resolve(path));
  // The classes of the element at `path` (whether it is an instance, D6).
  const classesAt = (path) => [...(resolve(path)?.classList ?? [])];
  // {tag, classes} of the element at `path` (what html-edit checks), or null.
  const nodeAt = (path) => ((e) => e && { tag: e.localName, classes: classes(e) })(resolve(path));
  // A world's frame at <body> index `j`, live (the canvas moves it on screen while it is dragged).
  const kid = (j) => c.frame?.contentDocument?.body.children[j] ?? null;
  // A world's frames as drawn, in frame px: [{left, top, width, height}] by the <body>'s order.
  const rects = () => [...(c.frame?.contentDocument?.body.children ?? [])].map((k) => k.getBoundingClientRect());
  // The element at `path` as drawn (iframe viewport px), or null (a layer framed, Canvas `focus`).
  const rectOf = (path) => resolve(path)?.getBoundingClientRect() ?? null;

  // The marquee (P1a 8): the first stops inside the element at `path` (a kid with its box is gone
  // through, as in `stops`) whose box crosses the rectangle between window points `a` and `b`,
  // in the file's order → their paths.
  function crossing(path, a, b) {
    const el = resolve(path);
    if (!el) return [];
    const [[x0, y0], [x1, y1]] = [local(...a), local(...b)];
    const out = [];
    const walk = (e, box) => {
      for (const k of e.children) {
        if (hidden.has(k.tagName) || !k.checkVisibility()) continue;
        const q = k.getBoundingClientRect();
        if (same(q, box)) walk(k, box);
        else if (q.right > Math.min(x0, x1) && q.left < Math.max(x0, x1) && q.bottom > Math.min(y0, y1) && q.top < Math.max(y0, y1)) out.push(pathOf(k));
      }
    };
    walk(el, el.getBoundingClientRect());
    return out;
  }

  // The element's own style shown without writing, on the page `page` (the panel's scrub and its
  // write): `own.css` (scopeText) is the text of the <style> that is its first child, emptied
  // with "" (kept: the kids' paths hold until the write's shift); one missing is made as its last
  // child, which moves no path of its kids (with several selected one inside another, the inner
  // one's path still holds); `own.attr` its style="" ("" takes it out). `own` null (a refused
  // write): the element as before its first preview since the page loaded.
  const before = new WeakMap(); // element → {s: its <style>, css, attr} before its first preview
  function previewOwn(page, path, own) {
    const el = page === c.src && resolve(path);
    if (!el || (!own && !before.has(el))) return;
    const find = () => [el.firstElementChild, el.lastElementChild].find((k) => k?.localName === "style");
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
    }).then(() => c.moved());
  }

  // The <style> a write gave (`by` 1) or took (-1) from the element at `path`, at once in the live
  // page, so its kids keep the file's paths until the reload brings its text (a page already
  // reloaded has it as the file); one the preview made as the last child goes to the front.
  function shiftLive(path, by) {
    const el = resolve(path);
    const has = el?.firstElementChild?.localName === "style";
    if (!el || has === by > 0) return;
    if (by > 0) el.prepend(el.lastElementChild?.localName === "style" ? el.lastElementChild : el.ownerDocument.createElement("style"));
    else el.firstElementChild.remove();
    c.applied("style");
  }

  // The move html-edit just wrote, done at once in the live page (before child `index` of `to`,
  // as the tree was): the reload the write brings comes later and swaps in the same tree.
  function moveLive(from, to, index) {
    const [el, parent] = [resolve(from), resolve(to)];
    if (!el || !parent) return;
    parent.insertBefore(el, parent.children[index] ?? null);
    c.applied("move");
  }

  // The insert html-edit just wrote (`html` as the new child at `path`), done at once in the live
  // page; `hidden`: its <style> hides it at this width, and until the reload brings it, it does not show.
  function insertLive(path, html, hidden = false) {
    const parent = resolve(path.slice(0, -1));
    if (!parent) return;
    const t = parent.ownerDocument.createElement("template");
    t.innerHTML = html.trim();
    if (hidden) t.content.firstElementChild.style.display = "none";
    parent.insertBefore(t.content.firstElementChild, parent.children[path.at(-1)] ?? null);
    c.applied("insert");
  }

  // The element html-edit just took out of the file, gone at once from the live page.
  function removeLive(path) {
    resolve(path)?.remove();
    c.applied("remove");
  }

  // The copy html-edit just wrote right after the element at `path` (Ctrl+D), at once in the live
  // page; `hidden` as insertLive's.
  function copyLive(path, hidden = false) {
    const el = resolve(path);
    if (!el) return;
    const k = el.cloneNode(true);
    if (hidden) k.style.display = "none";
    el.after(k);
    c.applied("insert");
  }
  // The wrap html-edit just wrote (Ctrl+Alt+G): the siblings at `paths` into a new <div> at the
  // first's place, in the page's order.
  function wrapLive(paths) {
    const els = paths.map(resolve).filter(Boolean).sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    if (!els.length) return;
    const box = els[0].ownerDocument.createElement("div");
    els[0].before(box);
    box.append(...els);
    c.applied("move");
  }
  // The unwrap html-edit just wrote (Ctrl+Backspace): the element's children, but its <style>, in its place.
  function unwrapLive(path) {
    const el = resolve(path);
    if (!el) return;
    el.replaceWith(...[...el.childNodes].filter((n) => n.localName !== "style"));
    c.applied("remove");
  }
  // The display the element at `path` shows ("" if gone).
  const displayAt = (path) => { const el = resolve(path); return el ? getComputedStyle(el).display : ""; };

  // The display `html` would get beside the element at `path` (D14: the natural display of
  // something not in the page yet, put in and out again, unseen); "" if gone.
  function probe(path, html) {
    const parent = resolve(path)?.parentElement;
    if (!parent) return "";
    const t = parent.ownerDocument.createElement("template");
    t.innerHTML = html.trim();
    const el = parent.appendChild(t.content.firstElementChild);
    const display = getComputedStyle(el).display;
    el.remove();
    return display;
  }
  // Every element with class `cls` in the page (Select all uses of a Style).
  const withClass = (cls) => (c.frame?.contentDocument ? [...c.frame.contentDocument.getElementsByClassName(cls)].map(pathOf) : []);
  // Every element of the page with the tag and the name of the one at `path`, itself too, in the
  // file's order (Select matching layers): the name is its data-name, else its classes but the
  // variations' (`card--destaque` matches `card`), else nothing (then only its siblings of that tag).
  function matching(path) {
    const el = resolve(path);
    if (!el) return [];
    const name = (e) => e.getAttribute("data-name") ?? [...e.classList].filter((x) => !x.includes("--")).sort().join(".");
    const same = name(el) ? (e) => name(e) === name(el) : (e) => !name(e) && e.parentElement === el.parentElement;
    return [...el.ownerDocument.getElementsByTagName(el.localName)].filter(same).map(pathOf);
  }

  // The element at `path` measured in the frame (iframe viewport px, as drawn) and in the page
  // (what the MCP reports); a path that no longer resolves (the HTML changed) is null.
  function boxOf(path) {
    const el = resolve(path);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cs = c.frame.contentWindow.getComputedStyle(el);
    const sides = (f) => ["Top", "Right", "Bottom", "Left"].map((s) => Math.round(parseFloat(cs[f(s)]) || 0));
    const [padding, margin, border] = [sides((s) => `padding${s}`), sides((s) => `margin${s}`), sides((s) => `border${s}Width`)];
    const { scrollX, scrollY } = c.frame.contentWindow;
    // Ticks as in Figma, in px of the element box: one per padding side (`side` 0 top…3 left),
    // parallel to it in the middle of the band; one per gap between in-flow children of a flex or
    // grid container. `bw` × `bh`: the band around it, the handle's area.
    const [w, h] = [r.width, r.height];
    const ticks = [];
    const tick = (kind, x, y, v, bw, bh, side) => ticks.push({ kind, x, y, v, bw, bh, side });
    const [iw, ih] = [w - border[1] - border[3], h - border[0] - border[2]];
    const win = c.frame.contentWindow;
    const flow = [...el.children].filter((k) => !hidden.has(k.tagName) && k.checkVisibility() && !["absolute", "fixed"].includes(win.getComputedStyle(k).position));
    const marginBox = (k) => { const [q, m] = [k.getBoundingClientRect(), win.getComputedStyle(k)]; return { left: q.left - parseFloat(m.marginLeft), right: q.right + parseFloat(m.marginRight), top: q.top - parseFloat(m.marginTop), bottom: q.bottom + parseFloat(m.marginBottom) }; };
    if (padding[0] > 0) tick("pad", w / 2, border[0] + padding[0] / 2, false, iw, padding[0], 0);
    if (padding[2] > 0) tick("pad", w / 2, h - border[2] - padding[2] / 2, false, iw, padding[2], 2);
    if (padding[3] > 0) tick("pad", border[3] + padding[3] / 2, h / 2, true, padding[3], ih, 3);
    if (padding[1] > 0) tick("pad", w - border[1] - padding[1] / 2, h / 2, true, padding[1], ih, 1);
    if (/flex|grid/.test(cs.display) && (parseFloat(cs.rowGap) || parseFloat(cs.columnGap))) {
      // The gap is between the kids' margin boxes: an auto margin is no gap (P1a 8).
      const kids = flow.map((k) => ({ ...k.getBoundingClientRect().toJSON(), m: marginBox(k) }));
      const between = (a0, a1, b0, b1) => (a1 <= b0 + 0.5 ? [a1, b0] : b1 <= a0 + 0.5 ? [b1, a0] : null); // the space between two spans
      const mid = (a0, a1, b0, b1) => (Math.max(a0, b0) + Math.min(a1, b1)) / 2; // middle of their overlap
      for (let i = 1; i < kids.length; i++) {
        const [a, b] = [kids[i - 1], kids[i]];
        const x = between(a.m.left, a.m.right, b.m.left, b.m.right);
        const y = between(a.m.top, a.m.bottom, b.m.top, b.m.bottom);
        const span = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0); // their overlap
        if (x && span(a.top, a.bottom, b.top, b.bottom) > 0) tick("gap", (x[0] + x[1]) / 2 - r.left, mid(a.top, a.bottom, b.top, b.bottom) - r.top, true, x[1] - x[0], span(a.top, a.bottom, b.top, b.bottom));
        else if (y && span(a.left, a.right, b.left, b.right) > 0) tick("gap", mid(a.left, a.right, b.left, b.right) - r.left, (y[0] + y[1]) / 2 - r.top, false, span(a.left, a.right, b.left, b.right), y[1] - y[0]);
      }
    }
    // Auto margins (P1a 8), declared `auto` (the computed value; getComputedStyle gives px) and wider
    // than 0: `autos` a line each from the side out, in px of the element box, of it and, in a flex
    // or grid (where one pushes, not centres), of its kids in flow; `pushes` those kids, {name, sides},
    // for the parent's panel.
    const autoSides = (k) => ["top", "right", "bottom", "left"].filter((s) => String(k.computedStyleMap().get(`margin-${s}`)) === "auto");
    const autos = [], pushes = [];
    for (const k of [el, ...(/flex|grid/.test(cs.display) ? flow : [])]) {
      const [q, m, sides] = [k.getBoundingClientRect(), marginBox(k), autoSides(k)];
      const [cx, cy] = [(q.left + q.right) / 2 - r.left, (q.top + q.bottom) / 2 - r.top];
      const lines = { left: [m.left, q.left, cy, true], right: [q.right, m.right, cy, true], top: [m.top, q.top, cx, false], bottom: [q.bottom, m.bottom, cx, false] };
      const drawn = sides.filter((s) => lines[s][1] - lines[s][0] >= 0.5);
      for (const s of drawn) {
        const [p0, p1, at, x] = lines[s];
        autos.push(x ? { x1: p0 - r.left, x2: p1 - r.left, y1: at, y2: at } : { x1: at, x2: at, y1: p0 - r.top, y2: p1 - r.top });
      }
      if (k !== el && drawn.length) pushes.push({ name: k.getAttribute("data-name") || k.localName + classes(k).map((x) => `.${x}`).join(""), sides: drawn });
    }
    const label = el.tagName.toLowerCase() + classes(el).map((x) => `.${x}`).join("");
    const data = { page: c.src, width: c.width, label, ...(el.getAttribute("data-name") && { name: el.getAttribute("data-name") }), selector: `:root${path.map((i) => ` > :nth-child(${i + 1})`).join("")}`,
      box: [r.left + scrollX, r.top + scrollY, r.width, r.height].map(Math.round), padding, margin };
    // What the style panel shows when a property has no value of its own.
    const computed = Object.fromEntries(["font-family", "font-size", "font-weight", "line-height", "color", "display", "gap", "margin", "position", "flex-direction", "flex-wrap", "justify-content", "align-items", "justify-items", "width", "height", "max-width", "inset",
      "background-color", "background-image", "object-fit", "object-position", "border-top-width", "border-top-style", "border-top-color", "border-radius", "opacity", "box-shadow",
      "left", "top", "rotate", "z-index", "letter-spacing", "text-align", "overflow", "min-width", "min-height", "max-height",
      "border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius"].map((p) => [p, cs.getPropertyValue(p)]));
    // Fill, as in Figma: as wide as the parent's content box.
    const up = el.parentElement && c.frame.contentWindow.getComputedStyle(el.parentElement);
    const fill = !!up && Math.abs(r.width - (el.parentElement.clientWidth - parseFloat(up.paddingLeft) - parseFloat(up.paddingRight))) < 1;
    return { rect: r, ticks, autos, pushes, data, info: JSON.stringify(data), computed, fill, node: { tag: el.tagName.toLowerCase(), classes: classes(el), html: el.namespaceURI === HTML, name: el.getAttribute("data-name") ?? "", type: typeOf(el, cs.display), attrs: Object.fromEntries(ATTRS.map((n) => [n, el.getAttribute(n)])) }, path,
      text: `${label} · ${Math.round(r.width)} × ${Math.round(r.height)}` };
  }

  // A measured element (`boxOf`) for the style panel: data-selection's fields, the computed values,
  // the live {tag, classes} (html-edit checks the file against them), and the version of the page,
  // which changes after each applied change (the panel reads the rules again).
  // `value(prop)` is the element's computed value now (a variable with its var() resolved);
  // `fill` as wide as its parent's content; `within()` the paths of it and of its kids shown
  // (Selection colors); `colors()` the page's, as computed, the most used first (the colour picker).
  const infoOf = (s) => ({ ...s.data, computed: s.computed, fill: s.fill, pushes: s.pushes, node: s.node, version: c.version, key: c.key, path: s.path,
    value: (prop) => { const e = resolve(s.path); return e ? getComputedStyle(e).getPropertyValue(prop).trim() : ""; },
    modes: (only) => (only === "parent" ? modesOf(resolve(s.path)?.parentElement) : modesOf(resolve(s.path), only === "own")),
    within: () => within(s.path), colors });

  // Each colour the page paints with: its texts', fills', borders' and gradients'.
  function colors() {
    const n = new Map();
    const body = c.frame.contentDocument.body;
    for (const e of [body, ...body.querySelectorAll("*")]) {
      if (hidden.has(e.tagName) || !e.checkVisibility()) continue;
      const cs = c.frame.contentWindow.getComputedStyle(e);
      const text = [...e.childNodes].some((k) => k.nodeType === 3 && k.data.trim());
      const sides = ["top", "right", "bottom", "left"].filter((s) => parseFloat(cs.getPropertyValue(`border-${s}-width`)));
      for (const x of new Set([...(text ? [cs.color] : []), cs.backgroundColor, ...sides.map((s) => cs.getPropertyValue(`border-${s}-color`)), ...(cs.backgroundImage.match(/\b(?:rgba?|color|oklch|oklab|lab|lch)\([^()]*\)/g) ?? [])]))
        if (!/^rgba\(.*, 0\)$/.test(x)) n.set(x, (n.get(x) ?? 0) + 1);
    }
    return [...n].sort((a, b) => b[1] - a[1]).map(([x]) => x);
  }

  // The element at `path` and its kids that draw (no <style>, <script>… as in the layers, none
  // hidden), as [{path, el: {tag, classes}}] (the main checks each against the file).
  function within(path) {
    const e = resolve(path);
    const of = (k, p) => ({ path: p, el: { tag: k.tagName.toLowerCase(), classes: classes(k) } });
    return e ? [of(e, path), ...[...e.children].flatMap((k, i) => (hidden.has(k.tagName) || !k.checkVisibility() ? [] : [of(k, [...path, i])]))] : [];
  }

  return { resolve, local, pick, at, classesAt, nodeAt, kid, rects, rectOf, crossing, previewOwn, shiftLive, moveLive, insertLive, removeLive, copyLive, wrapLive, unwrapLive, displayAt, probe, withClass, matching, boxOf, infoOf };
}
