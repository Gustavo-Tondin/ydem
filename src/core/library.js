import { existsSync, readdirSync, readFileSync } from "node:fs";
import { parse } from "parse5";
import postcss from "postcss";
import { APP_DIR, COMPONENTS, encode, parseCanvas } from "./canvas.js";
import { addPage, addWidth, canvasName, newCanvas } from "./canvas-edit.js";
import { addRule, classList, dropClass, renameClass } from "./css-edit.js";
import { NAME, SHEETS, layerName, takesStyle } from "./format.js";
import { readClasses } from "./classes.js";
import { addClass, insert, locate, ownStyle, remove, renameClassIn, setAttr, setOwnStyle } from "./html-edit.js";
import { extract, instanceEdits, instanceOf, keyOf, leaf, partsOf, syncAt, syncPage } from "./instances.js";
import { pageSpecs, pagesOf } from "./canvas.js";
import { conditionsOf, copyVariant, rangeOf, readVariant, rerange, setState, statesOf, widthsOf, writeVariants } from "./variants.js";
import { resolveInside } from "./paths.js";
import { autoBase } from "./layers.js";
import { NONE, condAt, parse as parseValue, ranges, serialize } from "./width-value.js";

// The components of a project (D9, D16; docs/formato.md › Componentes): the rules live in
// components.css; each group of the Components canvas is a page GROUPS/<group>.html whose body
// holds one row per component (`<div data-name="<name>">`) with its main (the 1st variation) in
// it; COMPONENTS is the Components canvas, one 320 frame per group. The app owns both.
export const GROUPS = `${APP_DIR}/components`;
export { COMPONENTS };
const SHEET = "components.css";
const WIDTH = 320;

const kids = (n) => (n.childNodes ?? []).filter((c) => c.tagName);
const classesOf = (el) => (el.attrs?.find((a) => a.name === "class")?.value ?? "").split(/\s+/).filter(Boolean);
const read = (root, file) => {
  const abs = resolveInside(root, file);
  return abs && existsSync(abs) ? readFileSync(abs, "utf8") : undefined;
};
export const isGroup = (file) => new RegExp(`^${GROUPS.replace(".", "\\.")}/${NAME}\\.html$`).test(file);

// The component names of components.css: the classes with a rule that are not a part, a variation
// or a state.
export const blocksOf = (css) => classList(css).map((c) => c.name).filter((n) => !/__|--/.test(n) && !n.startsWith("is-"));

// The components with a main on the Components canvas (the ones an instance is locked to, D6;
// one only in components.css, made by hand or by a conversion, has nowhere else to change).
export function mainBlocks(root, css = read(root, SHEET) ?? "") {
  const blocks = blocksOf(css), found = new Set();
  const walk = (n) => kids(n).forEach((k) => (classesOf(k).forEach((c) => blocks.includes(c) && found.add(c)), walk(k)));
  for (const f of groupFiles(root)) walk(parse(read(root, f)));
  return [...found];
}

// The group pages, by file name.
const groupFiles = (root) => {
  const dir = resolveInside(root, GROUPS);
  if (!dir || !existsSync(dir)) return [];
  return readdirSync(dir).map((f) => `${GROUPS}/${f}`).filter(isGroup).sort();
};

// The project's components → {groups: [{name, file, body: its <body>'s class, components: [{name, path, text, instances,
// pages}]}], loose: [{name, instances, pages}]}: each group page's mains in order (`text` what an
// instance is inserted with, `path` the main's in its page), then the components of components.css
// with no main (made by hand or by a conversion). `instances` the elements of the site's pages
// that carry the class, in `pages` pages.
export function readComponents(root) {
  const blocks = blocksOf(read(root, SHEET) ?? "");
  const { classes } = readClasses(root);
  const use = (name) => ({ instances: classes.find((c) => c.name === name)?.used ?? 0, pages: classes.find((c) => c.name === name)?.pages ?? 0 });
  const seen = new Set();
  const groups = groupFiles(root).map((file) => {
    const html = read(root, file);
    const doc = parse(html, { sourceCodeLocationInfo: true });
    const name = html.match(/<title>([^<]*)<\/title>/i)?.[1].trim();
    const components = [];
    const walk = (n, path) => kids(n).forEach((k, i) => {
      const p = [...path, i];
      const block = classesOf(k).find((c) => blocks.includes(c));
      if (block && !seen.has(block)) {
        seen.add(block);
        const variants = rowVariants(html, k.parentNode, p.slice(0, -1), block, blocks).map((v) => ({ ...v, ...use(v.name ? `${block}--${v.name}` : block) }));
        let device = null;
        try {
          device = parseDevice(k.parentNode.attrs?.find((a) => a.name === "data-device")?.value);
        } catch {} // written by hand out of the form: no property shown
        components.push({ name: block, path: p, text: variants[0].text, variants, device, states: statesOf(read(root, SHEET) ?? "", block), ...use(block) });
      } else if (!block) walk(k, p);
    });
    walk(kids(doc)[0], []);
    const body = kids(kids(doc)[0])[1];
    return { name: name || file.slice(GROUPS.length + 1, -5), file, body: body?.attrs.find((x) => x.name === "class")?.value ?? "", components };
  });
  return { groups, loose: blocks.filter((b) => !seen.has(b)).map((name) => ({ name, ...use(name) })) };
}

