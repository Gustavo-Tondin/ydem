import { parse } from "parse5";
import { COMPONENTS, parseCanvas, addWidth, pagesOf } from "../canvas/index.js";
import { designFiles } from "../design/index.js";
import { dropClass, readClasses, renameClass } from "../sheets/index.js";
import { NAME } from "../check/index.js";
import { addClass, insert, locate, ownStyle, remove, renameClassIn, setAttr, setOwnStyle } from "../document/index.js";
import { extract, syncAt } from "./instances.js";
import { copyVariant, rerange, setState, statesOf } from "./variants.js";
import { SHEET, WIDTH, blocksOf, classesOf, kids, read, rowVariants, specOf, variantsOf } from "./group.js";
import { deviceText, parseDevice } from "../format/index.js";

// A variation name free in `block`: `want` checked, else variant-2, variant-3…
function freeName(block, variants, want) {
  if (want != null) {
    if (!new RegExp(`^${NAME}$`).test(want) || want.startsWith("is-")) throw new Error(`"${want}" is not a variation name: lowercase letters, digits and single hyphens`);
    if (variants.some((v) => v.name === want)) throw new Error(`${block} has the variation ${want} already`);
    return want;
  }
  for (let i = variants.length + 1; ; i++) if (!variants.some((v) => v.name === `variant-${i}`)) return `variant-${i}`;
}

// The site's pages and the design canvases: where a component's instances are.
const drawn = (root) => [...pagesOf(root), ...designFiles(root)];
// Every page of the site and design canvas with class `from` on an element made to have `to` (renameClassIn).
const renamedPages = (root, from, to) => drawn(root).map((file) => ({ file, before: read(root, file) })).map(({ file, before }) => ({ file, text: renameClassIn(before, from, to), before })).filter((w) => w.text !== w.before).map(({ file, text }) => ({ file, text }));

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
      for (const f of drawn(root)) {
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
