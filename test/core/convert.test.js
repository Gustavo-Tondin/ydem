import { test } from "node:test";
import assert from "node:assert/strict";
import { contentText, convertPages, cuts, hiddenCuts, isolateCanvas, lostToReset, merge, rebase, samples, scopeStyle, senseOf, tokenClash, tokensCss, widthRules, winners, writePage } from "../../src/core/convert/convert.js";

const L = { padding: ["padding-top", "padding-right", "padding-bottom", "padding-left"], "padding-left": ["padding-left"], color: ["color"], margin: ["margin-top", "margin-right", "margin-bottom", "margin-left"], display: ["display"] };

test("cuts: width conditions in px, em and ranges; anything else is frozen", () => {
  assert.deepEqual(cuts(["(max-width: 768px)", "(min-width: 520px)", "(width <= 360px)", "(width > 1000px)", "(48em <= width < 64em)", "screen and (min-width: 1080px)"]),
    { cuts: [360, 519, 767, 768, 1000, 1023, 1079], frozen: [] });
  assert.deepEqual(cuts(["(prefers-color-scheme: dark)", "print"]).frozen, ["(prefers-color-scheme: dark)", "print"]);
});

test("samples: each width of the page's list, measured at itself; hiddenCuts: the cuts inside one range", () => {
  assert.deepEqual(samples([1440, 768, 360]), [{ width: 1440, key: 1440 }, { width: 768, key: 768 }, { width: 360, key: 360 }]);
  const spec = { widths: [360, 768, 1440], source: 1440, sense: "max" };
  assert.deepEqual(hiddenCuts([360, 500, 767, 768, 1000], spec), [500, 767, 1000]);
  assert.equal(senseOf({ widths: [360, 768, 1440], source: 1440 }), "max");
  assert.equal(senseOf({ widths: [360, 768, 1440], source: 360 }), "min");
  assert.equal(senseOf({ widths: [360, 768, 1440], source: 768 }), null);
});

test("isolateCanvas: data-source and data-range on the frames of a page with breakpoints", () => {
  const html = '<section class="frame" data-src="a.html" data-widths="1440 768" data-x="0" data-y="0"></section>\n<section class="frame" data-src="b.html" data-widths="1440" data-x="0" data-y="9"></section>';
  const specs = new Map([["a.html", { widths: [768, 1440], source: 1440, sense: "max" }], ["b.html", { widths: [1440], source: 1440, sense: null }]]);
  assert.equal(isolateCanvas(html, specs), html.replace('data-widths="1440 768"', 'data-widths="1440 768" data-source="1440" data-range="max"'));
});

test("isolateCanvas: a frame without the source loses its data-source; one with no widths/source gets data-range after data-src", () => {
  const specs = new Map([["a.html", { widths: [768, 1440], source: 1440, sense: "max" }]]);
  const frame = (attrs) => `<section class="frame" data-src="a.html" ${attrs}></section>`;
  assert.equal(isolateCanvas(frame('data-widths="768" data-source="768" data-x="0"'), specs), frame('data-widths="768" data-range="max" data-x="0"'));
  assert.equal(isolateCanvas(frame('data-x="0" data-y="0"'), specs), frame('data-range="max" data-x="0" data-y="0"'));
});

test("tokenClash: a token whose ranges cross the kept ones is refused, so tokensCss never throws for it", () => {
  const kept = new Map([["--a", "if(media(width <= 768px): 1rem; else: 2rem)"]]);
  assert.equal(tokenClash(kept, { name: "--b", value: "if(media(width <= 768px): 3rem; else: 4rem)" }, 1440), null);
  assert.match(tokenClash(kept, { name: "--c", value: "if(media(width <= 900px): 3rem; else: 4rem)" }, 1440), /crosses/);
  assert.equal(tokenClash(kept, { name: "--d", value: "1rem" }, 1440), null);
});

test("winners: the declarations that still win a longhand, !important last", () => {
  const d = (name, value, important = false) => ({ name, value, important });
  assert.deepEqual(winners([d("padding-left", "1rem"), d("padding", "2rem"), d("color", "red", true), d("color", "blue"), d("padding-left", "3rem")], L),
    [{ name: "padding", value: "2rem" }, { name: "padding-left", value: "3rem" }, { name: "color", value: "red" }]);
});

