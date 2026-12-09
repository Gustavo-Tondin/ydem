import { test } from "node:test";
import assert from "node:assert/strict";
import { distances, dropAt, offsets, orders, ordersAll, runs, snap } from "../../src/core/format/layout.js";

// The siblings as the browser shows them with these values: by order, ties by index in the file.
const shown = (list, values) => list.map((s, k) => ({ ...s, order: values[k] })).sort((a, b) => a.order - b.order || a.i - b.i).map((s) => s.i);
// `from` dragged to place `to` of the siblings as shown now ([{order, i}], in that order).
const drag = (now, from, to) => {
  const list = [...now];
  const [m] = list.splice(from, 1);
  list.splice(to, 0, m);
  return { list, moved: to };
};

test("orders: the dragged one alone when a value fits, else every sibling by its place", () => {
  const three = [0, 1, 2].map((i) => ({ order: 0, i }));
  // card 3 first: -1 on it alone; card 1 last: 1 on it alone.
  assert.deepEqual(orders(...Object.values(drag(three, 2, 0))), [-1, 0, 0]);
  assert.deepEqual(orders(...Object.values(drag(three, 0, 2))), [0, 0, 1]);
  // card 1 after card 2: no value between two 0 that comes after index 1 and before index 2.
  const { list, moved } = drag(three, 0, 1);
  assert.deepEqual(orders(list, moved), [0, 1, 2]);
  assert.deepEqual(shown(list, orders(list, moved)), [1, 0, 2]);
});

test("orders: every drag of 5 siblings shows as dropped", () => {
  const starts = [[0, 0, 0, 0, 0], [2, -1, 0, 0, 3], [1, 1, 0, 0, 1]];
  for (const start of starts) {
    const now = start.map((order, i) => ({ order, i })).sort((a, b) => a.order - b.order || a.i - b.i);
    for (let from = 0; from < 5; from++) for (let to = 0; to < 5; to++) {
      const { list, moved } = drag(now, from, to);
      assert.deepEqual(shown(list, orders(list, moved)), list.map((s) => s.i), `${start} ${from}→${to}`);
    }
  }
});

test("dropAt: a column by the middle of each box, rows line by line", () => {
  const box = (left, top, w = 100, h = 50) => ({ left, top, right: left + w, bottom: top + h });
  const column = [box(0, 0), box(0, 60), box(0, 120)];
  assert.deepEqual([-10, 20, 30, 100, 160, 400].map((y) => dropAt(column, { x: 50, y }, "y")), [0, 0, 1, 2, 3, 3]);
  // A grid of 3 × 2 (the 6th box missing): on a line by x, between lines the next one's start.
  const grid = [box(0, 0), box(110, 0), box(220, 0), box(0, 60), box(110, 60)];
  const at = (x, y) => dropAt(grid, { x, y }, "x");
  assert.deepEqual([at(10, 20), at(60, 20), at(170, 20), at(300, 20), at(10, 55), at(60, 80), at(300, 80)], [0, 1, 2, 3, 3, 4, 5]);
  assert.equal(dropAt([], { x: 0, y: 0 }, "x"), 0);
});

test("dropAt: a reversed flex counts from the other end of its axis", () => {
  const box = (left, top, w = 100, h = 50) => ({ left, top, right: left + w, bottom: top + h });
  // column-reverse: the first of the file at the bottom.
  const column = [box(0, 120), box(0, 60), box(0, 0)];
  assert.deepEqual([400, 160, 100, 30, 20, -10].map((y) => dropAt(column, { x: 50, y }, "y", true)), [0, 0, 1, 2, 3, 3]);
  // row-reverse with wrap, 3 a line: each line from the right, the lines still downwards.
  const rows = [box(220, 0), box(110, 0), box(0, 0), box(220, 60), box(110, 60)];
  const at = (x, y) => dropAt(rows, { x, y }, "x", true);
  assert.deepEqual([at(300, 20), at(170, 20), at(60, 20), at(10, 20), at(300, 55), at(300, 80), at(60, 80)], [0, 1, 2, 3, 3, 3, 5]);
});

