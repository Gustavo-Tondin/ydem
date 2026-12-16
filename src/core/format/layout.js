// Canvas layout with no Node import, for the editor too.
import { parseRange, ranges } from "./width-value.js";
import { asPx, pxText } from "./units.js";

export const GAP = 80; // between the frames of a section

// The three sheets every page links, in this order (D14), each one cascade layer named as the file
// (D24): later wins at equal specificity, so an applied Style beats the component's own
// declaration; the element's <style>@scope, unlayered, beats both whatever their specificity, and
// its `revert-layer` at a width goes back to them.
export const SHEETS = ["tokens.css", "components.css", "styles.css"];

// Elements that take no children, and text elements: nothing is put into them (html-edit's `slot`, a drop on the canvas).
export const VOID = new Set("area base br col embed hr img input link meta source track wbr".split(" "));
export const TEXT = new Set("a abbr b button cite code dfn em h1 h2 h3 h4 h5 h6 i kbd label mark p q s small span strong sub sup u".split(" "));

// Elements a <style> cannot be the first child of: no children, raw text, the parser takes the
// <style> out (colgroup, select, option, optgroup), a new line before it shows (pre, listing), or
// content that holds no <style> (media, fallback, picture).
export const SHUT = new Set(("area base br col embed hr img input link meta source track wbr param keygen frame frameset basefont bgsound " +
  "html head title textarea script style template noscript iframe xmp plaintext noembed noframes " +
  "colgroup select option optgroup pre listing object video audio canvas picture").split(" "));
// Whether an element takes a <style>@scope: `tag` its lower-case name (parse5 `tagName`, DOM `localName`),
// `html` whether it is in the HTML namespace (SVG and MathML never take one).
export const holdsStyle = (tag, html = true) => html && !SHUT.has(tag);

// Where a dragged element goes among its siblings (D6): `rects` their boxes in their order, itself
// left out; the index of the first one after `point`. `axis` "y" (block, flex column): by the middle
// of each box; "x" (flex row, wrap, grid): line by line, a box on the point's line by its middle.
// `reverse` (flex row-reverse, column-reverse): the order runs the other way along that axis.
export function dropAt(rects, point, axis, reverse = false) {
  const past = (v, lo, hi) => (reverse ? v > (lo + hi) / 2 : v < (lo + hi) / 2);
  const after = axis === "y" ? (r) => past(point.y, r.top, r.bottom) : (r) => point.y < r.top || (point.y <= r.bottom && past(point.x, r.left, r.right));
  const i = rects.findIndex(after);
  return i < 0 ? rects.length : i;
}

// What each width of a page covers (its frame's label), from its real range (`ranges`) for the
// page's `widths`, `source` and `sense`: the source covers what no range does.
// → {width: "1025+" | "769–1024" | "0–360" | "any width"}, in whole px.
export function spans(widths, { source, sense = null }) {
  const list = ranges(widths, { source, sense }).map(([w, c]) => [w, parseRange(c)]);
  const lo = (r) => r.lo && (r.lo[1] ? r.lo[0] : r.lo[0] + 1), hi = (r) => r.hi && (r.hi[1] ? r.hi[0] : r.hi[0] - 1);
  const span = (a, b) => (a == null ? (b == null ? "any width" : `0–${b}`) : b == null ? `${a}+` : `${a}–${b}`);
  const below = list.filter(([, r]) => r.hi && r.hi[0] <= source).map(([, r]) => hi(r));
  const above = list.filter(([, r]) => !(r.hi && r.hi[0] <= source)).map(([, r]) => lo(r));
  return Object.fromEntries([
    [source, span(below.length ? Math.max(...below) + 1 : null, above.length ? Math.min(...above) - 1 : null)],
    ...list.map(([w, r]) => [w, span(lo(r), hi(r))]),
  ]);
}

// The `order` of each sibling for a new visual order (D6): `list` = [{order, i}] (the order it
// computes now and its index in the file), as it must show; `moved` = the index in `list` of the
// one dragged. That one alone, when a value puts it between its new neighbours (ties go by `i`;
// the one nearest 0); else every sibling by its place (0, 1, 2…). → the values, in `list`'s order.
export function orders(list, moved) {
  const [m, prev, next] = [list[moved], list[moved - 1], list[moved + 1]];
  const lo = prev ? prev.order + (prev.i > m.i ? 1 : 0) : -Infinity;
  const hi = next ? next.order - (next.i < m.i ? 1 : 0) : Infinity;
  if (lo <= hi) return list.map((s, k) => (k === moved ? Math.min(Math.max(0, lo), hi) : s.order));
  return list.map((_, k) => k);
}

// The same for several dragged together (`moved`: their indexes in `list`, where they must show):
// one after the other from how they show now, each on the values the ones before got.
export function ordersAll(list, moved) {
  const cur = list.toSorted((a, b) => a.order - b.order || a.i - b.i);
  const value = new Map(list.map((s) => [s, s.order]));
  for (const k of moved) {
    const [m, prev] = [list[k], list[k - 1]];
    cur.splice(cur.indexOf(m), 1);
    const at = prev ? cur.indexOf(prev) + 1 : 0;
    cur.splice(at, 0, m);
    orders(cur.map((s) => ({ order: value.get(s), i: s.i })), at).forEach((v, j) => value.set(cur[j], v));
  }
  return list.map((s) => value.get(s));
}