test("lostToReset: the browser's margin in em and content-box where the site does not set them", () => {
  assert.deepEqual(lostToReset({ boxSizing: "content-box", fontSize: 20, margins: [20, 0, 20, 0] }, new Set()), [{ name: "box-sizing", value: "content-box" }, { name: "margin", value: "1em 0" }]);
  assert.deepEqual(lostToReset({ boxSizing: "border-box", fontSize: 16, margins: [16, 0, 16, 0] }, new Set(["margin-top", "margin-right", "margin-left"])), [{ name: "margin-bottom", value: "1em" }]);
});

const SPEC = { widths: [360, 768, 1440], source: 1440, sense: "max" };

test("merge: the source's value and a branch where a width differs; the longhand repeated where its shorthand comes first", async () => {
  const at = new Map([
    [1440, [{ name: "padding", value: "2rem" }, { name: "color", value: "red" }]],
    [768, [{ name: "padding", value: "2rem" }, { name: "padding-left", value: "1rem" }, { name: "color", value: "red" }, { name: "margin", value: "0" }]],
    [360, [{ name: "padding", value: "1rem" }, { name: "color", value: "red" }]],
  ]);
  const asked = [];
  const fill = async (list, name) => (asked.push(name), list.find((d) => d.name === "padding").value);
  const { decls, notes } = await merge(at, { spec: SPEC, longhands: L, fill });
  assert.deepEqual(decls, [
    { name: "padding", value: "if(media(width <= 360px): 1rem; else: 2rem)" },
    { name: "padding-left", value: "if(media(width <= 360px): 1rem; media(360px < width <= 768px): 1rem; else: 2rem)" },
    { name: "color", value: "red" },
  ]);
  assert.deepEqual(asked, ["padding-left", "padding-left"]); // 1440 and 360: padding comes first there
  assert.deepEqual(notes, []);
});

test("merge: a value of the middle breakpoint does not reach the narrower one", async () => {
  const at = new Map([[1440, [{ name: "gap", value: "2rem" }]], [768, [{ name: "gap", value: "1rem" }]], [360, [{ name: "gap", value: "2rem" }]]]);
  assert.deepEqual((await merge(at, { spec: SPEC, longhands: L, fill: async () => "" })).decls, [{ name: "gap", value: "if(media(360px < width <= 768px): 1rem; else: 2rem)" }]);
  // no value at the source, one at 768: a base of nothing, the branch alone
  const only = new Map([[1440, []], [768, [{ name: "gap", value: "1rem" }]], [360, []]]);
  assert.deepEqual((await merge(only, { spec: SPEC, longhands: L, fill: async () => "" })).decls, [{ name: "gap", value: "if(media(360px < width <= 768px): 1rem; else: revert-layer)" }]);
});

test("widthRules and scopeStyle: the source in :scope, the narrower widths widest first, the wider narrowest first", () => {
  const css = widthRules([{ name: "display", value: "if(media(width <= 360px): block; media(360px < width <= 768px): none; media(width >= 1920px): grid; media(1600px <= width < 1920px): flex; else: flex)" }, { name: "gap", value: "1rem" }], 1440);
  assert.deepEqual(css, { base: [["display", "flex"], ["gap", "1rem"]], media: [["(360px < width <= 768px)", [["display", "none"]]], ["(width <= 360px)", [["display", "block"]]], ["(1600px <= width < 1920px)", [["display", "flex"]]], ["(width >= 1920px)", [["display", "grid"]]]] });
  assert.equal(scopeStyle(widthRules([{ name: "color", value: "red" }])), "<style>@scope { :scope { color: red; } }</style>");
  assert.equal(scopeStyle(css, ["  ", "  "]), `<style>@scope {
    :scope { display: flex; gap: 1rem; }
    @media (360px < width <= 768px) { :scope { display: none; } }
    @media (width <= 360px) { :scope { display: block; } }
    @media (1600px <= width < 1920px) { :scope { display: flex; } }
    @media (width >= 1920px) { :scope { display: grid; } }
  }</style>`);
});

test("writePage: the format's sheets, data-name from the class, the <style> as first child, no script", () => {
  const html = `<!DOCTYPE html>
<html>
<head>
  <link rel="stylesheet" href="css/site.css">
  <style>p { color: red }</style>
</head>
<body>
  <div class="box" style="color: red" onclick="x()">
    <p class="lead">Text <a href="#">link</a></p>
    <img src="a.png" alt="" class="pic">
  </div>
  <script src="a.js"></script>
</body>
</html>
`;
  const styles = [];
  styles[5] = { name: "box", css: { base: [["gap", "1rem"]], media: [["(width <= 768px)", [["gap", "0"]]]] } };
  styles[6] = { name: "lead", css: { base: [["margin", "1em 0"]], media: [] } };
  styles[8] = { name: "pic", style: "width: 2rem" };
  assert.equal(writePage(html, styles, { dir: "sub" }).html, `<!DOCTYPE html>
<html>
<head>
  <link rel="stylesheet" href="../tokens.css">
  <link rel="stylesheet" href="../components.css">
  <link rel="stylesheet" href="../styles.css">
</head>
<body>
  <div data-name="box">
    <style>@scope {
      :scope { gap: 1rem; }
      @media (width <= 768px) { :scope { gap: 0; } }
    }</style>
    <p data-name="lead"><style>@scope { :scope { margin: 1em 0; } }</style>Text <a href="#">link</a></p>
    <img src="a.png" alt="" data-name="pic" style="width: 2rem">
  </div>
</body>
</html>
`);
});

