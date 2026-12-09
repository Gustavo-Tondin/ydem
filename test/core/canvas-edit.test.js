import { test } from "node:test";
import assert from "node:assert/strict";
import { addPage, addWidth, canvasName, copyPage, moveTo, newCanvas, placeFrames, removePage, removeWidth, setHeight, setHeld, setRange, setSource, setWidth, tidy } from "../../src/core/canvas/canvas-edit.js";
import { GAP, parseCanvas } from "../../src/core/canvas/canvas.js";

const FILE = `<!DOCTYPE html>
<body>
    <!-- <section class="frame" data-src="index.html" data-widths="1440"> commented out -->
    <section class="frame" data-src="index.html" data-widths="1440 1024 768 540 360" data-x="0" data-y="0"></section>
    <figure class="ref" data-src="a.png" data-x="9000" data-y="0"></figure>
    <section  class='frame'   data-src=sobre.html data-x="0" data-y="1100" />
</body>
`;
const index = { line: 4, src: "index.html" };
const sobre = { line: 6, src: "sobre.html" };

// The lines that differ between two texts of the same length in lines.
const diff = (a, b) => a.split("\n").map((l, i) => [l, b.split("\n")[i]]).filter(([x, y]) => x !== y);

test("removing a width changes its line and pulls back the reference of its row, adding it back gives the file", () => {
  const out = removeWidth(FILE, index, 540);
  assert.deepEqual(diff(FILE, out), [[
    '    <section class="frame" data-src="index.html" data-widths="1440 1024 768 540 360" data-x="0" data-y="0"></section>',
    '    <section class="frame" data-src="index.html" data-widths="1440 1024 768 360" data-x="0" data-y="0"></section>',
  ], [
    '    <figure class="ref" data-src="a.png" data-x="9000" data-y="0"></figure>',
    `    <figure class="ref" data-src="a.png" data-x="${9000 - 540 - GAP}" data-y="0"></figure>`,
  ]]);
  assert.equal(addWidth(out, index, 540), FILE);
});

// A row of two plates and a reference, a reference over the first plate, and a row below.
const ROW = `<body>
    <section class="frame" data-src="a.html" data-widths="1440 360" data-x="0" data-y="0"></section>
    <figure class="ref" data-src="over.png" data-x="1000" data-y="0"></figure>
    <figure class="ref" data-src="a-360.png" data-x="1960" data-y="40"></figure>
    <section class="frame" data-src="b.html" data-widths="1440 768" data-x="2400.5" data-y="-200"></section>
    <section class="frame" data-src="c.html" data-x="1960" data-y="900"></section>
    <figure class="ref" data-src="c.png" data-x="3400" data-y="1000"></figure>
</body>
`;
const xs = (html) => { const c = parseCanvas(html); return [...c.frames, ...c.refs].map((f) => `${f.src}${f.width ? `@${f.width}` : ""} ${f.x}`).join(" · "); };

test("a width added pushes what starts at the plate's right edge or beyond in its row, by the width and its gap", () => {
  const out = addWidth(ROW, { line: 2, src: "a.html" }, 768);
  assert.deepEqual(diff(ROW, out).map(([, b]) => b.trim()), [
    '<section class="frame" data-src="a.html" data-widths="1440 768 360" data-x="0" data-y="0"></section>',
    `<figure class="ref" data-src="a-360.png" data-x="${1960 + 768 + GAP}" data-y="40"></figure>`,
    `<section class="frame" data-src="b.html" data-widths="1440 768" data-x="${2400.5 + 768 + GAP}" data-y="-200"></section>`,
  ]);
  // over.png stood over the plate already; c.html and c.png are a row below (900 px or more from its y).
  assert.equal(xs(out), "a.html@1440 0 · a.html@768 1520 · a.html@360 2368 · b.html@1440 3248.5 · b.html@768 4768.5 · c.html@1440 1960 · over.png 1000 · a-360.png 2808 · c.png 3400");
  assert.equal(removeWidth(out, { line: 2, src: "a.html" }, 768), ROW, "taken off: all of them back");
  // The last plate of the row moves nothing; the row below has its own.
  assert.equal(diff(ROW, addWidth(ROW, { line: 5, src: "b.html" }, 360)).length, 1);
  assert.deepEqual(diff(ROW, addWidth(ROW, { line: 6, src: "c.html" }, 360)).map(([, b]) => b.trim()), [
    '<section class="frame" data-src="c.html" data-x="1960" data-y="900" data-widths="1440 360"></section>',
    `<figure class="ref" data-src="c.png" data-x="${3400 + 360 + GAP}" data-y="1000"></figure>`,
  ]);
});

