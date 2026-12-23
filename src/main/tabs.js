// The app's window (D15): one, with a view per tab over its whole content (Home and each open
// project, on the origin of its own server), only the one in front visible. Every view draws the
// title bar with the tabs, its own lit, so nothing blinks on a switch. The window is made with its
// first tab and may come back after it closes (the app lives on serving the MCP).
import { app, BaseWindow, WebContentsView, dialog, shell } from "electron";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { existsAt, isFolder, listDir, listFiles, makeDir, makeFolder, productName, projectDir, write } from "../core/kit/index.js";
import { newProject } from "../core/sheets/index.js";
import { openHome, openProject, preload } from "./app.js";
import { dropThumb, forget, projects as kept, readThumb, remember } from "./store.js";
import { takeThumb } from "./thumbs.js";
import { createUpdates } from "./updater.js";

// PNGs rendered from packaging/icon.svg; the AppImage carries every size.
const icon = fileURLToPath(new URL("../../packaging/icons/256x256.png", import.meta.url));

// The folder in the title tells what is in front (Alt+Tab, the dock).
const title = (root) => `${process.env.TEST_WINDOW ? "[teste] " : ""}${productName}${root ? ` · ${basename(root)}` : ""}`;

// `show` false: off-screen views, for the tests. `dev`: the editor from Vite. `updates`: updater.js's.
export function createTabs({ dev = false, show = true, updates = createUpdates() } = {}) {
  let win = null, front = null, home = null; // front: the web contents in front; home: Promise of Home's
  const projects = []; // the open ones, in the order of the tabs
  const opening = new Map(); // real folder → Promise of its project, while its view loads
  const views = new Map(); // web contents → its view
  const fit = (view) => view.setBounds({ x: 0, y: 0, ...(({ width, height }) => ({ width, height }))(win.getContentBounds()) });

  function makeWindow(focus) {
    win = new BaseWindow({ width: 1440, height: 900, show: show && focus, titleBarStyle: "hidden", title: title(), icon }); // frameless look; the editor draws the bar and its buttons
    if (show && !focus) win.showInactive(); // the MCP's: it appears without taking the keyboard
    win.contentView.on("bounds-changed", () => views.forEach(fit));
    win.on("focus", () => front?.focus());
    win.on("closed", () => {
      const all = [...views.keys()];
      win = front = home = null;
      projects.length = 0;
      views.clear();
      for (const web of all) web.close(); // a view outlives its window
    });
  }

  const list = (web) => projects.map((p) => ({ id: p.web.id, name: basename(p.root), path: p.root, here: p.web === web })); // as the bar of `web` shows them
  const tell = () => {
    if (!win) return;
    win.setTitle(title(projects.find((p) => p.web === front)?.root));
    for (const web of views.keys()) web.send("tabs", list(web));
  };

  updates.onchange = () => { for (const web of views.keys()) web.send("updates", updates.state()); };

  // A new view, under the others until `activate`: the tab in front stays on screen while it loads.
  function addView() {
    const view = new WebContentsView({ webPreferences: {
      preload, contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false,
      // Hidden windows stop painting after the first capture; offscreen ones keep painting.
      offscreen: !show,
    } });
    const web = view.webContents;
    views.set(web, view);
    win.contentView.addChildView(view, 0);
    fit(view);
    web.ipc.handle("get-tabs", () => list(web));
    web.ipc.handle("get-recents", recents);
    web.ipc.handle("open-folder", (_event, path) => ask(path));
    web.ipc.handle("new-project", create);
    web.ipc.handle("get-thumb", (_event, path) => { const b = readThumb(path); return b ? `data:image/webp;base64,${b.toString("base64")}` : null; });
    web.ipc.handle("recent", (_event, action, path) => {
      if (!recents().some((r) => r.path === path)) return;
      if (action === "show") return void shell.openPath(path);
      forget(path), dropThumb(path), tell();
    });
    web.ipc.on("tab", (_event, action, id) => {
      const p = projects.find((p) => p.web.id === id);
      if (action === "home") showHome();
      else if (p) action === "close" ? close(p) : activate(p.web);
    });
    web.ipc.handle("get-updates", updates.state);
    web.ipc.on("update", (_event, action, on) => {
      if (action === "restart") updates.restart(projects.map((p) => p.root));
      else if (["daily", "download", "later"].includes(action)) updates[action](on);
    });
    web.on("before-input-event", (e, key) => shortcut(key) && e.preventDefault());
    if (!front) activate(web);
    return { web, win };
  }

  function activate(web) {
    if (!views.has(web)) return;
    front = web;
    for (const [w, view] of views) view.setVisible(w === web);
    if (win.isFocused()) web.focus();
    tell();
  }

  function drop(web) {
    const view = views.get(web);
    if (!view) return;
    views.delete(web);
    win.contentView.removeChildView(view);
    web.close();
  }

  // The tab's neighbour comes to the front, else Home: closing the last project keeps the window.
  async function close(p) {
    const i = projects.indexOf(p);
    if (i < 0) return;
    projects.splice(i, 1);
    const next = projects[i] ?? projects[i - 1];
    if (front === p.web) next ? activate(next.web) : await showHome();
    drop(p.web);
    tell();
  }

  // Ctrl+W closes the tab, Ctrl+Tab and Ctrl+Shift+Tab go around them, Home first.
  function shortcut({ type, control, shift, alt, meta, key }) {
    if (type !== "keyDown" || !control || alt || meta) return false;
    const at = projects.findIndex((p) => p.web === front);
    if (key.toLowerCase() === "w" && !shift) return at >= 0 && close(projects[at]), true;
    if (key !== "Tab") return false;
    const to = (at + 1 + (shift ? -1 : 1) + projects.length + 1) % (projects.length + 1); // 0 is Home
    to ? activate(projects[to - 1].web) : showHome();
    return true;
  }

  async function showHome({ focus = true } = {}) {
    if (!win) makeWindow(focus);
    const [own, from] = [win, front];
    home ??= openHome(addView(), { dev });
    const web = await home;
    if (win === own && (!from || front === from)) activate(web), picture(web); // another tab picked while it loaded stays
  }

  // Home in front: the pictures older than their folder taken again, one at a time, while it stays there.
  let taking = Promise.resolve();
  const picture = (web) => (taking = taking.then(async () => {
    for (const { path } of recents()) {
      if (front !== web) return;
      const taken = await takeThumb(path).catch((e) => console.warn(`picture of ${path}: ${e.message}`));
      if (taken && !web.isDestroyed()) web.send("thumb", path);
    }
  }));

  // The folders opened before, the last one first; one that is gone waits off the list.
  function recents() {
    let all = {};
    try { all = kept(); } catch (e) { console.warn(`projects.json: ${e.message}`); }
    return Object.entries(all).filter(([path, e]) => e.opened && existsAt(path)).sort(([, a], [, b]) => b.opened - a.opened)
      .map(([path, { opened }]) => ({ name: basename(path), path, opened }));
  }

  const find = (root) => projects.find((p) => p.root === root); // a tab may have moved (Convert to a copy)

  // The tab of `folder`, made if none shows it → its project. `pages`: a folder with no page is
  // refused (the socket's; one the user opens may still be empty). `focus` false: no keyboard to a
  // new window. `front` false: it stays behind the project the user is in, never behind Home.
  async function open(folder, { pages = false, focus = true, front: over = true } = {}) {
    const root = projectDir(folder);
    if (!find(root) && !opening.has(root)) {
      if (pages && !listFiles(root, ".html").length) throw new Error(`"${folder}" has no .html page`);
      if (!win) makeWindow(focus);
      const own = win, host = addView();
      opening.set(root, openProject(root, { ...host, dev, moved: tell }).then((p) => {
        if (win !== own) throw new Error(`the window closed while "${folder}" opened`);
        return projects.push(p), tell(), p;
      }).catch((e) => { if (win === own) drop(host.web), (front === host.web && (front = null)); throw e; }).finally(() => opening.delete(root)));
    }
    const from = front;
    const p = find(root) ?? (await opening.get(root));
    if (from && front !== from) return p; // another tab picked while it loaded stays
    if (over || !projects.some((x) => x.web === front)) activate(p.web);
    return p;
  }

  // A folder the user opens (argument, second launch, Home, the dialog when none is named): its tab
  // in front and the window with the keyboard (`focus` false, a launch by the MCP: it only appears).
  async function ask(folder, focus = true) {
    if (!folder) {
      const pick = await dialog.showOpenDialog(...[win, { properties: ["openDirectory", "createDirectory"] }].filter(Boolean));
      if (pick.canceled) return;
      folder = pick.filePaths[0];
    }
    try {
      await open(folder, { focus });
      if (show && focus) raise();
    } catch (e) {
      refuse("cannot open this folder", e);
      if (win && !front) await showHome({ focus });
    }
  }
  const refuse = (what, e) => (console.error(e.message), show && dialog.showErrorBox(`${app.getName()} ${what}`, e.message));

  // New project: a name and a place in one dialog (TEST_NEW_PROJECT answers for the smoke), beside
  // the last folder opened; the folder made with `newProject`'s files, its tab on the design canvas.
  async function create() {
    const last = recents()[0]?.path;
    const to = process.env.TEST_NEW_PROJECT ?? (await dialog.showSaveDialog(win, { title: "New project", buttonLabel: "Create",
      defaultPath: join(last ? dirname(last) : app.getPath("documents"), "Untitled"), properties: ["createDirectory"] })).filePath;
    if (!to) return;
    try {
      if (existsAt(to) && !(isFolder(to, "") && !listDir(to, "").length)) throw new Error(`"${to}" exists already; pick another name`);
      makeFolder(to);
      const root = projectDir(to), { writes, canvas } = newProject(basename(root));
      for (const w of writes) makeDir(root, dirname(w.file)), write(root, w.file, w.text, "wx");
      remember(root, { canvas });
      await ask(root);
    } catch (e) {
      refuse("cannot make this project", e);
    }
  }
  const raise = () => (win?.isMinimized() && win.restore(), win?.show(), win?.focus());

  return { ask, open, showHome, raise, find, projects, front: () => projects.find((p) => p.web === front), activate: (p) => activate(p.web), close, roots: () => projects.map((p) => p.root), window: () => win };
}
