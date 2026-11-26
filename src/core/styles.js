import postcss from "postcss";
import { readFileSync } from "node:fs";
import { addRule, removeDeclaration, setDeclaration } from "./css-edit.js";
import { NAME, layerName } from "./format.js";
import { readClasses, classEdit } from "./classes.js";
import { addClass, locate, ownStyle, removeClass, setOwnStyle } from "./html-edit.js";
import { resolveInside } from "./paths.js";
import { KINDS, kindOf } from "./style-kinds.js";
import { NONE, parse } from "./width-value.js";

// The Styles (D2, D17): plain classes of styles.css, each a preset of one section of the panel.
const SHEET = "styles.css";
const read = (root, file) => readFileSync(resolveInside(root, file), "utf8");

// The Styles of the project → [{name, kind, decls: [{name, value}], line, used, pages}]: one per
// plain-class rule of styles.css, `kind` its section (null when its properties mix sections),
// `used` the elements of `pages` pages that carry it.
export function readStyles(root) {
  const { classes } = readClasses(root);
  const out = [];
  postcss.parse(read(root, SHEET)).walkRules((r) => {
    const name = r.selector.match(new RegExp(`^\\.(${NAME})$`))?.[1];
    if (!name || r.parent.type !== "atrule" || r.parent.name !== "layer") return;
    const decls = r.nodes.filter((d) => d.type === "decl").map((d) => ({ name: d.prop, value: d.value }));
    const c = classes.find((x) => x.name === name);
    out.push({ name, kind: kindOf(decls.map((d) => d.name)), decls, line: r.source.start.line, used: c?.used ?? 0, pages: c?.pages ?? 0 });
  });
  return out;
}

// The element's own base value of each property ({name: value}, the source's; NONE left out).
const baseOf = (html, path) => Object.fromEntries(ownStyle(html, path).decls.map((d) => [d.name, parse(d.value)]).filter(([, v]) => !v.foreign && v.base !== NONE).map(([k, v]) => [k, v.base]));

// One edit of the Styles → {writes: [{file, text}], path?, shift?}: the files to write together
// (one undo step), and where the element is after it (`shift` as setOwnStyle: its <style> came or went).
//   create  {page, path, el, kind, name, source}: the element's own `kind` values at the source go
//           into `.name` in styles.css and leave the element, which gets the class (its values at
//           other widths stay, overriding).
//   apply   {page, path, el, name}: the class on the element, in place of its Style of the same kind.
//   detach  {page, path, el, name, source}: the Style's declarations copied into the element's own
//           base where it has none, and the class taken off.
//   set     {name, prop, value}: one declaration of the Style ("" takes it off); only its section's.
//   rename  {name, to} in styles.css and every page; drop {name}: only a Style no element uses.
export function styleEdit(root, { op, page, path, el, kind, name, to, source, prop, value }) {
  const styles = readStyles(root);
  const style = styles.find((s) => s.name === name);
  if (op !== "create" && !style) throw new Error(`.${name} is not a Style`);
  if (["rename", "drop"].includes(op)) return { writes: classEdit(root, { op, name, to }) };
  const css = read(root, SHEET);
  if (op === "set") {
    if (!KINDS[style.kind]?.includes(prop)) throw new Error(`${prop} is not of ${style.kind ?? "this Style"}'s section`);
    const edit = { selector: `.${name}`, prop, value };
    return { writes: [{ file: SHEET, text: String(value ?? "").trim() ? setDeclaration(css, edit) : removeDeclaration(css, edit) }] };
  }
  const html = read(root, page);
  const node = locate(html, path, el);
  const has = (node.attrs.find((a) => a.name === "class")?.value ?? "").split(/\s+/).filter(Boolean);
  const tag = node.tagName;
  let text = html, shift = 0;
  const own = (prop, v) => {
    const r = setOwnStyle(text, path, prop, v, { width: source, source });
    (text = r.text), (shift += r.shift);
  };
  // The Styles of `kind` on the element other than `keep`, off.
  const others = (k, keep) => {
    for (const s of styles) if (s.kind === k && s.name !== keep && has.includes(s.name)) text = removeClass(text, path, s.name).text;
  };
  let sheet = null;
  if (op === "create") {
    if (!new RegExp(`^${NAME}$`).test(name ?? "")) throw new Error(`"${name}" is not a Style name: lowercase letters, digits and single hyphens`);
    const { classes, unruled } = readClasses(root);
    if ([...classes, ...unruled].some((c) => c.name === name)) throw new Error(`.${name} is in the project already`);
    if (!KINDS[kind]) throw new Error(`no section "${kind}"`);
    const base = baseOf(html, path);
    const picks = KINDS[kind].filter((p) => p in base);
    if (!picks.length) throw new Error(`<${tag}> has no ${kind} value of its own at the source`);
    sheet = addRule(css, { selector: `.${name}`, decls: picks.map((p) => `${p}: ${base[p]}`).join("; "), block: name, layer: layerName(SHEET) });
    for (const p of picks) own(p, "");
    others(kind, name);
    text = addClass(text, path, name).text;
  } else if (op === "apply") {
    if (!style.kind) throw new Error(`.${name} mixes sections`);
    if (has.includes(name)) throw new Error(`<${tag}> has .${name} already`);
    others(style.kind, name);
    text = addClass(text, path, name).text;
  } else if (op === "detach") {
    if (!has.includes(name)) throw new Error(`<${tag}> has no .${name}`);
    const base = baseOf(html, path);
    for (const d of style.decls) if (!(d.name in base)) own(d.name, d.value);
    text = removeClass(text, path, name).text;
  } else throw new Error(`no Style op "${op}"`);
  return { writes: [...(sheet ? [{ file: SHEET, text: sheet }] : []), { file: page, text }], path, shift };
}
