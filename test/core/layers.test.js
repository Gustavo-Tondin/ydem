import { test } from "node:test";
import assert from "node:assert/strict";
import { autoBase, layerType, nextName, typeIcon } from "../../src/core/layers.js";
import { layerNames, nameLayer, rename } from "../../src/core/html-edit.js";

test("layerType: link, image, input and text by tag, then grid, stack, frame by display", () => {
  assert.equal(layerType({ tag: "a", display: "flex" }), "Link");
  assert.equal(layerType({ tag: "button" }), "Link");
  assert.equal(layerType({ tag: "img" }), "Image");
  assert.equal(layerType({ tag: "textarea" }), "Input");
  assert.equal(layerType({ tag: "h2", display: "flex" }), "Text");
  assert.equal(layerType({ tag: "div", display: "block", text: true }), "Text");
  assert.equal(layerType({ tag: "section", display: "grid" }), "Grid");
  assert.equal(layerType({ tag: "div", display: "inline-flex" }), "Stack");
  assert.equal(layerType({ tag: "div", display: "block" }), "Frame");
  assert.equal(typeIcon("Stack"), "rows");
  assert.equal(typeIcon("Stack", true), "columns");
});

test("nextName: one past the largest number of that type; other types and names do not count", () => {
  assert.equal(nextName("Stack", []), "Stack 1");
  assert.equal(nextName("Stack", ["Stack 1", "Stack 4", "Text 9", "Stack", "Stacks 7", "Hero"]), "Stack 5");
  assert.equal(autoBase("Text 12"), "Text");
  assert.equal(autoBase("Hero 2"), null);
});

const page = `<!DOCTYPE html>
<html>
<body>
  <div data-name="Text 2">
    <p>Um</p>
    <div>Dois</div>
  </div>
</body>
</html>
`;

test("nameLayer: an unnamed layer gets the next name; a named one stays unless forced; only the attribute changes", () => {
  const p = [1, 0, 0]; // <p>
  const r = nameLayer(page, p, "Text");
  assert.equal(r.text, page.replace("<p>Um", '<p data-name="Text 3">Um'));
  assert.deepEqual(layerNames(r.text), ["Text 2", "Text 3"]);
  assert.equal(nameLayer(page, [1, 0], "Frame").text, page);
  assert.equal(nameLayer(page, [1, 0], "Frame", true).text, page.replace('"Text 2"', '"Frame 1"'));
  assert.throws(() => nameLayer(page, p, "Hero"), /not a layer type/);
});

test("rename: trims, keeps the rest byte for byte, refuses empty and <body>", () => {
  assert.equal(rename(page, [1, 0], "  Card   grid ").text, page.replace('"Text 2"', '"Card grid"'));
  assert.equal(rename(page, [1, 0, 1], 'A "b"').text, page.replace("<div>Dois", `<div data-name='A "b"'>Dois`));
  assert.throws(() => rename(page, [1, 0], "  "), /empty/);
  assert.throws(() => rename(page, [1], "Page"), /not a layer/);
});
