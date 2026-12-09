// The disk port (D4 of the P0): the only file of the core that names node:fs. Every function
// below the paths is bound to a root and refuses a path that leads out of it (`resolveInside`);
// the places outside a project (principle 6's exceptions) have functions of their own, named so.
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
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

// `rel` inside `root` as an absolute path, or an error when it leads out.
function at(root, rel) {
  const abs = resolveInside(root, rel);
  if (!abs) throw new Error(`"${rel}" leads outside the project`);
  return abs;
}

export const readText = (root, rel) => readFileSync(at(root, rel), "utf8");
export const readBytes = (root, rel) => readFileSync(at(root, rel));
// `flag` "wx" never writes over a file that exists.
export const write = (root, rel, data, flag = "w") => writeFileSync(at(root, rel), data, { flag });
// False also when `rel` leads out.
export const exists = (root, rel) => { const abs = resolveInside(root, rel); return !!abs && existsSync(abs); };
// The entries (Dirent) of folder `rel`; none when it is missing or leads out.
export const listDir = (root, rel) => (exists(root, rel) ? readdirSync(at(root, rel), { withFileTypes: true }) : []);
export const makeDir = (root, rel) => mkdirSync(at(root, rel), { recursive: true });
export const remove = (root, rel) => rmSync(at(root, rel));

// Outside the project.

// The Export's copy of project `from` into `to`, a new folder (refused when it exists): every
// file but the dot ones (`.ydem/`, `.git`). The pages are then written into `to` as into a root.
export function copySiteTo(from, to) {
  if (statSync(to, { throwIfNoEntry: false })) throw new Error(`${to} exists: the export goes into a new folder`);
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true, verbatimSymlinks: true, filter: (f) => f === from || !basename(f).startsWith(".") });
}

// The control socket's folder `dir`, created and refused unless it is a real folder of this user
// that only this user can open: a symlink or a folder planted by someone else would hand them the
// socket and app.log.
export function controlFolder(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const st = lstatSync(dir);
  if (!st.isDirectory() || st.uid !== process.getuid() || st.mode & 0o077)
    throw new Error(`unsafe control folder ${dir}: must be a directory owned by you with mode 700`);
  return dir;
}

// The app's own package.json.
export const appPackage = () => JSON.parse(readFileSync(new URL("../../../package.json", import.meta.url), "utf8"));
