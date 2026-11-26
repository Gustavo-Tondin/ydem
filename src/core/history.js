// Undo history of whole-file changes on disk, in memory only. A step is every file changed
// with at most `gap` ms between one change and the next (the batch an AI writes in one answer):
// a list of {file, before, after}. `undo(read)` / `redo(read)` return what to write, or the
// files that changed since (`read(file)` is the text on disk, undefined if missing), and then
// write nothing. A new change clears the redo stack. `hold()`: every change from then on, however
// far apart, is one step until `release()` (a variation made in place, D13); undo and redo release.
export function createHistory(gap = 1000) {
  const done = [];
  const undone = [];
  let last = -Infinity;
  let held = false; // "new": the next change starts the held step; true: it is the top one

  // Moves the top step of `from` to `to` if the disk still has its `have` text in every file.
  const move = (from, to, have, want, read) => {
    const step = from.at(-1);
    if (!step) return null;
    const conflicts = step.filter((c) => read(c.file) !== c[have]).map((c) => c.file);
    if (conflicts.length) return { conflicts, writes: [] };
    to.push(from.pop());
    last = -Infinity; // the next change starts its own step
    const writes = step.map((c) => ({ file: c.file, text: c[want] }));
    return { conflicts, writes: want === "before" ? writes.reverse() : writes };
  };

  return {
    record(file, before, after, at) {
      undone.length = 0;
      const step = held === true ? done.at(-1) : held ? null : at - last <= gap ? done.at(-1) : null;
      if (held) held = true;
      last = at;
      const same = step?.find((c) => c.file === file);
      if (same) same.after = after;
      else if (step) step.push({ file, before, after });
      else done.push([{ file, before, after }]);
    },
    hold: () => void (held = "new"),
    release: () => void ((held = false), (last = -Infinity)),
    // false, "new" (held, nothing in it yet) or true.
    get held() {
      return held;
    },
    undo: (read) => ((held = false), move(done, undone, "after", "before", read)),
    redo: (read) => ((held = false), move(undone, done, "before", "after", read)),
  };
}
