// The colour picker's arithmetic. A colour is {h: 0-360, s, v: 0-100, a: 0-1}: hue, saturation and
// brightness, as the area and the bars move it; the rest converts to and from what CSS writes.
const clamp = (n, max) => Math.min(max, Math.max(0, n));

// → [r, g, b], 0-255 and whole.
export function rgbOf({ h, s, v }) {
  const f = (n) => { const k = (n + h / 60) % 6; return Math.round(255 * (v / 100) * (1 - (s / 100) * clamp(Math.min(k, 4 - k), 1))); };
  return [f(5), f(3), f(1)];
}
// [r, g, b, a] → a colour; what a grey has no hue for, and black no saturation, stays as in `last`.
export function hsvOf([r, g, b, a = 1], last = { h: 0, s: 0 }) {
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  const h = !d ? last.h : 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
  return { h, s: max ? (d / max) * 100 : last.s, v: (max / 255) * 100, a };
}
// The three formats of the field: what it shows (`bare`: with no opacity, which has its own field), and what is written.
export function format(c, mode, bare = false) {
  const alpha = bare || c.a >= 1 ? "" : ` / ${Math.round(c.a * 100)}%`;
  if (mode === "rgb") return `rgb(${rgbOf(c).join(" ")}${alpha})`;
  if (mode === "hsl") {
    const l = (c.v / 100) * (1 - c.s / 200);
    const s = l && l < 1 ? (c.v / 100 - l) / Math.min(l, 1 - l) : 0;
    return `hsl(${Math.round(c.h) % 360} ${Math.round(s * 100)}% ${Math.round(l * 100)}%${alpha})`;
  }
  return "#" + [...rgbOf(c), ...(alpha ? [Math.round(c.a * 255)] : [])].map((n) => n.toString(16).padStart(2, "0")).join("");
}
export const modeOf = (text) => /^(rgb|hsl)a?\(/i.exec(text)?.[1].toLowerCase() ?? "hex";
// What is typed in the value field, as CSS: "2e8fd9", "46 143 217" and "207 69% 51%" have their wrapper left out.
export const typed = (text, mode, ok = (c) => CSS.supports("color", c)) => [text, `#${text}`, `${mode}(${text})`].find(ok) ?? null;
// The numbers of a "color(srgb r g b / a)", the one way Chromium says any colour made relative to sRGB.
export function parseSrgb(text) {
  const [r, g, b, a = 1] = (text.match(/^color\(srgb ([^)]*)\)$/)?.[1] ?? "").split(/[\s/]+/).map((n) => parseFloat(n) || 0);
  return b === undefined ? null : [...[r, g, b].map((n) => Math.round(clamp(n, 1) * 255)), clamp(a, 1)];
}
// Any CSS colour (oklch(), a name, a color-mix()) → [r, g, b, a], or null.
let ctx;
export function read(css) {
  if (!css || !CSS.supports("color", css) || css.includes("var(")) return null;
  ctx ??= document.createElement("canvas").getContext("2d");
  ctx.fillStyle = `color(from ${css} srgb r g b / alpha)`;
  return parseSrgb(ctx.fillStyle);
}
