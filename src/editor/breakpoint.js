import { condAt, parseRange } from "../core/width-value.js";

// The kind of a breakpoint by its width, as Framer names them: [name, icon].
export const kind = (width) => (width >= 1024 ? ["Desktop", "monitor"] : width >= 600 ? ["Tablet", "device-tablet"] : ["Phone", "device-mobile"]);

// A width as its frame's bar marks it in the page's `spec` {widths, source, sense} (D15): "≤ 768"
// when it tops its range or the range runs down from it, "≥ 768" when it floors it or runs up;
// the source, or a width the list does not have, its number alone.
export function mark(width, spec) {
  const r = spec?.widths?.includes(width) && width !== spec.source && parseRange(condAt(width, spec));
  return r ? `${r.hi?.[0] === width || !r.lo ? "≤" : "≥"} ${width}` : `${width}`;
}