// A part's name from its layer name (one the app gave without its number: "Text 3" → text), else
// its tag (a heading is a title, a <p> a text…), kebab.
const ROLE = { h1: "title", h2: "title", h3: "title", h4: "title", h5: "title", h6: "title", p: "text", a: "link", img: "image", span: "label", ul: "list", ol: "list", li: "item" };
const partName = (el) => {
  const given = el.attrs.find((a) => a.name === "data-name")?.value;
  const named = autoBase(given) ?? given;
  const kebab = named && named.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return kebab && /^[a-z]/.test(kebab) ? kebab : ROLE[el.tagName] ?? el.tagName;
};

// The element's own base values (at the source; NONE left out) → [[prop, value]].
const baseOf = (html, path) => ownStyle(html, path).decls.map((d) => [d.name, parseValue(d.value)]).filter(([, v]) => !v.foreign && v.base !== NONE).map(([k, v]) => [k, v.base]);

// <base> = the project's root: the main's src/href (copied from a page at the root) and the sheets
// resolve as in the pages.
const groupPage = (title, lang, body) => `<!DOCTYPE html>
<html lang="${encode(lang)}">
<head>
    <meta charset="utf-8">
    <base href="../../">
    <title>${title.replace(/[<&]/g, "")}</title>
${SHEETS.map((s) => `    <link rel="stylesheet" href="${s}">`).join("\n")}
</head>
<body${body}>
    <style>@scope { :scope { display: flex; flex-direction: column; gap: 2rem; padding: 2rem; } }</style>
</body>
</html>
`;

// Creates component `name` from the element at `path` of `page` (Create component): the element
// gets class `name` and each part inside it (partsOf) `name__<part>`; the values they have of
// their own at the source go into those classes' rules in components.css (one rule per part, empty
// when it has none) and leave the elements, which stay as the 1st instance (their values at other
// widths stay, overriding); the main, without those overrides nor ids, is the last row of group
// `group` (its page made with the page's language and body class when new, and a 320 frame for it
// on the Components canvas, made when missing). → {writes: [{file, text}], path, main: {file, path}}.
export function createComponent(root, { page, path, el, name, group = "Components", source }) {
  if (!new RegExp(`^${NAME}$`).test(name ?? "")) throw new Error(`"${name}" is not a component name: lowercase letters, digits and single hyphens`);
  if (name === "is" || name.startsWith("is-")) throw new Error(`"${name}" is a state's name`);
  if (isGroup(page)) throw new Error("a main is a component already");
  if (page.includes("/")) throw new Error("components are made from pages at the project's root, for now");
  const { classes, unruled } = readClasses(root);
  if ([...classes, ...unruled].some((c) => c.name === name)) throw new Error(`.${name} is in the project already`);
  const html = read(root, page);
  if (html === undefined) throw new Error(`no page ${page}`);
  const node = locate(html, path, el);
  if (["html", "head", "body"].includes(node.tagName)) throw new Error(`<${node.tagName}> cannot be a component`);
  const css = read(root, SHEET) ?? "";
  const blocks = blocksOf(css);
  const inside = (n) => n && (classesOf(n).some((c) => blocks.some((b) => c === b || c.startsWith(`${b}__`))) || inside(n.parentNode));
  if (inside(node)) throw new Error(`<${node.tagName}> is inside a component already`);

  // The parts with their paths, in order; names unique within the component.
  const list = [];
  const used = new Set();
  const walk = (n, p, root) => {
    const nested = !root && classesOf(n).some((c) => blocks.includes(c));
    if (!nested) {
      let part = root ? name : `${name}__${partName(n)}`;
      for (let i = 2; used.has(part); i++) part = `${name}__${partName(n)}-${i}`;
      used.add(part);
      list.push({ path: p, part, tag: n.tagName });
    }
    if (nested || leaf(n)) return;
    kids(n).forEach((k, i) => i === 0 && k.tagName === "style" && takesStyle(n) ? null : walk(k, [...p, i], false));
  };
  walk(node, path, true);

  // Their values out (the last first: a <style> gone shifts only what is inside or after it).
  let text = html;
  const rules = new Map(list.map((x) => [x.part, baseOf(html, x.path)]));
  for (const x of [...list].reverse()) {
    for (const [prop] of rules.get(x.part)) text = setOwnStyle(text, x.path, prop, "", { width: source, source }).text;
    text = addClass(text, x.path, x.part).text;
  }
  let sheet = css;
  for (const x of list) sheet = addRule(sheet, { selector: `.${x.part}`, decls: rules.get(x.part).map(([p, v]) => `${p}: ${v}`).join("; "), block: name, layer: layerName(SHEET) });

  // The main: the element as it is now, its parts without their own <style>s (what is left there
  // is this instance's, at other widths; an element inside a leaf or a nested instance keeps its
  // own), and without ids.
  const now = parse(text, { sourceCodeLocationInfo: true });
  const at = (doc, p) => p.reduce((n, i) => n && kids(n)[i], kids(doc)[0]);
  const el2 = at(now, path);
  const { startOffset: s0, endOffset: e0 } = el2.sourceCodeLocation;
  const cuts = [];
  const strip = (n, part) => {
    const first = kids(n)[0];
    if (part && first?.tagName === "style" && takesStyle(n)) {
      const l = first.sourceCodeLocation;
      const lineStart = text.lastIndexOf("\n", l.startOffset - 1);
      const alone = /^[ \t]*$/.test(text.slice(lineStart + 1, l.startOffset)) && /^[ \t]*\n/.test(text.slice(l.endOffset));
      cuts.push(alone ? [lineStart, l.endOffset] : [l.startOffset, l.endOffset]);
    }
    const id = n.sourceCodeLocation?.attrs?.id;
    if (id) cuts.push([id.startOffset - text.slice(0, id.startOffset).match(/\s*$/)[0].length, id.endOffset]);
    const goes = part && !leaf(n);
    kids(n).forEach((k) => k !== first || k.tagName !== "style" ? strip(k, goes && !classesOf(k).some((c) => blocks.includes(c))) : null);
  };
  strip(el2, true);
  let main = cuts.sort((a, b) => b[0] - a[0]).reduce((t, [a, b]) => t.slice(0, a - s0) + t.slice(b - s0), text.slice(s0, e0));
  const ind = text.slice(text.lastIndexOf("\n", s0 - 1) + 1, s0);
  main = main.split("\n").map((l, i) => (i && l.startsWith(ind) ? l.slice(ind.length) : l)).join("\n");

  // The group's page and the canvas.
  const file = `${GROUPS}/${canvasName(group)}.html`;
  if (!resolveInside(root, file) || !resolveInside(root, COMPONENTS)) throw new Error(`${APP_DIR} leads outside the project`);
  const writes = [{ file: page, text }, { file: SHEET, text: sheet }];
  const doc = parse(html);
  const htmlEl = kids(doc)[0];
  const body = kids(htmlEl)[1];
  const attr = (n, a) => n.attrs.find((x) => x.name === a)?.value;
  let gtext = read(root, file);
  if (gtext === undefined) {
    gtext = groupPage(group, attr(htmlEl, "lang") ?? "en", attr(body, "class") ? ` class="${encode(attr(body, "class"))}"` : "");
    const canvas = read(root, COMPONENTS) ?? newCanvas("Components");
    writes.push({ file: COMPONENTS, text: addPage(canvas, file, () => WIDTH, String(WIDTH)) });
  }
  const gbody = kids(kids(parse(gtext))[0])[1];
  const row = `<div data-name="${name}">\n\t${main.replace(/\n/g, "\n\t")}\n</div>`;
  const put = insert(gtext, [1], kids(gbody).length, row);
  writes.push({ file, text: put.text });
  return { writes, path, main: { file, path: [...put.path, 0] } };
}

