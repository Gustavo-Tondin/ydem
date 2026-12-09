// The boundaries of docs/arquitetura.md, read from the source itself. Each rule lists today's
// offenders by path (`EXCEPT`): the test fails when a new one appears and when a listed one is
// gone, so the lists only shrink, and the session that moves a file renames its line.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { test } from "node:test";

const repo = resolve(import.meta.dirname, "../..");
const rel = (f) => relative(repo, f);
const walk = (dir, ...ext) => readdirSync(join(repo, dir), { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile() && ext.some((e) => d.name.endsWith(e))).map((d) => join(d.parentPath, d.name));
const text = new Map();
const read = (f) => text.get(f) ?? text.set(f, readFileSync(f, "utf8")).get(f);
const CODE = [...walk("src", ".js", ".cjs", ".svelte")];
const EDITOR = walk("src/editor", ".js", ".svelte", ".css");

// Every module a file names (import, export … from, import(), require()), as written.
const specs = (f) => [...read(f).matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["']([^"']+)["']/g)].map((m) => m[1]);
// The repo files a file imports, resolved.
const imports = (f) => specs(f).filter((s) => s.startsWith(".")).map((s) => resolve(dirname(f), s));
const sorted = (l) => [...new Set(l)].sort();
const same = (got, want) => assert.deepEqual(sorted(got), sorted(want));

// The core's module of a file: the folder right under src/core, or null for a file loose there.
const CORE = join(repo, "src/core");
const moduleOf = (f) => { const p = relative(CORE, f).split("/"); return p.length > 1 ? p[0] : null; };

const EXCEPT = {
  // (a) the port and the platform adapters (D4) are the only ones that touch the disk.
  fs: ["src/core/canvas.js", "src/core/classes.js", "src/core/css-edit.js", "src/core/export.js", "src/core/format.js", "src/core/images.js",
    "src/core/library.js", "src/core/modes.js", "src/core/organize.js", "src/core/page.js", "src/core/paths.js", "src/core/socket.js",
    "src/core/styles.js", "src/core/tokens.js", "src/core/window-radius.js",
    "src/main/app.js", "src/main/control.js", "src/main/convert.js", "src/main/fonts.js", "src/main/main.js", "src/main/shots.js", "src/main/structure.js"],
  // (b) every core file inside a module folder.
  loose: ["canvas-edit", "canvas", "classes", "components", "convert", "css-edit", "export", "fonts", "format", "gradient", "history", "html-edit",
    "images", "instances", "layers", "layout", "library", "modes", "organize", "page", "paths", "pdf", "pixel-diff", "selectors", "shapes",
    "socket", "style-kinds", "styles", "tokens", "variants", "viewport", "width-value", "window-buttons", "window-radius"].map((n) => `src/core/${n}.js`),
  // (c) the editor imports a core module's index.js; these core files it imports straight.
  editorCore: ["gradient", "layers", "layout", "selectors", "shapes", "style-kinds", "viewport", "width-value"].map((n) => `src/core/${n}.js`),
  // (d) every editor file in shell/, features/<m>/ or ui/; at the root only these.
  editorLoose: ["App.svelte", "Assets.svelte", "breakpoint.js", "Canvas.svelte", "CodeView.svelte", "Components.svelte", "ConvertNotice.svelte",
    "ExportDialog.svelte", "ExportSection.svelte", "FloatList.svelte", "Frame.svelte", "Icon.svelte", "Layers.svelte", "library.svelte.js",
    "ModeList.svelte", "Organize.svelte", "refusal.js", "StyleEdit.svelte", "StyleField.svelte", "StyleGroup.svelte", "StyleList.svelte",
    "StylePanel.svelte", "Styles.svelte", "style.svelte.js", "TitleBar.svelte", "Tokens.svelte", "VariablesTable.svelte", "Variants.svelte"].map((n) => `src/editor/${n}`),
  // (e) a component without a <style>: its CSS in a sheet of its function (D1).
  styled: ["App", "Assets", "Canvas", "CodeView", "Components", "ConvertNotice", "ExportDialog", "ExportSection", "FloatList", "Frame", "Icon",
    "Layers", "ModeList", "Organize", "StyleEdit", "StyleField", "StyleList", "StylePanel", "Styles", "TitleBar", "Tokens",
    "VariablesTable", "Variants"].map((n) => `src/editor/${n}.svelte`),
  // (f) a colour written out only in the theme (the CSS; a value the app writes into a page is content).
  colour: ["src/editor/Canvas.svelte", "src/editor/FloatList.svelte", "src/editor/StyleField.svelte", "src/editor/VariablesTable.svelte", "src/editor/styles/base.css"],
};
const ROOT_OK = new Set(["main.js", "index.html", "registry.js"]);
const THEME = ["src/editor/styles/tokens.css"]; // theme.css and roles.css from session 7 (D2)

