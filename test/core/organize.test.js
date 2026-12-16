import { after, test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { lint } from "../../src/core/check/lint.js";
import { componentProblems } from "../../src/core/components/index.js";
import { norm, organizeEdit, proposals } from "../../src/core/organize/organize.js";

const fixture = new URL("../fixtures/site-formato", import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), "organize-"));
after(() => rmSync(tmp, { recursive: true }));
let n = 0;
const card = (title, text) => `        <article data-name="Card">
            <style>@scope {
                :scope { display: grid; gap: 0.75rem; padding: 1.25rem; background-color: #FFF; }
                @media (width <= 768px) { :scope { padding: 1.25rem 1rem; } }
            }</style>
            <h3><style>@scope { :scope { font-size: 1.25rem; font-weight: 600; color: #f74b2a; } }</style>${title}</h3>
            <p><style>@scope { :scope { font-size: 0.875rem; line-height: 1.5; color: rgb(27, 26, 28); } }</style>${text}</p>
        </article>
`;
const page = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>t</title>
<link rel="stylesheet" href="tokens.css">
<link rel="stylesheet" href="components.css">
<link rel="stylesheet" href="styles.css">
</head>
<body class="page">
    <main>
${card("Um", "Primeiro")}${card("Dois", "Segundo")}${card("Três", "Terceiro")}        <p><style>@scope { :scope { border-radius: 0.5rem; margin: 0.75rem; } }</style>solto</p>
    </main>
</body>
</html>
`;
// A copy of site-formato with t.html; `go(id, name)` accepts one proposal and writes what it gives.
const project = () => {
  const root = join(tmp, String(n++));
  cpSync(fixture, root, { recursive: true });
  writeFileSync(join(root, "t.html"), page);
  const canvas = join(root, ".ydem/canvas/main.html");
  writeFileSync(canvas, readFileSync(canvas, "utf8").replace("</body>", `    <section class="frame" data-src="t.html" data-widths="1440 768" data-source="1440" data-x="0" data-y="2200"></section>
