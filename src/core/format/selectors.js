// Selector text and tree paths shared by the editor and the main; no dependencies (the editor bundles it).

const isPrefix = (a, b) => a.length <= b.length && a.every((v, i) => b[i] === v);

// Where the element at `path` (child indexes from the root) ends up when the element at `from`
// moves to child `index` of `toParent`, indexes as the tree is before the move: paths inside
// `from` go with it, its later siblings shift back, the destination's later children shift on.
export function movedPath(path, from, toParent, index) {
  const k = from.length - 1;
  const back = (p) => (p.length > k && isPrefix(from.slice(0, -1), p) && p[k] > from[k] ? p.with(k, p[k] - 1) : p);
  const dest = back(toParent);
  const at = toParent.length === k && isPrefix(toParent, from) && index > from[k] ? index - 1 : index;
  if (isPrefix(from, path)) return [...dest, at, ...path.slice(from.length)];
  const p = back(path);
  return p.length > dest.length && isPrefix(dest, p) && p[dest.length] >= at ? p.with(dest.length, p[dest.length] + 1) : p;
}

// `path` after the element at `at` gained (`by` 1) or lost (-1) its <style> child: only a path strictly below `at` moves.
export const shiftPath = (path, at, by) => (path.length > at.length && at.every((v, i) => path[i] === v) ? path.with(at.length, path[at.length] + by) : path);

// Paths in the file's order: an element before what it holds, then its later siblings.
export function byPath(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}

// The paths without the ones inside another of them (an element goes with its ancestor), in the file's order.
export const tops = (paths) => paths.filter((p) => !paths.some((q) => q.length < p.length && isPrefix(q, p))).sort(byPath);

// A click on `at` among `all` (the rows as shown) with `picked` selected, as in a list: Shift the
// range from `anchor` (the row clicked last; the first without one), Ctrl one more or one less,
// else that one alone. → the rows selected, the clicked one last where it stays.
export function pickRows(all, picked, at, anchor, { shift = false, ctrl = false } = {}) {
  const [i, from] = [all.indexOf(at), Math.max(0, all.indexOf(anchor))];
  if (shift) return [...all.slice(Math.min(from, i), Math.max(from, i) + 1).filter((r) => r !== at), at];
  if (!ctrl) return [at];
  return picked.includes(at) ? picked.filter((r) => r !== at) : [...picked, at];
}

// The moves that take the elements at `froms` (none inside another, in the file's order) to
// before child `index` of `to`, one after the other, each with its paths as the ones before
// leave the tree: they end up side by side there, in that order. → {steps: [{from, to, index}],
// paths: where each one is in the end}.
export function movesOf(froms, to, index) {
  const steps = [];
  let [rest, done] = [froms, []];
  while (rest.length) {
    const [from, ...later] = rest;
    const at = ((to, index) => (p) => movedPath(p, from, to, index))(to, index);
    steps.push({ from, to, index });
    const now = at(from);
    [done, rest, to, index] = [[...done.map(at), now], later.map(at), at(to), now.at(-1) + 1];
  }
  return { steps, paths: done };
}

// The rules of tokens.css that hold variables (D20, the tokens module's modes.js): `:root`, a collection's
// default `:root, [data-c="m"]`, another of its modes `[data-c="m"]`.
const NAME = "[a-z][a-z0-9]*(?:-[a-z0-9]+)*";
const ATTR = new RegExp(`^\\[data-(${NAME})=(["'])(${NAME})\\2\\]$`);
// data-name is the layer's name (D10), never a collection.
export const RESERVED = new Set(["name"]);

// What a rule of tokens.css is → {collection, mode, base} (`base`: it holds :root; "" for the
// :root alone) or null for any other selector.
export function ruleMode(selector) {
  const parts = selector.split(",").map((s) => s.trim());
  const base = parts[0] === ":root";
  const rest = parts.slice(+base);
  if (rest.length > 1 || (!base && !rest.length)) return null;
  if (!rest.length) return { collection: "", mode: "", base };
  const m = rest[0].match(ATTR);
  return m && !RESERVED.has(m[1]) ? { collection: m[1], mode: m[3], base } : null;
}
