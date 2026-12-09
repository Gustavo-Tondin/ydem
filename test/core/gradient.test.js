import { test } from "node:test";
import assert from "node:assert/strict";
import { angleOf, gradient, parseGradient, positions } from "../../src/core/format/gradient.js";

const plain = (g) => g && { angle: g.angle, stops: g.stops.map(({ color, at }) => [color, at]) };
const edit = (text, fn) => {
  const g = parseGradient(text);
  fn(g);
  return gradient(g);
};

test("angle in each unit, as CSS measures it", () => {
  assert.deepEqual(plain(parseGradient("linear-gradient(135deg, var(--color-accent), var(--color-surface))")), { angle: 135, stops: [["var(--color-accent)", null], ["var(--color-surface)", null]] });
  assert.equal(angleOf("0.25turn"), 90);
  assert.equal(angleOf("-90deg"), 270);
  assert.equal(angleOf("200grad"), 180);
  assert.equal(angleOf("3.14159265rad"), 180);
  assert.equal(angleOf("450deg"), 90);
  assert.equal(angleOf("0"), 0);
  assert.equal(parseGradient("linear-gradient(0.5turn, red, blue)").angle, 180);
});

test("no angle is 180deg, and stays unwritten while it does not change", () => {
  const t = "linear-gradient(red, blue)";
  assert.equal(parseGradient(t).angle, 180);
  assert.equal(gradient(parseGradient(t)), t);
  assert.equal(edit(t, (g) => (g.angle = 90)), "linear-gradient(to right, red, blue)");
});

test("to top/right/bottom/left ⇄ 0/90/180/270°; other angles in deg", () => {
  assert.deepEqual(["to top", "to right", "to bottom", "to left"].map((w) => parseGradient(`linear-gradient(${w}, red, blue)`).angle), [0, 90, 180, 270]);
  assert.equal(edit("linear-gradient(to right, red, blue)", (g) => (g.angle = 45)), "linear-gradient(45deg, red, blue)");
  assert.equal(edit("linear-gradient(45deg, red, blue)", (g) => (g.angle = 90)), "linear-gradient(to right, red, blue)");
  assert.equal(edit("linear-gradient(45deg, red, blue)", (g) => (g.angle = 360)), "linear-gradient(to top, red, blue)");
  assert.equal(edit("linear-gradient(red, blue)", (g) => (g.angle = 22.5)), "linear-gradient(22.5deg, red, blue)");
  // an unchanged angle keeps the file's form, in any unit
  assert.equal(edit("linear-gradient(0.25turn, red, blue)", (g) => (g.stops[1].color = "green")), "linear-gradient(0.25turn, red, green)");
  assert.equal(edit("linear-gradient(90deg, red, blue)", (g) => (g.stops[0].at = 10)), "linear-gradient(90deg, red 10%, blue)");
});

test("stops with and without a position; written back as they were", () => {
  const t = "linear-gradient(180deg, rgb(0 0 0 / 15%) 0%, var(--color-bg), #fff 100%)";
  assert.deepEqual(plain(parseGradient(t)).stops, [["rgb(0 0 0 / 15%)", 0], ["var(--color-bg)", null], ["#fff", 100]]);
  assert.equal(gradient(parseGradient(t)), t);
  assert.equal(gradient(parseGradient("linear-gradient(45deg,red 0%,  blue   50%)")), "linear-gradient(45deg, red 0%, blue   50%)");
  assert.equal(edit(t, (g) => g.stops.splice(1, 0, { color: "red", at: 33.333 })), "linear-gradient(180deg, rgb(0 0 0 / 15%) 0%, red 33.33%, var(--color-bg), #fff 100%)");
  assert.equal(edit(t, (g) => g.stops.splice(1, 1)), "linear-gradient(180deg, rgb(0 0 0 / 15%) 0%, #fff 100%)");
  assert.equal(edit(t, (g) => (g.stops[2] = { ...g.stops[2], at: 80 })), "linear-gradient(180deg, rgb(0 0 0 / 15%) 0%, var(--color-bg), #fff 80%)");
  assert.deepEqual(positions(parseGradient(t).stops), [0, 50, 100]);
  assert.deepEqual(positions([{ at: null }, { at: null }, { at: null }, { at: 90 }, { at: null }]), [0, 30, 60, 90, 100]);
});

test("what the controls do not read is null: it stays as text", () => {
  for (const t of [
    "radial-gradient(circle at top, var(--color-accent), transparent 60%)",
    "conic-gradient(red, blue)",
    "repeating-linear-gradient(45deg, red, blue 10%)",
    "linear-gradient(red, blue), linear-gradient(green, white)",
    "linear-gradient(to top right, red, blue)",
    "linear-gradient(calc(45deg + 10deg), red, blue)",
    "linear-gradient(in oklch, red, blue)",
    "linear-gradient(45deg in oklch, red, blue)",
    "linear-gradient(red, 30%, blue)",
    "linear-gradient(red 10% 20%, blue)",
    "linear-gradient(red 2rem, blue)",
    "linear-gradient(red calc(10% + 1rem), blue)",
    "linear-gradient(45deg, red)",
    "url(a.png)",
    "none",
  ]) assert.equal(parseGradient(t), null, t);
});
