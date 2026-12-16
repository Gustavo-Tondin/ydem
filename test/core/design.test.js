import { after, test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lint, locks } from "../../src/core/check/index.js";
import { componentProblems, pageEdit, unnamedLayers, variantEdit } from "../../src/core/components/index.js";
import { readClasses, styleEdit } from "../../src/core/sheets/index.js";
import { modeEdit } from "../../src/core/tokens/index.js";
import { DESIGN_DIR, addFrame, designFiles, designWarnings, duplicateFrame, editDesign, isDesign, loadDesign, moveFrame, newDesign, removeFrame, renameFrame, sizeFrame, unwrapFrame, wrapFrames } from "../../src/core/design/index.js";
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
  // D10: a warning, the canvas still edits; a write to that element refuses and keeps its @media,
  // one beside it writes.
  const dir = folder({ [T]: canvas(frame(FIXED, `\n<p data-name="P"><style>@scope { :scope { color: blue; } ${media} }</style>x</p>\n<p data-name="Q">y</p>`)) });
  assert.deepEqual(locks(lint(dir)), { folder: false, files: [] });
  assert.equal(lint(dir)[0].severity, "warn");
  const html = readFileSync(join(dir, T), "utf8");
  assert.throws(() => editDesign(html, [{ op: "style", path: [1, 0, 1], prop: "padding", value: "8px" }]), /has a @media of the page it came from/);
  const r = editDesign(html, [{ op: "style", path: [1, 0, 2], prop: "padding", value: "8px" }]);
  assert.ok(r.text.includes(`${media} }</style>x</p>`) && r.text.includes("padding: 8px"), r.text);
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
  assert.deepEqual(designWarnings(fixture("site-formato")), []); // no design canvas: the viewport is the site's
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

// The lines that differ between `a` and `b`, past their common first and last lines: [gone, come].
// Everything outside them is the same byte for byte.
const hunk = (a, b) => {
  const [x, y] = [a.split("\n"), b.split("\n")];
  let i = 0, j = 0;
  while (i < x.length && i < y.length && x[i] === y[i]) i++;
  while (j < x.length - i && j < y.length - i && x.at(-1 - j) === y.at(-1 - j)) j++;
  return [x.slice(i, x.length - j), y.slice(i, y.length - j)];
};
const EX = readFileSync(join(fixture("site-desenho"), EXPLORE), "utf8");
const LINES = EX.split("\n");
// Home 390 (frame [1, 2]): its start tag's index in LINES, then its <style>'s, and all its lines.
const H = framesOf(EX).frames[2].line - 1;
const HOME = LINES.slice(H, LINES.indexOf("    </div>", H) + 1);
const geo = (text, name) => { const f = framesOf(text).frames.find((x) => x.name === name); return f && `${f.path} ${f.x},${f.y} ${f.w}×${f.h ?? "fit"}`; };
// The lint of site-desenho with explore.html as `text`.
const clean = (text) => assert.deepEqual(lint(folder({ [EXPLORE]: text })), []);

test("addFrame: a frame last in the <body>, its geometry and white fill in its <style>; Fit content with no height", () => {
  const empty = newDesign("T");
  const a = addFrame(empty, { name: "Home 390", x: 0, y: 0, w: 390, h: 844 });
  assert.deepEqual(a.path, [1, 0]);
  assert.deepEqual(hunk(empty, a.text), [[], [
    '    <div data-name="Home 390">',
    "        <style>@scope { :scope { position: absolute; left: 0; top: 0; width: 390px; height: 844px; overflow: clip; container-type: size; contain: layout; background-color: #ffffff; } }</style>",
    "    </div>",
  ]]);
  const b = addFrame(a.text, { name: 'Sobre "1"', x: -40.125, y: 1000, w: 1440 });
  assert.deepEqual(b.path, [1, 1]);
  assert.deepEqual(hunk(a.text, b.text)[1], [
    "    <div data-name='Sobre \"1\"'>",
    "        <style>@scope { :scope { position: absolute; left: -40.13px; top: 1000px; width: 1440px; overflow: clip; container-type: inline-size; contain: layout; background-color: #ffffff; } }</style>",
    "    </div>",
  ]);
  assert.deepEqual(framesOf(b.text).frames.map((f) => [f.name, f.x, f.y, f.w, f.h, f.fit]), [["Home 390", 0, 0, 390, 844, false], ['Sobre "1"', -40.13, 1000, 1440, null, true]]);
  assert.deepEqual(lint(folder({ [T]: b.text })), []);
  const c = addFrame(EX, { name: "Novo", x: 0, y: 5000, w: 800, h: 600 });
  assert.deepEqual(c.path, [1, 12]);
  assert.equal(hunk(EX, c.text)[0].length, 0);
  clean(c.text);
  assert.throws(() => addFrame(EX, { name: "Home 390", x: 0, y: 0, w: 390 }), /a frame "Home 390" is on the canvas already/);
  assert.throws(() => addFrame(empty, { name: "A", x: 0, y: 0, w: 0 }), /width is above 0/);
  assert.throws(() => addFrame(empty, { name: "A", x: NaN, y: 0, w: 10 }), /x is a number of px/);
  assert.throws(() => addFrame(empty, { name: " ", x: 0, y: 0, w: 10 }), /cannot be empty/);
});

