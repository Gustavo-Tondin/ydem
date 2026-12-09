import { NONE, serialize } from "../format/index.js";
import { locate } from "../document/index.js";
import { conditionsOf, rangeOf, readVariant, widthsOf, writeVariants } from "./variants.js";
import { SHEET, blocksOf, classesOf, isGroup, read, variantsOf } from "./group.js";

// The slot an element of a group page writes into (the main's own CSS, D16): its component, its
// part (`c` or `c__p`), the variation it sits in and the component's variations.
function slotAt(root, { page, path, el }) {
  if (!isGroup(page)) throw new Error(`${page} is not a page of the Components canvas`);
  const node = locate(read(root, page), path, el);
  const blocks = blocksOf(read(root, SHEET) ?? "");
  const part = classesOf(node).find((c) => blocks.includes(c) || (!c.includes("--") && blocks.includes(c.split("__")[0])));
  if (!part) throw new Error(`<${node.tagName}> is no part of a component`);
  const block = part.split("__")[0];
  let main = node;
  while (main && !classesOf(main).includes(block)) main = main.parentNode;
  const variant = classesOf(main).find((c) => c.startsWith(`${block}--`))?.slice(block.length + 2) ?? "";
  const { variants, device } = variantsOf(root, block);
  return { block, part, variant, variants, device };
}

// The @media a write at frame `width` goes to: none at the source, else the range of the Device
// value that covers it (the narrowest at or above it) in the component's list: the Device's
// widths and the tops of its rules in `css`.
export function mediaAt(device, width, source, css, block) {
  if (width == null || source == null || width === source) return "";
  const v = device?.values.filter((x) => x.width && x.width >= width).sort((a, b) => a.width - b.width)[0];
  if (!v) throw new Error(device ? `no ${device.name} value covers ${width}` : "a component has one value at every width; give it a Device property for another");
  return rangeOf([...device.values.map((x) => x.width).filter(Boolean), ...widthsOf(css, block)], v.width);
}

// The main's own CSS, as `ownStyle` gives an element's: {form: "class", cls, decls, variant,
// variants, all} from components.css (one value at every width), the slot's `state` and `media`:
// what the part shows in its variation, each declaration `mine` when it is the variation's own
// (not the same in all); `all` each property per variation (Mixed).
export function componentOwn(root, { page, path, el, state = "" }) {
  const s = slotAt(root, { page, path, el });
  const css = read(root, SHEET) ?? "";
  const r = readVariant(css, { ...s, state });
  // Each Device value's (D30) as a branch of the width-value form the panel reads for a page.
  const branches = conditionsOf(css, s.block).map((c) => [c, readVariant(css, { ...s, state, media: c }).decls]);
  const names = [...new Set([...r.decls, ...branches.flatMap(([, d]) => d)].map((d) => d.name))];
  const decls = names.map((name) => {
    const base = r.decls.find((d) => d.name === name);
    const at = branches.map(([c, d]) => [c, d.find((x) => x.name === name)?.value]).filter(([, v]) => v);
    return { name, value: serialize({ base: base?.value ?? NONE, at }) ?? NONE, mine: !!base?.mine };
  });
  return { form: "class", cls: s.part, decls, variant: s.variant, variants: s.variants.map((v) => v.name), all: r.all, device: s.device };
}

// One property of the main written into components.css, "" takes it off → {file, text}: in its
// variation, or with `multi` (Multi-edit variants) in every variation that has the part; what is
// the same in all goes to the base (D16). `css`: the sheet as an edit before this one left it (a
// batch), else the disk's.
export function componentStyle(root, { page, path, el, prop, value, width, source, all, css: sheet, multi, state = "" }) {
  const s = slotAt(root, { page, path, el });
  if (value === NONE) value = ""; // "none of its own here": the default value shows
  const css = sheet ?? read(root, SHEET);
  const media = all ? "" : mediaAt(s.device, width, source, css, s.block);
  const targets = multi ? s.variants.filter((v) => v.parts.includes(s.part)).map((v) => v.name) : [s.variant];
  // ↺ on a variation's own value: back to what the others have, when they agree.
  if (!String(value ?? "").trim() && !multi && s.variant) {
    const others = (readVariant(css, { ...s, state, media }).all[prop] ?? []).filter((x) => x.variant !== s.variant).map((x) => x.value);
    if (others.length && others.every((x) => x === others[0])) value = others[0] ?? "";
  }
  let text = writeVariants(css, { block: s.block, variants: s.variants, targets, part: s.part, prop, value, state, media });
  // Apply to all: the value at every width, the Device values' own ones gone.
  if (all) for (const c of conditionsOf(text, s.block)) text = writeVariants(text, { block: s.block, variants: s.variants, targets, part: s.part, prop, value: "", state, media: c });
  return { file: SHEET, text };
}
