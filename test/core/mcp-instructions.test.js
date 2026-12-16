import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { instructions } from "../../src/mcp/instructions.js";

// Some clients cut the instructions near 2,000 characters: what cannot be lost comes first.
const head = instructions.slice(0, 1800);

test("fits what clients keep", () => {
  assert.ok(instructions.length <= 3900, `${instructions.length} characters`);
});

test("the cycle and the clean check stand in the first 1,800 characters", () => {
  const at = ["Write or edit the files", "`screenshot` and `check`", "Fix what they show", "`show` the page"].map((t) => head.indexOf(t));
  assert.ok(at[0] >= 0 && at.every((n, i) => i === 0 || n > at[i - 1]), `steps out of order or cut: ${at}`);
  assert.match(head, /Never say the work is done without a clean `check` at every width/);
  assert.match(head, /read-only/);
});

test("says the format: the three sheets in order, the element's <style>@scope, no JavaScript, what locks and what warns", () => {
  assert.match(instructions, /`tokens\.css`, `components\.css`, `styles\.css`, in this order/);
  assert.match(instructions, /<style>@scope \{ :scope \{ … \} @media \(360px < width <= 768px\)/);
  assert.doesNotMatch(instructions, /\(max-width: Npx\)/);
  assert.match(instructions, /`style=""` only where a `<style>` cannot go/);
  assert.match(instructions, /`data-name="Hero"`/);
  assert.match(instructions, /Forbidden: JavaScript/);
  assert.match(instructions, /a blocking problem locks its file in the app, a warning does not/);
  assert.doesNotMatch(instructions, /One CSS file|HTML, CSS and JS/);
});

// server.js connects when imported, so the registered names are read from its text.
test("names every tool the server registers", () => {
  const source = readFileSync(new URL("../../src/mcp/server.js", import.meta.url), "utf8");
  const tools = [...source.matchAll(/^tool\("(\w+)"/gm)].map((m) => m[1]);
  assert.equal(tools.length, 15, tools.join(" "));
  for (const name of tools) assert.ok(head.includes(`\`${name}\``), `${name} is not in the first 1,800 characters`);
});

test("says where a component's main is and what an instance owns", () => {
  assert.match(instructions, /main is in `\.ydem\/components\/<group>\.html`/);
  assert.match(instructions, /Its own: text, `src`\/`alt`\/`href`, `data-\*`, a part's `<style>`, a variable `--c-x` on its root/);
  assert.match(instructions, /Parts, tags, order: the main's; change them there/);
  assert.match(head, /`check`: what breaks the format/);
});

test("says how to work as the app does: screens on a design canvas, breakpoints only when asked, one board per page", () => {
  assert.match(instructions, /structure by command, content by file/);
  assert.match(instructions, /Draw screens on a design canvas, a frame each, any size, no `@media` \(tools take `frame` by name\)/);
  assert.match(instructions, /Breakpoints only when asked, on a breakpoint canvas: one board per page, a frame per breakpoint/);
  assert.match(instructions, /a breakpoint only where the layout changes; a layout per width is never a variation/);
  assert.match(instructions, /Every layer is named: `data-name="Hero"`/);
  assert.match(instructions, /`data-range`: by `breakpoint`/);
});

test("the tools see the Components canvas and what came since the last check", () => {
  assert.match(head, /`project_info`: [^\n]*components/);
  assert.match(head, /`screenshot`: [^\n]*came or went since `check`/);
  assert.match(head, /`check`: [^\n]*no `page`: every page and group/);
});

test("says the design canvas: its file, a frame's geometry, Fit content, cqw in place of vw", () => {
  assert.match(instructions, /Design canvas: `\.ydem\/design\/<name>\.html`, a page with `<base href="\.\.\/\.\.\/">`, its `<body>` only frames/);
  assert.match(instructions, /position: absolute; left: 0; top: 0; width: 390px; height: 844px; container-type: size; contain: layout;/);
  assert.match(instructions, /Fit content: no height, `inline-size`\. In a frame `cqw`\/`cqh`, never `vw`\/`vh`/);
  assert.match(instructions, /at every width of its frames, or the design frame/);
});
