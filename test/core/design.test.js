import { after, test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { unnamedLayers } from "../../src/core/components/index.js";
import { DESIGN_DIR, designFiles, designWarnings, loadDesign, newDesign } from "../../src/core/design/index.js";
import { framesOf } from "../../src/core/format/index.js";

const fixture = (name) => new URL(`../fixtures/${name}`, import.meta.url).pathname;
const EXPLORE = `${DESIGN_DIR}/explore.html`;
const tmp = mkdtempSync(join(tmpdir(), "design-"));
after(() => rmSync(tmp, { recursive: true }));
let n = 0;
// A copy of site-desenho with `files` changed: {path: text, or fn(old text) → text}.
const folder = (files = {}) => {
  const dir = join(tmp, String(n++));
  cpSync(fixture("site-desenho"), dir, { recursive: true });
  for (const [f, t] of Object.entries(files)) {
    mkdirSync(join(dir, f, ".."), { recursive: true });
    writeFileSync(join(dir, f), typeof t === "function" ? t(readFileSync(join(dir, f), "utf8")) : t);
  }
  return dir;
};
const rules = (dir, list = lint(dir)) => list.map(({ file, line, rule }) => `${file}:${line} ${rule}`);
// A design canvas with `body` in its <body>.
const canvas = (body) => newDesign("T").replace("<body>\n", `<body>\n${body}\n`);
const frame = (scope, inner = "", name = "F") => `<div data-name="${name}"><style>@scope { :scope { ${scope} } }</style>${inner}</div>`;
const FIXED = "position: absolute; left: 0; top: 0; width: 390px; height: 844px; container-type: size; contain: layout;";
const FIT = "position: absolute; left: -100px; top: 1000.5px; width: 390px; overflow: clip; container-type: inline-size; contain: layout;";
const T = `${DESIGN_DIR}/t.html`;

test("the frames of site-desenho: geometry from each frame's <style>, Fit content with no height", () => {
  const root = fixture("site-desenho");
  assert.deepEqual(designFiles(root), [EXPLORE]);
  const d = loadDesign(root, EXPLORE);
  assert.equal(d.name, "Explore");
  assert.deepEqual(d.problems, []);
  assert.equal(d.frames.length, 12);
  assert.deepEqual(d.frames.map((f) => `${f.name} ${f.x},${f.y} ${f.w}×${f.h ?? "fit"}`), [
    "Home 1440 0,0 1440×900", "Home 1024 1540,0 1024×768", "Home 390 2664,0 390×844", "Home 390 menu 3154,0 390×844",
    "Sobre 1440 0,1100 1440×fit", "Sobre 768 1540,1100 768×1024", "Sobre 390 2408,1100 390×844", "Sobre 390 inteira 2898,1100 390×fit",
    "Contato 1440 0,3000 1440×900", "Contato 1024 1540,3000 1024×768", "Contato 390 2664,3000 390×844", "Referências 3154,3000 1440×900",
  ]);
  assert.deepEqual(d.frames[0], { path: [1, 0], name: "Home 1440", x: 0, y: 0, w: 1440, h: 900, fit: false, line: 12 });
  assert.equal(d.frames.filter((f) => f.fit).length, 2);
  assert.throws(() => loadDesign(root, "index.html"), /no design canvas index\.html/);
  assert.deepEqual(designFiles(fixture("site-formato")), []);
});

test("framesOf: px, a bare 0, negative and fractional numbers; what a frame lacks", () => {
  const { frames, problems } = framesOf(canvas([frame(FIXED), frame(FIT, "", "G")].join("\n")));
  assert.deepEqual(problems, []);
  assert.deepEqual(frames.map(({ path, x, y, w, h, fit }) => [path, x, y, w, h, fit]), [[[1, 0], 0, 0, 390, 844, false], [[1, 1], -100, 1000.5, 390, null, true]]);
  const bad = framesOf(canvas([
    frame("left: 10rem; top: 0; width: 390px; height: 844px; container-type: inline-size;"),
    "<div data-name=\"Bare\"></div>",
    "<style>@scope { :scope { color: red; } }</style>",
    "loose",
  ].join("\n")));
  assert.deepEqual(bad.frames, []);
  assert.deepEqual(bad.problems.map((p) => `${p.line} ${p.text}`), [
    '15 "loose" loose in the <body>: a design canvas holds only frames',
    '12 <div data-name="F">: a frame\'s <style> gives it position: absolute, left in px, container-type: size (a fixed height), contain: layout',
    '13 <div data-name="Bare">: a frame\'s <style> gives it position: absolute, left in px, top in px, width in px, container-type: inline-size (Fit content), contain: layout',
    "14 a <style> of the <body>: a design canvas holds only frames",
  ]);
});

test("newDesign: an empty canvas in the format, nothing for the lint", () => {
  const text = newDesign("Ideias <novas>", "pt-BR");
  assert.match(text, /<base href="\.\.\/\.\.\/">/);
  assert.match(text, /<title>Ideias novas><\/title>/);
  const dir = folder({ [T]: text });
  assert.deepEqual(designFiles(dir), [EXPLORE, T]);
  assert.deepEqual(loadDesign(dir, T).frames, []);
  assert.deepEqual(lint(dir), []);
});

test("lint: site-desenho in the format; site-formato as before (no design canvas)", () => {
  assert.deepEqual(lint(fixture("site-desenho")), []);
  assert.deepEqual(lint(fixture("site-formato")), []);
});

test("lint design-frame: a child of the <body> without its geometry; loose text; a <style> on the <body>", () => {
  assert.deepEqual(rules(folder({ [T]: canvas([frame(FIXED), frame(FIT, "", "G")].join("\n")) })), []);
  assert.deepEqual(rules(folder({ [T]: canvas(frame(FIXED.replace(" contain: layout;", ""))) })), [`${T}:12 design-frame`]);
  assert.deepEqual(rules(folder({ [T]: canvas(frame(FIXED.replace("size;", "inline-size;"))) })), [`${T}:12 design-frame`]);
  assert.deepEqual(rules(folder({ [T]: canvas(frame(FIT.replace("inline-size", "size"))) })), [`${T}:12 design-frame`]);
  assert.deepEqual(rules(folder({ [T]: canvas('<div data-name="F"></div>') })), [`${T}:12 design-frame`]);
  assert.deepEqual(rules(folder({ [T]: canvas("<style>@scope { :scope { color: red; } }</style>") })), [`${T}:12 design-frame`]);
  // Text alone in the <body>: design-frame (and text-loose when it sits beside a frame).
  assert.deepEqual(rules(folder({ [T]: canvas("<span>a</span>") })), [`${T}:12 design-frame`]);
  assert.deepEqual(rules(folder({ [T]: canvas("solto") })), [`${T}:12 design-frame`]);
});

test("lint design-media: no @media on a design canvas, in a frame or inside one", () => {
  const media = "@media (width <= 360px) { :scope { color: red; } }";
  const at = (inner) => canvas(frame(FIXED, `\n<p data-name="P"><style>@scope { :scope { color: blue; } ${inner} }</style>x</p>`));
  assert.deepEqual(rules(folder({ [T]: at("") })), []);
  assert.deepEqual(rules(folder({ [T]: at(media) })), [`${T}:13 design-media`]);
  const own = canvas(`<div data-name="F"><style>@scope { :scope { ${FIXED} } ${media} }</style></div>`);
  assert.deepEqual(rules(folder({ [T]: own })), [`${T}:12 design-media`]);
});

test("lint: a design canvas takes the page rules (sheets by its <base>, known classes, no script)", () => {
  assert.deepEqual(rules(folder({ [T]: canvas(frame(FIXED, '<p class="nope" data-name="P">x</p>')) })), [`${T}:12 class-unknown`]);
  assert.deepEqual(rules(folder({ [T]: canvas(frame(FIXED, "<script></script>")) })), [`${T}:12 html-script`]);
  assert.deepEqual(rules(folder({ [T]: newDesign("T").replace('    <base href="../../">\n', "") })), [`${T}:1 html-sheets`]);
  assert.deepEqual(rules(folder({ [EXPLORE]: (t) => t.replace('<div class="page" data-name="Home 1440">', '<div class="page" data-name="Home 1440" onclick="x()">') })), [`${EXPLORE}:12 html-handler`]);
});

test("unnamedLayers: a frame with no data-name is a layer with no name", () => {
  const dir = folder({ [T]: canvas(frame(FIXED).replace(' data-name="F"', "")) });
  assert.deepEqual(rules(dir, unnamedLayers(dir).filter((u) => u.file === T)), [`${T}:12 layer-unnamed`]);
});

test("designWarnings: vw/vh on a design canvas, cqh in a Fit content frame, vw/vh in the sheets", () => {
  const root = fixture("site-desenho");
  // site-desenho has the vw of site-formato's sheets (D13) and nothing on its canvas.
  assert.deepEqual(rules(root, designWarnings(root)), ["components.css:51 sheet-viewport", "components.css:62 sheet-viewport", "styles.css:16 sheet-viewport", "tokens.css:21 sheet-viewport"]);
  assert.match(designWarnings(root)[0].text, /^padding: 5vw is the viewport's/);
  const dir = folder({
    [T]: canvas([
      frame(FIXED, '\n<p data-name="A"><style>@scope { :scope { width: 50cqw; height: 10cqh; } }</style>x</p>'),
      frame(FIT, '\n<p data-name="B"><style>@scope { :scope { height: 10cqh; padding: 1.5svh; } }</style>x</p>\n<img data-name="I" alt="" style="width: 100vw" src="img/x.png">', "G"),
      frame(FIT.replace("width: 390px;", "width: 390px; min-height: 50cqmin;"), "", "H"),
    ].join("\n")),
  });
  assert.deepEqual(rules(dir, designWarnings(dir).filter((w) => w.file === T)), [`${T}:15 design-viewport`, `${T}:15 design-cqh`, `${T}:16 design-viewport`, `${T}:17 design-cqh`]);
  assert.deepEqual(lint(dir), []); // a warning: the folder stays in the format
  // A number before the unit, as a word of its own: a name with vw in it is no unit.
  assert.deepEqual(designWarnings(folder({ [T]: canvas(frame(FIXED, '\n<p data-name="A"><style>@scope { :scope { --x-1vw: 0; width: var(--w2vw); } }</style>x</p>')) })).filter((w) => w.file === T), []);
});
