import { app, session } from "electron";
import { basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { APP_DIR, CANVAS_DIR, COMPONENTS, loadCanvas, loadCanvases } from "../core/canvas/index.js";
import { readComponents } from "../core/components/index.js";
import { designFiles } from "../core/design/index.js";
import { createHistory, exists, listFiles, makeDir, productName, readText, remove, resolveInside, write } from "../core/kit/index.js";
import { register } from "./commands/index.js";
import { register as registerWindow } from "./commands/window.js";
import { startServer } from "./server.js";
import { projects, remember } from "./store.js";
import { structure, writeFiles } from "./structure.js";
import { watchProject } from "./watch.js";

const repo = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));

// No spellchecker: on Linux it downloads its dictionary from Google at the first window, a
// connection the app must not open (only fonts and, if on, the update check).
app.on("session-created", (session) => (session.setSpellCheckerEnabled(false), session.setSpellCheckerLanguages([])));

// Starts the Vite dev server with /project proxied to the project server.
async function startVite(port) {
  const { createServer } = await import("vite");
  const target = `http://127.0.0.1:${port}`;
  const vite = await createServer({
    configFile: repo("vite.config.js"),
    server: { host: "127.0.0.1", port: 0, proxy: { "/project": { target, changeOrigin: true } } },
  });
  await vite.listen();
  return { url: vite.resolvedUrls.local[0], close: () => vite.close() };
}

// Every page of the app (editors, frames, off-screen renders) shares the default session, which
// keeps one onBeforeSendHeaders: each project's token goes on its requests to its server and to its
// Vite editor (whose proxy passes it on), and on nothing else (a cookie would reach any port of
// 127.0.0.1 a page asks).
const tokens = new Map(); // port → token of the server behind it
const sendTokens = () => tokens.size ? session.defaultSession.webRequest.onBeforeSendHeaders(
  { urls: [...tokens.keys()].map((p) => `http://127.0.0.1:${p}/*`) }, ({ url, requestHeaders }, done) => {
    const t = tokens.get(new URL(url).port);
    done({ requestHeaders: t ? { ...requestHeaders, [t.name]: t.value } : requestHeaders });
  }) : session.defaultSession.webRequest.onBeforeSendHeaders(null);

export const preload = repo("src/main/preload.cjs");

// The server of one view: the editor (Vite in dev, dist/ otherwise) and, under /project/, the
// folder `root()` (null: Home, none); also Home's pictures (thumbs.js). → {url, port, close}.
export async function serveEditor(root, dev) {
  const server = await startServer(root, dev ? null : repo("dist"));
  const { port } = server.address();
  const vite = dev ? await startVite(port) : null;
  const own = [port, vite && new URL(vite.url).port].filter(Boolean).map(String);
  for (const p of own) tokens.set(p, server.token);
  sendTokens();
  return { url: vite?.url ?? `http://127.0.0.1:${port}/`, port, close: () => {
    for (const p of own) tokens.delete(p);
    sendTokens();
    server.close();
    vite?.close();
  } };
}

// Home in the view `web` of the window `win` (tabs.js) → its web contents.
export async function openHome({ web, win }, { dev = false } = {}) {
  const server = await serveEditor(() => null, dev);
  web.once("destroyed", server.close);
  registerWindow(web.ipc, { web, win, base: () => "" });
  await web.loadURL(`${server.url}#home`);
  return web;
}