test("moveTo: data-x and data-y of one section or one reference, added when missing", () => {
  assert.deepEqual(diff(FILE, moveTo(FILE, index, 120, -40.5)), [[
    '    <section class="frame" data-src="index.html" data-widths="1440 1024 768 540 360" data-x="0" data-y="0"></section>',
    '    <section class="frame" data-src="index.html" data-widths="1440 1024 768 540 360" data-x="120" data-y="-40.5"></section>',
  ]]);
  assert.deepEqual(diff(FILE, moveTo(FILE, { line: 5, src: "a.png", ref: true }, 9000, 12)).map(([, b]) => b), ['    <figure class="ref" data-src="a.png" data-x="9000" data-y="12"></figure>']);
  assert.deepEqual(diff(FILE, moveTo(FILE, sobre, 0, 1300)).map(([, b]) => b), [`    <section  class='frame'   data-src=sobre.html data-x="0" data-y="1300" />`]);
  const bare = `<section class="frame" data-src="a.html"></section>\n<figure class=ref data-src=a.png />\n`;
  assert.equal(moveTo(bare, { line: 1, src: "a.html" }, 10, 20), `<section class="frame" data-src="a.html" data-x="10" data-y="20"></section>\n<figure class=ref data-src=a.png />\n`);
  assert.equal(moveTo(bare, { line: 2, src: "a.png", ref: true }, 10, 0), `<section class="frame" data-src="a.html"></section>\n<figure class=ref data-src=a.png data-x="10" data-y="0" />\n`);
  assert.equal(moveTo(FILE, index, 0, 0), FILE);
  assert.throws(() => moveTo(FILE, { line: 5, src: "a.png" }, 0, 0), /no frame of a.png at line 5/);
  assert.throws(() => moveTo(FILE, { line: 4, src: "index.html", ref: true }, 0, 0), /no reference index.html at line 4/);
  assert.throws(() => moveTo(FILE, index, NaN, 0), /bad position/);
  assert.throws(() => moveTo(FILE, index, "10", 0), /bad position/);
});

