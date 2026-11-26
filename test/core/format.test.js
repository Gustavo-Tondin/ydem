import { after, test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lint } from "../../src/core/format.js";
import { SHUT, holdsStyle } from "../../src/core/layout.js";

const fixture = new URL("../fixtures/site-formato", import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), "format-"));
after(() => rmSync(tmp, { recursive: true }));
let n = 0;
// A copy of site-formato with `files` changed: {path: text, or fn(old text) → text}.
const folder = (files) => {
  const dir = join(tmp, String(n++));
  cpSync(fixture, dir, { recursive: true });
  for (const [f, t] of Object.entries(files)) {
    mkdirSync(join(dir, f, ".."), { recursive: true });
    writeFileSync(join(dir, f), typeof t === "function" ? t(readFileSync(join(dir, f), "utf8")) : t);
  }
  return dir;
};
// A sheet's text with `more` (rules) added at the end of its @layer.
const inLayer = (more) => (t) => t.replace(/\}\n$/, `${more.replace(/^(?=.)/gm, "    ")}}\n`);
const rules = (files) => lint(folder(files)).map(({ file, line, rule }) => `${file}:${line} ${rule}`);
const page = (body, head = "") => `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>x</title>${head}
<link rel="stylesheet" href="tokens.css">
<link rel="stylesheet" href="components.css">
<link rel="stylesheet" href="styles.css">
</head>
<body class="page">
${body}
</body>
</html>
`;

test("site-formato is in the format; site-exemplo is not", () => {
  assert.deepEqual(lint(fixture), []);
  const old = lint(new URL("../fixtures/site-exemplo", import.meta.url).pathname);
  assert.ok(old.some((e) => e.rule === "sheet-missing" && e.file === "tokens.css"));
  assert.ok(old.some((e) => e.rule === "html-style" && e.file === "quebrada.html"));
  assert.ok(old.some((e) => e.rule === "style-selector" && e.text.startsWith(".btn:hover")));
  assert.ok(old.some((e) => e.rule === "at-rule" && e.text.startsWith("@media")));
});

test("no JavaScript, no <style>, the three sheets in order", () => {
  assert.deepEqual(rules({ "a.html": page('<p onclick="x()">a</p>\n<a href="javascript:void 0">b</a>\n<script>1</script>', "\n<style>p{}</style>") }), [
    "a.html:6 html-style", "a.html:12 html-handler", "a.html:13 html-js-url", "a.html:14 html-script",
  ]);
  assert.deepEqual(rules({ "b.html": page("").replace('<link rel="stylesheet" href="components.css">\n', "") }), ["b.html:1 html-sheets"]);
  assert.deepEqual(rules({ "sub/c.html": page("").replace(/href="(\w+\.css)"/g, 'href="../$1"') }), []);
  assert.deepEqual(rules({ "d.html": page("").replace("tokens.css", "styles.css") }), ["d.html:1 html-sheets"]);
});

test("an element's own CSS: one @scope as its first child; no if(), no !important", () => {
  const p = (body) => rules({ "a.html": page(body) });
  const own = (css) => `<p><style>@scope { ${css} }</style>a</p>`;
  assert.deepEqual(p(own(":scope { padding: 2rem; } @media (max-width: 768px) { :scope { padding: 1rem; } } @media (max-width: 360px) { :scope { padding: 0; } } @media (min-width: 1440px) { :scope { padding: 3rem; } }")), []);
  assert.deepEqual(p(own("@media (max-width: 360px) { :scope { padding: 0; } } @media (max-width: 768px) { :scope { padding: 1rem; } }")), ["a.html:11 scope-style"]);
  assert.deepEqual(p(own("@media (width <= 768px) { :scope { padding: 1rem; } }")), ["a.html:11 scope-style"]);
  assert.deepEqual(p(own(":scope:hover { color: red; }")), ["a.html:11 scope-style"]);
  assert.deepEqual(p(own(":scope { color: red !important; padding: if(media(max-width: 768px): 1rem; else: 2rem); }")), ["a.html:11 scope-style", "a.html:11 important", "a.html:11 width-if"]);
  assert.deepEqual(p("<p><style>.x { color: red; }</style>a</p>"), ["a.html:11 scope-style"]);
  assert.deepEqual(p("<p><b>a</b><style>@scope { :scope { color: red; } }</style></p>"), ["a.html:11 html-style"]);
  assert.deepEqual(p("<ul><li>a</li><style>@scope { :scope { color: red; } }</style></ul>"), ["a.html:11 html-style"]);
  assert.deepEqual(p('<p style="color: red"><style>@scope { :scope { padding: 0; } }</style>a</p>'), ["a.html:11 style-both"]);
  const q = (style) => rules({ "a.html": page(`<img alt="" style="${style}">`) });
  assert.deepEqual(q("width: 2rem"), []);
  assert.deepEqual(q("color: red; {"), ["a.html:11 style-attr"]);
  assert.deepEqual(rules({ "styles.css": inLayer(`\n.wide {\n    gap: if(media(min-width: 1440px): 1rem);\n}\n`) }), ["styles.css:31 width-if"]);
  assert.deepEqual(rules({ "tokens.css": inLayer(`\n@media (max-width: 768px) {\n    :root { --pad: 1rem; }\n}\n`) }), []);
  assert.deepEqual(rules({ "tokens.css": inLayer(`\n@media (max-width: 768px) {\n    .x { --pad: 1rem; }\n}\n`) }), ["tokens.css:38 at-rule"]);
});

