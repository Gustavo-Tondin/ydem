import { TEXT, VOID, dropAt, MAGNET, snap } from "../../../core/format/index.js";
import { pathOf, classes, holdsText } from "./live.js";

// The gestures on a frame's page, live in the frame until the write: the selection's handles (`drag`
// a padding or gap grip, `resize` a size handle, `hug` on its double click) and the drag of an
// element (`lift`; `beside` for the arrows). `fr` is the frame as these see it: `page` (live.js),
// `frame` (the iframe), `zoom`, `selected`, `grip`, `tree` (the layers'), `applied(kind)` and
// `moved()`; `guides` and `lifting` are what its overlay draws.
export function handles(fr) {
  const { resolve, local } = fr.page;
  let guides = $state({}); // the magnet's guide on each axis while a handle is held: {x, y} lines in frame px
  let lifting = $state(null); // the drag on screen: {ghost: [w, h], at: [x, y], slot, into} (rects in frame px)

  // A drag on a handle of the selection, as in Figma: the value follows the pointer (page px =
  // screen px ÷ zoom; a band grows toward the content) in the frames, written once on release;
  // Esc puts back the value declared before.
  function drag(e, t, g) {
    if (e.button !== 0) return;
    e.preventDefault(); // no mousedown: the canvas does not select
    e.currentTarget.setPointerCapture(e.pointerId); // the resize cursor stays
    const [x0, y0, sign] = [e.clientX, e.clientY, t.side === 1 || t.side === 2 ? -1 : 1];
    follow([[g, (e) => (sign * (t.v ? e.clientX - x0 : e.clientY - y0)) / fr.zoom]]);
  }

  // A size handle (D7): the side or corner `ax`, `ay` (-1 left/top, 1 right/bottom, 0 that axis
  // stays) with `gw`, `gh` (Style.size); the box measured on press (its content in a content-box)
  // grows by the pointer's way out, past the parent too; a corner writes both, one Ctrl+Z.
  function resize(e, ax, ay, gw, gh) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const el = resolve(fr.selected);
    const [r, cs, x0, y0] = [el.getBoundingClientRect(), fr.frame.contentWindow.getComputedStyle(el), e.clientX, e.clientY];
    const box = (a, b) => (cs.boxSizing !== "content-box" ? 0 : [`padding${a}`, `padding${b}`, `border${a}Width`, `border${b}Width`].reduce((n, k) => n + parseFloat(cs[k]), 0));
    const [w, h] = [r.width - box("Left", "Right"), r.height - box("Top", "Bottom")];
    const lines = targets(el);
    // The growth `d` on `axis` with the handle's side `a` (D12): the moving side or the middle stuck
    // within 4 screen px to a line of the siblings or the parent (Ctrl: none), exact; else as is.
    const pull = (axis, a, base, p0) => (e) => {
      const [zoom, [lo, hi, c]] = [fr.zoom, axis === "x" ? [r.left, r.right, "clientX"] : [r.top, r.bottom, "clientY"]];
      const d = (a * (e[c] - p0)) / zoom;
      const [side, mid] = [a > 0 ? hi + d : lo - d, (lo + hi + a * d) / 2];
      const s = e.ctrlKey ? [] : [[snap(side, lines[axis], MAGNET / zoom), (v) => a * (v - (a > 0 ? hi : lo))], [snap(mid, lines[axis], MAGNET / zoom), (v) => 2 * a * (v - (lo + hi) / 2)]]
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
  // and an absolute or fixed one does not lead them (its sides are its own). `drop(true)` (Alt): a
  // copy of it stays where it was.
  function lift(path, variation, cx, cy, others = []) {
    const el = resolve(path);
    if (!el || path.length < 2) return null;
    const rest = others.map(resolve).filter((o) => o && o !== el);
    const [d, cs] = [fr.frame.contentDocument, (e) => getComputedStyle(e)];
    if (free(el)) return others.length ? null : carry(el, cx, cy);
    const [home, next, start] = [el.parentElement, el.nextElementSibling, el.getBoundingClientRect()];
    const [gx, gy] = local(cx, cy).map((v, i) => v - [start.left, start.top][i]);
    // A grid of one column stacks its kids as a column does.
    const axis = (c) => (/flex/.test(cs(c).display) ? (cs(c).flexDirection.startsWith("column") ? "y" : "x") : /grid/.test(cs(c).display) && cs(c).gridTemplateColumns.includes(" ") ? "x" : "y");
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
    // A page that scrolls inside its frame holds its scroll while held: the browser's scroll
    // anchoring would move it at each change of place, and the parent out from under the pointer.
    const [html, anchor] = [d.documentElement, d.documentElement.style.overflowAnchor];
    html.style.overflowAnchor = "none";
    const back = () => (own ? own.forEach(([k, v]) => (k.style.order = v)) : home.insertBefore(el, next), (html.style.overflowAnchor = anchor), (lifting = null), dropped ? fr.applied("move") : fr.moved());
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
        const t = within({ left: 0, top: 0, right: fr.frame.clientWidth, bottom: fr.frame.clientHeight, width: 0, height: 0 }, x, y) && d.elementsFromPoint(x, y).find((e) => !el.contains(e));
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
      drop(dup = false) {
        const p = place;
        back();
        if (!p) return null;
        const node = (e) => ({ path: pathOf(e), tag: e.localName, classes: classes(e) });
        dropped = true;
        if (!variation) {
          const op = { from: node(el), to: node(p.parent), index: p.before ? [...p.parent.children].indexOf(p.before) : p.parent.children.length };
          if (dup) el.before(el.cloneNode(true));
          p.parent.insertBefore(el, p.before);
          fr.applied("move");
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
    const [home, tree] = [el.parentElement, fr.tree];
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
        g ??= fr.grip?.("move");
        if (!g) return false;
        const zoom = fr.zoom;
        const d = [(x - cx) / zoom, (y - cy) / zoom];
        const [gx, gy] = ["x", "y"].map((axis, i) => {
          const [lo, hi] = axis === "x" ? [r.left, r.right] : [r.top, r.bottom];
          const m = e.ctrlKey ? null : [lo, hi, (lo + hi) / 2].map((v) => ({ ...snap(v + d[i], lines[axis], MAGNET / zoom), from: v })).filter((m) => m.guide)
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
      free: true,
      back: () => ((guides = {}), values && g.live(g.back)),
    };
  }

  // What an arrow asks for the element at `path` (D8): "free" for an absolute or fixed one (it
  // moves by its sides); else its place changed with the previous (`dir` -1) or the next (1) of
  // its siblings in the flow as they show, the move as `lift`'s drop gives it; null at the ends
  // and, on a `variation`, under a parent that is not flex nor grid.
  function beside(path, variation, dir) {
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

  return { get guides() { return guides; }, get lifting() { return lifting; }, drag, resize, hug, lift, beside };
}