// What the app put inside a main on the Components canvas (an element inserted, pasted) made a
// part of its component (D16): each element with no key gets `c__<its layer name or role>` (a
// name no class of the sheet has), its own values at the plate's width go into that new rule, as
// Create component does. → {page, html, css} with what changed, or null when nothing did.
export function partify(root, page, html = read(root, page), css = read(root, SHEET) ?? "") {
  const blocks = blocksOf(css);
  const taken = new Set(classList(css).map((c) => c.name));
  let changed = false;
  for (let guard = 0; guard < 200; guard++) {
    const doc = parse(html, { sourceCodeLocationInfo: true });
    let hit;
    const inside = (n, p, block) => {
      if (hit || leaf(n)) return;
      kids(n).forEach((k, i) => {
        if (hit || (i === 0 && k.tagName === "style" && takesStyle(n))) return;
        const key = keyOf(k, block, blocks);
        if (!key) hit = { el: k, path: [...p, i], block };
        else if (key === block || key.startsWith(`${block}__`)) inside(k, [...p, i], block);
      });
    };
    const walk = (n, p) => kids(n).forEach((k, i) => {
      const block = classesOf(k).find((c) => blocks.includes(c));
      block ? inside(k, [...p, i], block) : walk(k, [...p, i]);
    });
    walk(kids(doc)[0], []);
    if (!hit) break;
    let part = `${hit.block}__${partName(hit.el)}`;
    for (let i = 2; taken.has(part); i++) part = `${hit.block}__${partName(hit.el)}-${i}`;
    taken.add(part);
    const decls = baseOf(html, hit.path), spec = specOf(root, page, WIDTH);
    for (const [prop] of decls) html = setOwnStyle(html, hit.path, prop, "", { ...spec, width: spec.source }).text;
    html = addClass(html, hit.path, part).text;
    css = addRule(css, { selector: `.${part}`, decls: decls.map(([p, v]) => `${p}: ${v}`).join("; "), block: hit.block, layer: layerName(SHEET) });
    changed = true;
  }
  return changed ? { page, html, css } : null;
}

// The variations of `block` in its row (the element `row` at `rowPath` of a group page): its
// children with class `block`, in order → [{name (its `block--name`, "" without one), path, parts
// (the keys inside it), text (as an instance is inserted)}].
function rowVariants(html, row, rowPath, block, blocks) {
  return kids(row).map((k, i) => [k, [...rowPath, i]]).filter(([k]) => classesOf(k).includes(block)).map(([k, path]) => ({
    name: classesOf(k).find((c) => c.startsWith(`${block}--`))?.slice(block.length + 2) ?? "",
    path,
    parts: [...new Set(partsOf(k, block, blocks).map((x) => x.key).filter((x) => x === block || x?.startsWith(`${block}__`)))],
    text: extract(html, path, blocks).text,
  }));
}

