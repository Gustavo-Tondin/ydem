import { app, BrowserWindow, dialog } from "electron";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { exists, listFiles, projectDir, resolveInside } from "../core/kit/index.js";
import { openProject, serveProject } from "./app.js";
import { startControl } from "./control.js";
import { readSettings } from "./store.js";

// `--mcp [folder] [--hidden]`: this executable becomes the MCP server, plain Node on stdio, in
// the same process (how the packaged app serves it: the server's file is inside the app).
const mcp = process.argv.indexOf("--mcp");
if (mcp > 0) process.execve(process.execPath, [process.execPath, fileURLToPath(new URL("../mcp/server.js", import.meta.url)), ...process.argv.slice(mcp + 1)],
  { ...process.env, ELECTRON_RUN_AS_NODE: "1" });

const args = process.argv.slice(app.isPackaged ? 1 : 2);
const dev = args.includes("--dev");
const show = !args.includes("--hidden"); // off-screen window, for tests driven over MCP
const background = args.includes("--background"); // started by the MCP: no window (or one that takes no focus)
const folderArg = (argv) => argv.find((a) => !a.startsWith("--"));

// A private socket (tests) gets a private app: its own projects.json and its own single instance.
if (process.env.CONTROL_SOCKET) app.setPath("userData", join(dirname(process.env.CONTROL_SOCKET), ".user-data"));

// One app, one window per folder (dev runs on its own, beside the app in use). A second launch
// hands its folder to the first and quits.
const primary = dev || app.requestSingleInstanceLock({ folder: folderArg(args) && resolve(process.env.INIT_CWD ?? ".", folderArg(args)), background });
if (!primary) app.quit();

const projects = new Set(); // one per window
const opening = new Map(); // real folder → Promise of its project, while its window loads
const served = new Map(); // real folder → Promise of its project with no window (`serveProject`)

// The window of `folder` (opened if none shows it; one asked over the socket needs a page and
// takes no focus, one the user opens may still be empty).
async function windowFor(folder, pages = true, focus = false) {
  const root = projectDir(folder);
  const p = [...projects].find((p) => p.root === root); // a window may have moved (Convert to a copy)
  if (p) return p;
  if (opening.has(root)) return opening.get(root);
  if (pages && !listFiles(root, ".html").length) throw new Error(`"${folder}" has no .html page`);
  const next = openProject(root, { dev, show, focus }).then((p) => {
    projects.add(p);
    p.win.on("closed", () => projects.delete(p));
    return p;
  }).finally(() => opening.delete(root));
  opening.set(root, next);
  return next;
}

// What answers an MCP call on `folder` → {project, page}. The MCP never opens a window by itself:
// the folder's window; else, for a `page` under a folder that has its own window, that window,
// with the page from its root (design/x.html → x.html of the window of design/); else the folder
// with no window (`win` null: renders only). `open` (the open and show tools): a window, opened
// if none, after `open(root)` (which throws to refuse). Without a folder: the only window.
async function projectFor(folder, { page, open } = {}) {
  linger();
  if (folder === undefined) {
    if (projects.size === 1) return { project: [...projects][0], page };
    throw new Error(`pass the folder; open in the app: ${[...projects].map((p) => p.root).join(", ") || "none"}`);
  }
  const root = projectDir(folder);
  const own = [...projects].find((p) => p.root === root);
  if (own) return { project: own, page };
  const file = typeof page === "string" && resolveInside(root, page);
  const inner = file && exists(root, page) && [...projects].filter((p) => p.root.startsWith(root + sep) && file.startsWith(p.root + sep))
    .sort((a, b) => b.root.length - a.root.length)[0];
  if (inner) return { project: inner, page: relative(inner.root, file) };
  if (open) return open(root), { project: await windowFor(root), page };
  if (!served.has(root)) {
    if (!listFiles(root, ".html").length) throw new Error(`"${folder}" has no .html page`);
    served.set(root, serveProject(root).catch((e) => (served.delete(root), Promise.reject(e))));
  }
  return { project: await served.get(root), page };
}
const windows = () => [...projects].map((p) => p.root);

// Serving the MCP, the app lives on with no window (it may have started with none): it quits
// once none is open and no call came for 10 minutes. Never used by the MCP: it quits with its
// last window.
let idle;
function linger() {
  clearTimeout(idle);
  idle = setTimeout(() => BrowserWindow.getAllWindows().length || app.quit(), 600000);
}

// A folder the user opens (argument, second launch, dialog): its window comes to the front
// (`focus` false, the launch by the MCP: it only appears).
async function ask(folder, focus = true) {
  if (!folder) {
    const pick = await dialog.showOpenDialog({ properties: ["openDirectory"] });
    if (pick.canceled) return;
    folder = pick.filePaths[0];
  }
  try {
    const { win } = await windowFor(folder, false, focus);
    if (show && focus) win.show(), win.focus();
  } catch (e) {
    console.error(e.message);
    if (show) dialog.showErrorBox(`${app.getName()} cannot open this folder`, e.message);
  }
}

// A launch with no folder by the MCP (the app was closed) has nothing to hand on.
app.on("second-instance", (_event, _argv, _cwd, data) => (data?.folder || !data?.background) && ask(data?.folder));

app.whenReady().then(async () => {
  if (!primary) return;
  // npm runs scripts from the repo root; INIT_CWD is where the command was typed.
  // The MCP starts the app with no folder and no window (--background): it only serves the socket.
  // Every folder named opens (the restart after an update names all that were open).
  const folders = args.filter((a) => !a.startsWith("--"));
  if (folders.length || !background) {
    for (const folder of folders.length ? folders : [undefined]) await ask(folder && resolve(process.env.INIT_CWD ?? ".", folder), !background);
    if (!projects.size) return app.exit(1);
  } else linger();
  await startControl(projectFor, windows);
  // The AppImage looks for a newer version once per launch, unless the user turned it off (D8).
  if (app.isPackaged && process.env.APPIMAGE && !background && readSettings().updates !== false)
    import("./updater.js").then((u) => u.checkForUpdate(windows)).catch((e) => console.warn(`update: ${e.message}`));
});

// No page of a project opens a window (window.open, target="_blank"): it would be a window of the
// app, outside the canvas.
app.on("web-contents-created", (_event, contents) => contents.setWindowOpenHandler(() => ({ action: "deny" })));
// No spellchecker: on Linux it downloads its dictionary from Google at the first window, a
// connection the app must not open (only fonts and, if on, the update check).
app.on("session-created", (session) => (session.setSpellCheckerEnabled(false), session.setSpellCheckerLanguages([])));
app.on("window-all-closed", () => (idle ? linger() : app.quit()));
