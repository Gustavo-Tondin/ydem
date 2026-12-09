import { test } from "node:test";
import assert from "node:assert/strict";
import { createHistory } from "../../src/core/kit/history.js";

// A fake disk: applies the writes the history returns.
const disk = (files) => ({
  read: (f) => files[f],
  apply: (r) => (r?.writes.forEach((w) => (files[w.file] = w.text)), r),
  files,
});

test("changes up to 1 s apart are one step, undone in reverse and redone", () => {
  const h = createHistory();
  const d = disk({ "a.css": "a2", "b.html": "b1" });
  h.record("a.css", "a0", "a1", 0);
  h.record("a.css", "a1", "a2", 900); // same file again: one entry, first before, last after
  h.record("b.html", "b0", "b1", 1800);
  assert.deepEqual(d.apply(h.undo(d.read)), { conflicts: [], writes: [{ file: "b.html", text: "b0" }, { file: "a.css", text: "a0" }] });
  assert.deepEqual(d.files, { "a.css": "a0", "b.html": "b0" });
  assert.deepEqual(d.apply(h.redo(d.read)).writes, [{ file: "a.css", text: "a2" }, { file: "b.html", text: "b1" }]);
  assert.equal(h.redo(d.read), null);
});

test("steps more than 1 s apart undo one at a time", () => {
  const h = createHistory();
  const d = disk({ "a.css": "a1", "b.css": "b1" });
  h.record("a.css", "a0", "a1", 0);
  h.record("b.css", "b0", "b1", 1500);
  d.apply(h.undo(d.read));
  assert.deepEqual(d.files, { "a.css": "a1", "b.css": "b0" });
  d.apply(h.undo(d.read));
  assert.deepEqual(d.files, { "a.css": "a0", "b.css": "b0" });
  assert.equal(h.undo(d.read), null);
  d.apply(h.redo(d.read));
  assert.deepEqual(d.files, { "a.css": "a1", "b.css": "b0" });
});

test("a file that changed since the step is a conflict: nothing is written, the step stays", () => {
  const h = createHistory();
  const d = disk({ "a.css": "a1", "b.css": "edited by hand" });
  h.record("a.css", "a0", "a1", 0);
  h.record("b.css", "b0", "b1", 100);
  assert.deepEqual(h.undo(d.read), { conflicts: ["b.css"], writes: [] });
  d.files["b.css"] = "b1";
  assert.equal(d.apply(h.undo(d.read)).writes.length, 2);
  // A deleted file is a conflict too.
  delete d.files["a.css"];
  assert.deepEqual(h.redo(d.read).conflicts, ["a.css"]);
});

test("a new change clears the redo, and a change right after an undo is its own step", () => {
  const h = createHistory();
  const d = disk({ "a.css": "a1" });
  h.record("a.css", "a0", "a1", 0);
  d.apply(h.undo(d.read));
  h.record("a.css", "a0", "x", 200);
  assert.equal(h.redo(d.read), null);
  h.record("a.css", "x", "y", 1500);
  d.files["a.css"] = "y";
  d.apply(h.undo(d.read));
  assert.equal(d.files["a.css"], "x");
});

test("hold: every change until release is one step, however far apart; undo releases", () => {
  const h = createHistory(10);
  const disk = { a: "1", b: "x" };
  const read = (f) => disk[f];
  h.record("a", "0", "1", 0);
  h.hold();
  h.record("a", "1", "2", 5); // within the gap, still a step of its own
  h.record("b", "x", "y", 5000);
  h.record("a", "2", "3", 9000);
  Object.assign(disk, { a: "3", b: "y" });
  h.release();
  h.record("a", "3", "4", 9001);
  disk.a = "4";
  assert.deepEqual(h.undo(read).writes, [{ file: "a", text: "3" }]);
  disk.a = "3";
  assert.deepEqual(h.undo(read).writes, [{ file: "b", text: "x" }, { file: "a", text: "1" }]);
});
