import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { editPage } from "../../src/core/document/page-edit.js";
import { locate, remove } from "../../src/core/document/html-edit.js";

const page = readFileSync(new URL("../fixtures/html-edit/page.html", import.meta.url), "utf8");
// Paths in page.html: main > section.cards [1,1,0] (h2, article.card, article.card--wide).
const [cards, card, wide] = [[1, 1, 0], [1, 1, 0, 1], [1, 1, 0, 2]];

test("a batch gives each edit the paths as before it, and each path where it ends", () => {
  // card goes, then wide (named by its old path) is renamed: it slid one up.
  const r = editPage(page, [{ op: "remove", path: card }, { op: "name", path: wide, name: "Wide" }]);
  assert.equal(r.text, editPage(remove(page, card).text, [{ op: "name", path: card, name: "Wide" }]).text);
  assert.deepEqual(r.all.map((a) => a.path), [cards, card]);
  assert.equal(locate(r.text, card).attrs.find((a) => a.name === "data-name").value, "Wide");
});

test("a guard or an unknown edit refuses the whole batch", () => {
  assert.throws(() => editPage(page, [{ op: "nope", path: card }]), /no edit "nope"/);
  const guard = { remove: () => { throw new Error("locked"); } };
  assert.throws(() => editPage(page, [{ op: "name", path: card, name: "A" }, { op: "remove", path: wide }], { guard }), /locked/);
});

test("insert: inside a box that takes children; `after` right after it, its sibling, but beside <body>", () => {
  const p = '<p data-name="Nota">Nota</p>';
  assert.deepEqual(editPage(page, [{ op: "insert", path: cards, html: p }]).all[0].path, [...cards, 3]);
  const r = editPage(page, [{ op: "insert", path: cards, html: p, after: true }]);
  assert.deepEqual(r.all[0].path, [1, 1, 1]);
  assert.equal(locate(r.text, [1, 1, 1]).attrs.find((a) => a.name === "data-name").value, "Nota");
  assert.deepEqual(editPage(page, [{ op: "insert", path: [1], html: p, after: true }]).all[0].path.slice(0, 1), [1]);
});

const nameAt = (text, path) => locate(text, path).attrs.find((a) => a.name === "data-name")?.value;

test("copy: right after it, as written; the paths after it slide", () => {
  const r = editPage(page, [{ op: "copy", path: card, el: { tag: "article", classes: ["card"] } }, { op: "name", path: wide, name: "Wide" }]);
  assert.deepEqual(r.all.map((a) => a.path), [[...cards, 2], [...cards, 3]]);
  assert.equal(nameAt(r.text, [...cards, 3]), "Wide");
  assert.equal(r.text.match(/<h3>Um<\/h3>/g).length, 2);
  // Off the source (D5): hidden in the base, shown at that width.
  const o = editPage(page, [{ op: "copy", path: wide, only: { width: 360, display: "grid" } }], { spec: { source: 1440, widths: [1440, 360] } });
  assert.match(locate(o.text, [...cards, 3]).childNodes.find((n) => n.tagName === "style").childNodes[0].value, /display: none;[\s\S]*display: grid/);
});

test("wrap: siblings into a new Frame at the first's place, in the file's order; unwrap gives them back", () => {
  const r = editPage(page, [{ op: "wrap", paths: [wide, card], named: "Frame" }]);
  assert.deepEqual(r.all[0].path, card);
  assert.equal(nameAt(r.text, card), "Frame 1");
  assert.deepEqual([[...card, 0], [...card, 1]].map((p) => locate(r.text, p).attrs.find((a) => a.name === "class").value), ["card", "card card--wide"]);
  const u = editPage(r.text, [{ op: "unwrap", path: card }]);
  assert.deepEqual(u.all[0], { path: card, paths: [card, wide] });
  assert.equal(u.text, page.replace("</h2>\n\n", "</h2>\n")); // the blank line above the header stays out of the top of the Frame
  assert.throws(() => editPage(page, [{ op: "wrap", paths: [card, [...card, 0]] }]), /only siblings/);
});

test("unwrap: the children in its place, `lost` its classes; the paths after it follow", () => {
  const r = editPage(page, [{ op: "unwrap", path: card }, { op: "name", path: wide, name: "Wide" }, { op: "name", path: [...card, 1], name: "P" }]);
  assert.deepEqual(r.all[0], { path: card, paths: [card, [...cards, 2]], lost: true });
  assert.equal(nameAt(r.text, [...cards, 3]), "Wide");
  assert.equal(nameAt(r.text, [...cards, 2]), "P");
  assert.throws(() => editPage(page, [{ op: "unwrap", path: [...cards, 0] }]), /is text/);
  assert.throws(() => editPage(page, [{ op: "unwrap", path: [1] }]), /cannot be taken out/);
});

test("text: the element's text made the value, its blanks and <style> as they were; a box with layers or no text is refused", () => {
  const p = [1, 1, 0, 0]; // h2.title "Cards"
  const r = editPage(page, [{ op: "text", path: p, el: { tag: "h2", classes: ["title"] }, value: "  Os   cards & <mais> " }]);
  assert.equal(r.text, page.replace('<h2 class="title">Cards</h2>', '<h2 class="title">Os cards &amp; &lt;mais></h2>'));
  assert.equal(editPage(page, [{ op: "text", path: p, value: "Cards" }]).text, page); // the same text: nothing changes
  assert.throws(() => editPage(page, [{ op: "text", path: [1, 1, 0, 1, 1], value: "x" }]), /holds layers/); // <p>Texto <strong>
  assert.throws(() => editPage(page, [{ op: "text", path: [1, 1, 2], value: "x" }]), /holds no text/); // div.box
  const own = '<body>\n\t<div>\n\t\t<p data-name="Text 1">\n\t\t\t<style>@scope { :scope { width: 200px; } }</style>\n\t\t</p>\n\t</div>\n</body>';
  assert.equal(editPage(own, [{ op: "text", path: [1, 0, 0], value: "Olá" }]).text, own.replace("</style>\n", "</style>\n\t\t\tOlá\n"));
  const two = editPage(own, [{ op: "text", path: [1, 0, 0], value: "Olá" }]).text;
  assert.equal(editPage(two, [{ op: "text", path: [1, 0, 0], value: "Oi" }]).text, two.replace("Olá", "Oi"));
  assert.equal(editPage("<body><p></p></body>", [{ op: "text", path: [1, 0], value: "A" }]).text, "<body><p>A</p></body>");
});