// Opens `root` in the view `web` (web contents) of the window `win`, both of tabs.js: project
// server, editor, watcher. → {root, web, win, port, open(dir)}; `port` serves the project under
// /project/, `open` shows another folder in the same view and calls `moved`.
export async function openProject(root, { web, win, dev = false, moved }) {
  const server = await serveEditor(() => c.root, dev);
  const { port, url } = server;

  // The window's project, as the handlers of src/main/commands/ see it (their index.js says each
  // field); `reopen` and `reset` change its fields.
  const c = { root, web, win, port, s: null, history: null, shown: undefined, variation: null, made: new Set() };
  c.base = () => basename(c.root);
  // The canvas kept for this folder; a projects.json that cannot be read keeps nothing and hides no canvas.
  c.kept = () => { try { return projects()[c.root]?.canvas; } catch {} };
  c.keep = (canvas) => { try { remember(c.root, { canvas }); } catch (e) { console.warn(e.message); } };
  c.progress = (p) => web.isDestroyed() || web.send("progress", p);
  // One more folder of Home's recents.
  const opened = () => { try { remember(c.root, { opened: Date.now() }); } catch (e) { console.warn(e.message); } };
  // The edits of the structure, the buttons' and the MCP's commands (src/main/structure.js), made again by `reset`.
  // Throws for a folder locked or, with `files`, for one of them locked (D11, structure.js).
  c.writable = (files) => c.s.writable(files);
  // A change on disk that is exactly what the app wrote is the user's own: no wave. It enters
  // the undo at once, not when the watcher sees it 50 ms later (a quick Ctrl+Z would miss it).
  const written = new Map(); // relative path → text the app wrote
  // A canvas file (D6), a page of the Components canvas (D16) and a page drawn with the dock's
  // Page (D26, `made`, this run) are the only kinds the app makes and deletes, and so may its undo.
  const ownCanvas = (file) => file.startsWith(`${CANVAS_DIR}/`);
  const ownFile = (file) => file.startsWith(`${APP_DIR}/`) || c.made.has(file);
  c.wrote = (file, text) => {
    const before = known.get(file);
    if (before !== text && (before !== undefined || ownFile(file))) c.history.record(file, before, text, Date.now());
    text === undefined ? known.delete(file) : known.set(file, text);
    written.set(file, text);
  };
  // `writes` [{file, text}] written, folders made, each into the undo.
  c.put = (writes) => {
    c.writable(writes.map((w) => w.file));
    for (const w of writes) makeDir(c.root, dirname(w.file)), write(c.root, w.file, w.text), c.wrote(w.file, w.text);
  };
  // `writes` [[file, text | undefined]] in one undo step however long they take (a variation held
  // in place keeps its own).
  const writeAll = (writes) => {
    const mine = writes.length > 1 && !c.history.held;
    if (mine) c.history.hold();
    try {
      writeFiles(c.root, writes, c.wrote);
    } finally {
      if (mine) c.history.release();
    }
  };
  // Undo (Ctrl+Z) covers every change to a text file of the project, the panel's and the AI's:
  // `known` is the last text seen per file, the `before` of the next change. The undo's own
  // writes are already known, so they make no new step, and are in `written`, so no wave.
  const text = /\.(html|css|js|svg)$/;
  c.read = (path) => { try { return readText(c.root, path); } catch {} };
  let known;
  // The groups' pages; none while components.css does not parse (the folder still opens).
  const groupFiles = () => { try { return readComponents(c.root).groups.map((g) => g.file); } catch { return []; } };
  const reset = () => {
    const files = ["html", "css", "js", "svg"].flatMap((ext) => listFiles(c.root, `.${ext}`));
    // listFiles skips dot folders: the app's canvases join by hand, so their writes undo too (a
    // design canvas unknown here would be undone into nothing: deleted).
    const appFiles = [...loadCanvases(c.root).map((x) => x.file).filter((f) => f.startsWith(CANVAS_DIR)), COMPONENTS, ...groupFiles(), ...designFiles(c.root)];
    known = new Map([...files, ...appFiles].map((p) => [p, c.read(p)]).filter(([, t]) => t !== undefined));
    c.history = createHistory();
    c.made.clear();
    c.variation = null;
    // A legacy canvas moved in: the before of its step, so its undo keeps it.
    const migrated = (moved) => (known.set(moved.created, c.read(moved.created)), moved.from && known.delete(moved.from));
    c.s = structure(c.root, { read: c.read, write: writeAll, migrated, made: c.made, port, shown: () => c.shown, keep: c.keep });
  };
  reset();
  const changed = (path) => {
    const now = c.read(path);
    const own = now !== undefined && written.get(path) === now;
    written.delete(path);
    if (text.test(path)) {
      const before = known.get(path);
      if (before !== undefined && now !== undefined && before !== now) c.history.record(path, before, now, Date.now());
      now === undefined ? known.delete(path) : known.set(path, now);
    }
    web.send("file-changed", path, own);
  };
  // An undo or redo's writes → {done: [files], conflicts: [files]}, or null when there is nothing.
  c.step = (r) => {
    if (!r) return null;
    for (const { file, text } of r.writes) {
      // Only a canvas file is made or deleted (a canvas created or renamed); any other stays as is.
      if (!resolveInside(c.root, file) || ((text === undefined || !exists(c.root, file)) && !ownFile(file))) continue;
      if (text === undefined) exists(c.root, file) && remove(c.root, file);
      else makeDir(c.root, dirname(file)), write(c.root, file, text);
      text === undefined ? known.delete(file) : known.set(file, text);
      written.set(file, text);
    }
    // The canvas on screen gone and another made in the same step (a rename undone or redone):
    // that one is the canvas to show.
    const made = r.writes.find((w) => w.text !== undefined && ownCanvas(w.file));
    if (made && r.writes.some((w) => w.text === undefined && w.file === c.shown)) c.keep(made.file);
    return { done: r.writes.map((w) => w.file), conflicts: r.conflicts };
  };
  c.pause = () => watcher.close();
  c.resume = () => (reset(), (watcher = watchProject(c.root, changed)));
  c.reopen = (dir) => project.open(dir);
  register(web.ipc, c);
  let watcher = watchProject(c.root, changed);
  web.once("destroyed", () => (watcher.close(), server.close()));

  await web.loadURL(url);
  opened();
  let commands = Promise.resolve();
  const project = {
    root, web, win, port,
    canvas: () => c.shown, // the file of the canvas the window shows
    // An MCP command (breakpoint, component, page), one undo step however long it takes; one at a time.
    edit: (name, input) => (commands = commands.catch(() => {}).then(async () => {
      if (c.history.held) throw new Error("a variation is open in place in the window: Done or Cancel it first");
      c.history.hold();
      try {
        return await c.s.command(name, input);
      } finally {
        c.history.release();
      }
    })),
    open: async (dir) => {
      watcher.close();
      project.root = c.root = dir;
      moved?.();
      c.resume();
      await web.loadURL(url);
      opened();
    },
  };
  return project;
}

// A folder no window shows, for the MCP (it never opens a window by itself, 0.84.0): only its
// project server, for the off-screen renders, and the commands, written straight to disk with no
// undo (D6), as the AI writing a file.
// Returns {root, port, web: null, edit}; it lives as long as the app.
export async function serveProject(root) {
  const server = await startServer(() => root, null);
  const { port } = server.address();
  tokens.set(String(port), server.token);
  sendTokens();
  const read = (path) => { try { return readText(root, path); } catch {} };
  // The canvas a window would open on, for what goes "on the canvas on screen".
  const s = structure(root, { read, write: (writes) => writeFiles(root, writes), port, shown: () => loadCanvas(root).file });
  return { root, port, web: null, edit: async (name, input) => s.command(name, input) };
}
