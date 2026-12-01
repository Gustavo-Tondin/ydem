import postcss from "postcss";
import { existsSync, readFileSync } from "node:fs";
import { addRule, removeDeclaration, setDeclaration } from "./css-edit.js";
import { locate, setAttr, setAttrAll } from "./html-edit.js";
import { listFiles, resolveInside } from "./paths.js";
import { RESERVED, ruleMode } from "./tokens.js";

// Variables in collections, each with its modes (D20), all in tokens.css:
//   :root, [data-c="m"] { --x: … }   collection c, m its default mode (the first column): every
//                                     variable of c with its default value
//   [data-c="m"] { --x: … }           another mode of c: only the values it changes
//   :root { --x: … }                  variables of no collection (one mode). A [data-c] with no
//                                     default rule of its own (a converted site's) takes the
//                                     variables it changes, and their default, from here.
// A container in mode m of c carries data-c="m"; its children follow until one picks its own, and
// the default being named is what lets one inside another mode go back to it.
const SHEET = "tokens.css";
const IS_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

// A rule's `color` declaration (D8: the text colour of the mode), if it has one.
const colorOf = (rule) => rule?.nodes?.find((d) => d.type === "decl" && d.prop === "color");

const bodyOf = (sheet) => sheet.nodes.find((n) => n.type === "atrule" && n.name === "layer" && n.nodes) ?? sheet;

// The collections of a tokens.css → [{name, modes: [{name, base, selector, line}], vars: [{name,
// values: {mode: {value, line}}}]}], in the file's order; the default mode first (`base`), named ""
// when the collection has no default rule (it is the :root); the collection "" = the :root's
// variables of no collection. Only the rules at the top of the sheet's @layer: a value per width
// (@media) is no mode.
export function collections(css) {
  const out = new Map();
  const get = (name) => out.get(name) ?? out.set(name, { name, modes: [], vars: [] }).get(name);
  const put = (c, name, mode, d) => {
    const v = c.vars.find((x) => x.name === name) ?? (c.vars.push({ name, values: {} }), c.vars.at(-1));
    v.values[mode] = d;
  };
  const root = []; // the :root's declarations: {name, value, line}
  for (const r of bodyOf(postcss.parse(css)).nodes) {
    const m = r.type === "rule" && ruleMode(r.selector);
    if (!m) continue;
    const decls = r.nodes.filter((d) => d.type === "decl" && d.prop.startsWith("--")).map((d) => ({ name: d.prop, value: d.value, line: d.source.start.line }));
    if (!m.collection) {
      root.push(...decls);
      continue;
    }
    const c = get(m.collection);
    if (!c.modes.some((x) => x.name === m.mode)) c.modes[m.base ? "unshift" : "push"]({ name: m.mode, base: m.base, selector: r.selector, line: r.source.start.line });
    for (const d of decls) put(c, d.name, m.mode, { value: d.value, line: d.line });
  }
  const claimed = new Set();
  for (const c of out.values()) {
    if (c.modes[0].base) continue;
    c.modes.unshift({ name: "", base: true, selector: ":root", line: null });
    for (const v of c.vars) {
      const d = root.findLast((x) => x.name === v.name);
      if (d) (v.values[""] = { value: d.value, line: d.line }), claimed.add(v.name);
    }
  }
  const rest = root.filter((d) => !claimed.has(d.name));
  if (rest.length || (root.length === 0 && out.size === 0 && /:root/.test(css))) {
    const c = { name: "", modes: [{ name: "", base: true, selector: ":root", line: null }], vars: [] };
    for (const d of rest) put(c, d.name, "", { value: d.value, line: d.line });
    out.set("", c);
  }
  return [...out.values()].sort((a, b) => (a.name ? 1 : 0) - (b.name ? 1 : 0));
}

// `selector { decls }` as addRule writes it into `css` (the file's indentation), detached to be placed.
const newRule = (css, selector, decls) => bodyOf(postcss.parse(addRule(css, { selector, decls, block: "\0", layer: "tokens" }))).nodes.findLast((r) => r.type === "rule").remove();

const read = (root, file) => readFileSync(resolveInside(root, file), "utf8");
const pages = (root) => listFiles(root, ".html").map((file) => ({ file, html: read(root, file) }));

// The collections of the project and how many containers each mode has: {collections, used:
// {"c=m": n}} (every data-c="m" of its pages); a folder with no tokens.css (out of the format) has none.
export function readModes(root) {
  if (!existsSync(resolveInside(root, SHEET))) return { collections: [], used: {} };
  const list = collections(read(root, SHEET));
  const used = {};
  for (const { html } of pages(root))
    for (const c of list.filter((c) => c.name))
      for (const m of c.modes.filter((m) => m.name)) {
        const n = setAttrAll(html, `data-${c.name}`, m.name, m.name).count;
        if (n) used[`${c.name}=${m.name}`] = (used[`${c.name}=${m.name}`] ?? 0) + n;
      }
  return { collections: list, used };
}