// How many plates stand in a line before a point on one axis (the canvas moves what is there by
// the chrome of each): `spans` = [start, end] of every plate on that axis. → (v) => the longest
// run of plates, each ending where the next starts or before it, that ends at `v` or before it.
export function runs(spans) {
  const depth = new Map();
  const at = (v) => spans.reduce((n, [a, b]) => (b <= v ? Math.max(n, depth.get(a) + 1) : n), 0);
  for (const [a] of spans.toSorted((p, q) => p[0] - q[0])) depth.set(a, at(a)); // a span that ends by `a` starts before it
  return at;
}

// The magnet's reach, screen px: a drag snaps to a line this close (4 pulled too hard, P3 of the P1a).
export const MAGNET = 2;
// The magnet (D12): the target nearest `value` within `tol`, `targets` = [{at, …}] (a line and
// whatever the caller draws it with). → {value: its `at`, guide: the target}, or {value, guide: null}.
export function snap(value, targets, tol) {
  const t = targets.reduce((b, t) => (Math.abs(t.at - value) <= tol && (!b || Math.abs(t.at - value) < Math.abs(b.at - value)) ? t : b), null);
  return { value: t ? t.at : value, guide: t };
}

// The move of an absolute or fixed element by the sides it declares (D13). `own`: its `top`,
// `right`, `bottom`, `left` as declared ("" for none); `inset`: that declaration, or ""; `px`: the
// four as they measure now. A side is its own, else its word of `inset`; an axis with none (all
// auto) moves by `left` or `top`. → at([dx, dy], shift, [ex, ey]): [[name, value]] with the box
// `dx`, `dy` px further (an axis that stays gives nothing), in px (D9 of the P1a), 1px a step (Shift 10px;
// `ex`, `ey`, the magnet's, none: D12; "px", an arrow's, whole px from the whole px of the side, so
// no measured fraction is written), both sides of an axis by the same way and a
// word of `inset` in the whole `inset`; null when a side to move holds a function (var(), calc()).
export function offsets(own, inset, px) {
  const names = ["top", "right", "bottom", "left"];
  const w = inset.match(/(?:[^\s(]+|\((?:[^()]|\([^()]*\))*\))+/g);
  const all = w && [w[0], w[1] ?? w[0], w[2] ?? w[0], w[3] ?? w[1] ?? w[0]];
  const word = (i) => own[i] || all?.[i] || "auto";
  const axes = [[3, 1], [0, 2]].map((a) => { const set = a.filter((i) => word(i) !== "auto"); return set.length ? set : [a[0]]; });
  if (axes.flat().some((i) => word(i).includes("("))) return null;
  return (d, shift, exact) => {
    const [s, words, out] = [shift ? 10 : 1, all?.map(asPx), []]; // the words of inset that stay, in px too
    axes.forEach((set, a) => {
      if (!d[a]) return;
      const sign = set[0] === [3, 0][a] ? 1 : -1; // `right` and `bottom` shrink as the box goes right and down
      const first = exact[a] === "px" ? Math.round(px[set[0]]) + sign * d[a] : px[set[0]] + sign * d[a];
      const n = exact[a] ? first : Math.round(first / s) * s;
      for (const i of set) {
        const v = pxText(i === set[0] ? n : px[i] - (n - px[set[0]]));
        if (own[i] || !all) out.push([names[i], v]);
        else words[i] = v;
      }
    });
    if (words && words.join() !== all.map(asPx).join()) out.push(["inset", words.slice(0, words[3] !== words[1] ? 4 : words[2] !== words[0] ? 3 : words[1] !== words[0] ? 2 : 1).join(" ")]);
    return out;
  };
}

// What Alt shows between the box `a` (the selection) and `b` (D14, as in Figma), rects {left,
// top, right, bottom}: on an axis where they do not overlap, the gap between them; overlapping on
// both (one inside the other, or crossing), the space between each pair of the same sides, none
// when 0. A gap runs through the middle of the overlap on the other axis, or, with none, through
// the middle of `a`, and `dash` goes on from its end to the nearest side of `b`; the same sides
// through the middle of `a`. → [{x1, y1, x2, y2, v, dash?}], `v` in px, rounded.
export function distances(a, b) {
  const sides = { x: ["left", "right", "top", "bottom"], y: ["top", "bottom", "left", "right"] };
  const line = (axis, p0, p1, c) => (axis === "x" ? { x1: p0, y1: c, x2: p1, y2: c } : { x1: c, y1: p0, x2: c, y2: p1 });
  const gap = (axis) => { const [lo, hi] = sides[axis]; return a[hi] <= b[lo] ? [a[hi], b[lo], 1] : b[hi] <= a[lo] ? [b[hi], a[lo], 0] : null; };
  const mid = (axis) => { const [, , lo, hi] = sides[axis]; return (a[lo] + a[hi]) / 2; };
  const out = [];
  if (!gap("x") && !gap("y")) {
    for (const axis of ["x", "y"])
      for (const s of sides[axis].slice(0, 2)) if (Math.abs(a[s] - b[s]) >= 0.5) out.push({ ...line(axis, Math.min(a[s], b[s]), Math.max(a[s], b[s]), mid(axis)), v: Math.round(Math.abs(a[s] - b[s])) });
    return out;
  }
  for (const axis of ["x", "y"]) {
    const g = gap(axis);
    if (!g) continue;
    const [, , lo, hi] = sides[axis];
    const [o0, o1] = [Math.max(a[lo], b[lo]), Math.min(a[hi], b[hi])];
    const c = o0 <= o1 ? (o0 + o1) / 2 : mid(axis);
    const l = { ...line(axis, g[0], g[1], c), v: Math.round(g[1] - g[0]) };
    if (o0 > o1) l.dash = line(axis === "x" ? "y" : "x", c, c < b[lo] ? b[lo] : b[hi], g[2] ? g[1] : g[0]); // from the end on the side of b
    out.push(l);
  }
  return out;
}