test("snap: the nearest target within the tolerance, else the value", () => {
  const t = [{ at: 100 }, { at: 104 }, { at: 200 }];
  assert.deepEqual(snap(103, t, 4), { value: 104, guide: t[1] });
  assert.deepEqual(snap(97, t, 4), { value: 100, guide: t[0] });
  assert.deepEqual(snap(150, t, 4), { value: 150, guide: null });
  assert.deepEqual(snap(204, t, 4), { value: 200, guide: t[2] });
  assert.deepEqual(snap(204.5, t, 4), { value: 204.5, guide: null });
});

test("distances: a gap on the axis apart, through the overlap or with a dash to b", () => {
  const box = (left, top, right, bottom) => ({ left, top, right, bottom });
  // b above a, overlapping on x from 20 to 60: one vertical gap through the middle of that.
  assert.deepEqual(distances(box(20, 100, 80, 140), box(0, 10, 60, 40)), [{ x1: 40, y1: 40, x2: 40, y2: 100, v: 60 }]);
  // b right of a, overlapping on y: one horizontal gap.
  assert.deepEqual(distances(box(0, 0, 10, 10), box(30.4, 5, 50, 20)), [{ x1: 10, y1: 7.5, x2: 30.4, y2: 7.5, v: 20 }]);
  // apart on both: two gaps through the middle of a, each with its dash to b.
  assert.deepEqual(distances(box(0, 0, 10, 10), box(20, 30, 40, 50)), [
    { x1: 10, y1: 5, x2: 20, y2: 5, v: 10, dash: { x1: 20, y1: 5, x2: 20, y2: 30 } },
    { x1: 5, y1: 10, x2: 5, y2: 30, v: 20, dash: { x1: 5, y1: 30, x2: 20, y2: 30 } },
  ]);
});

test("distances: inside, the four sides through the middle of a, none when 0", () => {
  const a = { left: 10, top: 20, right: 50, bottom: 100 };
  assert.deepEqual(distances(a, { left: 0, top: 0, right: 60, bottom: 100 }), [
    { x1: 0, y1: 60, x2: 10, y2: 60, v: 10 },
    { x1: 50, y1: 60, x2: 60, y2: 60, v: 10 },
    { x1: 30, y1: 0, x2: 30, y2: 20, v: 20 },
  ]);
});

test("runs: the plates in a line before a point, not every plate that starts before it", () => {
  // Three plates in a row, one under the first two, one a little off the first.
  const before = runs([[0, 1440], [1520, 2960], [3040, 4480], [0, 2960], [30, 1470]]);
  assert.deepEqual([0, 30, 1440, 1470, 1520, 2960, 3040, 4480, 9000].map(before), [0, 0, 1, 1, 1, 2, 2, 3, 3]);
  assert.equal(runs([])(100), 0);
});

test("offsets: no side declared moves by left and top, each to its 0.25rem step; an axis that stays gives nothing", () => {
  const at = offsets(["", "", "", ""], "", [100, 500, 300, 50]);
  assert.deepEqual(at([10, 6], false, [false, false]), [["left", "3.75rem"], ["top", "6.75rem"]]);
  assert.deepEqual(at([10, 0], false, [false, false]), [["left", "3.75rem"]]);
  assert.deepEqual(at([10, 6], true, [false, false]), [["left", "4rem"], ["top", "7rem"]]); // Shift: 1rem
  assert.deepEqual(at([-50, 0], false, [false, false]), [["left", "0"]]);
  assert.deepEqual(at([0, 0], false, [false, false]), []);
});

test("offsets: the sides it declares; right and bottom shrink as the box goes right and down", () => {
  const at = offsets(["", "2rem", "1rem", ""], "", [200, 32, 16, 400]);
  assert.deepEqual(at([-32, 8], false, [false, false]), [["right", "4rem"], ["bottom", "0.5rem"]]);
  assert.deepEqual(at([4, 0], false, [true, true]), [["right", "1.75rem"]]);
  assert.deepEqual(at([40, 0], false, [false, false]), [["right", "-0.5rem"]]);
});

test("offsets: exact (the magnet, an arrow) keeps the px, no step", () => {
  const at = offsets(["", "", "", "1rem"], "", [100, 0, 0, 18]);
  assert.deepEqual(at([4, 4], false, [true, true]), [["left", "1.375rem"], ["top", "6.5rem"]]);
  assert.deepEqual(at([126.5, 0], false, [true, false]), [["left", "9.0313rem"]]);
});