test("moveFrame, sizeFrame, renameFrame: only the frame's <style> or start tag line changes", () => {
  const home = [1, 2]; // Home 390, 2664,0 390×844
  const m = moveFrame(EX, home, -10, 2000.5);
  assert.deepEqual(hunk(EX, m.text), [[LINES[H + 1]], [LINES[H + 1].replace("left: 2664px; top: 0;", "left: -10px; top: 2000.5px;")]]);
  assert.equal(geo(m.text, "Home 390"), "1,2 -10,2000.5 390×844");
  const fit = sizeFrame(EX, home, { h: null });
  assert.deepEqual(hunk(EX, fit.text)[1], [LINES[H + 1].replace(" height: 844px;", "").replace("container-type: size", "container-type: inline-size")]);
  assert.equal(geo(fit.text, "Home 390"), "1,2 2664,0 390×fit");
  const fixed = sizeFrame(fit.text, home, { w: 400, h: 800 });
  assert.equal(geo(fixed.text, "Home 390"), "1,2 2664,0 400×800");
  assert.equal(hunk(EX, fixed.text)[1].length, 1);
  assert.equal(sizeFrame(EX, home, { w: 390 }).text, EX); // the same value: the same file
  const n = renameFrame(EX, home, "  Celular   390 ");
  assert.deepEqual(hunk(EX, n.text)[1], ['    <div class="page" data-name="Celular 390">']);
  assert.equal(renameFrame(EX, home, "Home 390").text, EX); // its own name
  assert.throws(() => renameFrame(EX, home, "Home 1440"), /already/);
  for (const t of [m.text, fit.text, fixed.text, n.text]) clean(t);
  assert.throws(() => moveFrame(EX, [1, 2, 1], 0, 0), /no frame at \[1,2,1\]/);
  assert.throws(() => sizeFrame(EX, home, { h: -1 }), /height is above 0/);
});

test("duplicateFrame: a copy right after it, named \"<name> copy\", to the right past the frames in the way", () => {
  const d1 = duplicateFrame(EX, [1, 2]);
  assert.deepEqual(d1.path, [1, 3]);
  // 2664 + 390 + GAP would sit on Home 390 menu (3154–3544): past it.
  assert.equal(geo(d1.text, "Home 390 copy"), "1,3 3624,0 390×844");
  const [gone, come] = hunk(EX, d1.text);
  assert.equal(gone.length, 0);
  // The copy is Home 390's lines with its name and x (where they start in the hunk is the diff's).
  assert.equal(come.length, HOME.length);
  assert.equal(d1.text.split("\n").slice(H + HOME.length, H + 2 * HOME.length).join("\n"), HOME.join("\n").replace('"Home 390"', '"Home 390 copy"').replace("left: 2664px", "left: 3624px"));
  const d2 = duplicateFrame(d1.text, [1, 2]);
  assert.equal(geo(d2.text, "Home 390 copy 2"), "1,3 4094,0 390×844");
  // A Fit content frame's height counts as endless: Sobre 390 inteira's copy goes past Referências (3154,3000), below it.
  assert.equal(geo(duplicateFrame(EX, [1, 7]).text, "Sobre 390 inteira copy"), "1,8 4674,1100 390×fit");
  // Alt + drag: the copy where it was dropped.
  assert.equal(geo(duplicateFrame(EX, [1, 2], [-500, 1200]).text, "Home 390 copy"), "1,3 -500,1200 390×844");
  clean(d1.text), clean(d2.text);
});

test("removeFrame: its lines leave, the rest byte for byte", () => {
  const r = removeFrame(EX, [1, 11]);
  assert.deepEqual(r.path, [1]);
  assert.equal(hunk(EX, r.text)[1].length, 0);
  assert.equal(framesOf(r.text).frames.length, 11);
  assert.equal(geo(r.text, "Referências"), undefined);
  clean(r.text);
  assert.throws(() => removeFrame(EX, [1, 0, 1]), /no frame/);
});