test("writePage: an element named already (a design canvas's frame) keeps its name, not its class's", () => {
  const html = '<!DOCTYPE html>\n<html>\n<head>\n</head>\n<body>\n  <div class="page" data-name="Home 1440"></div>\n</body>\n</html>\n';
  const styles = [];
  styles[3] = { name: "page", css: { base: [["width", "1440px"]], media: [] } };
  const out = writePage(html, styles).html;
  assert.match(out, /<div data-name="Home 1440"><style>/);
  assert.equal(out.match(/data-name=/g).length, 1);
});

test("convertPages: the pages at their canvases' widths, then each design canvas at its world's width, with no breakpoint", () => {
  const list = convertPages("test/fixtures/site-desenho");
  assert.deepEqual(list.map((p) => p.page), ["index.html", "sobre.html", ".ydem/design/explore.html"]);
  assert.deepEqual(list[0].spec, { widths: [360, 540, 768, 1024, 1440], source: 1440, sense: "max" });
  const d = list[2];
  // Its frames span 0 → 4594 px wide and 0 → 3900 px tall (the tallest Fixed frame's bottom), WORLD_PAD (200) around.
  assert.deepEqual(d.world, { x: -200, y: -200, w: 4994, h: 4300, dx: 200, dy: 200 });
  assert.deepEqual(d.spec, { widths: [4994], source: 4994, sense: null });
  assert.equal(d.dir, "", "its <base> puts its URLs at the root");
});

test("rebase and tokensCss", () => {
  assert.equal(rebase('url("../icons/x.svg") url(data:a) url(/b.png)', "css", ""), 'url("icons/x.svg") url(data:a) url(/b.png)');
  assert.equal(rebase("url(img/a.png)", "", "sub"), "url(../img/a.png)");
  const tokens = tokensCss({ root: [{ name: "--pad", value: "if(media(width <= 768px): 1rem; else: 2rem)" }], source: 1440 });
  assert.match(tokens, /^@layer tokens \{\n    \/\* tokens \*\/\n\n    :root \{\n        --pad: 2rem;\n    \}\n\n    @media \(width <= 768px\) \{\n        :root \{\n            --pad: 1rem;\n        \}\n    \}/);
  assert.match(tokens, /margin: 0;\n    \}\n\}\n$/);
});

test("writePage: loose text goes in a <span>, the blank around it outside; the styles keep their elements", () => {
  const html = `<!DOCTYPE html>
<html>
<head>
  <link rel="stylesheet" href="site.css">
</head>
<body>
  <div class="box">
    Texto <b>forte</b> e mais
    <ul>
      <li>Item <a href="#">link</a></li>
    </ul>
  </div>
  <div class="x">Olá <i>a</i></div>
  <p>Olá <strong>mundo</strong></p>
  <div>a<br>b</div>
</body>
</html>
`;
  const styles = [];
  styles[4] = { name: "box", css: { base: [["gap", "1rem"]], media: [] } };
  styles[9] = { name: "x", css: { base: [["gap", "0"]], media: [] } };
  const out = writePage(html, styles).html;
  assert.equal(out.slice(out.indexOf("<body>")), `<body>
  <div data-name="box">
    <style>@scope {
      :scope { gap: 1rem; }
    }</style>
    <span>Texto</span> <b>forte</b> <span>e mais</span>
    <ul>
      <li>Item <a href="#">link</a></li>
    </ul>
  </div>
  <div data-name="x"><style>@scope { :scope { gap: 0; } }</style><span>Olá</span> <i>a</i></div>
  <p>Olá <strong>mundo</strong></p>
  <div>a<br>b</div>
</body>
</html>
`);
});

