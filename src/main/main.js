import { app, BaseWindow } from "electron";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { exists, listFiles, projectDir, resolveInside } from "../core/kit/index.js";
import { serveProject } from "./app.js";
import { startControl } from "./control.js";
import { createTabs } from "./tabs.js";
import { createUpdates } from "./updater.js";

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

// One app, one window, a tab per folder (dev runs on its own, beside the app in use). A second launch
// hands its folder to the first and quits.
const primary = dev || app.requestSingleInstanceLock({ folder: folderArg(args) && resolve(process.env.INIT_CWD ?? ".", folderArg(args)), background });
if (!primary) app.quit();

const updates = createUpdates();
const tabs = createTabs({ dev, show, updates });
const served = new Map(); // real folder → Promise of its project with no tab (`serveProject`)

// What answers an MCP call on `folder` → {project, page}. The MCP never opens a tab by itself: the
// folder's tab; else, for a `page` under a folder that has its own tab, that tab, with the page
// from its root (design/x.html → x.html of the tab of design/); else the folder with no tab (`web`
// null: renders only). `open` (the open and show tools): a tab, opened if none, after `open(root)`
// (which throws to refuse); `front` (show): brought to the front of the window, which takes no
// focus. Without a folder: the tab in front.
async function projectFor(folder, { page, open, front } = {}) {
  linger();
  const shown = (project, page) => (front && tabs.activate(project), { project, page });
  if (folder === undefined) {
    if (tabs.front()) return { project: tabs.front(), page };
    throw new Error(`pass the folder; open in the app: ${tabs.roots().join(", ") || "none"}`);
  }
  const root = projectDir(folder);
  if (tabs.find(root)) return shown(tabs.find(root), page);
  const file = typeof page === "string" && resolveInside(root, page);
  const inner = file && exists(root, page) && tabs.projects.filter((p) => p.root.startsWith(root + sep) && file.startsWith(p.root + sep))
    .sort((a, b) => b.root.length - a.root.length)[0];
  if (inner) return shown(inner, relative(inner.root, file));
  if (open) return open(root), { project: await tabs.open(root, { pages: true, focus: false, front: !!front }), page };
  if (!served.has(root)) {
    if (!listFiles(root, ".html").length) throw new Error(`"${folder}" has no .html page`);
    served.set(root, serveProject(root).catch((e) => (served.delete(root), Promise.reject(e))));
  }
  return { project: await served.get(root), page };
}

// Serving the MCP, the app lives on with no window (it may have started with none): it quits
// once none is open and no call came for 10 minutes. Never used by the MCP: it quits with its
// last window.
let idle;
function linger() {
  clearTimeout(idle);
  idle = setTimeout(() => BaseWindow.getAllWindows().length || app.quit(), 600000);
}

// A launch with no folder brings the window to the front, as it is; one by the MCP (the app was
// closed) has nothing to hand on.
app.on("second-instance", async (_event, _argv, _cwd, data) => {
  if (data?.folder) return tabs.ask(data.folder);
  if (data?.background) return;
  if (!tabs.window()) await tabs.showHome();
  if (show) tabs.raise();
});

app.whenReady().then(async () => {
  if (!primary) return;
  // npm runs scripts from the repo root; INIT_CWD is where the command was typed.
  // With no folder, Home. The MCP starts the app with no folder and no window (--background): it only serves the socket.
  // Every folder named opens (the restart after an update names all that were open).
  const folders = args.filter((a) => !a.startsWith("--"));
  for (const folder of folders) await tabs.ask(resolve(process.env.INIT_CWD ?? ".", folder), !background);
  if (!background && !tabs.window()) await tabs.showHome(); // no folder, or none that opens
  if (background) linger();
  await startControl(projectFor, tabs.roots, () => tabs.front()?.root);
  // With a window to tell it on, the AppImage looks for a newer version once a day (D8), however
  // long it stays open. TEST_UPDATE_YES=1 answers yes to all, for the test with no one to click.
  const look = async () => {
    if (!tabs.window()) return;
    await updates.check();
    if (process.env.TEST_UPDATE_YES === "1") await updates.download(), updates.restart(tabs.roots());
  };
  look();
  setInterval(look, 60 * 60 * 1000);
});

// No page of a project opens a window (window.open, target="_blank"): it would be a window of the
// app, outside the canvas.
app.on("web-contents-created", (_event, contents) => contents.setWindowOpenHandler(() => ({ action: "deny" })));
app.on("window-all-closed", () => (idle ? linger() : app.quit()));
