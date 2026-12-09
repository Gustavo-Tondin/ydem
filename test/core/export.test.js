import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { exportFolder, exportPage, exportSelection, localRules, namer, rulesCss } from "../../src/core/export/export.js";
import { lint } from "../../src/core/check/lint.js";

const d = (name, value) => ({ name, value });

test("localRules: the base first, then each breakpoint's range as written", () => {
  assert.deepEqual(localRules([d("display", "grid"), d("gap", "if(media(width <= 360px): 0.5rem; media(360px < width <= 768px): 1rem; else: 2rem)"), d("color", "if(media(width >= 1920px): red; else: blue)")]), [
    [null, [["display", "grid"], ["gap", "2rem"], ["color", "blue"]]],
    ["(width <= 360px)", [["gap", "0.5rem"]]],
    ["(360px < width <= 768px)", [["gap", "1rem"]]],
    ["(width >= 1920px)", [["color", "red"]]],
  ]);
});

test("localRules: a value in the middle breakpoint does not reach the narrower one", () => {
  assert.deepEqual(localRules([d("gap", "if(media(360px < width <= 768px): 1rem; else: 2rem)")]), [[null, [["gap", "2rem"]]], ["(360px < width <= 768px)", [["gap", "1rem"]]]]);
});

test("localRules: a revert-layer branch leaves the base out of its range", () => {
  // source 1440: red; <= 768 nothing of its own, except <= 360 blue
  assert.deepEqual(localRules([d("color", "if(media(width <= 360px): blue; media(360px < width <= 768px): revert-layer; else: red)"), d("gap", "if(media(360px < width <= 768px): 1rem; else: 2rem)")]), [
    [null, [["gap", "2rem"]]],
    ["(width > 768px)", [["color", "red"]]],
    ["(width <= 360px)", [["color", "blue"]]],
    ["(360px < width <= 768px)", [["gap", "1rem"]]],
  ]);
  // only the 768 band has a value; above the source a >= step
  assert.deepEqual(localRules([d("display", "if(media(width <= 360px): revert-layer; media(360px < width <= 768px): flex; else: revert-layer)")]), [["(360px < width <= 768px)", [["display", "flex"]]]]);
  assert.deepEqual(localRules([d("color", "if(media(width <= 768px): revert-layer; media(width >= 1920px): revert-layer; else: red)")]), [["(768px < width < 1920px)", [["color", "red"]]]]);
});

test("rulesCss: one class, its @media below it", () => {
  assert.equal(rulesCss("hero", [[null, [["gap", "2rem"]]], ["(width <= 768px)", [["gap", "1rem"]]]]), `.hero {\n    gap: 2rem;\n}\n\n@media (width <= 768px) {\n    .hero {\n        gap: 1rem;\n    }\n}\n`);
});

test("namer: the layer's name, then the first class, then the tag; equal styles share one; taken names get -2", () => {
  const name = namer(["card", "hero"]);
  assert.deepEqual(name("a", "Hero", "section"), { cls: "hero-2", fresh: true });
  assert.deepEqual(name("b", "Bloco Ação", "div"), { cls: "bloco-acao", fresh: true });
  assert.deepEqual(name("a", "Outro", "p"), { cls: "hero-2", fresh: false });
  assert.deepEqual(name("c", undefined, "p"), { cls: "p", fresh: true });
  assert.deepEqual(name("d", "card", "article"), { cls: "card-2", fresh: true });
});

const PAGE = `<!DOCTYPE html>
<html>
<head>
    <link rel="stylesheet" href="../tokens.css">
    <link rel="stylesheet" href="../components.css">
    <link rel="stylesheet" href="../styles.css">
</head>
<body>
    <section class="section" data-name="Hero">
        <style>@scope {
            :scope { display: grid; background: url("img/a.png"); }
            @media (width <= 768px) { :scope { display: block; } }
        }</style>
        <p data-name="Lead"><style>@scope { :scope { color: red; } }</style>Texto</p>
        <img src="img/a.png" alt="" style="width: 2rem">
        <p data-name="Lead"><style>@scope { :scope { color: red; } }</style>Outro</p>
    </section>
</body>
</html>
`;

test("exportPage: own styles become classes, equal ones one, data-name goes, local.css linked after styles.css, url() from the root", () => {
  const out = exportPage(PAGE, namer(["section"]), { dir: "blog" });
  assert.equal(out.html, `<!DOCTYPE html>
<html>
<head>
    <link rel="stylesheet" href="../tokens.css">
    <link rel="stylesheet" href="../components.css">
    <link rel="stylesheet" href="../styles.css">
    <link rel="stylesheet" href="../local.css">
</head>
<body>
    <section class="section hero">
        <p class="lead">Texto</p>
        <img src="img/a.png" alt="" class="img">
        <p class="lead">Outro</p>
    </section>
</body>
</html>
`);
  assert.deepEqual(out.css.map(([c, r]) => [c, r]), [
    ["hero", [[null, [["display", "grid"], ["background", 'url("blog/img/a.png")']]], ["(width <= 768px)", [["display", "block"]]]]],
    ["lead", [[null, [["color", "red"]]]]],
    ["img", [[null, [["width", "2rem"]]]]],
  ]);
});

test("exportSelection: the element as Export writes it, dedented, with the rules of its classes and its local ones", () => {
  const html = PAGE.replace('class="section"', 'class="card"');
  const from = html.indexOf("<section"), to = html.indexOf("</section>") + "</section>".length;
  const sheets = [["components.css", "@layer components {\n    .card { padding: 1rem; }\n    .btn { color: red; }\n    @media (max-width: 768px) {\n        .card { padding: 0.5rem; }\n    }\n}\n"]];
  const got = exportSelection(html, [from, to], { dir: "", sheets });
  assert.equal(got.html, `<section class="card hero">\n    <p class="lead">Texto</p>\n    <img src="img/a.png" alt="" class="img">\n    <p class="lead">Outro</p>\n</section>`);
  assert.ok(got.css.startsWith(".card {\n    padding: 1rem;\n}\n"));
  assert.match(got.css, /@media \(max-width: 768px\) \{\n    \.card \{\n        padding: 0\.5rem;\n    \}\n\}/);
  assert.match(got.css, /\.hero \{\n    display: grid;/);
  assert.doesNotMatch(got.css, /\.btn/);
});

test("exportFolder: the fixture as a plain site, no <style>@scope, style=\"\" or data-name; the original untouched", () => {
  const dir = mkdtempSync(join(tmpdir(), "export-")), to = join(dir, "site");
  const before = readFileSync("test/fixtures/site-formato/index.html", "utf8");
  try {
    const r = exportFolder("test/fixtures/site-formato", to);
    assert.deepEqual(r.pages, ["index.html", "sobre.html"]);
    const page = readFileSync(join(to, "index.html"), "utf8");
    assert.doesNotMatch(page, /<style|style="|data-name/);
    assert.match(page, /<link rel="stylesheet" href="styles.css">\n    <link rel="stylesheet" href="local.css">/);
    assert.match(readFileSync(join(to, "local.css"), "utf8"), /@media \(540px < width <= 768px\) \{\n    \.cards \{/);
    assert.equal(readFileSync("test/fixtures/site-formato/index.html", "utf8"), before);
    assert.throws(() => exportFolder("test/fixtures/site-formato", to), /exists/);
    // Not in the format any more (a fourth sheet, classes on no Style): a plain site.
    assert.ok(lint(to).some((p) => p.rule === "html-sheets"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
