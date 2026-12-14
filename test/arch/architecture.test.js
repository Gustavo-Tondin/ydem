// The boundaries of docs/arquitetura.md, read from the source itself. Each rule lists today's
// offenders by path (`EXCEPT`): the test fails when a new one appears and when a listed one is
// gone, so the lists only shrink, and the session that moves a file renames its line.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { test } from "node:test";
import postcss from "postcss";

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
  // (b) modules that import each other (SHEETS in page.js; declaration, renameClassIn; ruleMode).
  cycles: ["canvas ↔ check", "document ↔ sheets", "sheets ↔ tokens"],
  // (a) the port and the platform adapters (D4) are the only ones that touch the disk.
  fs: [],
  // (d) every editor file in shell/, features/<m>/ or ui/; at the root only these.
  editorLoose: [],
  // (e) a component without a <style>: its CSS in a sheet of its function (D1).
  styled: [],
  // (f) a colour written out only in the theme (the CSS; a value the app writes into a page is content).
  colour: [],
  // (g) a class that leads rules in more than one sheet.
  anchors: [],
};
const ROOT_OK = new Set(["main.js", "index.html", "registry.js"]);
const [THEME, ROLES] = ["theme", "roles"].map((n) => join(repo, `src/editor/styles/${n}.css`));

test("(a) node:fs only in the port and the platform adapters", () => {
  const allowed = ["src/core/kit/fsio.js", "src/main/server.js", "src/main/watch.js", "src/mcp/server.js"];
  same(CODE.filter((f) => specs(f).some((s) => /^(node:)?fs(\/promises)?$/.test(s)) && !allowed.includes(rel(f))).map(rel), EXCEPT.fs);
});

test("(b) a core module imports another one only by its index.js", () => {
  const core = CODE.filter((f) => f.startsWith(CORE + "/"));
  same(core.filter((f) => !moduleOf(f)).map(rel), []);
  const across = core.flatMap((f) => imports(f).filter((to) => to.startsWith(CORE + "/") && moduleOf(to) && moduleOf(to) !== moduleOf(f) && !to.endsWith("/index.js"))
    .map((to) => `${rel(f)} → ${rel(to)}`));
  same(across, []);
  // Two modules that import each other: today's, by helpers that sit on the wrong side.
  const uses = new Map();
  for (const f of core) for (const to of imports(f)) if (moduleOf(f) && moduleOf(to) && moduleOf(to) !== moduleOf(f)) (uses.get(moduleOf(f)) ?? uses.set(moduleOf(f), new Set()).get(moduleOf(f))).add(moduleOf(to));
  same([...uses].flatMap(([a, to]) => [...to].filter((b) => a < b && uses.get(b)?.has(a)).map((b) => `${a} ↔ ${b}`)), EXCEPT.cycles);
});

test("(c) the editor imports core contracts with no node: in their graph", () => {
  const into = EDITOR.flatMap((f) => imports(f).filter((to) => to.startsWith(CORE + "/")));
  same(into.filter((to) => !to.endsWith("/index.js")).map(rel), []);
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
  // The aggregator (styles/app.css) imports every sheet: a sheet is not a contract.
  const sheet = (f, to) => rel(f) === "src/editor/styles/app.css" && to.endsWith(".css");
  const wrong = EDITOR.flatMap((f) => imports(f).filter((to) => featureOf(to) && featureOf(to) !== featureOf(f) && !sheet(f, to) && (!to.endsWith("/index.js") || relative(EDIT, f).startsWith("ui/")))
    .map((to) => `${rel(f)} → ${rel(to)}`));
  same(wrong, []);
});

test("(e) no component has a <style>", () => {
  same(EDITOR.filter((f) => f.endsWith(".svelte") && /^<style[\s>]/m.test(read(f))).map(rel), EXCEPT.styled);
});

test("(f) colours written out only in the theme; the theme only literals, a role only the theme", () => {
  // A hex, an rgb()/hsl() of numbers or white/black in the CSS (a sheet, a component's <style>),
  // comments out; `rgb(from var(--x) …)` derives from a token.
  const literal = /(?<![&\w-])#[0-9a-fA-F]{3,8}(?![\w-])|\b(?:rgba?|hsla?)\((?!\s*from\b)|(?<![\w-])(?:white|black)(?![\w-])/;
  const bare = (f) => read(f).replace(/\/\*[\s\S]*?\*\//g, "");
  const css = (f) => (f.endsWith(".css") ? bare(f) : [...bare(f).matchAll(/^<style[^>]*>([\s\S]*?)^<\/style>/gm)].map((m) => m[1]).join("\n"));
  same(EDITOR.filter((f) => !f.endsWith(".js") && f !== THEME && literal.test(css(f))).map(rel), EXCEPT.colour);
  same(EDITOR.filter((f) => f !== THEME && f !== ROLES && /--theme-/.test(read(f))).map(rel), []);
  // The theme writes --theme-* with no var(); a role writes --app-* reading the theme, never another
  // role, so "what colour is the chrome?" has one answer in two files (the jott's three layers).
  const decls = (f) => [...css(f).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)];
  same(decls(THEME).filter(([, k, v]) => !k.startsWith("--theme-") || /var\(/.test(v)).map(([, k]) => k), []);
  same(decls(ROLES).filter(([, k, v]) => !k.startsWith("--app-") || /var\(\s*--(?!theme-)/.test(v)).map(([, k]) => k), []);
  // Every variable read in the editor is declared in it (a role, or a component's own, as --u):
  // a name left from before a rename reads nothing.
  const all = EDITOR.map(bare).join("\n");
  const declared = new Set([...all.matchAll(/(--[\w-]+)\s*:|style:(--[\w-]+)|setProperty\(\s*["'`](--[\w-]+)/g)].map((m) => m[1] ?? m[2] ?? m[3]));
  same([...all.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]).filter((v) => !declared.has(v)), []);
});

test("(g) the class that leads a rule is styled in one sheet only", () => {
  // A rule's anchor: the first class of each of its selectors that is not a state (is-*, has-*), so
  // context (`.export__row > .style__field`) and states stay free; tags and :root have none.
  const sheets = new Map();
  for (const f of EDITOR.filter((f) => f.endsWith(".css"))) postcss.parse(read(f)).walkRules((r) => {
    if (r.parent.type === "atrule" && /keyframes$/.test(r.parent.name)) return;
    for (const sel of r.selectors) {
      const anchor = [...sel.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]).find((c) => !/^(is|has)-/.test(c));
      if (anchor) (sheets.get(anchor) ?? sheets.set(anchor, new Set()).get(anchor)).add(rel(f));
    }
  });
  same([...sheets].filter(([, s]) => s.size > 1).map(([a, s]) => `.${a}: ${[...s].sort().join(", ")}`), EXCEPT.anchors);
});
