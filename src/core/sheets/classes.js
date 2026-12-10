import { classList, dropClass, renameClass } from "./css-edit.js";
import { renameClassIn } from "../document/index.js";
import { listFiles, readText } from "../kit/index.js";
import { pagesOf } from "../canvas/index.js";
import { designFiles } from "../design/index.js";

// The classes of the project, read from the files (not rendered): `classes` = each class a .css
// or a page's <style> names, first file wins, with {name, file, line, note, files, used, pages,
// js}: `files` every sheet that names it (a page for its <style>), `note` its component note
// (`classList`), `used` elements carry it in a class="" of `pages` .html, `js` the first .js or
// page whose script names it (classList.add("is-open") and the like), else false; `unruled` =
// classes of the pages no CSS names, as {name, used, pages}. A CSS PostCSS cannot parse is a warning.
export function readClasses(root) {
  const read = (file) => readText(root, file);
  const pages = [...pagesOf(root), ...designFiles(root)].map((file) => ({ file, text: read(file) }));
  const inner = (text, tag) => [...text.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "gi"))];
  const sheets = [...listFiles(root, ".css").map((file) => ({ file, css: read(file), from: 0 })),
    ...pages.flatMap(({ file, text }) => inner(text, "style").map((m) => ({ file, css: m[1], from: text.slice(0, m.index + m[0].indexOf(">")).split("\n").length - 1 })))];
  const ruled = new Map();
  const warnings = [];
  for (const { file, css, from } of sheets) {
    try {
      for (const c of classList(css)) {
        const r = ruled.get(c.name) ?? ruled.set(c.name, { name: c.name, file, line: c.line + from, note: c.note, files: [] }).get(c.name);
        r.files.includes(file) || r.files.push(file);
      }
    } catch (err) {
      warnings.push(`${file}: ${err.reason ?? err.message}${err.line ? ` (line ${err.line + from})` : ""}`);
    }
  }
  const carried = new Map(); // name → {used, pages: Set}
  for (const { file, text } of pages)
    for (const [, a, b] of text.replace(/<!--[\s\S]*?-->/g, "").matchAll(/\sclass\s*=\s*(?:"([^"]*)"|'([^']*)')/gi))
      for (const name of new Set((a ?? b).split(/\s+/).filter(Boolean))) {
        const c = carried.get(name) ?? carried.set(name, { used: 0, pages: new Set() }).get(name);
        c.used++;
        c.pages.add(file);
      }
  // Names inside the scripts' strings: each word ("is-open", "a b") and each .class of a selector.
  const named = new Map(); // name → first file
  const scripts = [...listFiles(root, ".js").map((file) => ({ file, js: read(file) })), ...pages.flatMap(({ file, text }) => inner(text, "script").map((m) => ({ file, js: m[1] })))];
  for (const { file, js } of scripts)
    for (const [, , s] of js.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g))
      for (const w of [...s.split(/\s+/), ...[...s.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1])]) named.has(w) || named.set(w, file);
  const count = (name) => ({ used: carried.get(name)?.used ?? 0, pages: carried.get(name)?.pages.size ?? 0 });
  return {
    classes: [...ruled.values()].map((c) => ({ ...c, ...count(c.name), js: named.get(c.name) ?? false })),
    unruled: [...carried.keys()].filter((n) => !ruled.has(n)).map((name) => ({ name, ...count(name) })),
    warnings,
  };
}

// The Assets tab's edit of class `name` in the project: "rename" to `to` in every .css and every
// page's class="", "drop" its rules from every .css (an unused one only, D11) → [{file, text}] to
// write, the files that change. Refused: a name a script holds (the script would not follow), one
// a page's <style> names (not handled), a `to` the project has already (that is a merge).
export function classEdit(root, { op, name, to }) {
  const { classes, unruled } = readClasses(root);
  const c = classes.find((x) => x.name === name);
  if (!c) throw new Error(`no rule names .${name}`);
  if (c.js) throw new Error(`.${name} is in a script of ${c.js}: change it there`);
  const page = c.files.find((f) => !f.endsWith(".css"));
  if (page) throw new Error(`.${name} is in a <style> of ${page}`);
  if (op === "drop" && c.used) throw new Error(`.${name} is used on ${c.used} element${c.used > 1 ? "s" : ""}`);
  if (op === "rename" && [...classes, ...unruled].some((x) => x.name === to)) throw new Error(`.${to} is in the project already`);
  const edits = op === "rename" ? [[listFiles(root, ".css"), (t) => renameClass(t, name, to)], [[...pagesOf(root), ...designFiles(root)], (t) => renameClassIn(t, name, to)]]
    : op === "drop" ? [[listFiles(root, ".css"), (t) => dropClass(t, name)]] : null;
  if (!edits) throw new Error(`no class op "${op}"`);
  return edits.flatMap(([files, edit]) => files.map((file) => {
    const text = readText(root, file), next = edit(text);
    return next !== text && { file, text: next };
  })).filter(Boolean);
}