test("offsets: an arrow goes whole px, from the 0.25rem step when the side is not declared", () => {
  assert.deepEqual(offsets(["", "", "", ""], "", [100.3, 0, 0, 291.4])([1, 0], false, ["px", "px"]), [["left", "18.3125rem"]]);
  assert.deepEqual(offsets(["", "", "", ""], "", [100.3, 0, 0, 291.4])([0, -16], false, ["px", "px"]), [["top", "5.25rem"]]);
  assert.deepEqual(offsets(["", "", "", "18.2129rem"], "", [0, 0, 0, 291.4])([1, 0], false, ["px", "px"]), [["left", "18.25rem"]]);
  assert.deepEqual(offsets(["", "1rem", "", ""], "", [0, 16, 0, 400])([1, 0], false, ["px", "px"]), [["right", "0.9375rem"]]);
});

test("offsets: both sides of an axis go the same way, the box as wide", () => {
  const at = offsets(["", "3rem", "", "1rem"], "", [0, 48, 0, 16]);
  assert.deepEqual(at([9, 0], false, [false, false]), [["left", "1.5rem"], ["right", "2.5rem"]]);
  assert.deepEqual(at([-16, 0], false, [true, true]), [["left", "0"], ["right", "4rem"]]);
});

test("offsets: the words of inset, written whole and as short as they go; a side of its own beside it", () => {
  assert.deepEqual(offsets(["", "", "", ""], "1rem auto auto 2rem", [16, 0, 0, 32])([16, 16], false, [false, false]), [["inset", "2rem auto auto 3rem"]]);
  assert.deepEqual(offsets(["", "", "", ""], "1rem", [16, 16, 16, 16])([16, 0], false, [false, false]), [["inset", "1rem 0 1rem 2rem"]]);
  assert.deepEqual(offsets(["", "", "", ""], "1rem 2rem", [16, 32, 16, 32])([0, -16], false, [false, false]), [["inset", "0 2rem 2rem"]]);
  assert.deepEqual(offsets(["", "", "", ""], "auto", [80, 0, 0, 40])([8, 8], false, [false, false]), [["inset", "5.5rem auto auto 3rem"]]);
  assert.deepEqual(offsets(["", "", "", "10px"], "1rem auto auto 2rem", [16, 0, 0, 10])([6, 16], false, [false, false]), [["left", "1rem"], ["inset", "2rem auto auto 2rem"]]);
});

test("offsets: a side that holds a function is not moved", () => {
  assert.equal(offsets(["", "", "", "var(--x)"], "", [0, 0, 0, 16]), null);
  assert.equal(offsets(["", "", "", ""], "calc(1rem + 2px) auto auto 0", [18, 0, 0, 0]), null);
  assert.equal(offsets(["1rem", "", "", ""], "var(--gap)", [16, 0, 0, 0]), null); // left comes from the inset's one word
});

test("ordersAll: every pair of 5 siblings dragged together shows as dropped; one alone as orders", () => {
  const starts = [[0, 0, 0, 0, 0], [2, -1, 0, 0, 3], [1, 1, 0, 0, 1]];
  for (const start of starts) {
    const now = start.map((order, i) => ({ order, i })).sort((a, b) => a.order - b.order || a.i - b.i);
    for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) for (let to = 0; to <= 3; to++) {
      const rest = now.filter((_, k) => k !== a && k !== b);
      const list = rest.toSpliced(to, 0, now[a], now[b]);
      assert.deepEqual(shown(list, ordersAll(list, [to, to + 1])), list.map((s) => s.i), `${start} ${a},${b}→${to}`);
    }
    for (let from = 0; from < 5; from++) for (let to = 0; to < 5; to++) {
      const { list, moved } = drag(now, from, to);
      assert.deepEqual(ordersAll(list, [moved]), orders(list, moved), `${start} ${from}→${to}`);
    }
  }
  // Cards 1 and 2 past card 3, all at 0: 1 on each of the two, card 3 as it was.
  const three = [0, 1, 2].map((i) => ({ order: 0, i }));
  assert.deepEqual(ordersAll([three[2], three[0], three[1]], [1, 2]), [0, 1, 1]);
});
