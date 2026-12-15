import { after, test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lint } from "../../src/core/check/lint.js";
import { collections, modeEdit, readModes } from "../../src/core/tokens/modes.js";
import { readTokens } from "../../src/core/tokens/tokens.js";
import { ruleMode } from "../../src/core/format/selectors.js";

const fixture = new URL("../fixtures/site-formato", import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), "modes-"));
after(() => rmSync(tmp, { recursive: true }));
let n = 0;
// A copy of site-formato; `go(edit)` runs one edit and writes what it gives.
const project = () => {
  const root = join(tmp, String(n++));
  cpSync(fixture, root, { recursive: true });
  const read = (f) => readFileSync(join(root, f), "utf8");
  const go = (edit) => {
    const { writes } = modeEdit(root, edit);
    for (const w of writes) writeFileSync(join(root, w.file), w.text);
    return writes.map((w) => w.file);
  };
  return { root, read, go };
};
// The lines of `b` that are not in `a`, and the reverse: what an edit changed.
const diff = (a, b) => {
  const [x, y] = [a.split("\n"), b.split("\n")];
  return { plus: y.filter((l) => !x.includes(l)), minus: x.filter((l) => !y.includes(l)) };
};

test("the rules of tokens.css that hold variables", () => {
  assert.deepEqual(ruleMode(":root"), { collection: "", mode: "", base: true });
  assert.deepEqual(ruleMode(':root, [data-mode="claro"]'), { collection: "mode", mode: "claro", base: true });
  assert.deepEqual(ruleMode("[data-app='jott']"), { collection: "app", mode: "jott", base: false });
  for (const s of ['[data-name="x"]', '[data-mode="a"], [data-mode="b"]', ".x", "[data-mode=x]", '[data-Mode="x"]']) assert.equal(ruleMode(s), null, s);
});

test("collections: the default first, a mode's own values, the :root of no collection", () => {
  const css = `@layer tokens {
    :root {
        --font: serif;
        --bg: white;
    }

    [data-theme="dark"] {
        --bg: black;
    }

    :root, [data-app="tonda"] {
        --acento: red;
        --foco: var(--acento);
    }

    [data-app="jott"] {
        --acento: blue;
    }

    @media (width <= 768px) {
        :root {
            --font: sans-serif;
        }
    }
}
`;
  const list = collections(css).map((c) => ({ name: c.name, modes: c.modes.map((m) => m.name), vars: Object.fromEntries(c.vars.map((v) => [v.name, Object.fromEntries(Object.entries(v.values).map(([k, x]) => [k, x.value]))])) }));
  assert.deepEqual(list, [
    { name: "", modes: [""], vars: { "--font": { "": "serif" } } },
    { name: "theme", modes: ["", "dark"], vars: { "--bg": { dark: "black", "": "white" } } },
    { name: "app", modes: ["tonda", "jott"], vars: { "--acento": { tonda: "red", jott: "blue" }, "--foco": { tonda: "var(--acento)" } } },
  ]);
});