test("(a) node:fs only in the port and the platform adapters", () => {
  const allowed = ["src/core/kit/fsio.js", "src/main/server.js", "src/main/watch.js", "src/mcp/server.js"];
  same(CODE.filter((f) => specs(f).some((s) => /^(node:)?fs(\/promises)?$/.test(s)) && !allowed.includes(rel(f))).map(rel), EXCEPT.fs);
});

test("(b) a core module imports another one only by its index.js", () => {
  const core = CODE.filter((f) => f.startsWith(CORE + "/"));
  same(core.filter((f) => !moduleOf(f)).map(rel), EXCEPT.loose);
  const across = core.flatMap((f) => imports(f).filter((to) => to.startsWith(CORE + "/") && moduleOf(to) && moduleOf(to) !== moduleOf(f) && !to.endsWith("/index.js"))
    .map((to) => `${rel(f)} → ${rel(to)}`));
  same(across, []);
});

test("(c) the editor imports core contracts with no node: in their graph", () => {
  const into = EDITOR.flatMap((f) => imports(f).filter((to) => to.startsWith(CORE + "/")));
  same(into.filter((to) => !to.endsWith("/index.js")).map(rel), EXCEPT.editorCore);
  // Every file reached from what the editor imports: none may name a node: module.
  const seen = new Set();
  const visit = (f) => seen.has(f) || (seen.add(f), imports(f).filter((to) => to.endsWith(".js")).forEach(visit));
  into.forEach(visit);
  same([...seen].filter((f) => specs(f).some((s) => s.startsWith("node:"))).map(rel), []);
});

test("(d) features meet by their index.js; ui/ imports no feature; nothing loose at the editor's root", () => {
  const EDIT = join(repo, "src/editor");
  const featureOf = (f) => { const p = relative(EDIT, f).split("/"); return p[0] === "features" && p.length > 2 ? p[1] : null; };
  same(EDITOR.filter((f) => dirname(f) === EDIT && !ROOT_OK.has(relative(EDIT, f))).map(rel), EXCEPT.editorLoose);
  const wrong = EDITOR.flatMap((f) => imports(f).filter((to) => featureOf(to) && featureOf(to) !== featureOf(f) && (!to.endsWith("/index.js") || relative(EDIT, f).startsWith("ui/")))
    .map((to) => `${rel(f)} → ${rel(to)}`));
  same(wrong, []);
});

test("(e) no component has a <style>", () => {
  same(EDITOR.filter((f) => f.endsWith(".svelte") && /^<style[\s>]/m.test(read(f))).map(rel), EXCEPT.styled);
});

test("(f) colours written out only in the theme; --theme-* only in theme.css and roles.css", () => {
  // A hex or an rgb()/hsl() of numbers in the CSS (a sheet, a component's <style>), comments out;
  // `rgb(from var(--x) …)` derives from a token.
  const literal = /(?<![&\w-])#[0-9a-fA-F]{3,8}(?![\w-])|\b(?:rgba?|hsla?)\((?!\s*from\b)/;
  const css = (f) => (f.endsWith(".css") ? read(f) : [...read(f).matchAll(/^<style[^>]*>([\s\S]*?)^<\/style>/gm)].map((m) => m[1]).join("\n")).replace(/\/\*[\s\S]*?\*\//g, "");
  same(EDITOR.filter((f) => !f.endsWith(".js") && !THEME.includes(rel(f)) && literal.test(css(f))).map(rel), EXCEPT.colour);
  same(EDITOR.filter((f) => !/\/(theme|roles)\.css$/.test(f) && /--theme-/.test(read(f))).map(rel), []);
});