test("classes: a Style or a component's; modes: one tokens.css has", () => {
  assert.deepEqual(rules({ "a.html": page('<p class="lead nada" data-mode="escuro">a</p>\n<p data-mode="sepia" data-name="Livre" data-foo="x">b</p>') }), ["a.html:11 class-unknown", "a.html:12 mode-unknown"]);
  // Any collection (D20): data-app needs a mode of app; data-foo is no collection, data-name never one.
  const app = { "tokens.css": (s) => s.replace("    /* reset */", '    :root, [data-app="tonda"] {\n        --acento: red;\n    }\n\n    [data-app="jott"] {\n        --acento: blue;\n    }\n\n    /* reset */') };
  assert.deepEqual(rules({ ...app, "a.html": page('<p data-app="jott" data-mode="claro">a</p>\n<p data-app="memo">b</p>') }), ["a.html:12 mode-unknown"]);
  assert.deepEqual(rules({ "tokens.css": (s) => s.replace("    /* reset */", '    [data-mode="escuro"] {\n        --x: 1;\n    }\n\n    [data-name="a"] {\n        --x: 1;\n    }\n\n    /* reset */') }), ["tokens.css:29 tokens-rule", "tokens.css:33 tokens-rule"]);
  assert.deepEqual(rules({ "a.html": page('<a class="btn is-active">a</a>') }), []);
});

test("tokens.css: tokens, modes, @font-face and the reset only", () => {
  const t = (fn) => rules({ "tokens.css": fn });
  assert.deepEqual(t((s) => s.replace("{\n", "{\n    @font-face {\n        font-family: X;\n        src: url(fonts/x.woff2);\n    }\n\n")), []);
  assert.deepEqual(t((s) => s.replace("        --color-primary: #305b49;", "        --color-primary: #305b49;\n        color: red;")), ["tokens.css:10 tokens-decl"]);
  assert.deepEqual(t(inLayer(`\nbody {\n    margin: 0;\n}\n`)), ["tokens.css:38 tokens-rule"]);
  assert.deepEqual(t((s) => s.replace("        margin: 0;\n", "")), ["tokens.css:31 reset"]);
  assert.deepEqual(t((s) => `${s.slice(0, s.indexOf("    /* reset */"))}}\n`), ["tokens.css:1 reset"]);
  assert.deepEqual(t(inLayer(`\n@media (max-width: 768px) {\n    :root {\n        color: red;\n    }\n}\n`)), ["tokens.css:38 at-rule"]);
});

test("every rule of a sheet in one @layer named as the file (D24)", () => {
  const sheet = (files) => rules(files).filter((r) => !r.includes("class-unknown"));
  assert.deepEqual(sheet({ "styles.css": "/* styles */\n" }), []);
  assert.deepEqual(sheet({ "styles.css": (s) => `${s}\n.x {\n    color: red;\n}\n` }), ["styles.css:1 sheet-layer", "styles.css:1 at-rule"]);
  assert.deepEqual(sheet({ "components.css": (s) => s.replace("@layer components", "@layer styles") }), ["components.css:1 sheet-layer", "components.css:1 at-rule"]);
  assert.deepEqual(sheet({ "styles.css": (s) => s.replace(/^@layer styles \{\n|\}\n$/g, "").replace(/^    /gm, "") }), ["styles.css:1 sheet-layer"]);
});

