// The disk port (D4 of the P0): the only file of the core that names node:fs. Every function
// below the paths is bound to a root and refuses a path that leads out of it (`resolveInside`);
// the places outside a project (principle 6's exceptions) have functions of their own, named so.
import { accessSync, constants, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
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
export const isFolder = (root, rel) => exists(root, rel) && statSync(at(root, rel)).isDirectory();
// Last change of `rel`, in ms.
export const mtime = (root, rel) => statSync(at(root, rel)).mtimeMs;
// False when `rel` is there and cannot be written (a missing one can be made).
export const canWrite = (root, rel) => {
  try {
    return accessSync(at(root, rel), constants.W_OK), true;
  } catch (e) {
    return e.code === "ENOENT";
  }
};

// Convert this folder's swap (D11): every entry of `root` but .git renamed into `keep`
// ("<dot folder>/original"; the dot folder's own entries one by one, so a nested .git goes with
// its folder; same disk: nothing copied), then the files of folder `from` copied in. A failed
// rename puts back what moved ("nothing changed"); a failed copy leaves the original in `keep`.
export function swapFolder(root, from, keep) {
  const dot = keep.split("/")[0], back = at(root, keep);
  const hadDot = exists(root, dot);
  const moves = [...readdirSync(root).filter((e) => e !== ".git" && e !== dot), ...(hadDot ? readdirSync(at(root, dot)).map((e) => join(dot, e)) : [])];
  const moved = [];
  mkdirSync(hadDot ? join(back, dot) : back, { recursive: true });
  try {
    for (const e of moves) renameSync(join(root, e), join(back, e)), moved.push(e);
  } catch (e) {
    for (const m of moved.reverse()) renameSync(join(back, m), join(root, m));
    rmSync(hadDot ? back : join(root, dot), { recursive: true, force: true });
    throw new Error(`${e.message}; nothing changed`);
  }
  try {
    cpSync(from, root, { recursive: true, verbatimSymlinks: true, force: false });
  } catch (e) {
    throw new Error(`${e.message}; the original is in ${keep}`);
  }
}

// Outside the project.

// Absolute paths, outside any project: a place the user picked, a file of the system.
export const existsAt = (abs) => existsSync(abs);
// A file the user picked or copied (an image to import, a font of the computer), a config of the
// system: bytes, or text with `encoding`.
export const readAt = (abs, encoding) => readFileSync(abs, encoding);
export const makeFolder = (abs) => mkdirSync(abs, { recursive: true });

// Project `from` copied into `to`, a new folder (refused when it exists: `what` says whose),
// the files `keep(abs)` accepts. Then written into as a root.
function copyFolder(from, to, keep, what) {
  if (statSync(to, { throwIfNoEntry: false })) throw new Error(`${to} exists: ${what} goes into a new folder`);
  cpSync(from, to, { recursive: true, verbatimSymlinks: true, filter: (f) => f === from || keep(f) });
}
// The Export's copy: every file but the dot ones (`.ydem/`, `.git`).
export const copySiteTo = (from, to) => copyFolder(from, to, (f) => !basename(f).startsWith("."), "the export");
// The Convert's copy: every file but `.git` and the scripts and sheets, which the converter writes.
export const copyForConvert = (from, to) => copyFolder(from, to, (f) => basename(f) !== ".git" && !/\.(css|m?js)$/i.test(f), "the copy");

// A new folder in the system's temp folder, named `prefix`…, and its removal (only of one there).
export const tempFolder = (prefix) => mkdtempSync(join(tmpdir(), prefix));
export function dropTemp(dir) {
  if (!dir.startsWith(join(tmpdir(), "/"))) throw new Error(`${dir} is no temp folder`);
  rmSync(dir, { recursive: true, force: true });
}

// The app's own JSON `file` in its data folder `dir` (userData): undefined when missing.
export function readData(dir, file) {
  try {
    return JSON.parse(readFileSync(join(dir, file), "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return undefined;
    throw e;
  }
}
// Written through a temporary file and a rename, so a crash leaves the old one or the new one.
export function writeData(dir, file, data) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${file}.tmp`), `${JSON.stringify(data, null, 2)}\n`);
  renameSync(join(dir, `${file}.tmp`), join(dir, file));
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

// A socket file left by an app that crashed.
export const clearSocket = (path) => rmSync(path, { force: true });

// The app's own package.json.
export const appPackage = () => JSON.parse(readFileSync(new URL("../../../package.json", import.meta.url), "utf8"));
