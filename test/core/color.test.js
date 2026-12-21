import { test } from "node:test";
import assert from "node:assert/strict";
import { format, hsvOf, modeOf, parseSrgb, rgbOf, typed } from "../../src/editor/ui/color.js";

const RGB = [[0, 0, 0], [255, 255, 255], [46, 143, 217], [255, 0, 0], [0, 255, 0], [1, 0, 255], [247, 75, 42], [17, 18, 16], [128, 128, 128]];

test("rgb → hsv → rgb gives the same bytes", () => {
  for (const c of RGB) assert.deepEqual(rgbOf(hsvOf(c)), c);
});

test("a grey keeps the hue it had, black the saturation too", () => {
  assert.equal(hsvOf([128, 128, 128], { h: 207, s: 60 }).h, 207);
  assert.deepEqual(hsvOf([0, 0, 0], { h: 207, s: 60 }), { h: 207, s: 60, v: 0, a: 1 });
});

test("each format as written, the opacity in %", () => {
  const c = hsvOf([46, 143, 217]);
  assert.deepEqual(["hex", "rgb", "hsl"].map((m) => format(c, m)), ["#2e8fd9", "rgb(46 143 217)", "hsl(206 69% 52%)"]);
  assert.deepEqual(["hex", "rgb", "hsl"].map((m) => format({ ...c, a: 0.5 }, m)), ["#2e8fd980", "rgb(46 143 217 / 50%)", "hsl(206 69% 52% / 50%)"]);
  assert.equal(format({ ...c, a: 0.5 }, "hex", true), "#2e8fd9");
  assert.deepEqual([[0, 0, 0], [255, 255, 255]].map((x) => format(hsvOf(x), "hsl")), ["hsl(0 0% 0%)", "hsl(0 0% 100%)"]);
});

test("the format a value came in; anything else is hex", () => {
  assert.deepEqual(["rgba(0, 0, 0, 0.5)", "hsl(1 2% 3%)", "#fff", "var(--x)", ""].map(modeOf), ["rgb", "hsl", "hex", "hex", "hex"]);
});

test("what is typed without its wrapper", () => {
  const ok = (c) => /^(#([\da-f]{3}|[\da-f]{6})|rgb\(\d+ \d+ \d+\)|red)$/i.test(c);
  assert.deepEqual([typed("2E8FD9", "hex", ok), typed("46 143 217", "rgb", ok), typed("red", "hsl", ok), typed("nope", "hex", ok)], ["#2E8FD9", "rgb(46 143 217)", "red", null]);
});

test("Chromium's color(srgb …), its opacity, out of range, none; anything else null", () => {
  assert.deepEqual(parseSrgb("color(srgb 0.180392 0.560784 0.85098)"), [46, 143, 217, 1]);
  assert.deepEqual(parseSrgb("color(srgb 1.2 -0.1 none / 0.5)"), [255, 0, 0, 0.5]);
  assert.equal(parseSrgb("#000000"), null);
});
