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