test("wrapFrames, unwrapFrame: a frame around frames where they show, and taken out again", () => {
  // Home 1024 and Home 390 into "Frame 1" at Home 1024's place; their box is the new frame's.
  const w = wrapFrames(EX, [[1, 2], [1, 1]]);
  assert.deepEqual(w.path, [1, 1]);
  assert.equal(geo(w.text, "Frame 1"), "1,1 1540,0 1514×844");
  assert.equal(framesOf(w.text).frames.length, 11);
  assert.match(w.text, /data-name="Home 390"[\s\S]*?left: 1124px; top: 0/);
  clean(w.text);
  // A Fit content one needs its height as drawn.
  assert.throws(() => wrapFrames(EX, [[1, 4]]), /Fit content/);
  assert.equal(geo(wrapFrames(EX, [[1, 4]], [600]).text, "Frame 1"), "1,4 0,1100 1440×600");
  // Taken out: the two back where they were, one undo of the other but the lines' indentation.
  const u = unwrapFrame(w.text, [1, 1]);
  assert.deepEqual(u.paths, [[1, 1], [1, 2]]);
  assert.equal(geo(u.text, "Home 1024"), "1,1 1540,0 1024×768");
  assert.equal(geo(u.text, "Home 390"), "1,2 2664,0 390×844");
  assert.equal(u.text, EX);
  // Something in it that is no frame stays: refused.
  assert.throws(() => unwrapFrame(EX, [1, 0]), /only frames go on a design canvas/);
});