// Component `block`'s row on the Components canvas → {file, html, row (its path), variants}.
export function variantsOf(root, block) {
  const blocks = blocksOf(read(root, SHEET) ?? "");
  for (const file of groupFiles(root)) {
    const html = read(root, file);
    const doc = parse(html, { sourceCodeLocationInfo: true });
    let hit;
    const walk = (n, path) => kids(n).some((k, i) => (classesOf(k).includes(block) ? ((hit = { el: k, path: [...path, i] }), true) : walk(k, [...path, i])));
    walk(kids(doc)[0], []);
    if (hit) {
      const row = hit.path.slice(0, -1);
      const device = parseDevice(hit.el.parentNode.attrs.find((a) => a.name === "data-device")?.value);
      return { file, html, row, variants: rowVariants(html, hit.el.parentNode, row, block, blocks), device };
    }
  }
  throw new Error(`.${block} has no main on the Components canvas`);
}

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

// A component's Device property (D30), the row's data-device: "Device: Desktop, Mobile 768" →
// {name, values: [{name, width}]}: the first value is the default (no width), each other one a
// range of the component's rules (up to <width>px). null without one.
export function parseDevice(text) {
  const m = String(text ?? "").match(/^\s*([^:]+?)\s*:\s*(.+)$/);
  if (!m) return null;
  const values = m[2].split(",").map((v) => v.trim().match(/^(.*?)(?:\s+(\d+))?$/)).map(([, name, w]) => ({ name: name.trim(), width: w ? Number(w) : null }));
  if (values.some((v) => !v.name) || values[0].width || values.slice(1).some((v) => !v.width)) throw new Error(`"${text}" is not a property: Name: Default, Other 768, …`);
  return { name: m[1], values: values.map((v, i) => (i ? v : { name: v.name, width: null })) };
}
const deviceText = (d) => `${d.name}: ${d.values.map((v) => (v.width ? `${v.name} ${v.width}` : v.name)).join(", ")}`;
// The @media a write at frame `width` goes to: none at the source, else the range of the Device
// value that covers it (the narrowest at or above it) in the component's list: the Device's
// widths and the tops of its rules in `css`.
function mediaAt(device, width, source, css, block) {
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

// A variation name free in `block`: `want` checked, else variant-2, variant-3…
function freeName(block, variants, want) {
  if (want != null) {
    if (!new RegExp(`^${NAME}$`).test(want) || want.startsWith("is-")) throw new Error(`"${want}" is not a variation name: lowercase letters, digits and single hyphens`);
    if (variants.some((v) => v.name === want)) throw new Error(`${block} has the variation ${want} already`);
    return want;
  }
  for (let i = variants.length + 1; ; i++) if (!variants.some((v) => v.name === `variant-${i}`)) return `variant-${i}`;
}

// Every page of the site with class `from` on an element made to have `to` (renameClassIn).
const renamedPages = (root, from, to) => pagesOf(root).map((file) => ({ file, before: read(root, file) })).map(({ file, before }) => ({ file, text: renameClassIn(before, from, to), before })).filter((w) => w.text !== w.before).map(({ file, text }) => ({ file, text }));

// The edits of a component's variations (D16; IPC edit-components), each → {writes: [{file,
// text}], path?: the main to select}:
//   new {block, name?, from?}: a copy of variation `from` (else the last) as the row's last, its
//     rules copied; a component with no variation name first gets `default` (its main and every
//     instance), since a variation's own values need a class of their own.
//   rename {block, from, to}: the class `block--from` named anew in the sheet, the group and the pages.
//   delete {block, name}: a variation no instance uses, not the last one; its rules go.
//   set {page, path, el, variant}: the instance at `path` made of variation `variant` (its class
//     and, if the variation's parts differ, its parts, `sync`).
export function variantEdit(root, op, e) {
  let css = read(root, SHEET) ?? "";
  const blocks = blocksOf(css);
  if (op === "set") {
    const html = read(root, e.page);
    const node = locate(html, e.path, e.el);
    const block = classesOf(node).find((c) => blocks.includes(c));
    if (!block) throw new Error(`<${node.tagName}> is no instance`);
    const v = variantsOf(root, block).variants.find((x) => x.name === e.variant);
    if (!v) throw new Error(`${block} has no variation ${e.variant}`);
    const list = classesOf(node).filter((c) => !c.startsWith(`${block}--`));
    list.splice(list.indexOf(block) + 1, 0, ...(v.name ? [`${block}--${v.name}`] : []));
    const text = syncAt(setAttr(html, e.path, "class", list.join(" ")).text, e.path, v.text, { block, blocks });
    return { writes: [{ file: e.page, text }], path: e.path };
  }
  const { block } = e;
  if (!blocks.includes(block)) throw new Error(`no component .${block}`);
  let { file, html, row, variants } = variantsOf(root, block);
  const writes = [];
  if (op === "new") {
    if (variants.some((v) => !v.name)) {
      if (variants.length > 1) throw new Error(`${block} has a variation with no name`);
      const name = "default";
      html = addClass(html, variants[0].path, `${block}--${name}`).text;
      css = copyVariant(css, { block, from: null, to: name });
      for (const f of pagesOf(root)) {
        const t = read(root, f);
        const doc = parse(t, { sourceCodeLocationInfo: true });
        const paths = [];
        const walk = (n, p) => kids(n).forEach((k, i) => (classesOf(k).includes(block) && !classesOf(k).some((c) => c.startsWith(`${block}--`)) ? paths.push([...p, i]) : walk(k, [...p, i])));
        walk(kids(doc)[0], []);
        if (paths.length) writes.push({ file: f, text: paths.reduce((x, p) => addClass(x, p, `${block}--${name}`).text, t) });
      }
      variants = [{ ...variants[0], name, text: extract(html, variants[0].path, blocks).text }];
    }
    // The row lays its variations one under the other, apart (the app's page, not the site's).
    const gs = specOf(root, file, WIDTH);
    if (!ownStyle(html, row).decls.length) for (const [p, v] of [["display", "grid"], ["gap", "1rem"]]) html = setOwnStyle(html, row, p, v, { ...gs, width: gs.source }).text;
    variants = rowVariants(html, locate(html, row), row, block, blocks);
    const from = variants.find((v) => v.name === (e.from ?? variants.at(-1).name));
    if (!from) throw new Error(`${block} has no variation ${e.from}`);
    const to = freeName(block, variants, e.name);
    const index = variants.at(-1).path.at(-1) + 1;
    const put = insert(html, row, index, from.text);
    const node = locate(put.text, put.path);
    const list = classesOf(node).map((c) => (c === `${block}--${from.name}` ? `${block}--${to}` : c));
    html = setAttr(put.text, put.path, "class", list.join(" ")).text;
    css = copyVariant(css, { block, from: from.name, to });
    writes.push({ file: SHEET, text: css }, { file, text: html });
    return { writes, path: put.path, name: to };
  }
  if (op === "rename") {
    if (!variants.some((v) => v.name === e.from)) throw new Error(`${block} has no variation ${e.from}`);
    const to = freeName(block, variants, e.to);
    const [a, b] = [`${block}--${e.from}`, `${block}--${to}`];
    return { writes: [{ file: SHEET, text: renameClass(css, a, b) }, { file, text: renameClassIn(html, a, b) }, ...renamedPages(root, a, b)] };
  }
  if (op === "device") {
    // The Device property (D30): `text` "Name: Default, Other 768, …" ("" takes it off); the
    // group's plate on the Components canvas gets a frame per width (the default's 1440, wider
    // than them all), so each value is seen and edited in its frame.
    const d = String(e.text ?? "").trim() ? parseDevice(e.text) : null;
    const writes = [{ file, text: setAttr(html, row, "data-device", d && deviceText(d)).text }];
    // Its rules move to the ranges the new list of widths gives them.
    const tops = (x) => (x ? x.values.map((v) => v.width).filter(Boolean) : []);
    const was = locate(html, row).attrs.find((a) => a.name === "data-device")?.value;
    const moved = rerange(css, block, tops(d), was ? tops(parseDevice(was)) : undefined);
    if (moved !== css) writes.push({ file: SHEET, text: moved });
    if (d) {
      let canvas = read(root, COMPONENTS) ?? "";
      const frame = parseCanvas(canvas).frames.find((f) => f.src === file);
      const widths = [Math.max(1440, ...d.values.map((v) => v.width + 1).filter(Boolean)), ...d.values.map((v) => v.width).filter(Boolean)];
      for (const w of widths) if (frame && !parseCanvas(canvas).frames.some((f) => f.src === file && f.width === w)) canvas = addWidth(canvas, { line: frame.line, src: file }, w);
      writes.push({ file: COMPONENTS, text: canvas });
    }
    return { writes };
  }
  if (op === "state") {
    // A state (D23) added to every variation (`on`), or taken off with its values: Hover, Focus,
    // Pressed, Disabled, or a class `is-*`.
    if (!/^(:hover|:focus-visible|:active|:disabled|\.is-[a-z][a-z0-9]*(-[a-z0-9]+)*)$/.test(e.state ?? "")) throw new Error(`"${e.state}" is not a state: :hover, :focus-visible, :active, :disabled or .is-name`);
    const has = statesOf(css, block).includes(e.state);
    if (e.on !== false && has) throw new Error(`${block} has ${e.state} already`);
    if (e.on === false && !has) throw new Error(`${block} has no ${e.state}`);
    return { writes: [{ file: SHEET, text: setState(css, { block, state: e.state, on: e.on !== false }) }] };
  }
  if (op === "delete") {
    const v = variants.find((x) => x.name === e.name && x.name);
    if (!v) throw new Error(`${block} has no variation ${e.name}`);
    if (variants.length < 2) throw new Error(`${block} needs a variation`);
    const { classes } = readClasses(root);
    const used = classes.find((c) => c.name === `${block}--${v.name}`)?.used ?? 0;
    if (used) throw new Error(`${used} instance${used > 1 ? "s use" : " uses"} ${v.name}`);
    return { writes: [{ file: SHEET, text: dropClass(css, `${block}--${v.name}`) }, { file, text: remove(html, v.path).text }] };
  }
  throw new Error(`no variation op "${op}"`);
}

// Every instance on the site's pages made to follow its variation's main as group page `file`
// has them now (`html`; D6, D16): a part new in a main reaches them with the main's content, one
// it lost goes, their text and overrides stay → [{file, text}] of the pages that changed.
export function syncPages(root, file, html = read(root, file), css = read(root, SHEET) ?? "", over = {}) {
  const blocks = blocksOf(css);
  const writes = [];
  for (const page of pagesOf(root).filter((f) => !isGroup(f))) {
    const before = over[page] ?? read(root, page);
    let text = before;
    for (const [block, mainOf] of mainsOf(html, blocks)) if (text.includes(block)) text = syncPage(text, mainOf, { block, blocks });
    if (text !== before) writes.push({ file: page, text });
  }
  return writes;
}

// The mains of group page `html` → Map block → (an instance's classes → its variation's main text, or null).
function mainsOf(html, blocks) {
  const mains = new Map();
  const walk = (n, p) => kids(n).forEach((k, i) => {
    const block = classesOf(k).find((c) => blocks.includes(c));
    if (block && !mains.has(block)) {
      const of = Object.fromEntries(rowVariants(html, k.parentNode, p, block, blocks).map((v) => [v.name, v.text]));
      mains.set(block, (cl) => of[cl.find((c) => c.startsWith(`${block}--`))?.slice(block.length + 2) ?? ""] ?? null);
    } else if (!block) walk(k, [...p, i]);
  });
  walk(kids(parse(html))[0], []);
  return mains;
}

// What the lint leaves to the components, written by hand or by the AI (the app keeps editing;
// the MCP's `check` lists them) → [{file, line, rule, text}] by file and line:
//   instance-shape: an instance not as its variation's main (parts, tags, attributes, order): the
//     app rewrites it at the next change of the main (`syncPages`);
//   part-outside: a part's class (.c__p) on an element inside no .c;
//   component-var: a component's variable (declared on a .c rule) set outside every .c;
//   duplicate-variant: two mains of a component on its group page with the same variation (the
//     second one, as `.c--x.is-on`, is a state: held on the canvas, not drawn as a main).
export function componentProblems(root) {
  const css = read(root, SHEET) ?? "";
  const blocks = blocksOf(css);
  const out = [];
  const add = (file, line, rule, text) => out.push({ file, line, rule, text });
  const lineOf = (html, offset) => html.slice(0, offset).split("\n").length;
  const vars = new Map(); // --name → its component
  try {
    postcss.parse(css).walkDecls(/^--/, (d) => {
      const base = d.parent.selector?.match(/^\.([a-z][a-z0-9-]*?)(?=__|--|[^a-z0-9-]|$)/)?.[1];
      if (blocks.includes(base) && !vars.has(d.prop)) vars.set(d.prop, base);
    });
  } catch {} // a components.css PostCSS cannot read is the lint's
  const pages = pagesOf(root).filter((f) => !isGroup(f)).map((file) => ({ file, html: read(root, file) }));
  for (const { file, html } of pages) {
    const walk = (n, inside) => kids(n).forEach((k) => {
      const cl = classesOf(k);
      const here = new Set([...inside, ...cl.filter((c) => !c.includes("__")).map((c) => c.split("--")[0]).filter((b) => blocks.includes(b))]);
      const line = k.sourceCodeLocation?.startLine ?? 0;
      for (const c of cl) {
        const [b, p] = c.split("__");
        if (p !== undefined && blocks.includes(b) && !here.has(b)) add(file, line, "part-outside", `.${c} is a part of .${b}, on an element inside no .${b}`);
      }
      const own = [kids(k)[0]?.tagName === "style" ? kids(k)[0].childNodes.map((t) => t.value ?? "").join("") : "", k.attrs.find((a) => a.name === "style")?.value ?? ""].join(";");
      for (const [, name] of own.matchAll(/(--[\w-]+)\s*:/g))
        if (vars.has(name) && !here.has(vars.get(name))) add(file, line, "component-var", `${name} is a variable of .${vars.get(name)}, set outside one: set it on the instance's root`);
      walk(k.tagName === "template" ? k.content : k, here);
    });
    walk(parse(html, { sourceCodeLocationInfo: true }), new Set());
  }
  for (const block of mainBlocks(root)) {
    const { file, html, variants } = variantsOf(root, block), names = variants.map((v) => v.name);
    const twice = variants.find((v, j) => names.indexOf(v.name) !== j);
    if (!twice) continue;
    const el = twice.path.reduce((n, i) => kids(n)[i], kids(parse(html, { sourceCodeLocationInfo: true }))[0]);
    add(file, el.sourceCodeLocation?.startLine ?? 0, "duplicate-variant", `.${block}: ${names.filter((x) => x === twice.name).length} mains are the variation "${twice.name || "(no name)"}", instances follow the last; a state (.is-x, :hover) is not a main, another look is a new variant`);
  }
  for (const group of groupFiles(root))
    for (const [block, mainOf] of mainsOf(read(root, group), blocks))
      for (const { file, html } of pages)
        if (html.includes(block))
          for (const [start] of instanceEdits(html, mainOf, { block, blocks }))
            add(file, lineOf(html, start), "instance-shape", `.${block}: not as its main in ${group} (parts, tags, attributes, order); change the shape there, the app rewrites the instance to it`);
  return out.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}

// The layers with no name (F1, D5: a warning, not the format's), on every page and group page →
// [{file, line, rule: "layer-unnamed", text}] by file and line. A layer is an element of <body> that
// draws and is written in the file (not an implicit <tbody>); an instance and what is inside it,
// and a part, take the component's names; inside an <svg> only the <svg> is a layer.
const SKIP = new Set(["style", "script", "template", "noscript", "link", "meta", "br", "wbr", "source", "track", "param"]);
export function unnamedLayers(root) {
  const blocks = blocksOf(read(root, SHEET) ?? "");
  const out = [];
  for (const file of [...pagesOf(root), ...groupFiles(root)]) {
    const html = read(root, file);
    if (html == null) continue;
    const walk = (n) => kids(n).forEach((k) => {
      if (SKIP.has(k.tagName)) return;
      const named = k.attrs.some((a) => a.name === "data-name");
      if (classesOf(k).some((c) => blocks.includes(c.split("__")[0].split("--")[0]))) return; // the component names it and what is inside
      if (!named && k.sourceCodeLocation) out.push({ file, line: k.sourceCodeLocation.startLine, rule: "layer-unnamed", text: `<${k.tagName}${classesOf(k).length ? ` class="${classesOf(k).join(" ")}"` : ""}> has no data-name` });
      if (k.tagName !== "svg") walk(k);
    });
    const body = kids(kids(parse(html, { sourceCodeLocationInfo: true }))[0]).find((k) => k.tagName === "body");
    if (body) walk(body);
  }
  return out.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}

// The instance `node` at `path` of `html` → {block, variant (its row's), variants, blocks}.
function instanceAt(root, html, path, el) {
  const css = read(root, SHEET) ?? "";
  const blocks = blocksOf(css);
  const node = locate(html, path, el);
  const block = classesOf(node).find((c) => blocks.includes(c));
  if (!block) throw new Error(`<${node.tagName}> is no instance`);
  const row = variantsOf(root, block);
  const name = classesOf(node).find((c) => c.startsWith(`${block}--`))?.slice(block.length + 2) ?? "";
  const variant = row.variants.find((v) => v.name === name);
  if (!variant) throw new Error(`${block} has no variation ${name || "with no name"}`);
  return { css, blocks, block, variant, ...row };
}

// The edits of an instance on a page of the site (D6; IPC edit-components, op `instance-<op>`),
// each → {writes: [{file, text}], path?}:
//   reset {page, path, el}: the instance at `path` (its root) as its variation's main again: its
//     texts, its own CSS and attributes go; its layer name, modes, id and other classes stay.
//   variable {page, path, el, source}: each own value of the element at `path` (the instance's
//     root or a part) made a variable of the component (Make component variable, D16):
//     `--<block>[-<part>]-<prop>` declared on the component's root with the component's value
//     (`initial` when it has none), the part's rule reads it with var(); the value, every width's,
//     moves to the instance's root.
//   bake {page, path, el, source}: the variation made in place done (D13): the instance as it
//     is becomes its variation's main (what came in a part, its own values the variation's rules,
//     a width's only through a Device value, else lost), then it goes back to it with nothing
//     of its own, and the other instances of the variation follow (`syncPages`) → {lost}.
export function instanceEdit(root, op, e) {
  const html = read(root, e.page);
  if (html === undefined || isGroup(e.page)) throw new Error(`${e.page} is no page of the site`);
  const i = instanceOf(html, e.path, mainBlocks(root));
  if (!i) throw new Error("not inside an instance");
  const root0 = locate(html, i.path);
  const s = instanceAt(root, html, i.path, { tag: root0.tagName, classes: classesOf(root0) });
  const { block, blocks, variant } = s;
  if (op === "reset") return { writes: [{ file: e.page, text: syncAt(html, i.path, variant.text, { block, blocks, reset: true }) }], path: i.path };
  if (op === "variable") {
    const node = locate(html, e.path, e.el);
    const part = keyOf(node, block, blocks);
    if (!part || (part !== block && !part.startsWith(`${block}__`))) throw new Error(`<${node.tagName}> is no part of ${block}`);
    const spec = specOf(root, e.page, e.source);
    const own = ownStyle(html, e.path).decls.filter((d) => !d.name.startsWith("--") && !parseValue(d.value).foreign);
    if (!own.length) throw new Error("no override to make a variable");
    let [css, text] = [s.css, html];
    const names = s.variants.filter((v) => v.parts.includes(part)).map((v) => v.name);
    const made = [];
    for (const d of own) {
      const name = `--${part.replace("__", "-")}-${d.name}`;
      const all = readVariant(css, { block, variants: s.variants, part }).all[d.name] ?? [];
      for (const v of names) css = writeVariants(css, { block, variants: s.variants, targets: [v], part: block, prop: name, value: all.find((x) => x.variant === v)?.value ?? "initial" });
      css = writeVariants(css, { block, variants: s.variants, targets: names, part, prop: d.name, value: `var(${name})` });
      made.push([name, parseValue(d.value)]);
      text = setOwnStyle(text, e.path, d.name, "", { all: true, source: spec.source }).text;
    }
    // The values on the root, each width's as it was on the element (a <style> the part lost or
    // the root gained shifts only what is inside them).
    for (const [name, v] of made) {
      for (const [w, x] of widthsOfValue(spec, v)) text = setOwnStyle(text, i.path, name, x, { ...spec, width: w }).text;
    }
    return { writes: [{ file: SHEET, text: css }, { file: e.page, text }], path: e.path, names: made.map(([n]) => n) };
  }
  if (op === "bake") return bake(root, e, html, i, s);
  throw new Error(`no instance op "${op}"`);
}

// A page's {widths, source, sense} for a write at a breakpoint: the canvases' list, else just the source.
const specOf = (root, page, source) => pageSpecs(root).specs.get(page) ?? { widths: [source], source, sense: null };
// A parsed value's [width, value] per breakpoint of `spec` (the source's base first; NONE left out).
const widthsOfValue = (spec, v) => {
  const wide = new Map(ranges(spec.widths, spec).map(([w, c]) => [c, w]));
  return [[spec.source, v.base], ...v.at.map(([c, x]) => [wide.get(c), x])].filter(([w, x]) => w != null && x && x !== NONE);
};

// The variations of `block` in group page `html` as it is in memory, its row the parent of `at`.
const rowIn = (html, at, block, blocks) => rowVariants(html, locate(html, at.slice(0, -1)), at.slice(0, -1), block, blocks);

function bake(root, e, html, i, s) {
  const { block, variant, file, device } = s;
  const spec = specOf(root, e.page, e.source);
  let [css, group] = [s.css, s.html];
  const lost = [];
  const span = (t, p) => {
    const n = locate(t, p), l = n.sourceCodeLocation;
    const style = takesStyle(n) && kids(n)[0]?.tagName === "style" ? kids(n)[0].sourceCodeLocation : null;
    return { s: style ? style.endOffset : l.startTag.endOffset, e: l.endTag?.startOffset ?? l.endOffset, ind: t.slice(t.lastIndexOf("\n", l.startOffset - 1) + 1, l.startOffset) };
  };
  // The main's content (after its own <style>, which the app never writes) made the instance's,
  // without the root's <style>: its values go to the root's rule below.
  const from = span(html, i.path), to = span(group, variant.path);
  const inner = html.slice(from.s, from.e).split("\n").map((l, n) => (n && l.startsWith(from.ind) ? to.ind + l.slice(from.ind.length) : l)).join("\n");
  group = group.slice(0, to.s) + inner + group.slice(to.e);
  // What came in, a part (its source values that part's rule).
  const parts = partify(root, file, group, css);
  if (parts) [group, css] = [parts.html, parts.css];
  // A value of the instance's (each width's) written into the variation's rule of `part`.
  const into = (part, prop, text) => {
    const v = parseValue(text);
    if (v.foreign) return void lost.push(`${part} ${prop}`);
    const variants = rowIn(group, variant.path, block, blocksOf(css));
    for (const [w, x] of widthsOfValue(spec, v)) {
      let media = "";
      try {
        media = mediaAt(device, w, spec.source, css, block);
      } catch {
        lost.push(`${part} ${prop} at ${w}`);
        continue;
      }
      css = writeVariants(css, { block, variants, targets: [variant.name], part, prop, value: x, media });
    }
  };
  for (const d of ownStyle(html, i.path).decls) into(block, d.name, d.value);
  // Each part left with values of its own: into its rule, off the element (one at a time: a
  // <style> gone shifts the paths inside it).
  for (let guard = 0; guard < 500; guard++) {
    const blocks = blocksOf(css);
    const doc = parse(group);
    const found = [];
    const walk = (n, p, top) => {
      const key = keyOf(n, block, blocks);
      if (!top && (key === block || key?.startsWith(`${block}__`)) && ownStyle(group, p).decls.length) found.push({ p, key });
      if (!top && key && key !== block && !key.startsWith(`${block}__`)) return; // a nested instance keeps its own
      if (!leaf(n)) kids(n).forEach((k, j) => (j === 0 && k.tagName === "style" && takesStyle(n) ? null : walk(k, [...p, j], false)));
    };
    walk(variant.path.reduce((n, k) => kids(n)[k], kids(doc)[0]), variant.path, true);
    const hit = found[0];
    if (!hit) break;
    for (const d of ownStyle(group, hit.p).decls) into(hit.key, d.name, d.value), (group = setOwnStyle(group, hit.p, d.name, "", { ...specOf(root, file, WIDTH), all: true }).text);
  }
  const blocks = blocksOf(css);
  const done = rowIn(group, variant.path, block, blocks).find((x) => x.path.join() === variant.path.join());
  const page = syncAt(html, i.path, done.text, { block, blocks, reset: true });
  // The other instances of the variation follow, on every page (this one as just written).
  const writes = [{ file: SHEET, text: css }, { file, text: group }, { file: e.page, text: page }];
  for (const w of syncPages(root, file, group, css, { [e.page]: page })) w.file === e.page ? (writes[2].text = w.text) : writes.push(w);
  return { writes, path: i.path, lost };
}