test("styles.css: one plain class per rule; components.css: component, variation, state, part", () => {
  assert.deepEqual(rules({ "styles.css": inLayer(`\n.a__b {\n    color: red;\n}\n\n.a, .b {\n    color: red;\n}\n\n.long p {\n    color: red;\n}\n`) }), [
    "styles.css:30 style-selector", "styles.css:34 style-selector", "styles.css:34 style-selector", "styles.css:38 style-selector",
  ]);
  const ok = ".btn--ghost:hover .btn__label,\n.card__text--small,\n.card.is-open:focus-visible";
  assert.deepEqual(rules({ "components.css": inLayer(`\n${ok} {\n    color: red;\n}\n`) }), []);
  assert.deepEqual(rules({ "components.css": inLayer(`\n.btn::before {\n    content: "";\n}\n\n.card .btn {\n    color: red;\n}\n\n.menu__item {\n    color: red;\n}\n\n.lead--x {\n    color: red;\n}\n`) }), [
    "components.css:71 component-selector", "components.css:75 component-selector", "components.css:79 component-orphan", "components.css:83 component-orphan", "components.css:83 class-clash",
  ]);
  assert.deepEqual(rules({ "components.css": inLayer(`\n.lead {\n    color: red;\n}\n`) }), ["components.css:71 class-clash"]);
  // A Device value (D30): @media (max-width: Npx) with component rules; min-width, other at-rules and other selectors in it are not.
  assert.deepEqual(rules({ "components.css": inLayer(`\n@media (max-width: 768px) {\n    .btn {\n        color: red;\n    }\n}\n`) }), []);
  assert.deepEqual(rules({ "components.css": inLayer(`\n@media (min-width: 768px) {\n    .btn {\n        color: red;\n    }\n}\n\n@media (max-width: 768px) {\n    .card .btn {\n        color: red;\n    }\n}\n`) }), ["components.css:71 at-rule", "components.css:78 component-selector"]);
  // The same selector twice in the same @media (or both outside one): the app reads only the last.
  assert.deepEqual(rules({ "components.css": inLayer(`\n.btn--x {\n    color: red;\n}\n\n.btn--x,\n.btn--y {\n    color: blue;\n}\n\n@media (max-width: 768px) {\n    .btn--x {\n        color: red;\n    }\n}\n\n@media (max-width: 768px) {\n    .btn--x  {\n        color: red;\n    }\n}\n`) }), ["components.css:75 component-repeat", "components.css:87 component-repeat"]);
});

test("text-loose: text beside elements in an element that is not a text element", () => {
  const p = (body) => rules({ "a.html": page(body) });
  assert.deepEqual(p("<div>Texto <b>x</b></div>"), ["a.html:11 text-loose"]);
  assert.deepEqual(p("<div>a<b>x</b>c</div>\n<section>\n  <b>x</b>\n  Texto\n</section>"), ["a.html:11 text-loose", "a.html:11 text-loose", "a.html:14 text-loose"]);
  for (const ok of ["<p>Olá <strong>mundo</strong></p>", "<div>só texto</div>", "<div>a<br>b<wbr>c</div>", "<div><style>@scope { :scope { color: red; } }</style>Texto</div>", "<div>\n  <b>x</b>\n</div>", "<svg><text>a <tspan>b</tspan></text></svg>",
    '<ul><li>Item <a href="#">x</a></li></ul>', "<dl><dt>a <b>b</b></dt><dd>c <i>d</i></dd></dl>", "<table><tr><th>a <b>b</b></th><td>c <i>d</i></td></tr></table>",
    "<figure><figcaption>a <b>b</b></figcaption></figure>", "<blockquote>a <b>b</b></blockquote>", "<details><summary>a <b>b</b></summary></details>"])
    assert.deepEqual(p(ok), [], ok);
  assert.equal(lint(folder({ "a.html": page("<div>Texto  solto <b>x</b></div>") })).find((e) => e.rule === "text-loose").text, '"Texto solto" in <div>: loose text goes in a <span>');
});

