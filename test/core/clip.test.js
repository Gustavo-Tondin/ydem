// Ctrl+C and Ctrl+V (clip, inFrame, pasteFrames) on test/fixtures/site-desenho and small pages.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { clip, insert } from "../../src/core/document/index.js";
import { newDesign, pasteFrames } from "../../src/core/design/index.js";
import { framesOf, inFrame } from "../../src/core/format/index.js";

const EX = readFileSync(new URL("../fixtures/site-desenho/.ydem/design/explore.html", import.meta.url), "utf8");
const PAGE = `<!DOCTYPE html>
<html lang="en">
<head><title>x</title></head>
<body class="page">
    <div data-name="Hero">
        <style>@scope { :scope { position: absolute; left: 4px; width: 50vw; height: 100vh; } @media (width <= 360px) { :scope { width: 90vw; } } }</style>
        <p>Oi</p>
    </div>
</body>
</html>
`;

test("clip: as written, what one width shows, and that with no place of its own", () => {
  const r = clip(PAGE, [1, 0], { width: 360 });
  assert.match(r.raw, /@media \(width <= 360px\)/);
  assert.match(r.flat, /<style>@scope \{ :scope \{ position: absolute; left: 4px; width: 90vw; height: 100vh; \} \}<\/style>/);
  assert.match(r.loose, /<style>@scope \{ :scope \{ width: 90vw; height: 100vh; \} \}<\/style>/);
  assert.match(clip(PAGE, [1, 0], { width: 1440 }).flat, /width: 50vw/);
  assert.match(inFrame(r.loose), /width: 90cqw; height: 900px;/);
  assert.equal(inFrame('<p style="min-height: 120vh">9vh</p>'), '<p style="min-height: 1080px">9vh</p>');
  // Put back as written: the same lines at the new place.
  assert.equal(insert(PAGE, [1], 1, r.raw).text.split('data-name="Hero"').length, 3);
});

test("clip: a page comes as a named <div>", () => {
  const { flat } = clip(PAGE, [1], { width: 360, name: "index 360" });
  assert.match(flat, /^<div class="page" data-name="index 360">/);
  assert.match(flat, /<\/div>$/);
  assert.throws(() => clip(PAGE, [0], { width: 360 }), /cannot be copied/);
});

test("pasteFrames: page, frame and layer as frames, centred, their distance kept, names free", () => {
  const page = clip(PAGE, [1], { width: 360, name: "index 360" });
  let r = pasteFrames(newDesign("New"), [{ html: inFrame(page.flat), frame: true, x: 0, y: 0, w: 360, h: null, shown: 900, name: "index 360" }], [500, 500]);
  let { frames, problems } = framesOf(r.text);
  assert.deepEqual(problems, []);
  assert.deepEqual(frames.map((f) => [f.name, f.x, f.y, f.w, f.fit]), [["index 360", 320, 50, 360, true]]);
  const [a] = framesOf(EX).frames, own = clip(EX, a.path, { width: 1440 });
  r = pasteFrames(EX, [{ html: own.flat, frame: true, x: a.x, y: a.y, w: a.w, h: a.h, shown: a.h, name: a.name }], [720, 5450]);
  assert.equal(framesOf(r.text).frames.at(-1).name, `${a.name} copy`);
  const box = (x) => ({ html: "<p>Oi</p>", x, y: 0, w: 100, h: 20, shown: 20, name: "Text" });
  r = pasteFrames(r.text, [box(0), box(150)], [0, 0]);
  ({ frames, problems } = framesOf(r.text));
  assert.deepEqual(problems, []);
  assert.deepEqual(frames.slice(-2).map((f) => [f.name, f.x, f.y, f.w, f.h]), [["Text", -125, -10, 100, 20], ["Text copy", 25, -10, 100, 20]]);
  assert.equal(r.paths.length, 2);
});