</body>`));
  const read = (f) => readFileSync(join(root, f), "utf8");
  const go = (id, name) => {
    const { writes } = organizeEdit(root, { id, name });
    for (const w of writes) mkdirSync(dirname(join(root, w.file)), { recursive: true }), writeFileSync(join(root, w.file), w.text);
    return writes.map((w) => w.file).sort();
  };
  return { root, read, go, find: (kind, value) => proposals(root).find((p) => p.kind === kind && (value === undefined || p.value === value)) };
};

test("norm: one spelling per value", () => {
  assert.equal(norm("#FFF"), "#ffffff");
  assert.equal(norm("rgb(27, 26, 28)"), "#1b1a1c");
  assert.equal(norm("rgb(27 26 28 / 100%)"), "#1b1a1c");
  assert.equal(norm(".5px"), "0.5px");
  assert.equal(norm(".5rem"), "8px"); // a rem as its px (D9 of the P1a): 1rem and 16px are one value
  assert.equal(norm("clamp(1rem, 2vw, 3REM)"), norm("clamp(16px, 2vw, 48px)"));
  assert.equal(norm("Georgia,serif"), "georgia, serif");
});

test("proposals: links first, then tokens, Styles and components", () => {
  const { root } = project();
  const ps = proposals(root);
  const kinds = ps.map((p) => p.kind);
  assert.deepEqual(kinds, [...kinds].sort((a, b) => ["link", "token", "style", "component"].indexOf(a) - ["link", "token", "style", "component"].indexOf(b)));
  // #f74b2a is --color-accent (one value in every mode): a link, three places.
  const accent = ps.find((p) => p.kind === "link" && p.value === "#f74b2a");
  assert.equal(accent.token, "--color-accent");
  assert.equal(accent.places.length, 3);
  assert.deepEqual(Object.keys(accent.places[0]).sort(), ["file", "layer", "line", "path", "prop"]);
  // #1b1a1c is --color-text, which the dark mode changes: no link, and a token of its own.
  assert.ok(!ps.some((p) => p.kind === "link" && p.value === "#1b1a1c"));
  assert.ok(ps.some((p) => p.kind === "token" && p.value === "#1b1a1c" && /^color-\d$/.test(p.name)));
  // 1.5rem of the Cards' gap is not --radius-l (a radius), and 0.5rem of a radius is --radius-s (values as px).
  assert.ok(!ps.some((p) => p.kind === "link" && p.value === "24px"));
  assert.ok(ps.some((p) => p.kind === "link" && p.value === "8px" && p.token === "--radius-s"));
  // 0.75rem of a gap and of a margin: one space token; 1.25rem of a padding and of a font-size: two families.
  assert.equal(ps.find((p) => p.kind === "token" && p.value === "12px").places.length, 4);
  assert.ok(!ps.some((p) => p.kind === "token" && p.value === "20px" && p.places.length > 3));
  const style = ps.find((p) => p.kind === "style" && p.value === "font-size: 1.25rem; font-weight: 600");
  assert.equal(style.places.length, 3);
  const comp = ps.find((p) => p.kind === "component");
  assert.equal(comp.name, "card-2"); // .card is the fixture's
  assert.equal(comp.value, "article · 3 layers");
  assert.equal(comp.places.length, 3);
});

test("link: two variables of one value, each place linked to the one its property fits (H17)", () => {
  const t = project();
  // --radius-s comes first with 0.5rem; --gap has it too: a margin of 8px (0.5rem in px) is --gap, not a new token.
  writeFileSync(join(t.root, "tokens.css"), t.read("tokens.css").replace("--radius-l:", "--gap: 0.5rem;\n        --radius-l:"));
  writeFileSync(join(t.root, "t.html"), t.read("t.html").replace("margin: 0.75rem", "margin: 8px"));
  const links = proposals(t.root).filter((p) => p.value === "8px");
  assert.deepEqual(links.map((p) => [p.kind, p.token, p.places.map((x) => x.prop)]).sort(), [["link", "--gap", ["margin"]], ["link", "--radius-s", ["border-radius"]]]);
  for (const p of links) t.go(p.id);
  assert.match(t.read("t.html"), /border-radius: var\(--radius-s\); margin: var\(--gap\);/);
  assert.deepEqual(lint(t.root), []);
});

test("token: the new variables of a family numbered by size, not by count (H18)", () => {
  const { root } = project();
  const tokens = proposals(root).filter((p) => p.kind === "token");
  for (const fam of ["space", "text"]) {
    const list = tokens.filter((p) => p.name.startsWith(`${fam}-`)).sort((a, b) => parseFloat(a.value) - parseFloat(b.value));
    assert.ok(list.length >= 2, `${fam}: two tokens or more`);
    assert.deepEqual(list.map((p) => p.name), list.map((_, i) => `${fam}-${i + 1}`));
  }
  // The list keeps its order: the most places first.
  assert.deepEqual(tokens.map((p) => p.places.length), tokens.map((p) => p.places.length).sort((a, b) => b - a));
});

test("link: var() in every place and at every width, one undo step of the pages", () => {
  const t = project();
  const p = t.find("link", "#f74b2a");
  assert.deepEqual(t.go(p.id), ["t.html"]);
  assert.equal((t.read("t.html").match(/color: var\(--color-accent\)/g) ?? []).length, 3);
  assert.ok(!t.find("link", "#f74b2a"));
  assert.deepEqual(lint(t.root), []);
});

test("token: the variable in tokens.css with the value as written, var() at every width", () => {
  const t = project();
  const p = t.find("token", "20px");
  assert.ok(p, "1.25rem of the paddings");
  assert.deepEqual(t.go(p.id, "space-card"), ["t.html", "tokens.css"]);
  assert.match(t.read("tokens.css"), /--space-card: 1.25rem;/);
  const html = t.read("t.html");
  assert.equal((html.match(/padding: var\(--space-card\); background-color/g) ?? []).length, 3);
  assert.equal((html.match(/padding: var\(--space-card\) 1rem;/g) ?? []).length, 3);
  // The font-size 1.25rem is another family: it stays.
  assert.equal((html.match(/font-size: 1.25rem/g) ?? []).length, 3);
  assert.deepEqual(lint(t.root), []);
});

test("style: the Style from one, the others take it and lose their own values", () => {
  const t = project();
  const p = t.find("style", "font-size: 1.25rem; font-weight: 600");
  assert.deepEqual(t.go(p.id, "card-title"), ["styles.css", "t.html"]);
  assert.match(t.read("styles.css"), /\.card-title \{\s+font-size: 1.25rem;\s+font-weight: 600;\s+\}/);
  const html = t.read("t.html");
  assert.equal((html.match(/<h3 class="card-title"><style>@scope \{ :scope \{ color: #f74b2a; \} \}<\/style>/g) ?? []).length, 3);
  assert.deepEqual(lint(t.root), []);
});

test("component: one created, the others its instances, the checks clean", () => {
  const t = project();
  const p = t.find("component");
  const files = t.go(p.id);
  assert.deepEqual(files, [".ydem/canvas/components.html", ".ydem/components/components.html", "components.css", "t.html"]);
  const html = t.read("t.html");
  assert.equal((html.match(/<article data-name="Card" class="card-2">/g) ?? []).length, 3);
  assert.equal((html.match(/<h3 class="card-2__/g) ?? []).length, 3);
  // What each instance holds stays: its text, and its value at 768.
  for (const x of ["Um", "Dois", "Três", "Segundo"]) assert.ok(html.includes(x));
  assert.equal((html.match(/@media \(width <= 768px\) \{ :scope \{ padding: 1.25rem 1rem; \} \}/g) ?? []).length, 3);
  assert.deepEqual(lint(t.root), []);
  assert.deepEqual(componentProblems(t.root), []);
  assert.ok(!t.find("component"));
});

test("a proposal that is gone, and every one accepted in turn", () => {
  const t = project();
  assert.throws(() => organizeEdit(t.root, { id: "link:#000000" }), /gone/);
  for (let i = 0; i < 40; i++) {
    const p = proposals(t.root)[0];
    if (!p) break;
    t.go(p.id);
    assert.deepEqual([...lint(t.root), ...componentProblems(t.root)], [], `after ${p.kind} ${p.name}`);
  }
  assert.deepEqual(proposals(t.root), []);
});