test("an element's <style>: no comment, one declaration per property, no revert-layer in the base, max-width below min-width, a block after each at-rule", () => {
  const p = (css) => lint(folder({ "a.html": page(`<div><style>${css}</style><b>x</b></div>`) })).map((e) => `${e.rule}: ${e.text}`);
  const comment = ["scope-style: a comment: an element's <style> holds none"];
  assert.deepEqual(p("/* x */@scope { :scope { padding: 1rem; } }"), comment);
  assert.deepEqual(p("@scope { /* x */ :scope { padding: 1rem; } }"), comment);
  assert.deepEqual(p("@scope { :scope { padding: 1rem; } @media (max-width: 768px) { /* x */ :scope { padding: 0; } } }"), comment);
  assert.deepEqual(p("@scope { :scope { padding: 1rem; /* x */ } }"), comment);
  assert.deepEqual(p("@scope { :scope { width: 100%; width: stretch; } }"), ["scope-style: width twice in :scope: one declaration per property"]);
  assert.deepEqual(p("@scope { :scope { color: red; } @media (max-width: 768px) { :scope { color: blue; color: green; } } }"), ["scope-style: color twice in @media (max-width: 768px): one declaration per property"]);
  assert.deepEqual(p("@scope { :scope { color: revert-layer; } }"), ["scope-style: color: revert-layer in the base :scope: leave the declaration out"]);
  assert.deepEqual(p("@scope { :scope { color: red; } @media (max-width: 768px) { :scope { color: revert-layer; } } }"), []);
  assert.deepEqual(p("@scope { :scope { gap: 2rem; } @media (max-width: 768px) { :scope { gap: 1rem; } } @media (min-width: 360px) { :scope { gap: 3rem; } } }"),
    ["scope-style: @media (max-width: 768px) and (min-width: 360px) overlap: every max-width goes below every min-width"]);
  assert.deepEqual(p("@scope;"), ["scope-style: one @scope { … } with no selector"]);
  assert.deepEqual(p("@scope { :scope { color: red; } @media (max-width: 768px); }"), ["scope-style: @media (max-width: 768px): only :scope { … } first, then @media (max-width: Npx) or (min-width: Npx) { :scope { … } }"]);
});

test("an element's <style> comes back the same through the app's own read and write, or the lint gives the form to write", () => {
  const p = (css) => lint(folder({ "a.html": page(`<div><style>${css}</style><b>x</b></div>`) })).map((e) => `${e.rule}: ${e.text}`);
  // the @media in another order than the base: a write elsewhere would put padding last, and the top would change
  assert.deepEqual(p("@scope { :scope { padding: 1rem; padding-top: 2rem; } @media (max-width: 768px) { :scope { padding-top: 0; padding: 3rem; } } }"), [
    "scope-style: not as the app writes it, which is: @scope { :scope { padding: 1rem; padding-top: 2rem; } @media (max-width: 768px) { :scope { padding: 3rem; padding-top: 0; } } }",
  ]);
  assert.deepEqual(p("@scope { :scope { padding: 1rem; padding-top: 2rem; } @media (max-width: 768px) { :scope { padding: 3rem; padding-top: 0; } } }"), []);
  assert.deepEqual(p("@scope { :scope { } }"), ["scope-style: not as the app writes it, which is: no <style>"]);
  assert.deepEqual(p("@scope { @media (max-width: 0768px) { :scope { gap: 0; } } }"), ["scope-style: not as the app writes it, which is: @scope { @media (max-width: 768px) { :scope { gap: 0; } } }"]);
  // spaces and line breaks are free
  assert.deepEqual(p("@scope {\n  :scope {\n    gap: 1rem;\n  }\n  @media (max-width: 768px) {\n    :scope { gap: 0 }\n  }\n}"), []);
});

test("where a <style> goes: holdsStyle by tag and namespace; the parser's and the content's limits", () => {
  for (const tag of ["div", "p", "section", "li", "td", "table", "button", "a", "span", "ul"]) assert.ok(holdsStyle(tag), tag);
  for (const tag of ["img", "input", "br", "textarea", "title", "colgroup", "pre", "listing", "select", "option", "optgroup", "audio", "video", "object", "canvas", "picture", "iframe", "xmp", "noscript"]) assert.ok(!holdsStyle(tag), tag);
  assert.ok(!holdsStyle("a", false)); // an SVG <a>
  assert.ok(SHUT.has("colgroup") && SHUT.has("pre"));
  const p = (body) => rules({ "a.html": page(body) });
  const own = "<style>@scope { :scope { color: red; } }</style>";
  assert.deepEqual(p(`<pre>${own}code</pre>`), ["a.html:11 html-style"]);
  assert.deepEqual(p(`<svg><g>${own}</g></svg>`), ["a.html:11 html-style"]);
  assert.deepEqual(p(`<table><tbody>${own}<tr><td>a</td></tr></tbody></table>`), []);
});
