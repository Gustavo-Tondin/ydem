import { after, test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lint, locks } from "../../src/core/check/lint.js";
import { SHUT, holdsStyle } from "../../src/core/format/layout.js";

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
// a.html on a canvas of its own: 1440 (the source) 768 360, ≤.
const frame = (src, widths, more = "") => `<section class="frame" data-src="${src}" data-widths="${widths}"${more} data-x="0" data-y="0"></section>\n`;
const onCanvas = { ".ydem/canvas/t.html": frame("a.html", "1440 768 360", ' data-source="1440" data-range="max"') };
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

test("severity (D11): block only where a write would spoil the file; locks: those files, the folder for a sheet", () => {
  const sev = (files) => Object.fromEntries(lint(folder(files)).map((e) => [e.rule, e.severity]));
  // A detail of the format: a warning, nothing locked.
  const loose = lint(folder({ "a.html": page('<p class="nada">a</p>\n<p onclick="x()">b</p>') }));
  assert.deepEqual(loose.map((e) => `${e.rule} ${e.severity}`).sort(), ["class-unknown warn", "html-handler warn"]);
  assert.deepEqual(locks(loose), { folder: false, files: [] });
  // What the app rewrites: the element's <style> and style="".
  assert.deepEqual(sev({ ...onCanvas, "a.html": page('<div><style>@scope { :scope { color: red; } } p {}</style><b>x</b></div>\n<i style="color red">y</i>') }), { "scope-style": "block", "style-attr": "block" });
  assert.deepEqual(sev({ "a.html": page('<div><style>@scope { :scope { width: if(media(width < 5px): 1px; else: 2px); } }</style><b>x</b></div>') })["width-if"], "block");
  // A cascade @media in a <style>: a warning, the write to that element refuses by itself (scopeDecls).
  assert.deepEqual(sev({ "a.html": page('<div><style>@scope { :scope { color: red; } @media (max-width: 768px) { :scope { color: blue; } } }</style><b>x</b></div>') }), { "width-cascade": "warn" });
  // A page that does not parse locks itself; a sheet locks the folder.
  const one = lint(folder({ "a.html": page("<div><style>@scope { :scope { color: red; </style><b>x</b></div>") }));
  assert.deepEqual(locks(one), { folder: false, files: ["a.html"] });
  assert.deepEqual(locks(lint(folder({ "styles.css": "@layer styles { .x { color: red; }" }))), { folder: true, files: ["styles.css"] });
  assert.deepEqual(locks(lint(folder({ "components.css": (t) => t.replace(/^@layer components \{/, "@layer x {") }))).folder, true);
});

test("no JavaScript, no <style>, the three sheets in order", () => {
  assert.deepEqual(rules({ "a.html": page('<p onclick="x()">a</p>\n<a href="javascript:void 0">b</a>\n<script>1</script>', "\n<style>p{}</style>") }), [
    "a.html:6 html-style", "a.html:12 html-handler", "a.html:13 html-js-url", "a.html:14 html-script",
  ]);
  assert.deepEqual(rules({ "b.html": page("").replace('<link rel="stylesheet" href="components.css">\n', "") }), ["b.html:1 html-sheets"]);
  assert.deepEqual(rules({ "sub/c.html": page("").replace(/href="(\w+\.css)"/g, 'href="../$1"') }), []);
  assert.deepEqual(rules({ "d.html": page("").replace("tokens.css", "styles.css") }), ["d.html:1 html-sheets"]);
});

test("an element's own CSS: one @scope as its first child, a range per breakpoint; no if(), no !important", () => {
  const p = (body, more = onCanvas) => rules({ ...more, "a.html": page(body) });
  const own = (css) => `<p><style>@scope { ${css} }</style>a</p>`;
  assert.deepEqual(p(own(":scope { padding: 2rem; } @media (360px < width <= 768px) { :scope { padding: 1rem; } } @media (width <= 360px) { :scope { padding: 0; } }")), []);
  assert.deepEqual(p(own("@media (width <= 360px) { :scope { padding: 0; } } @media (360px < width <= 768px) { :scope { padding: 1rem; } }")), ["a.html:11 scope-style"]);
  assert.deepEqual(p(own(":scope { padding: 2rem; } @media (max-width: 768px) { :scope { padding: 1rem; } }")), ["a.html:11 width-cascade"]);
  assert.deepEqual(p(own(":scope { padding: 2rem; } @media (min-width: 1440px) { :scope { padding: 1rem; } }")), ["a.html:11 width-cascade"]);
  // a range of another list, and a page with no breakpoint (on no canvas, or with one width)
  assert.deepEqual(p(own("@media (width <= 768px) { :scope { padding: 1rem; } }")), ["a.html:11 scope-range"]);
  assert.deepEqual(p(own("@media (width <= 360px) { :scope { padding: 1rem; } }"), {}), ["a.html:11 scope-range"]);
  assert.deepEqual(p(own("@media (width <= 360px) { :scope { padding: 1rem; } }"), { ".ydem/canvas/t.html": frame("a.html", "360") }), ["a.html:11 scope-range"]);
  assert.deepEqual(p(own(":scope { padding: 1rem; }"), {}), []);
  assert.deepEqual(p(own(":scope:hover { color: red; }")), ["a.html:11 scope-style"]);
  assert.deepEqual(p(own(":scope { color: red !important; padding: if(media(width <= 768px): 1rem; else: 2rem); }")), ["a.html:11 scope-style", "a.html:11 important", "a.html:11 width-if"]);
  assert.deepEqual(p("<p><style>.x { color: red; }</style>a</p>"), ["a.html:11 scope-style"]);
  assert.deepEqual(p("<p><b>a</b><style>@scope { :scope { color: red; } }</style></p>"), ["a.html:11 html-style"]);
  assert.deepEqual(p("<ul><li>a</li><style>@scope { :scope { color: red; } }</style></ul>"), ["a.html:11 html-style"]);
  assert.deepEqual(p('<p style="color: red"><style>@scope { :scope { padding: 0; } }</style>a</p>'), ["a.html:11 style-both"]);
  const q = (style) => rules({ "a.html": page(`<img alt="" style="${style}">`) });
  assert.deepEqual(q("width: 2rem"), []);
  assert.deepEqual(q("color: red; {"), ["a.html:11 style-attr"]);
  assert.deepEqual(rules({ "styles.css": inLayer(`\n.wide {\n    gap: if(media(min-width: 1440px): 1rem);\n}\n`) }), ["styles.css:31 width-if"]);
  assert.deepEqual(rules({ "tokens.css": inLayer(`\n@media (width <= 768px) {\n    :root { --pad: 1rem; }\n}\n`) }), []);
  assert.deepEqual(rules({ "tokens.css": inLayer(`\n@media (width <= 768px) {\n    .x { --pad: 1rem; }\n}\n`) }), ["tokens.css:40 at-rule"]);
});

test("classes: a Style or a component's; modes: one tokens.css has", () => {
  assert.deepEqual(rules({ "a.html": page('<p class="lead nada" data-mode="escuro">a</p>\n<p data-mode="sepia" data-name="Livre" data-foo="x">b</p>') }), ["a.html:11 class-unknown", "a.html:12 mode-unknown"]);
  // Any collection (D20): data-app needs a mode of app; data-foo is no collection, data-name never one.
  const app = { "tokens.css": (s) => s.replace("    /* reset */", '    :root, [data-app="tonda"] {\n        --acento: red;\n    }\n\n    [data-app="jott"] {\n        --acento: blue;\n    }\n\n    /* reset */') };
  assert.deepEqual(rules({ ...app, "a.html": page('<p data-app="jott" data-mode="claro">a</p>\n<p data-app="memo">b</p>') }), ["a.html:12 mode-unknown"]);
  assert.deepEqual(rules({ "tokens.css": (s) => s.replace("    /* reset */", '    [data-mode="escuro"] {\n        --x: 1;\n    }\n\n    [data-name="a"] {\n        --x: 1;\n    }\n\n    /* reset */') }), ["tokens.css:31 tokens-rule", "tokens.css:35 tokens-rule"]);
  assert.deepEqual(rules({ "a.html": page('<a class="btn is-active">a</a>') }), []);
});

test("tokens.css: tokens, modes, @font-face and the reset only", () => {
  const t = (fn) => rules({ "tokens.css": fn });
  assert.deepEqual(t((s) => s.replace("{\n", "{\n    @font-face {\n        font-family: X;\n        src: url(fonts/x.woff2);\n    }\n\n")), []);
  assert.deepEqual(t((s) => s.replace("        --color-primary: #305b49;", "        --color-primary: #305b49;\n        color: red;")), ["tokens.css:11 tokens-decl"]);
  // A collection's rule gives the inherited text colour (D8), only as a variable; never the :root of no collection.
  assert.deepEqual(t((s) => s.replace("color: var(--color-text);", "color: var(--color-accent);")), []);
  assert.deepEqual(t((s) => s.replace("color: var(--color-text);", "color: #fff;")), ["tokens.css:5 tokens-decl"]);
  assert.deepEqual(t((s) => s.replace("{\n", "{\n    :root {\n        --x: 1;\n        color: var(--x);\n    }\n\n")), ["tokens.css:4 tokens-decl"]);
  assert.deepEqual(t(inLayer(`\nbody {\n    margin: 0;\n}\n`)), ["tokens.css:40 tokens-rule"]);
  assert.deepEqual(t((s) => s.replace("        margin: 0;\n", "")), ["tokens.css:33 reset"]);
  assert.deepEqual(t((s) => `${s.slice(0, s.indexOf("    /* reset */"))}}\n`), ["tokens.css:1 reset"]);
  assert.deepEqual(t(inLayer(`\n@media (width <= 768px) {\n    :root {\n        color: red;\n    }\n}\n`)), ["tokens.css:40 at-rule"]);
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
  // A Device value (D30): @media <≤ range> with component rules; other at-rules and other selectors in it are not.
  assert.deepEqual(rules({ "components.css": inLayer(`\n@media (width <= 768px) {\n    .btn {\n        color: red;\n    }\n}\n`) }), []);
  assert.deepEqual(rules({ "components.css": inLayer(`\n@supports (display: grid) {\n    .btn {\n        color: red;\n    }\n}\n\n@media (width <= 768px) {\n    .card .btn {\n        color: red;\n    }\n}\n`) }), ["components.css:71 at-rule", "components.css:78 component-selector"]);
  // The same selector twice in the same @media (or both outside one): the app reads only the last.
  assert.deepEqual(rules({ "components.css": inLayer(`\n.btn--x {\n    color: red;\n}\n\n.btn--x,\n.btn--y {\n    color: blue;\n}\n\n@media (width <= 768px) {\n    .btn--x {\n        color: red;\n    }\n}\n\n@media (width <= 768px) {\n    .btn--x  {\n        color: red;\n    }\n}\n`) }), ["components.css:75 component-repeat", "components.css:87 component-repeat"]);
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

test("an element's <style>: no comment, one declaration per property, no revert-layer in the base, ranges that never cross, a block after each at-rule", () => {
  const p = (css) => lint(folder({ ...onCanvas, "a.html": page(`<div><style>${css}</style><b>x</b></div>`) })).map((e) => `${e.rule}: ${e.text}`);
  const comment = ["scope-style: a comment: an element's <style> holds none"];
  const mid = "(360px < width <= 768px)";
  assert.deepEqual(p("/* x */@scope { :scope { padding: 1rem; } }"), comment);
  assert.deepEqual(p("@scope { /* x */ :scope { padding: 1rem; } }"), comment);
  assert.deepEqual(p(`@scope { :scope { padding: 1rem; } @media ${mid} { /* x */ :scope { padding: 0; } } }`), comment);
  assert.deepEqual(p("@scope { :scope { padding: 1rem; /* x */ } }"), comment);
  assert.deepEqual(p("@scope { :scope { width: 100%; width: stretch; } }"), ["scope-style: width twice in :scope: one declaration per property"]);
  assert.deepEqual(p(`@scope { :scope { color: red; } @media ${mid} { :scope { color: blue; color: green; } } }`), [`scope-style: color twice in @media ${mid}: one declaration per property`]);
  assert.deepEqual(p("@scope { :scope { color: revert-layer; } }"), ["scope-style: color: revert-layer in the base :scope: leave the declaration out"]);
  assert.deepEqual(p(`@scope { :scope { color: red; } @media ${mid} { :scope { color: revert-layer; } } }`), []);
  assert.deepEqual(p("@scope { :scope { gap: 2rem; } @media (width <= 768px) { :scope { gap: 1rem; } } @media (width <= 360px) { :scope { gap: 3rem; } } }"),
    ["scope-style: @media (width <= 360px) crosses @media (width <= 768px): the ranges of a <style> never cross"]);
  assert.deepEqual(p(`@scope { @media ${mid} { :scope { gap: 1rem; } } @media ${mid} { :scope { color: red; } } }`), [`scope-style: @media ${mid} twice: one per breakpoint`]);
  assert.deepEqual(p("@scope { @media (360px <= width <= 768px) { :scope { gap: 1rem; } } }"), ["scope-style: @media (360px <= width <= 768px): not a range; a breakpoint is (width <= Bpx), (Apx < width <= Bpx), (width > Apx), (Apx <= width < Bpx), (width >= Apx) or (width < Bpx)"]);
  assert.deepEqual(p("@scope;"), ["scope-style: one @scope { … } with no selector"]);
  assert.deepEqual(p(`@scope { :scope { color: red; } @media ${mid}; }`), [`scope-style: @media ${mid}: only :scope { … } first, then @media <range> { :scope { … } }`]);
  assert.deepEqual(p("@scope { @media (width <= 768px) { :scope { gap: 0; } } }"), ["scope-range: @media (width <= 768px): not a range of this page's breakpoints, 768 (360px < width <= 768px), 360 (width <= 360px)"]);
});

test("an element's <style> comes back the same through the app's own read and write, or the lint gives the form to write", () => {
  const p = (css) => lint(folder({ ...onCanvas, "a.html": page(`<div><style>${css}</style><b>x</b></div>`) })).map((e) => `${e.rule}: ${e.text}`);
  const mid = "(360px < width <= 768px)";
  // the @media in another order than the base: a write elsewhere would put padding last, and the top would change
  assert.deepEqual(p(`@scope { :scope { padding: 1rem; padding-top: 2rem; } @media ${mid} { :scope { padding-top: 0; padding: 3rem; } } }`), [
    `scope-style: not as the app writes it, which is: @scope { :scope { padding: 1rem; padding-top: 2rem; } @media ${mid} { :scope { padding: 3rem; padding-top: 0; } } }`,
  ]);
  assert.deepEqual(p(`@scope { :scope { padding: 1rem; padding-top: 2rem; } @media ${mid} { :scope { padding: 3rem; padding-top: 0; } } }`), []);
  assert.deepEqual(p("@scope { :scope { } }"), ["scope-style: not as the app writes it, which is: no <style>"]);
  // the ranges in another order than below the source nearest first
  assert.deepEqual(p(`@scope { @media (width <= 360px) { :scope { gap: 0; } } @media ${mid} { :scope { gap: 1rem; } } }`), [`scope-style: not as the app writes it, which is: @scope { @media ${mid} { :scope { gap: 1rem; } } @media (width <= 360px) { :scope { gap: 0; } } }`]);
  // spaces and line breaks are free
  assert.deepEqual(p(`@scope {\n  :scope {\n    gap: 1rem;\n  }\n  @media ${mid} {\n    :scope { gap: 0 }\n  }\n}`), []);
});

test("the cascade of before is width-cascade (View only), in a <style>, components.css and tokens.css", () => {
  assert.deepEqual(rules({ ...onCanvas, "a.html": page("<p><style>@scope { :scope { gap: 0; } @media (max-width: 768px) { :scope { gap: 1rem; } } }</style>a</p>") }), ["a.html:11 width-cascade"]);
  assert.deepEqual(rules({ "components.css": inLayer(`\n@media (max-width: 768px) {\n    .btn {\n        color: red;\n    }\n}\n`) }), ["components.css:71 width-cascade"]);
  assert.deepEqual(rules({ "tokens.css": inLayer(`\n@media (min-width: 1920px) {\n    :root { --pad: 1rem; }\n}\n`) }), ["tokens.css:40 width-cascade"]);
});

test("page-source and page-range: the frames of a page agree on every canvas, reported on the canvas line", () => {
  assert.deepEqual(rules({ ".ydem/canvas/t.html": `\n${frame("index.html", "1440 768", ' data-source="768" data-range="max"')}` }).filter((r) => !r.includes("scope-")), [".ydem/canvas/t.html:2 page-source"]);
  assert.deepEqual(rules({ ".ydem/canvas/t.html": frame("index.html", "1440 360", ' data-source="1440" data-range="min"') }).filter((r) => !r.includes("scope-")), [".ydem/canvas/t.html:1 page-range"]);
  // case 4: two canvases, one list: the ranges hold on both
  assert.deepEqual(rules({ ".ydem/canvas/t.html": frame("a.html", "1440 768", ' data-source="1440" data-range="max"') + frame("a.html", "1440 360", ' data-source="1440" data-range="max"').replace('data-y="0"', 'data-y="900"'),
    "a.html": page("<p><style>@scope { :scope { gap: 0; } @media (360px < width <= 768px) { :scope { gap: 1rem; } } @media (width <= 360px) { :scope { gap: 2rem; } } }</style>a</p>") }), []);
});

test("tokens.css: ≤ ranges below the source, ≥ above, as their widths give them, none crossing", () => {
  const t = (more) => rules({ "tokens.css": inLayer(more.map((c) => `\n@media ${c} {\n    :root { --pad: 1rem; }\n}\n`).join("")) });
  assert.deepEqual(t(["(768px < width <= 1024px)", "(width <= 768px)", "(width >= 1920px)"]), []);
  assert.deepEqual(t(["(1440px <= width < 1920px)", "(width >= 1920px)"]), []);
  assert.deepEqual(t(["(width <= 1024px)", "(width <= 768px)"]), ["tokens.css:40 at-rule"]); // 1024's floor is 768
  assert.deepEqual(t(["(width <= 768px)", "(width <= 768px)"]), ["tokens.css:44 at-rule"]);
  assert.deepEqual(t(["(width <= 1440px)", "(width >= 768px)"]), ["tokens.css:40 at-rule", "tokens.css:44 at-rule"]);
  assert.deepEqual(t(["(width < 768px)"]), ["tokens.css:40 at-rule"]);
});

test("component-range: each component's ranges ≤, each floor the width before its top in its list (Device ∪ tops)", () => {
  const c = (blocks) => rules({ "components.css": inLayer(blocks.map(([cond, sel]) => `\n@media ${cond} {\n    ${sel} {\n        color: red;\n    }\n}\n`).join("")) });
  assert.deepEqual(c([["(412px < width <= 768px)", ".btn"], ["(width <= 412px)", ".btn"], ["(width <= 768px)", ".card"]]), []);
  assert.deepEqual(c([["(width <= 768px)", ".btn"], ["(width <= 412px)", ".btn"]]), ["components.css:71 component-range"]);
  assert.deepEqual(c([["(width >= 768px)", ".btn"]]), ["components.css:71 component-range"]);
  // the main's Device widths join the list: card's 768 range floors at 412
  const device = {
    ".ydem/canvas/components.html": frame(".ydem/components/blocos.html", "1440 768 412"),
    ".ydem/components/blocos.html": page('<div data-name="card" data-device="Device: Desktop, Tablet 768, Mobile 412"><article class="card"><p class="card__text">a</p></article></div>'),
  };
  const lines = (list) => rules({ ...device, "components.css": inLayer(list.map(([cond, sel]) => `\n@media ${cond} {\n    ${sel} {\n        color: red;\n    }\n}\n`).join("")) });
  assert.deepEqual(lines([["(width <= 768px)", ".card__text"]]), ["components.css:71 component-range"]);
  assert.deepEqual(lines([["(412px < width <= 768px)", ".card__text"], ["(width <= 412px)", ".card"]]), []);
  assert.equal(lint(folder({ ...device, "components.css": inLayer("\n@media (width <= 768px) {\n    .card {\n        color: red;\n    }\n}\n") })).find((e) => e.rule === "component-range").text,
    "@media (width <= 768px): .card's range up to 768 is (412px < width <= 768px) (its widths 412 768)");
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
