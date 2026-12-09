import { parse } from "parse5";
import { takesStyle } from "../check/index.js";
import { locate, ownStyle, setOwnStyle } from "../document/index.js";
import { instanceOf, keyOf, leaf, syncAt } from "./instances.js";
import { readVariant, writeVariants } from "./variants.js";
import { SHEET, WIDTH, blocksOf, classesOf, isGroup, kids, mainBlocks, read, rowIn, specOf, syncPages, variantsOf, widthsOfValue } from "./group.js";
import { partify } from "./create.js";
import { mediaAt } from "./main-style.js";
import { parse as parseValue } from "../format/index.js";

// The instance at `path` of `page` a variation is made in place from (D13): its block and the
// variation it shows (undefined: the default), or throws when it is none.
export function variationFrom(root, { page, path, el }) {
  locate(read(root, page) ?? "", path, el);
  const block = el.classes.find((c) => blocksOf(read(root, SHEET) ?? "").includes(c));
  if (!block) throw new Error(`<${el.tag}> is no instance`);
  return { block, from: el.classes.find((c) => c.startsWith(`${block}--`))?.slice(block.length + 2) };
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
