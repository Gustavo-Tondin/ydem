import { test } from "node:test";
import assert from "node:assert/strict";
import { byPath, movedPath, movesOf, pickRows, shiftPath, tops } from "../../src/core/format/selectors.js";

test("movedPath: the moved element, what is inside it, its siblings and the destination's", () => {
  const m = (path, from, to, index) => movedPath(path, from, to, index).join(" ");
  // [1 0 2] down below its next sibling, in the same parent (index 4 = before child 4).
  assert.equal(m([1, 0, 2], [1, 0, 2], [1, 0], 4), "1 0 3");
  assert.equal(m([1, 0, 2, 5], [1, 0, 2], [1, 0], 4), "1 0 3 5", "inside it goes with it");
  assert.equal(m([1, 0, 3], [1, 0, 2], [1, 0], 4), "1 0 2", "the sibling it passed moves up");
  assert.equal(m([1, 0, 4], [1, 0, 2], [1, 0], 4), "1 0 4");
  assert.equal(m([1, 0, 1], [1, 0, 2], [1, 0], 4), "1 0 1");
  // Up, into another parent: [1 2 0] to child 1 of [1 0].
  assert.equal(m([1, 2, 0], [1, 2, 0], [1, 0], 1), "1 0 1");
  assert.equal(m([1, 2, 1], [1, 2, 0], [1, 0], 1), "1 2 0");
  assert.equal(m([1, 0, 1, 3], [1, 2, 0], [1, 0], 1), "1 0 2 3", "the destination's later children shift on");
  assert.equal(m([1, 0, 0], [1, 2, 0], [1, 0], 1), "1 0 0");
  // Into a later sibling of its own parent: [1 0] into [1 2] (which becomes [1 1]) at 0.
  assert.equal(m([1, 0], [1, 0], [1, 2], 0), "1 1 0");
  assert.equal(m([1, 2, 0], [1, 0], [1, 2], 0), "1 1 1");
  assert.equal(m([1, 1], [1, 0], [1, 2], 0), "1 0");
  // Back where it was: nothing changes.
  assert.equal(m([1, 0, 3], [1, 0, 2], [1, 0], 3), "1 0 3");
  assert.equal(m([1, 0, 2], [1, 0, 2], [1, 0], 2), "1 0 2");
});

test("byPath and tops: the file's order, and nothing inside another of the list", () => {
  const show = (l) => l.map((p) => p.join(" ")).join(" · ");
  assert.equal(show([[1, 2], [1, 0, 3], [1, 0], [0]].sort(byPath)), "0 · 1 0 · 1 0 3 · 1 2");
  assert.equal(show(tops([[1, 2, 1], [1, 0, 3], [1, 0], [1, 2, 0]])), "1 0 · 1 2 0 · 1 2 1", "what is inside a selected one goes with it");
  assert.equal(show(tops([[1, 1, 0], [1, 10]])), "1 1 0 · 1 10", "1 10 is not inside 1 1");
  assert.equal(show(tops([[1, 0]])), "1 0");
});

test("pickRows: one, Ctrl one more or one less, Shift the range from the last one clicked", () => {
  const all = ["a", "b", "c", "d", "e"];
  assert.deepEqual(pickRows(all, ["a", "b"], "d", "b"), ["d"]);
  assert.deepEqual(pickRows(all, ["a"], "c", "a", { ctrl: true }), ["a", "c"]);
  assert.deepEqual(pickRows(all, ["a", "c"], "a", "c", { ctrl: true }), ["c"]);
  assert.deepEqual(pickRows(all, ["c"], "c", "c", { ctrl: true }), []);
  assert.deepEqual(pickRows(all, ["b"], "d", "b", { shift: true }), ["b", "c", "d"]);
  assert.deepEqual(pickRows(all, ["d"], "b", "d", { shift: true }), ["c", "d", "b"], "upward: the clicked one still last");
  assert.deepEqual(pickRows(all, ["e"], "b", "gone", { shift: true }), ["a", "b"], "an anchor no longer shown: from the first row");
});

test("movesOf: several elements to one place, one after the other, side by side in their order", () => {
  // The kids of [1] as letters, moved as the steps say (each index as the tree is before its move).
  const run = (kids, froms, index) => {
    const { steps, paths } = movesOf(froms.map((i) => [1, i]), [1], index);
    const now = [...kids];
    for (const s of steps) {
      const [el] = now.splice(s.from[1], 1, null);
      now.splice(s.index, 0, el);
      now.splice(now.indexOf(null), 1);
    }
    return `${now.join("")} ${paths.map((p) => now[p[1]]).join("")}`;
  };
  assert.equal(run("ABC", [0, 1], 3), "CAB AB", "past the last one");
  assert.equal(run("ABCD", [2, 3], 0), "CDAB CD", "to the start");
  assert.equal(run("ABCDE", [0, 2, 4], 2), "BACED ACE", "from both sides of the place");
  assert.equal(run("ABC", [0, 1], 0), "ABC AB", "where they are");
  assert.equal(run("ABC", [1], 0), "BAC B", "one alone, as a move");
  // Into another parent: [1 0] and [1 2] to the start of [2] (which stays [2]).
  const { steps, paths } = movesOf([[1, 0], [1, 2]], [2], 0);
  assert.deepEqual(steps, [{ from: [1, 0], to: [2], index: 0 }, { from: [1, 1], to: [2], index: 1 }]);
  assert.deepEqual(paths, [[2, 0], [2, 1]]);
  // Out of a parent that comes before the place: the place's path shifts with the first move.
  assert.deepEqual(movesOf([[0], [1, 0]], [1], 1).steps, [{ from: [0], to: [1], index: 1 }, { from: [0, 0], to: [0], index: 2 }]);
});

test("shiftPath: a path below the element moves by one child, anything else stays", () => {
  assert.deepEqual(shiftPath([1, 2, 0, 3], [1, 2], 1), [1, 2, 1, 3]);
  assert.deepEqual(shiftPath([1, 2, 1], [1, 2], -1), [1, 2, 0]);
  assert.deepEqual(shiftPath([1, 2], [1, 2], 1), [1, 2]); // the element itself
  assert.deepEqual(shiftPath([1, 3, 0], [1, 2], 1), [1, 3, 0]); // a sibling's subtree
  assert.deepEqual(shiftPath([0, 2, 0], [1, 2], 1), [0, 2, 0]); // outside
  assert.deepEqual(shiftPath([1], [1, 2], 1), [1]); // an ancestor
});