// One edit of the variables → {writes: [{file, text}]}, written together (one undo step):
//   set        {collection, mode, name, value}: one cell, a line of tokens.css; "" takes a mode's
//              own value off (the cell shows the default's again); the default holds every variable.
//   variable   {collection, name, value}: a new variable (a row), its value in the default.
//   collection {name, mode}: a new collection, `mode` its default, with no variable yet.
//   mode       {collection, name, from?}: a new mode (a column) after the collection's last;
//              with `from` (Duplicate) every value of that mode copied into it.
//   rename     {collection, mode, to}: the mode's name in tokens.css and in every page's data-c;
//              the unnamed default of a converted site becomes `:root, [data-c="to"]` with them.
//   default    {collection, mode}: `mode` becomes the default (Make default), its rule holding
//              every variable; the old default a mode with all its values.
//   drop       {collection, mode}: a mode that is not the default, and every data-c="mode" of the pages.
//   element    {page, path, el, collection, mode}: data-c="mode" on the element ("" or null takes it
//              off: Auto, the parent's mode).
export function modeEdit(root, { op, collection = "", mode = "", name, value, to, from, page, path, el }) {
  const css = read(root, SHEET);
  const list = collections(css);
  const tokens = (text) => [{ file: SHEET, text }];
  if (op === "collection") {
    if (!IS_NAME.test(name ?? "") || RESERVED.has(name)) throw new Error(`"${name}" is not a collection name: lowercase letters, digits and single hyphens`);
    if (!IS_NAME.test(mode)) throw new Error(`"${mode}" is not a mode name`);
    if (list.some((c) => c.name === name)) throw new Error(`there is a collection "${name}" already`);
    // After the last rule of variables, above the reset.
    const sheet = postcss.parse(css);
    const last = bodyOf(sheet).nodes.findLast((r) => r.type === "rule" && ruleMode(r.selector));
    const made = newRule(css, `:root, [data-${name}="${mode}"]`, "");
    last ? bodyOf(sheet).insertAfter(last, made) : bodyOf(sheet).prepend(made);
    return { writes: tokens(sheet.toString()) };
  }
  const c = list.find((x) => x.name === collection);
  if (!c) throw new Error(`no collection "${collection}"`);
  const m = c.modes.find((x) => x.name === mode);
  const def = c.modes[0];
  const attr = `data-${c.name}`;
  if (op === "element") {
    if (!c.name) throw new Error("the variables of no collection have no mode");
    if (mode && !m?.name) throw new Error(`${c.name} has no mode "${mode}"`);
    const html = read(root, page);
    locate(html, path, el);
    return { writes: [{ file: page, text: setAttr(html, path, attr, mode || null).text }] };
  }
  if (op === "variable") {
    if (!/^--[a-z][\w-]*$/i.test(name ?? "")) throw new Error(`"${name}" is not a variable name (--name)`);
    if (list.some((x) => x.vars.some((v) => v.name === name))) throw new Error(`${name} is a variable already`);
    if (c.name && !def.name) throw new Error(`name the default mode of ${c.name} first`);
    if (!String(value ?? "").trim()) throw new Error(`${name} needs a value`);
    return { writes: tokens(setDeclaration(css, { selector: def.selector, prop: name, value })) };
  }
  if (op === "mode") {
    if (!c.name) throw new Error("the variables of no collection have one mode");
    if (!IS_NAME.test(name ?? "")) throw new Error(`"${name}" is not a mode name: lowercase letters, digits and single hyphens`);
    if (c.modes.some((x) => x.name === name)) throw new Error(`${c.name} has a mode "${name}" already`);
    const src = from === undefined ? null : c.modes.find((x) => x.name === from);
    if (from !== undefined && !src) throw new Error(`${c.name} has no mode "${from}"`);
    const sheet = postcss.parse(css);
    // The default's `color` (D8) too: the text in the new mode takes its colour.
    const color = colorOf(bodyOf(sheet).nodes.find((r) => r.type === "rule" && r.selector === def.selector));
    const decls = [...(color ? [`color: ${color.value}`] : []), ...(src ? c.vars.flatMap((v) => ((x) => (x ? [`${v.name}: ${x.value}`] : []))(v.values[src.name] ?? v.values[def.name])) : [])].join("; ");
    const last = bodyOf(sheet).nodes.findLast((r) => r.type === "rule" && ruleMode(r.selector)?.collection === c.name);
    // addRule writes it at the end of the layer, in the file's indentation: moved after the collection's last rule.
    bodyOf(sheet).insertAfter(last, newRule(css, `[data-${c.name}="${name}"]`, decls));
    return { writes: tokens(sheet.toString()) };
  }
  if (!m) throw new Error(`${c.name || "the variables"} has no mode "${mode}"`);
  if (op === "set") {
    if (!c.vars.some((v) => v.name === name)) throw new Error(`${name} is not a variable of ${c.name || "no collection"}`);
    const blank = !String(value ?? "").trim();
    if (blank && m.base) throw new Error("the default mode holds every variable");
    if (blank && !c.vars.find((v) => v.name === name).values[m.name]) return { writes: [] };
    const edit = { selector: m.selector, prop: name, value };
    return { writes: tokens(blank ? removeDeclaration(css, edit) : setDeclaration(css, edit)) };
  }
  if (!c.name) throw new Error("the variables of no collection have one mode");
  // Every page's data-c="from" made data-c="to" (null takes it off).
  const inPages = (from, to) => pages(root).flatMap(({ file, html }) => {
    const r = setAttrAll(html, attr, from, to);
    return r.count ? [{ file, text: r.text }] : [];
  });
  const sheet = postcss.parse(css);
  // A mode's rule by what it is (the lint allows one per mode); a line can hold several rules.
  const ruleOf = (x) => bodyOf(sheet).nodes.find((r) => r.type === "rule" && ((m) => m && m.collection === c.name && m.mode === x.name && m.base === x.base)(ruleMode(r.selector)));
  if (op === "rename") {
    if (!IS_NAME.test(to ?? "")) throw new Error(`"${to}" is not a mode name: lowercase letters, digits and single hyphens`);
    if (c.modes.some((x) => x.name === to)) throw new Error(`${c.name} has a mode "${to}" already`);
    if (!m.name) {
      // The :root's values of the collection leave it for a default rule of its own, before its first mode.
      // A variable another collection also takes its default from stays on the :root too.
      const shared = new Set(list.filter((x) => x !== c && x.name && !x.modes[0].name).flatMap((x) => x.vars.filter((v) => v.values[""]).map((v) => v.name)));
      let text = css;
      for (const v of c.vars) if (v.values[""] && !shared.has(v.name)) text = removeDeclaration(text, { selector: ":root", prop: v.name });
      const s = postcss.parse(text);
      const first = bodyOf(s).nodes.find((r) => r.type === "rule" && ruleMode(r.selector)?.collection === c.name);
      // Its modes' `color` (D8) too: a child set back to the default takes the default's text colour.
      const color = bodyOf(s).nodes.filter((r) => r.type === "rule" && ruleMode(r.selector)?.collection === c.name).map(colorOf).find(Boolean);
      const decls = [...(color ? [`color: ${color.value}`] : []), ...c.vars.filter((v) => v.values[""]).map((v) => `${v.name}: ${v.values[""].value}`)];
      bodyOf(s).insertBefore(first, newRule(text, `:root, [data-${c.name}="${to}"]`, decls.join("; ")));
      return { writes: tokens(s.toString()) };
    }
    ruleOf(m).selector = m.base ? `:root, [data-${c.name}="${to}"]` : `[data-${c.name}="${to}"]`;
    return { writes: [...tokens(sheet.toString()), ...inPages(m.name, to)] };
  }
  if (op === "default") {
    if (m.base) return { writes: [] };
    if (!def.name) throw new Error(`name the default mode of ${c.name} first`);
    const [a, b] = [ruleOf(def), ruleOf(m)];
    a.selector = `[data-${c.name}="${def.name}"]`;
    b.selector = `:root, [data-${c.name}="${m.name}"]`;
    // The new default holds every variable: the old default's value where it had none.
    for (const v of c.vars) if (!v.values[m.name] && v.values[def.name]) b.append({ prop: v.name, value: v.values[def.name].value });
    if (!colorOf(b) && colorOf(a)) b.prepend(colorOf(a).clone());
    // First of its collection: a later rule of the same weight would win on an element that has
    // both (an <html> in the old default, the canvas's preview).
    if (b !== a) a.before(b), (b.raws.before = a.raws.before), (a.raws.before = `\n\n${a.raws.before.match(/[^\S\n]*$/)[0]}`);
    return { writes: tokens(sheet.toString()) };
  }
  if (op === "drop") {
    if (m.base) throw new Error("the default mode cannot be deleted");
    ruleOf(m).remove();
    return { writes: [...tokens(sheet.toString()), ...inPages(m.name, null)] };
  }
  throw new Error(`no op "${op}" for the variables`);
}
