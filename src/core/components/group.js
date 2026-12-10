import { parse } from "parse5";
import { GROUPS, pageSpecs, pagesOf } from "../canvas/index.js";
import { classList, readClasses } from "../sheets/index.js";
import { NAME } from "../check/index.js";
import { locate } from "../document/index.js";
import { extract, partsOf, syncPage } from "./instances.js";
import { statesOf } from "./variants.js";
import { exists, listDir, readText } from "../kit/index.js";
import { NONE, parseDevice, ranges } from "../format/index.js";
import { designFiles } from "../design/index.js";

// The components of a project (D9, D16; docs/formato.md › Componentes): the rules live in
// components.css; each group of the Components canvas is a page GROUPS/<group>.html whose body
// holds one row per component (`<div data-name="<name>">`) with its main (the 1st variation) in
// it; COMPONENTS is the Components canvas, one 320 frame per group. The app owns both. This file
// reads them; the edits are create.js, main-style.js, variant-edit.js and instance-edit.js.
export const SHEET = "components.css";
export const WIDTH = 320;

export const kids = (n) => (n.childNodes ?? []).filter((c) => c.tagName);
export const classesOf = (el) => (el.attrs?.find((a) => a.name === "class")?.value ?? "").split(/\s+/).filter(Boolean);
export const read = (root, file) => (exists(root, file) ? readText(root, file) : undefined);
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
export const groupFiles = (root) => {
  return listDir(root, GROUPS).map((e) => `${GROUPS}/${e.name}`).filter(isGroup).sort();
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

// The variations of `block` in its row (the element `row` at `rowPath` of a group page): its
// children with class `block`, in order → [{name (its `block--name`, "" without one), path, parts
// (the keys inside it), text (as an instance is inserted)}].
export function rowVariants(html, row, rowPath, block, blocks) {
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

// Every instance on the site's pages and the design canvases made to follow its variation's main
// as group page `file` has them now (`html`; D6, D16): a part new in a main reaches them with the main's content, one
// it lost goes, their text and overrides stay → [{file, text}] of the pages that changed.
export function syncPages(root, file, html = read(root, file), css = read(root, SHEET) ?? "", over = {}) {
  const blocks = blocksOf(css);
  const writes = [];
  for (const page of [...pagesOf(root).filter((f) => !isGroup(f)), ...designFiles(root)]) {
    const before = over[page] ?? read(root, page);
    let text = before;
    for (const [block, mainOf] of mainsOf(html, blocks)) if (text.includes(block)) text = syncPage(text, mainOf, { block, blocks });
    if (text !== before) writes.push({ file: page, text });
  }
  return writes;
}

// The mains of group page `html` → Map block → (an instance's classes → its variation's main text, or null).
export function mainsOf(html, blocks) {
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

// A page's {widths, source, sense} for a write at a breakpoint: the canvases' list, else just the source.
export const specOf = (root, page, source) => pageSpecs(root).specs.get(page) ?? { widths: [source], source, sense: null };
// A parsed value's [width, value] per breakpoint of `spec` (the source's base first; NONE left out).
export const widthsOfValue = (spec, v) => {
  const wide = new Map(ranges(spec.widths, spec).map(([w, c]) => [c, w]));
  return [[spec.source, v.base], ...v.at.map(([c, x]) => [wide.get(c), x])].filter(([w, x]) => w != null && x && x !== NONE);
};

// The variations of `block` in group page `html` as it is in memory, its row the parent of `at`.
export const rowIn = (html, at, block, blocks) => rowVariants(html, locate(html, at.slice(0, -1)), at.slice(0, -1), block, blocks);
