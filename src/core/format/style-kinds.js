// The panel's sections, the Styles' and Fluid (D17, D19), and the tags an element can take, with no
// Node import: the editor uses them too.

// The panel's fields by section (K2), in the panel's order: a property here has a field of its own;
// any other one the element declares shows in Other, as text. The lint does not check names.
export const SECTIONS = {
  Position: ["position", "left", "top", "rotate", "z-index"],
  Layout: ["display", "flex-direction", "flex-wrap", "justify-content", "align-items", "justify-items", "width", "height", "min-width", "max-width", "min-height", "max-height", "gap", "padding", "overflow"],
  Appearance: ["opacity", "border-radius", "border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius"],
  Typography: ["font-family", "font-size", "font-weight", "line-height", "letter-spacing", "text-align", "color"],
  Image: ["object-fit", "object-position"],
  Fill: ["background", "background-color", "background-image", "background-size", "background-position"],
  Border: ["border", "border-top", "border-right", "border-bottom", "border-left", "border-width", "border-style", "border-color"],
  Effects: ["box-shadow"],
};
// The tags an element can take (D27, D6 of the panel's Accessibility): another of its group, a
// frame's or a text's; a heading is a text.
export const TAGS = [["div", "section", "header", "footer", "nav", "main", "article", "aside", "figure"], ["p", "span", "blockquote", "figcaption", "label", "h1", "h2", "h3", "h4", "h5", "h6"]];
export const tagsFor = (tag) => TAGS.find((g) => g.includes(tag)) ?? [];

// Effects' blurs (D6): a filter or backdrop-filter that is one blur() is a row of Effects; any other stays in Other.
export const BLURS = { filter: "Layer blur", "backdrop-filter": "Background blur" };
export const blurOf = (value) => String(value).trim().match(/^blur\(([^()]*)\)$/)?.[1].trim() ?? null;

// The section a property's field is in (by its `value` too, for a blur); a variable (--x) is the
// Component section's, the rest Other.
export const sectionOf = (name, value = "") =>
  Object.keys(SECTIONS).find((k) => SECTIONS[k].includes(name)) ?? (BLURS[name] && blurOf(value) !== null ? "Effects" : name.startsWith("--") ? "Component" : "Other");

// The attributes the panel writes (op attr of edit-html): Accessibility's, Image's, Form field's and Page's lang (D6).
// `required` is a boolean one: present or not.
export const ATTRS = ["alt", "aria-label", "src", "type", "placeholder", "name", "required", "lang"];

// A Style is a preset of one section of the panel: only that section's properties, and an element
// has at most one Style per section. Typography takes no color (D19: the color stays on the element),
// nor the alignment, and it takes the text properties with no field of their own.
export const KINDS = {
  Typography: ["font", "font-family", "font-size", "font-weight", "font-style", "line-height", "letter-spacing", "text-transform", "text-decoration"],
  Fill: SECTIONS.Fill,
  Border: SECTIONS.Border,
  Effects: SECTIONS.Effects,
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
// width and goes straight between them, held at the two ends: clamp(min, A rem + B cqw, max).
// cqw, not vw (D13 of the CL): in a frame of a design canvas it is the frame's width; on the
// site, with no container, the same as svw.
export function fluid(a, b) {
  const [[w1, x1], [w2, x2]] = [a, b].sort((p, q) => p[0] - q[0]);
  if (w1 === w2) throw new Error("Fluid needs two widths");
  const [r1, r2] = [rem(x1), rem(x2)];
  const slope = (r2 - r1) / (w2 - w1); // rem per px of width; 1cqw = width / 100 px = width / 1600 rem
  return `clamp(${n(Math.min(r1, r2))}rem, ${n(r1 - slope * w1)}rem + ${n(slope * 1600)}cqw, ${n(Math.max(r1, r2))}rem)`;
}
// What a clamp() that `fluid` wrote gives at `width`, in rem ("2.5rem"), to 0.001rem; null for any
// other value. The vw of before the CL reads the same.
export function fluidAt(value, width) {
  const m = String(value).match(/^clamp\((-?[\d.]+)rem, (-?[\d.]+)rem \+ (-?[\d.]+)(?:cqw|vw), (-?[\d.]+)rem\)$/);
  return m ? `${+Math.min(+m[4], Math.max(+m[1], +m[2] + (+m[3] * width) / 1600)).toFixed(3)}rem` : null; // 3 decimals: the clamp()'s 4 read back as typed
}
