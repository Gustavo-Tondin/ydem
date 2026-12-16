import { parse } from "parse5";
import { APP_DIR, COMPONENTS, GROUPS, encode, addPage, canvasName, newCanvas } from "../canvas/index.js";
import { addRule, classList, readClasses } from "../sheets/index.js";
import { NAME, layerName } from "../check/index.js";
import { addClass, insert, locate, ownStyle, setOwnStyle, takesStyle } from "../document/index.js";
import { keyOf, leaf } from "./instances.js";
import { SHEET, WIDTH, blocksOf, classesOf, isGroup, kids, read, specOf } from "./group.js";
import { resolveInside } from "../kit/index.js";
import { autoBase, NONE, SHEETS, parse as parseValue } from "../format/index.js";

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
    <style>@scope { :scope { display: flex; flex-direction: column; gap: 32px; padding: 32px; } }</style>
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
