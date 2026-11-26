import { watch } from "node:fs";
import { sep } from "node:path";

const ignored = /(^|[\\/])(\.git|node_modules)([\\/]|$)/;

// Calls `onChange(relPath)` once per changed file, after 50 ms of quiet for that file.
// Paths use "/" so they map straight onto /project/ URLs.
export function watchProject(root, onChange) {
  const timers = new Map();
  return watch(root, { recursive: true }, (_event, name) => {
    if (!name || ignored.test(name)) return;
    const rel = name.split(sep).join("/");
    clearTimeout(timers.get(rel));
    timers.set(rel, setTimeout(() => (timers.delete(rel), onChange(rel)), 50));
  });
}