test("a new width goes where the order of the list puts it", () => {
  assert.match(addWidth(FILE, index, 600), /data-widths="1440 1024 768 600 540 360"/);
  assert.match(addWidth(FILE, index, 1920), /data-widths="1920 1440 1024/);
  const up = FILE.replace("1440 1024 768 540 360", "360 768 1440");
  assert.match(addWidth(up, index, 1024), /data-widths="360 768 1024 1440"/);
});

test("a section without data-widths gets one, last in its tag, the rest as written", () => {
  const out = addWidth(FILE, sobre, 768);
  assert.deepEqual(diff(FILE, out), [[
    `    <section  class='frame'   data-src=sobre.html data-x="0" data-y="1100" />`,
    `    <section  class='frame'   data-src=sobre.html data-x="0" data-y="1100" data-widths="1440 768" />`,
  ]]);
});

test("the source: created if missing, replaced in place, the same mark writes nothing, null takes it off", () => {
  const out = setSource(FILE, index, 360);
  assert.deepEqual(diff(FILE, out).map(([, b]) => b), ['    <section class="frame" data-src="index.html" data-widths="1440 1024 768 540 360" data-x="0" data-y="0" data-source="360"></section>']);
  assert.match(setSource(out, index, 768), /data-y="0" data-source="768">/);
  assert.equal(setSource(out, index, 360), out);
  assert.match(setSource(FILE, index, 1440), /data-y="0" data-source="1440">/); // the widest, marked
  assert.equal(setSource(out, index, null), FILE);
  assert.equal(setSource(FILE, index, null), FILE);
  // The source can go, another width can: 1440 stops being the source.
  assert.match(removeWidth(out, index, 1440), /data-widths="1024 768 540 360"/);
});

test("refusals", () => {
  assert.throws(() => removeWidth(FILE, index, 1440), /1440 is the source of index.html/);
  assert.throws(() => removeWidth(setSource(FILE, index, 360), index, 360), /is the source/);
  assert.throws(() => removeWidth(FILE, sobre, 1440), /is the source/); // the only width
  assert.throws(() => removeWidth(FILE, index, 600), /has no 600/);
  assert.throws(() => addWidth(FILE, index, 768), /has 768 already/);
  assert.throws(() => addWidth(FILE, index, 100), /bad width/);
  assert.throws(() => addWidth(FILE, index, 3841), /bad width/);
  assert.throws(() => setSource(FILE, index, 600), /has no 600/);
  assert.throws(() => addWidth(FILE, { line: 3, src: "index.html" }, 600), /no frame of index.html at line 3/);
  assert.throws(() => addWidth(FILE, { line: 4, src: "sobre.html" }, 600), /no frame of sobre.html at line 4/);
});

test("setWidth: the value in place, the source's mark with it, the row follows by the difference; back gives the file", () => {
  const a = { line: 2, src: "a.html" };
  const out = setWidth(ROW, a, 1440, 1280);
  assert.deepEqual(diff(ROW, out).map(([, b]) => b.trim()), [
    '<section class="frame" data-src="a.html" data-widths="1280 360" data-x="0" data-y="0"></section>',
    `<figure class="ref" data-src="a-360.png" data-x="${1960 - 160}" data-y="40"></figure>`,
    `<section class="frame" data-src="b.html" data-widths="1440 768" data-x="${2400.5 - 160}" data-y="-200"></section>`,
  ]);
  assert.equal(setWidth(out, a, 1280, 1440), ROW);
  assert.equal(setWidth(ROW, a, 360, 360), ROW);
  // a marked source moves with its width; a section without data-widths gets one
  const marked = setSource(FILE, index, 768);
  assert.match(setWidth(marked, index, 768, 800), /data-widths="1440 1024 800 540 360" data-x="0" data-y="0" data-source="800"/);
  assert.match(setWidth(marked, index, 1024, 1080), /data-widths="1440 1080 768 540 360" data-x="0" data-y="0" data-source="768"/);
  assert.match(setWidth(FILE, sobre, 1440, 1200), /data-src=sobre.html data-x="0" data-y="1100" data-widths="1200"/);
  // the value as written (a leading zero, a spaced mark) is still the width
  const odd = FILE.replace('data-widths="1440 1024 768 540 360"', 'data-widths="1440 1024 0768 540 360" data-source=" 768"');
  assert.match(setWidth(odd, index, 768, 800), /data-widths="1440 1024 800 540 360" data-source="800"/);
  assert.throws(() => setWidth(FILE, index, 600, 620), /has no 600/);
  assert.throws(() => setWidth(FILE, index, 1024, 768), /has 768 already/);
  assert.throws(() => setWidth(FILE, index, 360, 199), /bad width/);
  assert.throws(() => setWidth(FILE, index, 1440, 3841), /bad width/);
  assert.throws(() => setWidth(FILE, index, 1440, 1440.5), /bad width/);
});

const CANVAS = `<!DOCTYPE html>
<body>
    <section class="frame" data-src="index.html" data-widths="1440 360" data-x="0" data-y="0"></section>
    <!-- the about page -->
    <section class="frame" data-src="sobre.html" data-widths="1440" data-x="0" data-y="1100"></section>
    <figure class="ref" data-src="a.png" data-x="9000" data-y="0"></figure>
</body>
`;

test("canvasName: kebab-case from what one types, refused when nothing is left", () => {
  assert.equal(canvasName("Rascunho Novo"), "rascunho-novo");
  assert.equal(canvasName("  Fluxo de Compra (v2) "), "fluxo-de-compra-v2");
  assert.equal(canvasName("Ação"), "acao");
  assert.throws(() => canvasName(" ../ "), /bad canvas name/);
});

test("a new canvas has no frame and its name in the title", () => {
  const text = newCanvas("Rascunho");
  assert.match(text, /<title>Canvas · Rascunho<\/title>/);
  assert.deepEqual(parseCanvas(text).frames, []);
});

test("addPage: one line after the last section, in its row, right of its widths", () => {
  const out = addPage(CANVAS, "contato.html", () => 360);
  const added = out.split("\n").filter((l) => !CANVAS.split("\n").includes(l));
  assert.deepEqual(added, [`    <section class="frame" data-src="contato.html" data-widths="1440" data-x="${1440 + GAP}" data-y="1100"></section>`]);
  assert.equal(out.split("\n").indexOf(added[0]), 5, "right after sobre.html's line");
  assert.equal(removePage(out, "contato.html"), CANVAS, "taken off again: the file as it was");
  assert.throws(() => addPage(CANVAS, "index.html"), /index\.html is on this canvas already/);
});

test("addPage: right of every section and reference of the last section's row", () => {
  // The last section in the file is not the last of its row, and a reference stands beyond.
  const row = `<body>
    <section class="frame" data-src="b.html" data-widths="1440 360" data-x="1520" data-y="20"></section>
    <section class="frame" data-src="a.html" data-x="0" data-y="0"></section>
    <figure class="ref" data-src="b.png" data-x="3480" data-y="-30"></figure>
    <figure class="ref" data-src="below.png" data-x="9000" data-y="900"></figure>
</body>
`;
  const at = (html) => parseCanvas(html).frames.filter((f) => f.src === "c.html").map((f) => [f.x, f.y]);
  assert.deepEqual(at(addPage(row, "c.html", (src) => ({ "b.png": 375 })[src])), [[3480 + 375 + GAP, 0]]);
  assert.deepEqual(at(addPage(row.replace(/.*b\.png.*\n/, ""), "c.html")), [[1520 + 1440 + GAP + 360 + GAP, 0]]);
});

test("addPage on an empty canvas: before </body>, at 0,0", () => {
  const text = newCanvas("x");
  const out = addPage(text, "a.html");
  assert.match(out, /<body>\n    <section class="frame" data-src="a\.html" data-widths="1440" data-x="0" data-y="0"><\/section>\n<\/body>/);
  assert.deepEqual(parseCanvas(out).frames.map((f) => f.src), ["a.html"]);
});

test("removePage: its line and the comment above it, the rest as written", () => {
  const out = removePage(CANVAS, "sobre.html");
  assert.equal(out, CANVAS.replace('    <!-- the about page -->\n    <section class="frame" data-src="sobre.html" data-widths="1440" data-x="0" data-y="1100"></section>\n', ""));
  assert.equal(removePage(CANVAS, "index.html"), CANVAS.replace(/ {4}<section class="frame" data-src="index\.html"[^\n]*\n/, ""));
  assert.throws(() => removePage(CANVAS, "nada.html"), /nada\.html is not on this canvas/);
  // Every section of the page, and a commented-out one is not one.
  const twice = `<body>\n<!-- <section class="frame" data-src="a.html"></section> -->\n<section class="frame" data-src="b.html"></section>\n<section class="frame" data-src="a.html"></section>\n<section class="frame" data-src="a.html" data-y="900"></section>\n</body>\n`;
  assert.equal(removePage(twice, "a.html"), `<body>\n<!-- <section class="frame" data-src="a.html"></section> -->\n<section class="frame" data-src="b.html"></section>\n</body>\n`);
});

test("addPage: the indent of the last section's line, never a comment or the text before it", () => {
  const commented = `<body>\n  <!-- b --><section class="frame" data-src="b.html"></section>\n</body>\n`;
  assert.match(addPage(commented, "c.html"), /\n  <section class="frame" data-src="c\.html"[^\n]*\n<\/body>/);
  const shared = `<body>\n  <section class="frame" data-src="a.html"></section><section class="frame" data-src="b.html" data-x="1520"></section>\n</body>`;
  assert.match(addPage(shared, "c.html"), /<\/section>\n  <section class="frame" data-src="c\.html"/);
});

test("pages with & or a quote in the name: added, found and taken off", () => {
  const html = addPage(addPage(`<body>\n</body>\n`, "a&b.html"), 'x"y.html');
  assert.match(html, /data-src="a&amp;b\.html"[\s\S]*data-src="x&quot;y\.html"/);
  assert.deepEqual(parseCanvas(html).frames.map((f) => f.src), ["a&b.html", 'x"y.html']);
  assert.throws(() => addPage(html, "a&b.html"), /already/);
  assert.equal(removePage(removePage(html, "a&b.html"), 'x"y.html'), `<body>\n</body>\n`);
  const line = parseCanvas(html).frames[0].line;
  assert.match(addWidth(html, { line, src: "a&b.html" }, 768), /data-src="a&amp;b\.html" data-widths="1440 768"/);
});

test("setHeld: an instance held in a state on the canvas only (D23), then let go", () => {
  const html = `<section class="frame" data-src="index.html" data-widths="1440 768" data-x="0" data-y="0"></section>\n`;
  const one = setHeld(html, { line: 1, src: "index.html" }, [1, 1, 2], ":hover");
  assert.match(one, /data-y="0" data-states="1\.1\.2:hover">/);
  const two = setHeld(one, { line: 1, src: "index.html" }, [1, 1, 4], ".is-open");
  assert.deepEqual(parseCanvas(two).frames[0].states, [{ path: [1, 1, 2], state: ":hover" }, { path: [1, 1, 4], state: ".is-open" }]);
  assert.match(setHeld(two, { line: 1, src: "index.html" }, [1, 1, 2], ":focus-visible"), /data-states="1\.1\.4\.is-open, 1\.1\.2:focus-visible"/);
  assert.equal(setHeld(setHeld(two, { line: 1, src: "index.html" }, [1, 1, 2], ""), { line: 1, src: "index.html" }, [1, 1, 4], ""), html);
  assert.throws(() => setHeld(html, { line: 1, src: "index.html" }, [1], "hover"), /not a state/);
});

test("setRange: the section's data-range, max or min, null takes it off; widths change and it stays", () => {
  const index = { line: 4, src: "index.html" };
  const max = setRange(FILE, index, "max");
  assert.match(max, /data-x="0" data-y="0" data-range="max">/);
  assert.equal(setRange(max, index, "max"), max);
  assert.match(setRange(max, index, "min"), /data-y="0" data-range="min">/);
  assert.equal(setRange(max, index, null), FILE);
  assert.equal(setRange(FILE, index, null), FILE);
  assert.throws(() => setRange(FILE, index, "up"), /bad range/);
  const more = addWidth(max, index, 1920);
  assert.deepEqual(parseCanvas(more).frames.filter((f) => f.src === "index.html").map((f) => `${f.width}:${f.range}`), ["1920:max", "1440:max", "1024:max", "768:max", "540:max", "360:max"]);
  assert.match(removeWidth(more, index, 540), /data-widths="1920 1440 1024 768 360" data-x="0" data-y="0" data-range="max">/);
});

const LOOSE = `<!DOCTYPE html>
<body>
    <section class="frame" data-src="a.html" data-widths="1440 768 360" data-x="100" data-y="0"></section>
    <section class="frame" data-src="b.html" data-widths="1440" data-x="5000" data-y="200"></section>
</body>
`;
const a = { line: 3, src: "a.html" };
const at = (html) => parseCanvas(html).frames.filter((f) => f.src === "a.html").map((f) => [f.width, f.x, f.y]);

test("placeFrames: every width written from the corner of the frames and the background, one tag", () => {
  const before = at(LOOSE);
  // 768 dragged down; the others stay where they were shown
  const out = placeFrames(LOOSE, a, [[768, 100, 1200]]);
  assert.deepEqual(diff(LOOSE, out).map(([, b]) => b.trim()), [
    `<section class="frame" data-src="a.html" data-widths="1440 768 360" data-x="100" data-y="0" data-at="1440 0 0, 768 0 1200, 360 ${1440 + 768 + 2 * GAP} 0"></section>`,
  ]);
  assert.deepEqual(at(out), [before[0], [768, 100, 1200], before[2]]);
  // up and left of the corner: the corner follows, the frames stay where they were put
  const up = placeFrames(out, a, [[360, 40, -300]], [60, -300, 4000, 2000]);
  assert.deepEqual(at(up), [[1440, 100, 0], [768, 100, 1200], [360, 40, -300]]);
  assert.match(up, /data-x="40" data-y="-300" data-at="1440 60 300, 768 60 1500, 360 0 0" data-size="4020 2000"/);
  const f = parseCanvas(up).frames[0];
  assert.deepEqual([f.ox, f.oy, f.size, f.loose], [40, -300, [4020, 2000], true]);
  // without a box the written background stays where it was: it does not shrink on its own
  const again = placeFrames(up, a, [[360, 200, 0]]);
  assert.match(again, /data-x="40" data-y="-300" data-at="1440 60 300, 768 60 1500, 360 160 300" data-size="4020 2000"/);
  // b.html untouched; refusals
  assert.equal(diff(LOOSE, up).length, 1);
  assert.throws(() => placeFrames(LOOSE, a, [[600, 0, 0]]), /has no 600/);
  assert.throws(() => placeFrames(LOOSE, a, [[768, NaN, 0]]), /bad position/);
  assert.throws(() => placeFrames(LOOSE, a, [], [0, 0, 0, 10]), /bad background/);
});

test("tidy: data-at and data-size off, the row back from data-x/data-y; nothing to take off writes nothing", () => {
  const loose = placeFrames(LOOSE, a, [[768, 100, 1200]], [100, 0, 4000, 3000]);
  assert.equal(tidy(loose, a), LOOSE);
  assert.equal(tidy(LOOSE, a), LOOSE);
});

test("a loose page: removing or renaming a width takes its place with it; its row pushes from data-x", () => {
  const loose = placeFrames(LOOSE, a, [[768, 100, 1200]]);
  assert.match(removeWidth(loose, a, 768), /data-widths="1440 360" data-x="100" data-y="0" data-at="1440 0 0, 360 \d+ 0"/);
  assert.match(setWidth(loose, a, 768, 800), /data-widths="1440 800 360" data-x="100" data-y="0" data-at="1440 0 0, 800 0 1200, 360 \d+ 0"/);
  // a section of the row starts at its data-x, not at its first frame: one placed right of the rest
  const far = placeFrames(LOOSE.replace('data-y="200"', 'data-y="0"'), a, [[1440, 3000, 0]]);
  const b = parseCanvas(far).frames.find((f) => f.src === "b.html");
  assert.match(addWidth(far, a, 1024), new RegExp(`data-src="b.html" data-widths="1440" data-x="${b.x + 1024 + GAP}"`));
});

test("a loose page's neighbours: removing a width that keeps its extent moves nothing; one growing pushes a loose neighbour by its data-y", () => {
  const H = `<!DOCTYPE html>
<body>
    <section class="frame" data-src="a.html" data-widths="1440 768 360" data-x="0" data-y="0"></section>
    <section class="frame" data-src="b.html" data-widths="1440" data-x="2808" data-y="0"></section>
</body>
`;
  const a = { line: 3, src: "a.html" };
  const L = placeFrames(H, a, [[768, 0, 1200]]); // 360 stays at 1440 + GAP: a ends at 2368 + 360
  const x = (h, src) => parseCanvas(h).frames.find((f) => f.src === src).x;
  assert.equal(x(removeWidth(L, a, 768), "b.html"), 2808);
  assert.equal(x(setWidth(L, a, 768, 1000), "b.html"), 2808);
  assert.equal(x(removeWidth(L, a, 360), "b.html"), 1440 + GAP, "the 360 was its right edge: the row comes back to the 1440's");
  // b loose, its 1440 dropped 1200 down: a growing still pushes it (its row is its data-y)
  const B = `<!DOCTYPE html>
<body>
    <section class="frame" data-src="a.html" data-widths="1440" data-x="0" data-y="0"></section>
    <section class="frame" data-src="b.html" data-widths="1440 768" data-x="1520" data-y="0"></section>
</body>
`;
  const lb = placeFrames(B, { line: 4, src: "b.html" }, [[1440, 1520, 1200]]);
  assert.match(addWidth(lb, { line: 3, src: "a.html" }, 768), new RegExp(`data-src="b.html" data-widths="1440 768" data-x="${1520 + 768 + GAP}" data-y="0"`));
});

test("addPage beside a loose page: right of its frames and its background, at its data-y", () => {
  const H = `<!DOCTYPE html>
<body>
    <section class="frame" data-src="a.html" data-widths="1440 768 360" data-x="0" data-y="0"></section>
</body>
`;
  const L = placeFrames(H, { line: 3, src: "a.html" }, [[360, 0, 1000]], [0, 0, 2728, 1900]);
  const c = parseCanvas(addPage(L, "c.html", () => 0)).frames.find((f) => f.src === "c.html");
  assert.deepEqual([c.x, c.y], [2728 + GAP, 0]);
});

test("copyPage: the original's section for the copy (widths, source, sense, loose frames, background), right of its row", () => {
  const H = `<!DOCTYPE html>
<body>
    <section class="frame" data-src="a.html" data-widths="1440 768 360" data-source="768" data-range="min" data-x="0" data-y="0"></section>
    <section class="frame" data-src="b.html" data-x="${1440 + 768 + 360 + 3 * GAP}" data-y="0"></section>
    <section class="frame" data-src="z.html" data-x="0" data-y="2000"></section>
</body>
`;
  const out = copyPage(H, "a.html", "a-copy.html");
  const added = out.split("\n").filter((l) => !H.split("\n").includes(l));
  const x = 1440 + 768 + 360 + 3 * GAP + 1440 + GAP;
  assert.deepEqual(added, [`    <section class="frame" data-src="a-copy.html" data-widths="1440 768 360" data-source="768" data-range="min" data-x="${x}" data-y="0"></section>`]);
  assert.equal(out.split("\n").indexOf(added[0]), 3, "right after the original's line");
  assert.equal(removePage(out, "a-copy.html"), H);
  const [a, c] = ["a.html", "a-copy.html"].map((s) => parseCanvas(out).frames.filter((f) => f.src === s));
  assert.deepEqual(c.map((f) => [f.width, f.source, f.range, f.x - x]), a.map((f) => [f.width, f.source, f.range, f.x]));
  const L = placeFrames(H, { line: 3, src: "a.html" }, [[360, 0, 1000]], [0, 0, 2728, 1900]);
  const loose = parseCanvas(copyPage(L, "a.html", "a-copy.html")).frames.filter((f) => f.src === "a-copy.html");
  assert.deepEqual(loose.map((f) => [f.width, f.y, f.size]), [[1440, 0, [2728, 1900]], [768, 0, [2728, 1900]], [360, 1000, [2728, 1900]]]);
  assert.throws(() => copyPage(H, "c.html", "c-copy.html"), /c\.html is not on this canvas/);
  assert.throws(() => copyPage(out, "a.html", "a-copy.html"), /already/);
});

test("setHeight: Fixed per width in data-widths order, null back to Auto; removing or renaming a width takes its height with it", () => {
  let html = setHeight(FILE, index, 360, 800);
  assert.deepEqual(diff(FILE, html).map(([, b]) => b.match(/data-height="[^"]*"/)?.[0]), ['data-height="360 800"']);
  html = setHeight(html, index, 1440, 900);
  assert.match(html, /data-height="1440 900, 360 800"/);
  assert.deepEqual(parseCanvas(html).frames.filter((f) => f.src === "index.html").map((f) => f.fixed ?? null), [900, null, null, null, 800]);
  assert.match(setWidth(html, index, 360, 400), /data-height="1440 900, 400 800"/);
  assert.match(removeWidth(html, index, 360), /data-height="1440 900"/);
  assert.equal(setHeight(setHeight(html, index, 360, null), index, 1440, null), FILE);
  assert.throws(() => setHeight(FILE, index, 1440, 50), /bad height "50"/);
  assert.throws(() => setHeight(FILE, index, 999, 900), /has no 999/);
});
