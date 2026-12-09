import { test, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { APP_DIR, CANVAS_DIR, COMPONENTS, GAP, decode, encode, hasCanvases, parseCanvas, canvasList, loadCanvas, loadCanvases, migrate, pageSpecs, pagesOf, refFrames, spans, specsFrom } from "../../src/core/canvas/canvas.js";
import { productName } from "../../src/core/kit/socket.js";

const tmp = mkdtempSync(join(tmpdir(), "canvas-"));
after(() => rmSync(tmp, { recursive: true }));

test("one frame per width, side by side", () => {
  const { frames, warnings } = parseCanvas(`<main>
<section class="frame" data-src="index.html" data-widths="1440 768 360" data-x="0" data-y="0"></section>
<section class='frame big' data-src=sobre.html data-x="-100" data-y="3000.5"></section>
<section class="hero" data-src="no.html"></section>
</main>`);
  assert.deepEqual(warnings, []);
  assert.deepEqual(frames, [
    { src: "index.html", width: 1440, x: 0, y: 0, ox: 0, oy: 0, line: 2, section: 0, source: true, range: null },
    { src: "index.html", width: 768, x: 1440 + GAP, y: 0, ox: 0, oy: 0, line: 2, section: 0, source: false, range: null },
    { src: "index.html", width: 360, x: 1440 + 768 + 2 * GAP, y: 0, ox: 0, oy: 0, line: 2, section: 0, source: false, range: null },
    { src: "sobre.html", width: 1440, x: -100, y: 3000.5, ox: -100, oy: 3000.5, line: 3, section: 1, source: true, range: null },
  ]);
});

test("data-at: a width at x, y from the section's corner; the rest in a row right of the placed; data-size the background", () => {
  const { frames, warnings } = parseCanvas(`<section class="frame" data-src="a.html" data-widths="1440 768 360" data-x="100" data-y="50" data-at="768 0 900, 1440 0 0" data-size="3000 2000"></section>
<section class="frame" data-src="b.html" data-widths="1440" data-x="0" data-y="4000" data-at="1440 x 0, 800 0 0, 1440" data-size="12"></section>`);
  const pick = (f) => [f.src, f.width, f.x, f.y, f.ox, f.oy, f.loose, f.size];
  assert.deepEqual(frames.map(pick), [
    ["a.html", 1440, 100, 50, 100, 50, true, [3000, 2000]],
    ["a.html", 768, 100, 950, 100, 50, true, [3000, 2000]],
    ["a.html", 360, 100 + 1440 + GAP, 50, 100, 50, true, [3000, 2000]],
    ["b.html", 1440, 0, 4000, 0, 4000, undefined, undefined],
  ]);
  assert.deepEqual(warnings, [
    'line 2: data-at "1440 x 0" is not "width x y"',
    'line 2: data-at "1440" is not "width x y"',
    'line 2: data-size "12" is not "width height"',
    "line 2: data-at 800 is not one of data-widths",
  ]);
});

test("bad entries are skipped and reported with their line", () => {
  const { frames, warnings } = parseCanvas(`<!-- <section class="frame" data-src="old.html">
-->
<section class="frame"></section>
<section class="frame" data-src="a.html" data-x="left"></section>
<section class="frame" data-src="b.html" data-widths="1440 wide 50"></section>`);
  assert.deepEqual(frames, [{ src: "b.html", width: 1440, x: 0, y: 0, ox: 0, oy: 0, line: 5, section: 0, source: true, range: null }]);
  assert.deepEqual(warnings, [
    "line 3: missing data-src",
    'line 4: data-x and data-y must be numbers',
    'line 5: bad width "wide" (200-3840)',
    'line 5: bad width "50" (200-3840)',
  ]);
});

test("data-source picks the source width; a width not in data-widths falls back to the widest", () => {
  const { frames, warnings } = parseCanvas(`<section class="frame" data-src="a.html" data-widths="360 768 1440" data-source="360"></section>
<section class="frame" data-src="b.html" data-widths="1440 768" data-source=" 768 "></section>
<section class="frame" data-src="c.html" data-widths="768 1440" data-source="540"></section>
<section class="frame" data-src="d.html" data-widths="wide"></section>
<section class="frame" data-src="e.html"></section>`);
  assert.deepEqual(frames.map((f) => `${f.src}@${f.width}:${f.section}${f.source ? "*" : ""}`),
    ["a.html@360:0*", "a.html@768:0", "a.html@1440:0", "b.html@1440:1", "b.html@768:1*", "c.html@768:2", "c.html@1440:2*", "e.html@1440:3*"]);
  assert.deepEqual(warnings, ['line 3: data-source "540" is not one of data-widths', 'line 4: bad width "wide" (200-3840)']);
});

test("spans: what each width covers, from its real range", () => {
  assert.deepEqual(spans([1440, 1024, 768, 540, 360], { source: 1440 }),
    { 1440: "1025+", 1024: "769–1024", 768: "541–768", 540: "361–540", 360: "0–360" });
  assert.deepEqual(spans([360, 768, 1440], { source: 360 }), { 360: "0–767", 768: "768–1439", 1440: "1440+" });
  assert.deepEqual(spans([1440, 768, 360], { source: 768 }), { 768: "361–1439", 360: "0–360", 1440: "1440+" });
  assert.deepEqual(spans([1440], { source: 1440 }), { 1440: "any width" });
  // a sense of its own: Framer's (≥ with a desktop source) and ≤ with a mobile one
  assert.deepEqual(spans([1200, 810, 390], { source: 1200, sense: "min" }), { 1200: "1200+", 810: "810–1199", 390: "0–809" });
  assert.deepEqual(spans([390, 810, 1200], { source: 390, sense: "max" }), { 390: "0–390", 810: "391–810", 1200: "811+" });
});

test("data-range: the section's sense, max or min; another value is a warning", () => {
  const { frames, warnings } = parseCanvas(`<section class="frame" data-src="a.html" data-widths="1440 768" data-source="1440" data-range="max"></section>
<section class="frame" data-src="b.html" data-widths="360 768" data-range="min"></section>
<section class="frame" data-src="c.html" data-widths="1440 768" data-range="up"></section>`);
  assert.deepEqual(frames.map((f) => `${f.src}@${f.width}:${f.range}${f.marked ? "!" : ""}`), ["a.html@1440:max!", "a.html@768:max", "b.html@360:min", "b.html@768:min", "c.html@1440:null", "c.html@768:null"]);
  assert.deepEqual(warnings, ['line 3: data-range "up" is not max or min']);
});

test("pageSpecs: a page's list is the union of its frames on every canvas, Components included; disagreements are problems with the line", () => {
  const f = (src, widths, more = "") => `<section class="frame" data-src="${src}" data-widths="${widths}"${more} data-x="0" data-y="0"></section>`;
  // case 4: two canvases, one list
  const { specs, problems } = specsFrom([
    { file: "a.html", html: `${f("outra.html", "1440 1024", ' data-source="1440" data-range="max"')}\n${f("x.html", "768 360")}` },
    { file: "b.html", html: `\n${f("outra.html", "1440 600", ' data-source="1440" data-range="max"')}\n${f("x.html", "1440 768")}` },
  ]);
  assert.deepEqual(problems, []);
  assert.deepEqual(Object.fromEntries(specs), { "outra.html": { widths: [600, 1024, 1440], source: 1440, sense: "max" }, "x.html": { widths: [360, 768, 1440], source: 1440, sense: null } });
  const bad = specsFrom([
    { file: "a.html", html: f("p.html", "1440 768", ' data-source="1440" data-range="max"') },
    { file: "b.html", html: `\n\n${f("p.html", "768 360", ' data-source="768" data-range="min"')}\n${f("p.html", "540")}` },
  ]);
  assert.deepEqual(bad.problems.map((p) => `${p.file}:${p.line} ${p.rule}`), ["b.html:3 page-source", "b.html:3 page-range", "b.html:4 page-range"]);
  assert.equal(bad.problems[0].text, "p.html: data-source 768 here, 1440 at a.html:1; the frames of a page agree");
  assert.deepEqual(bad.specs.get("p.html"), { widths: [360, 540, 768, 1440], source: 1440, sense: "max" });
  // Height Fixed per width (H3): the page's, from any canvas; two sections that differ are a problem
  const tall = specsFrom([
    { file: "a.html", html: f("p.html", "1440 360", ' data-height="1440 900, 360 800"') },
    { file: "b.html", html: `\n${f("p.html", "360 768", ' data-height="360 700"')}` },
  ]);
  assert.deepEqual(tall.specs.get("p.html").heights, { 360: 800, 1440: 900 });
  assert.deepEqual(tall.problems.map((p) => `${p.file}:${p.line} ${p.rule}`), ["b.html:2 page-height"]);
  assert.deepEqual(parseCanvas(f("q.html", "1440 768", ' data-height="1440 900, 768 nine, 360 700"')).warnings, ['line 1: data-height "768 nine" is not "width height" (100-16000)', "line 1: data-height 360 is not one of data-widths"]);
  // from the folder: the canvases and the Components one
  const root = join(tmp, "specs");
  mkdirSync(join(root, CANVAS_DIR), { recursive: true });
  writeFileSync(join(root, `${CANVAS_DIR}/main.html`), f("index.html", "1440 768", ' data-range="max"'));
  writeFileSync(join(root, COMPONENTS), f(`${APP_DIR}/components/a.html`, "1440 412"));
  assert.deepEqual(Object.fromEntries(pageSpecs(root).specs), { "index.html": { widths: [768, 1440], source: 1440, sense: "max" }, [`${APP_DIR}/components/a.html`]: { widths: [412, 1440], source: 1440, sense: null } });
});

test("without .canvas.html: one 1440 frame per root page, in a row", () => {
  const root = join(tmp, "default");
  mkdirSync(join(root, "sub"), { recursive: true });
  for (const f of ["sobre.html", "index.html", "styles.css", "sub/x.html"]) writeFileSync(join(root, f), "");
  assert.deepEqual(loadCanvas(root), {
    name: "main",
    file: ".canvas.html",
    frames: [
      { src: "index.html", width: 1440, x: 0, y: 0, ox: 0, oy: 0, section: 0, source: true, range: null },
      { src: "sobre.html", width: 1440, x: 1440 + GAP, y: 0, ox: 1440 + GAP, oy: 0, section: 1, source: true, range: null },
    ],
    refs: [],
    warnings: [],
  });
});

test("frames pointing outside the project or to missing pages become warnings", () => {
  const root = join(tmp, "custom");
  mkdirSync(root);
  writeFileSync(join(root, "index.html"), "");
  writeFileSync(join(root, ".canvas.html"), [
    '<section class="frame" data-src="index.html" data-widths="1440 360"></section>',
    '<section class="frame" data-src="../default/index.html"></section>',
    '<section class="frame" data-src="/etc/passwd"></section>',
    '<section class="frame" data-src="nova.html" data-widths="1440 360"></section>',
  ].join("\n"));
  const { frames, warnings } = loadCanvas(root);
  assert.deepEqual(frames.map((f) => `${f.src}@${f.width}`), ["index.html@1440", "index.html@360"]);
  assert.deepEqual(warnings, [
    'line 2: outside the project "../default/index.html"',
    'line 3: outside the project "/etc/passwd"',
    'line 4: missing page "nova.html"',
  ]);
});

test("reference images: figure.ref at its place, bad ones reported", () => {
  const { frames, refs, warnings } = parseCanvas(`<section class="frame" data-src="index.html"></section>
<figure class="ref" data-src="img/ref/home.png" data-x="1520" data-y="-40.5"></figure>
<figure class="ref"></figure>
<figure class="ref" data-src="a.png" data-y="top"></figure>
<figure data-src="no.png"></figure>
<section class="ref" data-src="no.png"></section>`);
  assert.equal(frames.length, 1);
  assert.deepEqual(refs, [{ src: "img/ref/home.png", x: 1520, y: -40.5, line: 2 }]);
  assert.deepEqual(warnings, ["line 3: missing data-src", "line 4: data-x and data-y must be numbers"]);
});

test("reference images outside the project or missing become warnings", () => {
  const root = join(tmp, "refs");
  mkdirSync(join(root, "img"), { recursive: true });
  writeFileSync(join(root, "img/home.png"), "");
  writeFileSync(join(root, ".canvas.html"), [
    '<figure class="ref" data-src="img/home.png" data-x="10"></figure>',
    '<figure class="ref" data-src="../default/index.html"></figure>',
    '<figure class="ref" data-src="img/nada.png"></figure>',
  ].join("\n"));
  const { refs, warnings } = loadCanvas(root);
  assert.deepEqual(refs, [{ src: "img/home.png", x: 10, y: 0, line: 1 }]);
  assert.deepEqual(warnings, [
    'line 2: outside the project "../default/index.html"',
    'line 3: missing image "img/nada.png"',
  ]);
});

test("refFrames: each reference with the nearest frame on its left in its row", () => {
  const c = parseCanvas(`
    <section class="frame" data-src="a.html" data-widths="1440 360" data-x="0" data-y="0"></section>
    <figure class="ref" data-src="a-360.png" data-x="1960" data-y="0"></figure>
    <figure class="ref" data-src="far.png" data-x="9000" data-y="0"></figure>
    <section class="frame" data-src="b.html" data-x="0" data-y="1000"></section>
    <figure class="ref" data-src="b.png" data-x="1520" data-y="1000"></figure>
    <figure class="ref" data-src="alone.png" data-x="1520" data-y="2000"></figure>`);
  assert.deepEqual(refFrames(c).map(({ ref, frame }) => `${ref.src} ${frame ? `${frame.src} ${frame.width}` : "-"}`),
    ["a-360.png a.html 360", "far.png a.html 360", "b.png b.html 1440", "alone.png -"]);
});

test("refFrames: a reference moved up or down a little keeps its frame, VIEWPORT away it has another or none", () => {
  const at = (y, x = 1960) => refFrames(parseCanvas(`
    <section class="frame" data-src="a.html" data-widths="1440 360" data-x="0" data-y="0"></section>
    <section class="frame" data-src="b.html" data-x="0" data-y="1100"></section>
    <figure class="ref" data-src="r.png" data-x="${x}" data-y="${y}"></figure>`))[0].frame;
  const name = (f) => (f ? `${f.src} ${f.width}` : "-");
  assert.deepEqual([12, -40, 899, 900, 1999, 2000, -900].map((y) => name(at(y))), ["a.html 360", "a.html 360", "a.html 360", "b.html 1440", "b.html 1440", "-", "-"]);
  // Between two rows it reaches (y 300: a's and b's ranges both), the nearest on its left, then the nearest in y.
  assert.equal(name(at(300)), "a.html 360");
  assert.equal(name(at(700, 1440)), "b.html 1440");
});

// A project folder: `files` {relative path: text}, folders made as needed.
const project = (name, files) => {
  const root = join(tmp, name);
  for (const [f, text] of Object.entries(files)) mkdirSync(join(root, f, ".."), { recursive: true }), writeFileSync(join(root, f), text);
  return root;
};
const section = (src, x = 0) => `<section class="frame" data-src="${src}" data-x="${x}" data-y="0"></section>\n`;
const brief = (cs) => cs.map((c) => [c.name, c.file, c.frames.map((f) => f.src).join(" "), c.warnings]);

test("the app's folder is . + productName", () => {
  assert.equal(APP_DIR, `.${productName}`);
  assert.equal(CANVAS_DIR, `${APP_DIR}/canvas`);
});

test("canvases in the app's folder, by name; main is the default even when not first", () => {
  const root = project("many", { "a.html": "", "b.html": "", [`${CANVAS_DIR}/main.html`]: section("b.html"), [`${CANVAS_DIR}/a.html`]: section("a.html") + section("b.html", 1500), [`${CANVAS_DIR}/notes.txt`]: "" });
  assert.deepEqual(brief(loadCanvases(root)), [
    ["a", `${CANVAS_DIR}/a.html`, "a.html b.html", []],
    ["main", `${CANVAS_DIR}/main.html`, "b.html", []],
  ]);
  assert.equal(loadCanvas(root).name, "main");
  assert.equal(loadCanvas(root, `${CANVAS_DIR}/a.html`).name, "a");
  assert.throws(() => loadCanvas(root, ".canvas.html"), /no canvas \.canvas\.html; canvases: /);
  assert.throws(() => loadCanvas(root, "../a.html"), /no canvas/);
  assert.deepEqual(pagesOf(root), ["a.html", "b.html"]); // the canvases are not pages
});

test("canvasList: each canvas's pages once, and the pages on no canvas", () => {
  const root = project("list", { "a.html": "", "b.html": "", "sub/c.html": "", [`${CANVAS_DIR}/main.html`]: section("a.html") + section("a.html", 1500), [`${CANVAS_DIR}/flow.html`]: section("b.html") + section("a.html", 1500) });
  assert.deepEqual(canvasList(root), {
    canvases: [{ name: "flow", file: `${CANVAS_DIR}/flow.html`, pages: ["b.html", "a.html"] }, { name: "main", file: `${CANVAS_DIR}/main.html`, pages: ["a.html"] }],
    outside: ["sub/c.html"],
  });
  const legacy = project("list-legacy", { "a.html": "", "sub/c.html": "" });
  assert.deepEqual(canvasList(legacy), { canvases: [{ name: "main", file: ".canvas.html", pages: ["a.html"] }], outside: ["sub/c.html"] });
});

test("without main, the first canvas by name is the default", () => {
  const root = project("no-main", { "a.html": "", [`${CANVAS_DIR}/zeta.html`]: section("a.html"), [`${CANVAS_DIR}/beta.html`]: section("a.html") });
  assert.equal(loadCanvas(root).name, "beta");
});

test("an empty canvas folder, the legacy file alone, or nothing: one main canvas", () => {
  const empty = project("empty", { "a.html": "", [`${CANVAS_DIR}/readme.txt`]: "" });
  assert.deepEqual(brief(loadCanvases(empty)), [["main", ".canvas.html", "a.html", []]]);
  const legacy = project("legacy", { "a.html": "", "b.html": "", ".canvas.html": section("b.html") });
  assert.deepEqual(brief(loadCanvases(legacy)), [["main", ".canvas.html", "b.html", []]]);
  assert.deepEqual(pagesOf(legacy), ["a.html", "b.html"]);
  const none = project("none", { "a.html": "", "b.html": "" });
  assert.deepEqual(brief(loadCanvases(none)), [["main", ".canvas.html", "a.html b.html", []]]);
});

test("the folder and the legacy file together: the folder wins, the legacy file is a warning", () => {
  const root = project("both", { "a.html": "", ".canvas.html": section("a.html"), [`${CANVAS_DIR}/main.html`]: section("a.html") + section("gone.html", 1500) });
  assert.deepEqual(brief(loadCanvases(root)), [["main", `${CANVAS_DIR}/main.html`, "a.html", [
    `.canvas.html at the root is ignored: the canvases are in ${CANVAS_DIR}/`,
    'line 2: missing page "gone.html"',
  ]]]);
});

test("a canvas folder or file leading outside the project is not read", () => {
  const outside = project("outside", { "x.html": section("x.html") });
  const root = project("linked", { "a.html": "" });
  mkdirSync(join(root, APP_DIR));
  symlinkSync(outside, join(root, CANVAS_DIR));
  assert.deepEqual(brief(loadCanvases(root)), [["main", ".canvas.html", "a.html", []]]);
  const file = project("linked-file", { "a.html": "", [`${CANVAS_DIR}/main.html`]: section("a.html") });
  symlinkSync(join(outside, "x.html"), join(file, CANVAS_DIR, "evil.html"));
  assert.deepEqual(loadCanvases(file).map((c) => c.name), ["main"]);
});

test("migrate: the legacy canvas byte for byte into main.html, the root file deleted", () => {
  const text = `<!DOCTYPE html>\r\n<!-- kept -->\n  ${section("a.html")}`;
  const root = project("migrate", { "a.html": "", ".canvas.html": text });
  const before = loadCanvas(root);
  assert.deepEqual(migrate(root), { created: `${CANVAS_DIR}/main.html`, from: ".canvas.html" });
  assert.equal(readFileSync(join(root, CANVAS_DIR, "main.html"), "utf8"), text);
  assert.equal(existsSync(join(root, ".canvas.html")), false);
  const after = loadCanvas(root);
  assert.deepEqual([after.name, after.file, after.frames], ["main", `${CANVAS_DIR}/main.html`, before.frames]);
  assert.throws(() => migrate(root), /main\.html exists already/);
});

test("migrate without .canvas.html writes the default canvas out, readable as before", () => {
  const root = project("migrate-default", { "a.html": "", "b.html": "", "sub/c.html": "" });
  const before = loadCanvas(root);
  assert.deepEqual(migrate(root), { created: `${CANVAS_DIR}/main.html`, from: null });
  const after = loadCanvas(root);
  assert.deepEqual(after.frames.map(({ line, ...f }) => f), before.frames);
  assert.deepEqual(after.warnings, []);
  assert.match(readFileSync(join(root, CANVAS_DIR, "main.html"), "utf8"), new RegExp(`^<!DOCTYPE html>\\n[\\s\\S]*<section class="frame" data-src="b\\.html" data-widths="1440" data-x="${1440 + GAP}" data-y="0"></section>\\n</body>`));
});

test("migrate refuses a main.html that exists, the legacy file untouched", () => {
  const root = project("migrate-refused", { "a.html": "", ".canvas.html": section("a.html"), [`${CANVAS_DIR}/main.html`]: "" });
  assert.throws(() => migrate(root), /exists already/);
  assert.equal(readFileSync(join(root, ".canvas.html"), "utf8"), section("a.html"));
});

test("hasCanvases: a canvas in the folder, not the folder alone", () => {
  const root = project("has", { "a.html": "", ".canvas.html": section("a.html") });
  mkdirSync(join(root, CANVAS_DIR), { recursive: true });
  assert.equal(hasCanvases(root), false); // .ydem/canvas/ empty: the legacy file is the canvas still
  assert.deepEqual(brief(loadCanvases(root)), [["main", ".canvas.html", "a.html", []]]);
  writeFileSync(join(root, CANVAS_DIR, "x.html"), "");
  assert.equal(hasCanvases(root), true);
});

test("migrate refuses an app folder linked outside the project, writing nothing", () => {
  const away = project("away", { "keep.txt": "" });
  const root = project("migrate-linked", { "a.html": "", ".canvas.html": section("a.html") });
  symlinkSync(away, join(root, APP_DIR));
  assert.throws(() => migrate(root), /leads outside/);
  assert.equal(existsSync(join(away, "canvas")), false);
  assert.equal(readFileSync(join(root, ".canvas.html"), "utf8"), section("a.html"));
});

test("data-src is read as the browser reads it, and written back the same way", () => {
  assert.deepEqual(parseCanvas(`<section class="frame" data-src="a&amp;b.html"></section><section class="frame" data-src='x&quot;y&#46;html' data-x="2000"></section>`).frames.map((f) => f.src), ["a&b.html", 'x"y.html']);
  assert.equal(decode("a&b.html &nbsp; &#x41;"), "a&b.html &nbsp; A");
  assert.equal(decode(encode('a&b "c".html')), 'a&b "c".html');
});
