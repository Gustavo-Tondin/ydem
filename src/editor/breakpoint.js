// The kind of a breakpoint by its width, as Framer names them: [name, icon].
export const kind = (width) => (width >= 1024 ? ["Desktop", "monitor"] : width >= 600 ? ["Tablet", "device-tablet"] : ["Phone", "device-mobile"]);

// A width as its frame's bar marks it in the page's `spec` {widths, source, sense} (D3): "≤ 768"
// in the ≤ sense (Max width: the width tops its range), "≥ 768" in the ≥ one (Min width: it floors
// it); without a sense, ≤ below the source and ≥ above; the source (Primary), or a width the list
// does not have, its number alone.
export function mark(width, spec) {
  if (!spec?.widths?.includes(width) || width === spec.source) return `${width}`;
  return `${(spec.sense ?? (width < spec.source ? "max" : "min")) === "max" ? "≤" : "≥"} ${width}`;
}