test("writePage: a `</` from the site is written `<\\/`; modes: a converted one becomes data-mode, another name goes", () => {
  const html = `<!DOCTYPE html>
<html>
<head>
  <link rel="stylesheet" href="site.css">
</head>
<body data-theme="dark">
  <div class="a" data-theme="Dark_Mode" data-mode="nada">x</div>
  <div data-mode="dark">y</div>
</body>
</html>
`;
  const styles = [];
  styles[4] = { name: "a", css: { base: [["background", 'url("a</style>.png")']], media: [["(width <= 768px)", [["content", '"</b>"']]]] } };
  const out = writePage(html, styles, { modes: [{ attr: "data-theme", name: "dark" }, { attr: "data-mode", name: "dark" }] }).html;
  assert.equal(out.slice(out.indexOf("<body")), `<body data-mode="dark">
  <div data-name="a">x</div>
  <div data-mode="dark">y</div>
</body>
</html>
`.replace(">x<", '><style>@scope { :scope { background: url("a<\\/style>.png"); } @media (width <= 768px) { :scope { content: "<\\/b>"; } } }</style>x<'));
});

test("merge: an if() from the site is dropped with a note; the converter writes no !important", async () => {
  const at = new Map([[1440, [{ name: "color", value: "if(style(--x: 1): red; else: blue)" }, { name: "gap", value: "1rem" }]]]);
  const { decls, notes } = await merge(at, { spec: { widths: [1440], source: 1440, sense: null }, longhands: L, fill: async () => "" });
  assert.deepEqual(decls, [{ name: "gap", value: "1rem" }]);
  assert.deepEqual(notes, ["color: if() is not in the format; dropped"]);
  assert.deepEqual(winners([{ name: "color", value: "red", important: true }], L), [{ name: "color", value: "red" }]);
});

test("contentText: the strings a computed content draws, null for anything else", () => {
  assert.equal(contentText('"★ "'), "★ ");
  assert.equal(contentText('""'), "");
  assert.equal(contentText('"a" "b\\"c"'), 'ab"c');
  assert.equal(contentText('"\\2192 x"'), "→x");
  assert.equal(contentText('"→" / ""'), "→");
  assert.equal(contentText('counter(step) ". "'), null);
  assert.equal(contentText("attr(data-x)"), null);
  assert.equal(contentText('url("a.png")'), null);
  assert.equal(contentText("open-quote"), null);
});

test("writePage: ::before and ::after become <span>s, after the <style> and before the end tag; the element's loose text in <span>s", () => {
  const html = `<!DOCTYPE html>
<html>
<head>
  <link rel="stylesheet" href="s.css">
</head>
<body>
  <p class="brand">Estúdio</p>
  <div class="tag">Novo &amp; <b>já</b></div>
  <h1 class="t">
    Título
  </h1>
</body>
</html>
`;
  const styles = [];
  styles[4] = { name: "brand", css: { base: [["font-weight", "700"]], media: [] }, before: { name: "brand::before", text: "★ <", css: { base: [["color", "red"]], media: [] } } };
  styles[5] = { name: "tag", after: { name: "tag::after", text: "", css: { base: [["height", "2px"]], media: [["(width <= 768px)", [["display", "none"]]]] } } };
  styles[7] = { name: "t", after: { name: "t::after", text: " →", css: null } };
  assert.equal(writePage(html, styles).html, `<!DOCTYPE html>
<html>
<head>
  <link rel="stylesheet" href="tokens.css">
  <link rel="stylesheet" href="components.css">
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <p data-name="brand"><style>@scope { :scope { font-weight: 700; } }</style><span data-name="brand::before"><style>@scope { :scope { color: red; } }</style>★ &lt;</span>Estúdio</p>
  <div data-name="tag"><span>Novo &amp;</span> <b>já</b><span data-name="tag::after"><style>@scope { :scope { height: 2px; } @media (width <= 768px) { :scope { display: none; } } }</style></span></div>
  <h1 data-name="t">
    Título
  <span data-name="t::after"> →</span></h1>
</body>
</html>
`);
});

test("writePage: an empty element's <style> stays first, before its ::after", () => {
  const html = `<!DOCTYPE html>\n<html>\n<head>\n</head>\n<body>\n  <button class="c"></button>\n</body>\n</html>\n`;
  const styles = [];
  styles[3] = { name: "c", css: { base: [["width", "1rem"]], media: [] }, after: { name: "c::after", text: "", css: { base: [["inset", "0"]], media: [] } } };
  assert.match(writePage(html, styles).html, /<button data-name="c"><style>@scope \{ :scope \{ width: 1rem; \} \}<\/style><span data-name="c::after"><style>@scope \{ :scope \{ inset: 0; \} \}<\/style><\/span><\/button>/);
});
