import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseTokens, tokenAt } from "../../src/core/tokens/tokens.js";

test("reads :root tokens of the fixture with their line", () => {
  const css = readFileSync(new URL("../fixtures/site-exemplo/styles.css", import.meta.url), "utf8");
  const tokens = parseTokens(css);
  assert.deepEqual(tokens[0], { name: "--color-bg", value: "#f1ede9", selector: ":root", media: "", line: 4 });
  assert.equal(tokens.length, 16);
  assert.deepEqual(tokens.filter((t) => t.selector !== ":root").map((t) => t.name), ["--color-bg", "--color-surface", "--color-text"], "the theme's");
  assert.ok(!tokens.some((t) => t.name.startsWith("--btn") || t.name.startsWith("--card")), "component vars are not tokens");
});

test("themes, media and comments", () => {
  const css = `/* c */
:root { --a: 1px; color: red; }
[data-theme="dark"] { --a: 2px; }
@media (width <= 768px) { :root { --a: /* x */ 3px; } }
.btn { --a: 4px; }`;
  assert.deepEqual(parseTokens(css).map((t) => [t.selector, t.media, t.value, t.line]), [
    [":root", "", "1px", 2],
    ['[data-theme="dark"]', "", "2px", 3],
    [":root", "@media (width <= 768px)", "3px", 4],
  ]);
});

test("kind of a token's value, var() followed", async () => {
  const { kind, readTokens } = await import("../../src/core/tokens/tokens.js");
  const list = [{ name: "--a", value: "#fff" }, { name: "--b", value: "var(--a)" }, { name: "--c", value: "var(--c)" }, { name: "--d", value: "2rem" }];
  const cases = { "#f74b2a": "color", "rgb(0 0 0 / 15%)": "color", "oklch(0.7 0.1 30)": "color", "light-dark(#fff, #000)": "color", RebeccaPurple: "color", transparent: "color",
    "1.5rem": "length", "0": "length", "100%": "length", "clamp(2rem, 6vw, 5rem) clamp(1rem, 5vw, 2rem)": "length", "min(90%, 1200px)": "length",
    "system-ui, sans-serif": "font", "Georgia, serif": "font", '"Tonda Sans"': "font",
    "var(--b)": "color", "var(--d, 1rem)": "length", "var(--d) var(--d)": "length", "var(--d) solid": "other", "var(--c)": "other", "var(--zz)": "other", "150ms ease": "other", "1.5": "other", "Georgia": "other" };
  for (const [v, k] of Object.entries(cases)) assert.equal(kind(v, list), k, v);
  const { tokens, warnings } = readTokens(new URL("../fixtures/site-exemplo", import.meta.url).pathname);
  assert.deepEqual(warnings, []);
  assert.deepEqual(Object.groupBy(tokens, (t) => t.kind).color.map((t) => t.name), ["--color-bg", "--color-surface", "--color-text", "--color-accent", "--color-primary", "--color-bg", "--color-surface", "--color-text"]);
  assert.equal(tokens[0].file, "styles.css");
  const used = Object.fromEntries(tokens.map((t) => [t.name, t.used]));
  assert.deepEqual([used["--color-accent"], used["--color-bg"], used["--radius-s"]], [6, 4, 0], "var() in the .css and the pages' style=\"\" and <style>");
});

test("a token in a sheet's @layer: its @media, not the layer", () => {
  const t = parseTokens(`@layer tokens {\n    :root { --a: 1rem; }\n    @media (width <= 768px) { :root { --a: 2rem; } }\n}\n`);
  assert.deepEqual(t.map((x) => x.media), ["", "@media (width <= 768px)"]);
});

test("tokenAt: the range that holds the width, else :root", () => {
  const t = parseTokens(`:root { --a: 6rem; }\n@media (768px < width <= 1024px) { :root { --a: 4rem; } }\n@media (width <= 768px) { :root { --a: 2rem; } }\n@media (width >= 1920px) { :root { --a: 8rem; } }\n`);
  assert.deepEqual([360, 768, 769, 1024, 1440, 1920].map((w) => tokenAt(t, "--a", w)), ["2rem", "2rem", "4rem", "4rem", "6rem", "8rem"]);
});
