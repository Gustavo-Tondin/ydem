// A layer's type and its name (F1, F2), as Framer shows them: no tag, no class. The type is what the
// Layers show for a layer with no name and what the app names a layer it makes or first touches
// (D5): "Stack 3", "Text 12". No Node import: the editor uses it too.
import { TEXT } from "./layout.js";

const IMAGE = new Set(["img", "picture", "svg", "video", "canvas", "iframe"]);
const INPUT = new Set(["input", "textarea", "select"]);

// `tag` lower case, `display` its computed (or written) display, `text` whether it holds text of its own.
export function layerType({ tag, display = "", text = false }) {
  if (tag === "a" || tag === "button") return "Link";
  if (IMAGE.has(tag)) return "Image";
  if (INPUT.has(tag)) return "Input";
  if (TEXT.has(tag) || text) return "Text";
  if (/grid/.test(display)) return "Grid";
  if (/flex/.test(display)) return "Stack";
  return "Frame";
}

// The type's icon in the Layers (left.html "layer-row types"); a Stack in a row, columns.
const ICONS = { Stack: "rows", Grid: "grid-four", Frame: "square", Text: "text-t", Image: "image", Link: "link-simple", Input: "rectangle" };
export const typeIcon = (type, row = false) => (type === "Stack" && row ? "columns" : ICONS[type] ?? "square");

// A name the app gave ("Frame 3", "Text 12"), its base without the number; else null.
const BASES = /^(Stack|Grid|Frame|Text|Image|Link|Input|Rectangle|Ellipse) \d+$/;
export const autoBase = (name) => BASES.exec(name ?? "")?.[1] ?? null;

// "<base> <n>": n one past the largest of the page's `names` "<base> <k>", so an undo that brings
// one back never makes two of the same name (the next free number would).
export function nextName(base, names) {
  const re = new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} (\\d+)$`);
  return `${base} ${Math.max(0, ...names.map((n) => +(re.exec(n)?.[1] ?? 0))) + 1}`;
}