test("editDesign: a style is the :scope's, no width; an element moves and pastes between frames; the <body> holds only frames", () => {
  const hero = [1, 0, 2]; // Home 1440 › Hero
  const s = editDesign(EX, [{ op: "style", path: [1, 2, 1], prop: "padding", value: "2rem" }]); // Home 390 › header
  assert.match(hunk(EX, s.text)[1].join("\n"), /^\s*<style>@scope \{\n\s*:scope \{ padding: 2rem; \}\n\s*\}<\/style>$/);
  assert.equal(hunk(EX, s.text)[0].length, 0);
  assert.throws(() => editDesign(EX, [{ op: "style", path: hero, prop: "padding", value: "2rem", width: 390 }]), /a width needs its source/);
  // The editor's one frame of the canvas: its width is the edit's source, the base.
  assert.equal(editDesign(EX, [{ op: "style", path: [1, 2, 1], prop: "padding", value: "2rem", width: 5000, source: 5000 }]).text, s.text);
  assert.throws(() => editDesign(EX, [{ op: "style", path: hero, prop: "padding", value: "2rem", width: 390, source: 1440 }]), /@media|width|breakpoint/);
  assert.throws(() => editDesign(EX, [{ op: "insert", path: hero, html: "<p>x</p>", only: { width: 390, display: "block" } }]), /a width needs its source/);
  // Hero of Home 1440 into Home 390 (after its header), and back: the same file.
  const mv = editDesign(EX, [{ op: "move", from: hero, to: [1, 2], index: 2 }]);
  assert.equal(mv.all[0].path.join(), "1,2,2");
  assert.equal(framesOf(mv.text).frames.length, 12);
  assert.equal(editDesign(mv.text, [{ op: "move", from: [1, 2, 2], to: [1, 0], index: 2 }]).text, EX);
  // Paste: the element's text inserted into another frame.
  const p = editDesign(EX, [{ op: "insert", path: [1, 2, 1], html: '<p class="lead" data-name="Colado">Colado</p>' }]);
  assert.equal(hunk(EX, p.text)[0].length, 0);
  for (const t of [s.text, mv.text, p.text]) clean(t);
  // What would leave the <body> with no frame there is refused.
  assert.throws(() => editDesign(EX, [{ op: "move", from: hero, to: [1], index: 0 }]), /a frame's <style> gives it position: absolute/);
  assert.throws(() => editDesign(EX, [{ op: "style", path: [1, 0], prop: "position", value: "" }]), /a frame's <style> gives it position: absolute/);
  // A frame's height taken off or set (the panel's Height, a handle): its container-type follows, one hunk.
  const fit = editDesign(EX, [{ op: "style", path: [1, 0], prop: "height", value: "" }]);
  assert.equal(geo(fit.text, "Home 1440"), "1,0 0,0 1440×fit");
  assert.match(fit.text, /left: 0; top: 0; width: 1440px; overflow: clip; container-type: inline-size;/);
  const fixed = editDesign(fit.text, [{ op: "style", path: [1, 0], prop: "height", value: "700px" }]);
  assert.equal(geo(fixed.text, "Home 1440"), "1,0 0,0 1440×700");
  assert.equal(hunk(EX, fixed.text)[1].length, 1);
  clean(fit.text), clean(fixed.text);
  assert.throws(() => editDesign(EX, [{ op: "style", path: [1, 0], prop: "height", value: "100%" }]), /height in px/);
  // The panel's and the handles' rem: px on a frame.
  const rem = editDesign(EX, [{ op: "style", path: [1, 0], prop: "width", value: "24.375rem" }, { op: "style", path: [1, 0], prop: "height", value: "52.75rem" }, { op: "style", path: [1, 0], prop: "left", value: "-2.5rem" }]);
  assert.equal(geo(rem.text, "Home 1440"), "1,0 -40,0 390×844");
  clean(rem.text);
  // An element's height inside a frame is its own: no container-type.
  assert.doesNotMatch(hunk(EX, editDesign(EX, [{ op: "style", path: [1, 2, 1], prop: "height", value: "4rem" }]).text)[1].join(), /container-type/);
  const inFrame = editDesign(EX, [{ op: "move", from: [1, 1], to: [1, 0], index: 1 }]); // a frame into another: no longer a frame, but nothing loose
  assert.equal(framesOf(inFrame.text).frames.length, 11);
});

test("pageEdit: a design canvas edits with no breakpoint; a main's change of shape reaches its instances there", () => {
  const dir = folder();
  assert.ok(isDesign(EXPLORE) && !isDesign("index.html") && !isDesign(`${DESIGN_DIR}/a/b.html`));
  const spec = () => { throw new Error("a design canvas asks for no breakpoints"); };
  const w = pageEdit(dir, { page: EXPLORE, op: "style", path: [1, 2, 1], prop: "gap", value: "1rem" }, { spec });
  assert.deepEqual(w.writes.map((x) => x.file), [EXPLORE]);
  // Inside an instance on the canvas nothing moves (the component's, D6).
  assert.throws(() => pageEdit(dir, { page: EXPLORE, op: "remove", path: [1, 8, 2, 1] }, { spec }), /inside an instance of contato/);
  // A part new in the main of contato: on the site's page and on the 3 instances of the canvas.
  const r = pageEdit(dir, { page: ".ydem/components/blocos.html", op: "insert", path: [1, 1, 0], el: { tag: "section", classes: ["section", "contato"] }, html: '<p data-name="Nota">Nota</p>' }, { spec: () => ({}) });
  assert.deepEqual(r.writes.map((x) => x.file), ["components.css", ".ydem/components/blocos.html", "index.html", EXPLORE]);
  const e = r.writes.at(-1).text;
  assert.equal(e.match(/<p data-name="Nota" class="contato__nota">Nota<\/p>/g).length, 3);
  assert.equal(e.replace(/\n\s*<p data-name="Nota" class="contato__nota">Nota<\/p>/g, ""), EX); // the rest byte for byte
  for (const x of r.writes) writeFileSync(join(dir, x.file), x.text);
  assert.deepEqual(lint(dir), []);
});

test("a class or mode renamed, a variation made: the design canvases follow, as the site's pages", () => {
  const dir = folder({ [EXPLORE]: (t) => t.replace('<div class="page" data-name="Sobre 768">', '<div class="page" data-name="Sobre 768" data-mode="escuro">') });
  const go = (writes) => (writes.forEach((x) => writeFileSync(join(dir, x.file), x.text)), assert.deepEqual(lint(dir), []));
  const read = () => readFileSync(join(dir, EXPLORE), "utf8");
  // The Style .lead: used on the canvas too, so not unused; renamed there as on the pages.
  const used = (d, c = "lead") => readClasses(d).classes.find((x) => x.name === c).used;
  const pages = used(dir);
  assert.equal(pages - used(folder({ [EXPLORE]: newDesign("E") })), EX.match(/class="lead"/g).length);
  go(styleEdit(dir, { op: "rename", name: "lead", to: "intro" }).writes);
  assert.throws(() => styleEdit(dir, { op: "drop", name: "intro" }), /used on/);
  assert.ok(!/class="lead"/.test(read()) && /class="intro"/.test(read()));
  assert.equal(used(dir, "intro"), pages);
  go(modeEdit(dir, { op: "rename", collection: "mode", mode: "escuro", to: "noite" }).writes);
  assert.match(read(), /data-name="Sobre 768" data-mode="noite"/);
  // contato's first variation: its instances on the canvas get its class.
  const v = variantEdit(dir, "new", { block: "contato", name: "alto" });
  assert.ok(v.writes.some((x) => x.file === EXPLORE));
  go(v.writes);
  assert.equal(read().match(/class="section contato contato--default"/g).length, 3);
});

test("componentProblems: an instance in a frame not as its main is the check's, with its line", () => {
  const root = folder();
  assert.deepEqual(componentProblems(root), []);
  const bad = folder({ [EXPLORE]: (t) => t.replace('<h2 class="title contato__title">Contato</h2>', '<h3 class="title contato__title">Contato</h3>') });
  const line = readFileSync(join(bad, EXPLORE), "utf8").split("\n").findIndex((l) => l.includes('<section class="section contato"')) + 1;
  assert.deepEqual(componentProblems(bad).map(({ file, line, rule }) => `${file}:${line} ${rule}`), [`${EXPLORE}:${line} instance-shape`]);
});
