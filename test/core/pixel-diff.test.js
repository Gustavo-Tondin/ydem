import { test } from "node:test";
import assert from "node:assert/strict";
import { diffBitmaps, diffRegions, outlineRegions } from "../../src/core/kit/pixel-diff.js";

const px = (...colors) => Buffer.from(colors.flatMap(([b, g, r]) => [b, g, r, 255]));

test("counts at 0 and at fuzz with the magick rule: one channel beyond fuzz·√2", () => {
  const a = px([100, 100, 100], [100, 100, 100], [0, 0, 0], [0, 0, 0], [50, 50, 50]);
  const b = px([136, 100, 100], [137, 100, 100], [0, 0, 90], [0, 0, 91], [50, 50, 50]);
  assert.deepEqual([diffBitmaps(a, b, 0.1).exact, diffBitmaps(a, b, 0.1).fuzzy], [4, 3]);
  assert.equal(diffBitmaps(a, b, 0.25).fuzzy, 1);
  assert.equal(diffBitmaps(a, b, 0).fuzzy, 4);
});

test("map: differences in red, the rest faded toward white", () => {
  const { map } = diffBitmaps(px([0, 0, 0], [255, 255, 255]), px([0, 0, 200], [255, 255, 255]), 0.1);
  assert.deepEqual([...map], [0, 0, 255, 255, 255, 255, 255, 255]);
  assert.deepEqual([...diffBitmaps(px([0, 0, 0]), px([0, 0, 0]), 0.1).map], [191, 191, 191, 255]);
});

// A `width`×`height` map with red pixels at [x, y].
const mapWith = (width, height, reds) => {
  const map = Buffer.alloc(width * height * 4, 200);
  for (const [x, y] of reds) map.set([0, 0, 255, 255], (y * width + x) * 4);
  return map;
};

test("regions: touching cells join, far ones do not; most pixels first, with density", () => {
  const block = [];
  for (let y = 40; y < 50; y++) for (let x = 60; x < 80; x++) block.push([x, y]);
  // Two specks 20 px apart (neighbouring 16 px cells) and a 20×10 block far from them.
  const r = diffRegions(mapWith(100, 60, [[2, 2], [22, 3], ...block]), 100);
  assert.deepEqual(r, [
    { x: 60, y: 40, width: 20, height: 10, px: 200, density: 1 },
    { x: 2, y: 2, width: 21, height: 2, px: 2, density: 2 / 42 },
  ]);
  assert.deepEqual(diffRegions(mapWith(10, 10, []), 10), []);
});

test("outline: 2 px blue around the box, clipped to the map", () => {
  const map = outlineRegions(mapWith(6, 6, [[0, 0]]), 6, [{ x: 0, y: 0, width: 1, height: 1 }]);
  const blue = (x, y) => [...map.subarray((y * 6 + x) * 4, (y * 6 + x) * 4 + 4)].join() === "255,0,0,255";
  assert.ok(blue(1, 0) && blue(2, 2) && blue(0, 2) && !blue(0, 0) && !blue(3, 3));
});
