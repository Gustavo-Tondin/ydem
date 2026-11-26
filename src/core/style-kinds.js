// The Styles' sections and Fluid (D17, D19), with no Node import: the editor uses them too.

// A Style is a preset of one section of the panel: only that section's properties, and an element
// has at most one Style per section. Typography takes no color (D19: the color stays on the element).
export const KINDS = {
  Typography: ["font", "font-family", "font-size", "font-weight", "font-style", "line-height", "letter-spacing", "text-transform", "text-decoration"],
  Fill: ["background", "background-color", "background-image", "background-size", "background-position"],
  Border: ["border", "border-top", "border-right", "border-bottom", "border-left", "border-width", "border-style", "border-color"],
  Effects: ["box-shadow"],
};
// The section of a Style's properties, or null when they are not all of one.
export const kindOf = (props) => Object.keys(KINDS).find((k) => props.length && props.every((p) => KINDS[k].includes(p))) ?? null;

const n = (x) => +x.toFixed(4);
const rem = (v) => {
  const m = String(v).trim().match(/^(-?\d*\.?\d+)(rem|px)$/);
  if (!m) throw new Error(`"${v}": Fluid takes a size in rem or px`);
  return m[2] === "px" ? +m[1] / 16 : +m[1];
};
// A Fluid size (D19): `a` and `b` [width px, size] → the clamp() that gives each size at its
// width and goes straight between them, held at the two ends: clamp(min, A rem + B vw, max).
export function fluid(a, b) {
  const [[w1, x1], [w2, x2]] = [a, b].sort((p, q) => p[0] - q[0]);
  if (w1 === w2) throw new Error("Fluid needs two widths");
  const [r1, r2] = [rem(x1), rem(x2)];
  const slope = (r2 - r1) / (w2 - w1); // rem per px of width; 1vw = width / 100 px = width / 1600 rem
  return `clamp(${n(Math.min(r1, r2))}rem, ${n(r1 - slope * w1)}rem + ${n(slope * 1600)}vw, ${n(Math.max(r1, r2))}rem)`;
}
// What a clamp() that `fluid` wrote gives at `width`, in rem ("2.5rem"), to 0.001rem; null for any other value.
export function fluidAt(value, width) {
  const m = String(value).match(/^clamp\((-?[\d.]+)rem, (-?[\d.]+)rem \+ (-?[\d.]+)vw, (-?[\d.]+)rem\)$/);
  return m ? `${+Math.min(+m[4], Math.max(+m[1], +m[2] + (+m[3] * width) / 1600)).toFixed(3)}rem` : null; // 3 decimals: the clamp()'s 4 read back as typed
}
