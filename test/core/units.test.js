import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse } from "parse5";
import { asPx, pxOf, pxText } from "../../src/core/format/units.js";
import { editPage } from "../../src/core/document/page-edit.js";
import { pageSpecs } from "../../src/core/canvas/canvas.js";
import { lint } from "../../src/core/check/lint.js";

test("px written, px and rem read (D9 of the P1a)", () => {
  assert.deepEqual([pxText(120), pxText(119.996), pxText(0.5), pxText(0), pxText(-0.001), pxText("24")], ["120px", "120px", "0.5px", "0", "0", "24px"]);
  assert.deepEqual([pxOf("1.5rem"), pxOf(" 12px "), pxOf("-.5rem"), pxOf("1em"), pxOf("50%"), pxOf("var(--x)"), pxOf("0")], [24, 12, -8, null, null, null, null]);
  assert.equal(asPx("1rem clamp(1rem, 2vw, 3rem) -0.5rem"), "16px clamp(16px, 2vw, 48px) -8px");
  assert.equal(asPx("var(--gap-2rem) 2em 10px"), "var(--gap-2rem) 2em 10px"); // a name, an em and a px stay
});

// The path of the element named `name` in `html` (child indexes from the document's <html>).
function pathOf(html, name) {
  const walk = (n, path) => {
    if (n.attrs?.some((a) => a.name === "data-name" && a.value === name)) return path;
    const kids = (n.childNodes ?? []).filter((c) => c.tagName);
    for (const [i, c] of kids.entries()) {
      const p = walk(c, [...path, i]);
      if (p) return p;
    }
    return null;
  };
  return walk(parse(html).childNodes.find((c) => c.tagName === "html"), []);
}

test("a folder in rem opens in the format and takes a px value beside its rem ones", () => {
  const root = mkdtempSync(join(tmpdir(), "units-"));
  cpSync(new URL("../fixtures/site-formato", import.meta.url), root, { recursive: true });
  assert.deepEqual(lint(root), []);
  const file = join(root, "index.html");
  const html = readFileSync(file, "utf8");
  const spec = pageSpecs(root).specs.get("index.html");
  const r = editPage(html, [{ op: "style", path: pathOf(html, "Cards"), prop: "padding", value: pxText(12), width: spec.source }], { spec });
  assert.match(r.text, /:scope \{ display: grid; grid-template-columns: repeat\(3, 1fr\); gap: 1\.5rem; padding: 12px; \}/);
  assert.equal(r.text.replace("padding: 12px; ", ""), html); // the rest byte for byte, its rem as it was
  writeFileSync(file, r.text);
  assert.deepEqual(lint(root), []);
});
