import { lstatSync, readdirSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

// Resolves `rel` inside `root`, or returns null when it escapes: `..`, absolute paths
// and symlinks pointing outside. A missing file still resolves (the caller gets ENOENT) when
// its nearest existing folder is inside: a link to a folder outside, or a dangling one, is never
// written through.
export function resolveInside(root, rel) {
  if (isAbsolute(rel)) return null;
  const base = realpathSync(root);
  const inside = (p) => p === base || p.startsWith(base + sep);
  const abs = resolve(base, rel);
  if (!inside(abs)) return null;
  for (let p = abs, rest = ""; ; rest = join(basename(p), rest), p = dirname(p)) {
    try {
      const real = join(realpathSync(p), rest);
      return inside(real) ? real : null;
    } catch (e) {
      if (e.code !== "ENOENT" || lstatSync(p, { throwIfNoEntry: false })) return null; // a dangling link
    }
  }
}

// The real path of `folder` (absolute) as a project the app may open, or throws: it must be a
// folder, and not home or above it: the project server exposes it on 127.0.0.1, and the watcher
// would walk the whole home (EACCES in ~/.config and a hang).
export function projectDir(folder) {
  if (typeof folder !== "string" || !isAbsolute(folder) || !statSync(folder, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`no folder "${folder}"`);
  const real = realpathSync(folder); // a symlink to home is home
  if (!relative(real, realpathSync(homedir())).startsWith("..")) throw new Error(`"${folder}" is home or above it; open a project folder`);
  return real;
}

// Files ending in `ext` (or matching a RegExp) under `root`, relative with "/", sorted; skips dot folders and node_modules.
export function listFiles(root, ext) {
  const out = [];
  const walk = (dir) => {
    for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
      const rel = dir ? `${dir}/${e.name}` : e.name;
      if (e.isDirectory() && !e.name.startsWith(".") && e.name !== "node_modules") walk(rel);
      else if (e.isFile() && (ext instanceof RegExp ? ext.test(e.name) : e.name.endsWith(ext))) out.push(rel);
    }
  };
  walk("");
  return out.sort();
}