test("a cell, a variable, a collection, a mode: one line each in tokens.css", () => {
  const { root, read, go } = project();
  const css0 = read("tokens.css");
  go({ op: "set", collection: "mode", mode: "escuro", name: "--color-bg", value: "#000000" });
  assert.deepEqual(diff(css0, read("tokens.css")), { plus: ["        --color-bg: #000000;"], minus: ["        --color-bg: #1b1a1c;"] });
  // A mode's value taken off: the cell shows the default's again; the default keeps every variable.
  let css = read("tokens.css");
  go({ op: "set", collection: "mode", mode: "escuro", name: "--color-bg", value: "" });
  assert.deepEqual(diff(css, read("tokens.css")), { plus: [], minus: ["        --color-bg: #000000;"] });
  assert.throws(() => go({ op: "set", collection: "mode", mode: "claro", name: "--color-bg", value: "" }), /every variable/);
  css = read("tokens.css");
  go({ op: "set", collection: "mode", mode: "escuro", name: "--color-accent", value: "#ff8800" });
  assert.deepEqual(diff(css, read("tokens.css")).plus, ["        --color-accent: #ff8800;"]);
  css = read("tokens.css");
  go({ op: "variable", collection: "mode", name: "--color-line", value: "#cccccc" });
  assert.deepEqual(diff(css, read("tokens.css")), { plus: ["        --color-line: #cccccc;"], minus: [] });
  assert.match(read("tokens.css"), /--pad-section: [^\n]+\n        --color-line: #cccccc;\n    \}/, "at the end of the default");
  assert.throws(() => go({ op: "variable", collection: "mode", name: "--color-bg", value: "red" }), /already/);
  // A collection, then its second mode right after it.
  go({ op: "collection", name: "app", mode: "tonda" });
  go({ op: "variable", collection: "app", name: "--acento", value: "#e8542f" });
  go({ op: "mode", collection: "app", name: "jott" });
  go({ op: "set", collection: "app", mode: "jott", name: "--acento", value: "#2e61d9" });
  assert.match(read("tokens.css"), /\n    :root, \[data-app="tonda"\] \{\n        --acento: #e8542f;\n    \}\n\n    \[data-app="jott"\] \{\n        --acento: #2e61d9;\n    \}\n\n    \/\* reset \*\//);
  // A new mode takes the default's text colour (D8), the first line; a collection with none gives none (jott above).
  go({ op: "mode", collection: "mode", name: "noite" });
  assert.match(read("tokens.css"), /\n    \[data-mode="noite"\] \{\n        color: var\(--color-text\);\n    \}/);
  go({ op: "mode", collection: "mode", name: "sepia", from: "escuro" });
  const sepia = read("tokens.css").match(/\[data-mode="sepia"\] \{([^}]*)\}/)[1];
  assert.match(sepia, /^\s*color: var\(--color-text\);/, "Duplicate too");
  assert.match(sepia, /--color-bg: #f1ede9;[\s\S]*--color-accent: #ff8800;[\s\S]*--color-line: #cccccc;/, "Duplicate copies every value");
  assert.ok(read("tokens.css").indexOf('[data-mode="sepia"]') < read("tokens.css").indexOf('[data-app="tonda"]'), "after its collection's last rule");
  assert.deepEqual(lint(root), []);
  assert.throws(() => go({ op: "collection", name: "name", mode: "a" }), /not a collection name/);
  assert.throws(() => go({ op: "mode", collection: "app", name: "jott" }), /already/);
});

test("a container's mode, and rename, make default and delete across the pages", () => {
  const { root, read, go } = project();
  const html0 = read("index.html");
  // The hero of index.html in Escuro: one attribute on its tag's line.
  const path = [1, 0];
  assert.deepEqual(go({ op: "element", page: "index.html", path, el: { tag: "header", classes: ["header"] }, collection: "mode", mode: "escuro" }), ["index.html"]);
  const d = diff(html0, read("index.html"));
  assert.equal(d.plus.length, 1);
  assert.match(d.plus[0], /^\s*<header class="header" data-mode="escuro">$/);
  assert.throws(() => go({ op: "element", page: "index.html", path, el: { tag: "header", classes: ["header"] }, collection: "mode", mode: "x" }), /no mode "x"/);
  assert.deepEqual(readModes(root).used, { "mode=escuro": 1 });
  assert.deepEqual(lint(root), []);
  // Rename: the selector and the page.
  assert.deepEqual(go({ op: "rename", collection: "mode", mode: "escuro", to: "noite" }).sort(), ["index.html", "tokens.css"]);
  assert.match(read("tokens.css"), /\n    \[data-mode="noite"\] \{/);
  assert.match(read("index.html"), /<header class="header" data-mode="noite">/);
  go({ op: "rename", collection: "mode", mode: "claro", to: "dia" });
  assert.match(read("tokens.css"), /\n    :root, \[data-mode="dia"\] \{/);
  // Make default: noite's rule holds every variable, dia's becomes a mode with all of its values.
  go({ op: "default", collection: "mode", mode: "noite" });
  const [c] = collections(read("tokens.css")).filter((x) => x.name === "mode");
  assert.deepEqual(c.modes.map((m) => [m.name, m.base]), [["noite", true], ["dia", false]]);
  assert.ok(read("tokens.css").indexOf(':root, [data-mode="noite"]') < read("tokens.css").indexOf('[data-mode="dia"]'), "the default first: same weight, the later wins");
  assert.equal(c.vars.find((v) => v.name === "--color-bg").values.noite.value, "#1b1a1c");
  assert.equal(c.vars.find((v) => v.name === "--radius-s").values.noite.value, "0.5rem");
  assert.match(read("tokens.css"), /\n    \[data-mode="dia"\] \{\n        color: var\(--color-text\);\n        --color-bg: #f1ede9;/);
  assert.deepEqual(lint(root), []);
  // Delete: the default never; another mode with its containers.
  assert.throws(() => go({ op: "drop", collection: "mode", mode: "noite" }), /default/);
  go({ op: "element", page: "sobre.html", path: [1, 0], el: { tag: "header", classes: ["header"] }, collection: "mode", mode: "dia" });
  assert.deepEqual(go({ op: "drop", collection: "mode", mode: "dia" }).sort(), ["sobre.html", "tokens.css"]);
  assert.ok(!read("tokens.css").includes('"dia"') && !read("sobre.html").includes("data-mode"));
  assert.deepEqual(lint(root), []);
  // Auto: the attribute off.
  go({ op: "element", page: "index.html", path, el: { tag: "header", classes: ["header"] }, collection: "mode", mode: "" });
  assert.equal(read("index.html").replace("data-mode", ""), read("index.html"));
});

test("a converted site's mode: the :root is its default until it gets a name", () => {
  const { root, read, go } = project();
  writeFileSync(join(root, "tokens.css"), read("tokens.css").replace(':root, [data-mode="claro"] {\n        color: var(--color-text);', ":root {"));
  const c = () => collections(read("tokens.css"));
  assert.deepEqual(c().map((x) => [x.name, x.modes.map((m) => m.name), x.vars.length]), [["", [""], 10], ["mode", ["", "escuro"], 3]]);
  assert.throws(() => go({ op: "variable", collection: "mode", name: "--x", value: "1" }), /name the default/);
  go({ op: "set", collection: "mode", mode: "", name: "--color-bg", value: "#ffffff" });
  assert.match(read("tokens.css"), /    :root \{\n        --color-bg: #ffffff;/);
  go({ op: "rename", collection: "mode", mode: "", to: "claro" });
  assert.deepEqual(c().map((x) => [x.name, x.modes.map((m) => m.name), x.vars.length]), [["", [""], 10], ["mode", ["claro", "escuro"], 3]]);
  assert.match(read("tokens.css"), /\n    :root, \[data-mode="claro"\] \{\n        color: var\(--color-text\);\n        --color-bg: #ffffff;\n        --color-surface: #d4cfc9;\n        --color-text: #1b1a1c;\n    \}\n\n    \[data-mode="escuro"\]/);
  assert.deepEqual(lint(root), []);
});

test("readTokens names each token's collection and mode", () => {
  const { tokens } = readTokens(fixture);
  const bg = tokens.filter((t) => t.name === "--color-bg").map((t) => [t.collection, t.mode, t.base]);
  assert.deepEqual(bg, [["mode", "claro", true], ["mode", "escuro", false]]);
});

test("what the review found: a rule per line, a value only in a mode, a :root two collections share", () => {
  const { root, read, go } = project();
  const put = (body) => writeFileSync(join(root, "tokens.css"), `@layer tokens {\n${body}\n    *,\n    ::before,\n    ::after {\n        box-sizing: border-box;\n        margin: 0;\n    }\n}\n`);
  // Several rules on one line: the mode's rule is the one dropped.
  put('    :root, [data-c="a"] { --x: 1px; } [data-c="b"] { --x: 2px; }\n');
  go({ op: "drop", collection: "c", mode: "b" });
  assert.match(read("tokens.css"), /:root, \[data-c="a"\] \{ --x: 1px; \}/);
  assert.ok(!read("tokens.css").includes('[data-c="b"]'));
  // A variable only a mode has: Duplicate and Make default skip what has no value.
  put('    :root, [data-c="a"] {\n        --x: 1px;\n    }\n\n    [data-c="b"] {\n        --y: 2px;\n    }\n');
  go({ op: "mode", collection: "c", name: "d", from: "a" });
  assert.match(read("tokens.css"), /\[data-c="d"\] \{\n        --x: 1px;\n    \}/);
  go({ op: "default", collection: "c", mode: "b" });
  assert.match(read("tokens.css"), /:root, \[data-c="b"\] \{\n        --y: 2px;\n        --x: 1px;\n    \}\n\n    \[data-c="a"\]/);
  // Two converted collections take --bg from the :root: naming one's default leaves it there for the other.
  put('    :root {\n        --bg: white;\n    }\n\n    [data-theme="dark"] {\n        --bg: black;\n    }\n\n    [data-contrast="high"] {\n        --bg: yellow;\n    }\n');
  go({ op: "rename", collection: "theme", mode: "", to: "light" });
  const cs = collections(read("tokens.css"));
  assert.equal(cs.find((x) => x.name === "contrast").vars[0].values[""].value, "white");
  assert.equal(cs.find((x) => x.name === "theme").vars[0].values.light.value, "white");
  // Out of the format with no tokens.css: no collection, no error.
  rmSync(join(root, "tokens.css"));
  assert.deepEqual(readModes(root), { collections: [], used: {} });
});

test("lint: the default once and first in its collection", () => {
  const { root } = project();
  const css = readFileSync(join(root, "tokens.css"), "utf8");
  writeFileSync(join(root, "tokens.css"), css.replace("    /* reset */", '    [data-app="b"] {\n        --a: 1;\n    }\n\n    :root, [data-app="a"] {\n        --a: 2;\n    }\n\n    :root, [data-mode="sepia"] {\n        --a: 3;\n    }\n\n    /* reset */'));
  assert.deepEqual(lint(root).map((e) => `${e.line} ${e.rule}`), ["35 tokens-rule", "39 tokens-rule"]);
});
