import { app, BrowserWindow, clipboard, dialog, nativeImage, session, shell } from "electron";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { APP_DIR, CANVAS_DIR, COMPONENTS, canvasList, hasCanvases, loadCanvas, loadCanvases, migrate, pagesOf, parseCanvas, specsFrom } from "../core/canvas.js";
import { blocksOf, componentOwn, mainBlocks, componentStyle, createComponent, instanceEdit, isGroup, partify, readComponents, syncPages, variantEdit } from "../core/library.js";
import { locked } from "../core/instances.js";
import { addPage, addWidth, canvasName, moveTo, newCanvas, removePage, removeWidth, setHeld, setRange, setSource } from "../core/canvas-edit.js";
import { createPage, pageFile } from "../core/page.js";
import { IMAGE, images, putImage } from "../core/images.js";
import { addFonts, editStylesheet } from "../core/css-edit.js";
import { rebreak } from "../core/width-value.js";
import { fontFamilies } from "../core/fonts.js";
import { SHEETS, lint } from "../core/format.js";
import { exportFolder, exportSelection } from "../core/export.js";
import { createHistory } from "../core/history.js";
import { insert, locate, move, ownStyle, rebreakPage, remove, setOwnStyle, setTag, slot } from "../core/html-edit.js";
import { listFiles, resolveInside } from "../core/paths.js";
import { movedPath, shiftPath } from "../core/selectors.js";
import { productName } from "../core/socket.js";
import { readStyles, styleEdit } from "../core/styles.js";
import { organizeEdit, proposals } from "../core/organize.js";
import { modeEdit, readModes } from "../core/modes.js";
import { readTokens } from "../core/tokens.js";
import { convert, same } from "./convert.js";
import { exportShots } from "./shots.js";
import { fetchFaces, googleFonts, localFonts } from "./fonts.js";
import { render } from "./render.js";
import { matchedRules } from "./rules.js";
import { startServer } from "./server.js";
import { watchProject } from "./watch.js";
import { windowRadius } from "../core/window-radius.js";

const repo = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
// What the app keeps of each folder, by its absolute path, in its own projects.json (D7), never
// in the project: {canvas: the file of the canvas on screen}. A missing file is no folder yet; a
// broken one throws. Written through a temporary file and a rename, so a crash leaves the old one
// or the new one.
const projectsFile = () => join(app.getPath("userData"), "projects.json");
function projects() {
  try {
    return JSON.parse(readFileSync(projectsFile(), "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return {};
    throw e;
  }
}
function writeJson(file, data) {
  mkdirSync(app.getPath("userData"), { recursive: true });
  writeFileSync(`${file}.tmp`, `${JSON.stringify(data, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
}
function remember(dir, entry) {
  const all = projects();
  all[dir] = { ...all[dir], ...entry };
  writeJson(projectsFile(), all);
}
// The window's own layout, the same in every folder, in ui.json beside it (D5): {left, right} in
// rem and `split`, the % of the left panel above the Layers (null: its content). A missing or
// broken file is the default ({}): the editor fits each value into its limits.
const uiFile = () => join(app.getPath("userData"), "ui.json");
function readUi() {
  try {
    return JSON.parse(readFileSync(uiFile(), "utf8")) ?? {};
  } catch (e) {
    if (e.code !== "ENOENT") console.warn(`ui.json: ${e.message}`);
    return {};
  }
}
// A free name for a copy of `dir` in `place`: its own name, else -copy, -copy-2…
function copyName(place, dir) {
  const name = basename(dir);
  let to = join(place, name);
  for (let i = 1; existsSync(to); i++) to = join(place, `${name}-copy${i > 1 ? `-${i}` : ""}`);
  return to;
}
// `p` after child `from` of `parent` and the ones after it moved by `by` (an element taken out, -1,
// or put in, +1, there): only a path strictly below `parent` at that index or later changes.
const slide = (p, parent, from, by) => (p.length > parent.length && parent.every((v, i) => p[i] === v) && p[parent.length] >= from ? p.with(parent.length, p[parent.length] + by) : p);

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

// The folder in the title tells the windows apart (Alt+Tab, the dock).
const title = (root) => `${process.env.TEST_WINDOW ? "[teste] " : ""}${productName} · ${basename(root)}`;

// Every window of the app (editors, frames, off-screen renders) shares the default session, which
// keeps one onBeforeSendHeaders: each project's token goes on its requests to its server and to its
// Vite editor (whose proxy passes it on), and on nothing else (a cookie would reach any port of
// 127.0.0.1 a page asks).
const tokens = new Map(); // port → token of the server behind it
const sendTokens = () => tokens.size ? session.defaultSession.webRequest.onBeforeSendHeaders(
  { urls: [...tokens.keys()].map((p) => `http://127.0.0.1:${p}/*`) }, ({ url, requestHeaders }, done) => {
    const t = tokens.get(new URL(url).port);
    done({ requestHeaders: t ? { ...requestHeaders, [t.name]: t.value } : requestHeaders });
  }) : session.defaultSession.webRequest.onBeforeSendHeaders(null);

// Opens `root` in a window: project server, editor (Vite in dev, dist/ otherwise), watcher.
// Returns {root, win, port, open(dir)}; `port` serves the project under /project/, and
// `open` shows another folder in the same window. `focus` false (a window the MCP asks for):
// it appears without taking the keyboard from whoever has it.
export async function openProject(root, { dev = false, show = true, focus = true } = {}) {
  const server = await startServer(() => root, dev ? null : repo("dist"));
  const { port } = server.address();
  const vite = dev ? await startVite(port) : null;
  const own = [port, vite && new URL(vite.url).port].filter(Boolean).map(String);
  for (const p of own) tokens.set(p, server.token);
  sendTokens();

  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    show: show && focus,
    titleBarStyle: "hidden", // frameless look; the editor draws the bar and its buttons
    title: title(root),
    webPreferences: {
      preload: repo("src/main/preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      // Hidden windows stop painting after the first capture; offscreen ones keep painting.
      offscreen: !show,
    },
  });
  if (show && !focus) win.showInactive();
  win.on("page-title-updated", (e) => e.preventDefault());

  // The canvas on screen (D13): `file` when the editor names it (a switch is kept per folder, D7,
  // in view only too: it writes nothing in the project), else the one kept, else the default (D6).
  // The list: every canvas by name with its pages, and the pages on none (`canvasList`).
  let shown;
  // A projects.json that cannot be read keeps nothing and hides no canvas.
  const keep = (canvas) => { try { remember(root, { canvas }); } catch (e) { console.warn(e.message); } };
  // A file gone (renamed, undone) falls back the same way.
  win.webContents.ipc.handle("get-canvas", (_event, file) => {
    const tried = (f) => { try { return f && loadCanvas(root, f); } catch {} };
    let kept;
    try { kept = projects()[root]?.canvas; } catch {}
    const c = tried(file) || tried(kept) || loadCanvas(root);
    if (c.file === file && file !== kept) keep(file);
    shown = c.file;
    // Each page's breakpoints {widths, source, sense}: its frames on every canvas (D4).
    return { ...c, specs: Object.fromEntries(specsFrom(canvasTexts()).specs) };
  });
  // The Components canvas first (D16), `reserved`: not renamed, no page of the site goes on it.
  win.webContents.ipc.handle("get-canvases", () => {
    const l = canvasList(root);
    const c = loadCanvas(root, COMPONENTS);
    return { ...l, canvases: [{ name: c.name, file: c.file, pages: [...new Set(c.frames.map((f) => f.src))], reserved: true }, ...l.canvases] };
  });
  // Decision 5: a folder in the format (`lint` empty) is edited, any other only viewed:
  // {access: "edit" | "read", count: the lint's problems}. Asked again at every call (the AI may
  // fix or break it meanwhile), and by every IPC that writes into the project before it does.
  win.webContents.ipc.handle("get-access", () => {
    const count = lint(root).length;
    return { access: count ? "read" : "edit", count };
  });
  const writable = () => {
    if (lint(root).length) throw new Error("view only: the folder is not in the format");
  };
  // Every canvas file of the project, the Components one included, as pageSpecs reads them: [{file, html}].
  const canvasTexts = () => [...new Set([...loadCanvases(root).map((c) => c.file), COMPONENTS])]
    .flatMap((file) => { const html = resolveInside(root, file) && read(file); return typeof html === "string" ? [{ file, html }] : []; });
  // The page's breakpoints (pageSpecs); one on no canvas has its source alone.
  const specOf = (page, source) => specsFrom(canvasTexts()).specs.get(page) ?? (source == null ? {} : { widths: [source], source, sense: null });
  // Convert to a copy: the folder, as it is, converted into the format in a new folder where the
  // user picks (TEST_COPY_TO picks for the smoke), named by `copyName`; a copy with no canvas in
  // CANVAS_DIR gets one (`migrate`: the legacy .canvas.html moved in, else one 1440 frame per page
  // at the root); every page × width of the original's canvases compared in pixels with the copy's
  // (`same`; a page its scripts change, as they left it). → {copy, name, frames: pairs
  // compared, same: how many without a pixel of difference, worst: {page, width, share} | null,
  // lint: the copy's problems, losses: [{kind, what, why}]} | {canceled} | {error}. `open-copy`
  // then opens that copy in this window.
  let copied = null;
  win.webContents.ipc.handle("convert", async () => {
    try {
      const place = process.env.TEST_COPY_TO ?? (await dialog.showOpenDialog(win, { title: "Where the copy goes", properties: ["openDirectory", "createDirectory"] })).filePaths[0];
      if (!place) return { canceled: true };
      const to = copyName(place, root);
      const r = await convert(root, to);
      if (!hasCanvases(to)) migrate(to);
      const rows = await same(root, to, { dom: r.dom });
      const off = rows.filter((x) => x.exact || x.heights[0] !== x.heights[1]);
      const worst = off.toSorted((x, y) => y.exact / y.area - x.exact / x.area)[0];
      copied = to;
      return { copy: to, name: basename(to), frames: rows.length, same: rows.length - off.length, lint: r.lint.length,
        worst: worst ? { page: worst.page, width: worst.width, share: +((100 * worst.exact) / worst.area).toFixed(2) } : null,
        losses: r.losses.map(({ kind, what, why }) => ({ kind, what, why })) };
    } catch (e) {
      return { error: e.message };
    }
  });
  win.webContents.ipc.handle("open-copy", () => void (copied && setImmediate(() => project.open(copied))));
  // Export (design/ydem-ui/formato-exportar.html): the folder as a plain site in a new folder,
  // `<folder>-site` beside it, or in the place Change… picks (`export-target` true; TEST_EXPORT_TO
  // picks for the smoke) → {path, shown: with ~} | null; `export` writes it (`exportFolder`) and
  // compares every page × width of the canvases with it in pixels (`same`) → {site, name, frames,
  // same, worst} | {error}. `show-folder` "project" | "site" opens one in the file manager.
  let target = null, site = null;
  const siteIn = (place) => {
    let to = join(place, `${basename(root)}-site`);
    for (let i = 2; existsSync(to); i++) to = join(place, `${basename(root)}-site-${i}`);
    return (target = to);
  };
  const tilde = (p) => ({ path: p, shown: p.startsWith(`${homedir()}/`) ? `~${p.slice(homedir().length)}` : p });
  win.webContents.ipc.handle("export-target", async (_event, change) => {
    if (!change) return tilde(siteIn(dirname(root)));
    const place = process.env.TEST_EXPORT_TO ?? (await dialog.showOpenDialog(win, { title: "Where the site goes", properties: ["openDirectory", "createDirectory"] })).filePaths[0];
    return place ? tilde(siteIn(place)) : null;
  });
  win.webContents.ipc.handle("export", async () => {
    try {
      writable();
      if (!target) throw new Error("no place for the site");
      exportFolder(root, target);
      [site, target] = [target, null];
      const rows = await same(root, site);
      const off = rows.filter((x) => x.exact || x.heights[0] !== x.heights[1]);
      const worst = off.toSorted((x, y) => y.exact / y.area - x.exact / x.area)[0];
      return { site, name: basename(site), frames: rows.length, same: rows.length - off.length,
        worst: worst ? { page: worst.page, width: worst.width, share: +((100 * worst.exact) / worst.area).toFixed(2) } : null };
    } catch (e) {
      return { error: e.message };
    }
  });
  // Export of the selection (Design's last section): its rows {format, scale} as files in a
  // folder the user picks (TEST_EXPORT_TO picks for the smoke), `exportShots` → {files, dir} |
  // {canceled} | {error}.
  win.webContents.ipc.handle("export-shots", async (_event, { page, width, selector, name, path, el, rows }) => {
    try {
      if (!page.endsWith(".html") || !resolveInside(root, page)) throw new Error(`no page ${page}`);
      if (!/^[a-z0-9][\w-]*$/i.test(name)) throw new Error(`not a file name: ${name}`);
      const dir = process.env.TEST_EXPORT_TO ?? (await dialog.showOpenDialog(win, { title: `Where ${name} goes`, properties: ["openDirectory", "createDirectory"] })).filePaths[0];
      if (!dir) return { canceled: true };
      return { files: await exportShots(root, { url: `http://127.0.0.1:${port}/project/${encodeURI(page)}`, page, width, selector, name, path, el, rows, dir }), dir: tilde(dir).shown };
    } catch (e) {
      return { error: e.message };
    }
  });
  win.webContents.ipc.handle("show-folder", (_event, which) => void shell.openPath(which === "site" && site ? site : root));
  win.webContents.ipc.handle("get-ui", readUi);
  win.webContents.ipc.handle("set-ui", (_event, { left, right, split }) => writeJson(uiFile(), { left, right, split }));
  win.webContents.ipc.handle("get-info", () => ({ name: productName, project: basename(root), radius: windowRadius() }));
  // The style panel reads the rules from a fresh render of the saved page (`matchedRules`: the
  // element's own <style> is the group with origin "own"). With `path` (child indices from <html>),
  // its own CSS from the file (`own`: `ownStyle`'s {form, decls}, or {error}).
  win.webContents.ipc.handle("inspect", async (_event, { page, width, selector, path, el, state }) => {
    const r = await render(`http://127.0.0.1:${port}/project/${encodeURI(page)}`, width, (r) => matchedRules(r.dbg, selector));
    const html = path && resolveInside(root, page) && read(page);
    if (html) {
      try {
        r.own = isGroup(page) ? componentOwn(root, { page, path, el, state }) : ownStyle(html, path);
      } catch (e) {
        r.own = { error: e.message };
      }
    }
    return r;
  });
  // Copy HTML / Copy CSS (the Code tab, the right button on a layer): the element at `path` of
  // `page` as Export writes it, and the CSS it needs (`exportSelection`) → {html, css} | {error};
  // `copy` "html" | "css" puts that one on the clipboard too.
  win.webContents.ipc.handle("plain", async (_event, { page, path, el, copy }) => {
    try {
      const html = page.endsWith(".html") && resolveInside(root, page) && read(page);
      if (typeof html !== "string") throw new Error(`no page ${page}`);
      const l = locate(html, path, el).sourceCodeLocation;
      if (!l) throw new Error("the element has no place in the file");
      const r = exportSelection(html, [l.startOffset, l.endOffset], { dir: isGroup(page) ? "" : dirname(page).replace(/^\.$/, ""), sheets: SHEETS.map((f) => [f, read(f) ?? ""]) });
      if (copy) await clipboard.writeText(r[copy]);
      return r;
    } catch (e) {
      return { error: e.message };
    }
  });
  // The own CSS of each element at `paths` of `page`, from the file (Selection colors):
  // [{form, decls} | {error}], one per path.
  win.webContents.ipc.handle("own", (_event, { page, paths }) => {
    const html = page.endsWith(".html") && resolveInside(root, page) && read(page);
    if (typeof html !== "string") throw new Error(`no page ${page}`);
    return paths.map((p) => {
      try {
        return isGroup(page) ? componentOwn(root, { page, path: p }) : ownStyle(html, p);
      } catch (e) {
        return { error: e.message };
      }
    });
  });
  // A component's state seen on the canvas (D23): a pseudo-class (":hover") forced on the elements
  // at `path` of the frames of page `src` (all its widths) through the editor window's DevTools
  // Protocol, null takes it off; only on screen. Forcings queue: one at a time.
  const dbg = win.webContents.debugger;
  let forcing = Promise.resolve(), asked = false;
  dbg.on("message", (_event, method) => method === "DOM.documentUpdated" && (asked = false));
  const force = async ({ src, path, state }) => {
    const cdp = (method, params) => dbg.sendCommand(method, params);
    try {
      if (!dbg.isAttached()) (asked = false), dbg.attach("1.3");
    } catch (e) {
      throw new Error(`cannot force ${state ?? "the state off"}: ${e.message} (DevTools open on the editor?)`);
    }
    if (!asked) await cdp("DOM.enable"), await cdp("CSS.enable"), await cdp("DOM.getDocument", { depth: 0 }), (asked = true);
    const { result } = await cdp("Runtime.evaluate", { objectGroup: "force", expression: `[...document.querySelectorAll("iframe")]
      .filter((f) => f.dataset.src === ${JSON.stringify(src)})
      .map((f) => ${JSON.stringify(path)}.reduce((e, i) => e?.children[i], f.contentDocument?.documentElement)).filter(Boolean)` });
    const { result: items } = await cdp("Runtime.getProperties", { objectId: result.objectId, ownProperties: true });
    for (const { name, value } of items) if (/^\d+$/.test(name)) {
      const { nodeId } = await cdp("DOM.requestNode", { objectId: value.objectId });
      await cdp("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: state ? [state.slice(1)] : [] });
    }
    await cdp("Runtime.releaseObjectGroup", { objectGroup: "force" });
  };
  win.webContents.ipc.handle("force-state", (_event, call) => (forcing = forcing.catch(() => {}).then(() => force(call))));
  // A change on disk that is exactly what the app wrote is the user's own: no wave. It enters
  // the undo at once, not when the watcher sees it 50 ms later (a quick Ctrl+Z would miss it).
  const written = new Map(); // relative path → text the app wrote
  // A canvas file (D6), a page of the Components canvas (D16) and a page drawn with the dock's
  // Page (D26, `made`, this run) are the only kinds the app makes and deletes, and so may its undo.
  const ownCanvas = (file) => file.startsWith(`${CANVAS_DIR}/`);
  const made = new Set();
  const ownFile = (file) => file.startsWith(`${APP_DIR}/`) || made.has(file);
  const wrote = (file, text) => {
    const before = known.get(file);
    if (before !== text && (before !== undefined || ownFile(file))) history.record(file, before, text, Date.now());
    text === undefined ? known.delete(file) : known.set(file, text);
    written.set(file, text);
  };
  // A token (`:root` or `[data-*]`) of a stylesheet: the only write into one (`editStylesheet`).
  win.webContents.ipc.handle("set-style", (_event, edit) => {
    writable();
    const w = editStylesheet(root, edit);
    if (w) wrote(w.file, w.text);
  });
  // The Styles (D17): create from the selection, apply, detach, edit, rename, drop; the sheet and
  // the page written together, one undo step → {path, shift} | {error}.
  win.webContents.ipc.handle("styles", () => readStyles(root));
  win.webContents.ipc.handle("edit-styles", (_event, edit) => {
    try {
      writable();
      const { writes, path, shift } = styleEdit(root, edit);
      for (const w of writes) writeFileSync(resolveInside(root, w.file), w.text), wrote(w.file, w.text);
      return { path, shift };
    } catch (e) {
      return { error: e.message };
    }
  });
  // The variables in collections, each with its modes (D20): every file an edit changes in one
  // undo step (src/core/modes.js) → {} | {error}.
  win.webContents.ipc.handle("modes", () => readModes(root));
  win.webContents.ipc.handle("edit-modes", (_event, edit) => {
    try {
      writable();
      for (const w of modeEdit(root, edit).writes) writeFileSync(resolveInside(root, w.file), w.text), wrote(w.file, w.text);
      return {};
    } catch (e) {
      return { error: e.message };
    }
  });
  // The components (D16): the groups with their mains, the ones of components.css without one;
  // Create component from the selection: the page, components.css, the group's page and the
  // Components canvas in one undo step → {path, main: {file, path}} | {error}. The variations
  // (`variantEdit`): variant-new, variant-rename, variant-delete, variant-set, one undo step each.
  // The instances (D6): Reset, Make component variable (`instance-reset`, `instance-variable`,
  // `instanceEdit`). A variation made in place (D13): `instance-open` {page, path, el} makes a new
  // variation from the instance's and sets the instance to it, which edits as a main until
  // `instance-done` {name} (renamed, then `bake`: the variation takes what the instance has) or
  // `instance-cancel` (all undone); from open to done one undo step (`history.hold`).
  let open = null; // {page, path} of the instance made a variation in place
  const put = (writes) => {
    for (const w of writes) {
      const abs = resolveInside(root, w.file);
      mkdirSync(join(abs, ".."), { recursive: true }), writeFileSync(abs, w.text), wrote(w.file, w.text);
    }
  };
  const inPlace = {
    open: (e) => {
      if (open) throw new Error("a variation is open already");
      locate(read(e.page) ?? "", e.path, e.el);
      const block = e.el.classes.find((c) => blocksOf(read("components.css") ?? "").includes(c));
      if (!block) throw new Error(`<${e.el.tag}> is no instance`);
      const from = e.el.classes.find((c) => c.startsWith(`${block}--`))?.slice(block.length + 2);
      history.hold();
      try {
        const made = variantEdit(root, "new", { block, from });
        put(made.writes);
        put(variantEdit(root, "set", { page: e.page, path: e.path, variant: made.name }).writes);
        open = { page: e.page, path: [...e.path], block, name: made.name };
        return open;
      } catch (err) {
        if (history.held === true) step(history.undo(read));
        history.release();
        throw err;
      }
    },
    done: (e) => {
      if (!open) throw new Error("no variation is open");
      const was = open;
      let name = was.name;
      if (e.name && e.name !== name) put(variantEdit(root, "rename", { block: was.block, from: name, to: e.name }).writes), (name = e.name);
      const r = instanceEdit(root, "bake", { page: was.page, path: was.path, source: e.source });
      put(r.writes);
      open = null;
      history.release();
      return { path: r.path, name, lost: r.lost };
    },
    cancel: () => {
      if (!open) return {};
      open = null;
      if (history.held === true) step(history.undo(read));
      history.release();
      return {};
    },
  };
  win.webContents.ipc.handle("components", () => readComponents(root));
  // Organize: the proposals of now (none for a folder out of the format), one accepted in one undo step.
  win.webContents.ipc.handle("organize", () => {
    try {
      writable();
      return proposals(root);
    } catch {
      return [];
    }
  });
  win.webContents.ipc.handle("edit-organize", (_event, edit) => {
    try {
      writable();
      put(organizeEdit(root, edit).writes);
      return {};
    } catch (e) {
      return { error: e.message };
    }
  });
  win.webContents.ipc.handle("edit-components", (_event, edit) => {
    try {
      writable();
      const { op, ...e } = edit;
      if (e.page && !resolveInside(root, e.page)) throw new Error(`no page ${e.page}`);
      if (op?.startsWith("instance-") && Object.hasOwn(inPlace, op.slice(9))) return inPlace[op.slice(9)](e);
      if (op !== "create" && !op?.startsWith("variant-") && !op?.startsWith("instance-")) throw new Error(`no component op "${op}"`);
      const { writes, ...r } = op === "create" ? createComponent(root, e) : op.startsWith("variant-") ? variantEdit(root, op.slice(8), e) : instanceEdit(root, op.slice(9), e);
      put(writes);
      return r;
    } catch (e) {
      return { error: e.message };
    }
  });
  // The editor writes a page's HTML only through html-edit, each element checked against the
  // live DOM (`el` {tag, classes}); paths are child indices from <html>, the <style> counted.
  const ops = {
    // Delete on the source: the element leaves the file → {path} of its parent.
    remove: (html, { path, el }) => (locate(html, path, el), remove(html, path)),
    // The Layers: the element at `from` to before child `index` of `to`.
    move: (html, { from, to, index, fromEl, toEl }) => (locate(html, from, fromEl), locate(html, to, toEl), move(html, from, to, index)),
    // One property of the element's own CSS at `width` (`setOwnStyle` with the page's `spec`: the
    // source writes the base, another width its range's @media; `value` "" takes that width's value
    // off, `all` sets it at every width) → {path, shift}.
    style: (html, { path, el, prop, value, width, all }, spec) => (locate(html, path, el), setOwnStyle(html, path, prop, value, { width, ...spec, all })),
    // Tag in Typography (D27): a text element made another (`setTag`), the rest as written.
    tag: (html, { path, el, tag }) => (locate(html, path, el), setTag(html, path, tag)),
    // `html` inside or after the element at `path` (D6). `only` {width, display}: shown at that
    // width only, `display: none` in the base and `display` in that width's range.
    insert: (html, { path, el, html: snippet, only }, spec) => {
      locate(html, path, el);
      const { parent, index } = slot(html, path);
      const r = insert(html, parent, index, snippet);
      if (!only) return r;
      let text = r.text;
      for (const [w, v] of [[spec.source, "none"], [only.width, only.display]]) text = setOwnStyle(text, r.path, "display", v, { ...spec, width: w }).text;
      return { text, path: r.path };
    },
  };
  // How an edit done moves the paths of the others: a move (`movedPath`), an element that gained
  // or lost its <style> (`shiftPath`), one taken out or put in (`slide`).
  const after = (op, e, r) =>
    op === "move" ? (p) => movedPath(p, e.from, e.to, e.placed)
    : r.shift ? (p) => shiftPath(p, e.path, r.shift)
    : op === "remove" ? (p) => slide(p, e.path.slice(0, -1), e.path.at(-1) + 1, -1)
    : op === "insert" ? (p) => slide(p, r.path.slice(0, -1), r.path.at(-1), 1)
    : null;
  // {page, op, …} (an op above) → {path, shift?} | {error}. {page, op: "batch", edits: [{op, …}]}:
  // several on one page (the selection of several elements), each with its paths as before the
  // batch: the main follows what the ones before did to them; the page written once, one undo step,
  // and one that fails leaves it as it was → {all: [{path, shift?}]}, each path where it ends.
  win.webContents.ipc.handle("edit-html", (_event, { page, op, ...edit }) => {
    try {
      writable();
      const abs = page.endsWith(".html") && resolveInside(root, page);
      const edits = op === "batch" ? edit.edits : [{ op, ...edit }];
      if (!abs || !edits.every((e) => Object.hasOwn(ops, e.op))) throw new Error(`cannot edit ${page} with "${op}"`);
      // The main of a component (a page of the Components canvas): its style is its class's (D16).
      if (isGroup(page) && edits.every((e) => e.op === "style")) {
        let w;
        for (const e of edits) w = componentStyle(root, { ...e, page, css: w?.text }); // all or nothing
        writeFileSync(resolveInside(root, w.file), w.text), wrote(w.file, w.text);
        const all = edits.map((e) => ({ path: e.path }));
        return op === "batch" ? { all } : all[0];
      }
      const html = readFileSync(abs, "utf8");
      let text = html;
      // Inside an instance nothing moves, goes, comes in nor changes tag (D6): it hides, takes
      // values of its own and its text; a change of shape is the component's.
      const blocks = mainBlocks(root);
      const lock = (t, p, inside) => {
        const i = locked(t, p, blocks, { group: isGroup(page), inside, open: open?.page === page ? open : null });
        if (i) throw new Error(`inside an instance of ${i.block}: change ${i.block} on the Components canvas`);
      };
      const guard = { move: (t, x) => (lock(t, x.from), lock(t, x.to, true)), remove: (t, x) => lock(t, x.path), insert: (t, x) => lock(t, slot(t, x.path).parent, true), tag: (t, x) => lock(t, x.path, true) };
      const fixes = [], all = [];
      const fix = (p) => fixes.reduce((q, f) => f(q), p);
      const spec = specOf(page, edits.find((e) => e.source != null)?.source);
      for (const { op, ...e } of edits) {
        const x = { ...e, ...(e.path && { path: fix(e.path) }) };
        if (op === "move") {
          Object.assign(x, { from: fix(e.from), to: fix(e.to), index: fix([...e.to, e.index]).at(-1) });
          x.placed = x.index === 0 && ownStyle(text, x.to).form === "scope" ? 1 : x.index; // decision 3
        }
        guard[op]?.(text, x);
        const r = ops[op](text, x, spec);
        text = r.text;
        const f = after(op, x, r);
        if (f) fixes.push(f), all.forEach((a) => (a.path = f(a.path)));
        all.push({ path: r.path, ...(r.shift && { shift: r.shift }) });
      }
      // Inside a main (the Components canvas), what came in becomes a part: its class and rule (D16).
      const parts = text !== html && isGroup(page) && partify(root, page, text);
      if (parts) writeFileSync(resolveInside(root, "components.css"), parts.css), wrote("components.css", parts.css), (text = parts.html);
      if (text !== html) writeFileSync(abs, text), wrote(page, text);
      // A main's shape changed: its instances on every page follow, in the same undo step (D6).
      if (text !== html && isGroup(page)) put(syncPages(root, page, text));
      return op === "batch" ? { all } : all[0];
    } catch (e) {
      return { error: e.message };
    }
  });
  // The style fields' lists (D8): the project's tokens with their kind; for the family field the
  // families of the project's @font-face, the computer's and Google's (`error`: one of those failed).
  // Images for a Fill (D28): the project's; Import copies the ones picked into img/; Ctrl+V on the
  // canvas brings image files copied in a file manager, else the picture on the clipboard (as a
  // PNG). Each → [{file, width, height}] (an SVG's size unknown: 100 × 100). Not in the undo.
  const sized = (file) => ({ file, ...(nativeImage.createFromPath(resolveInside(root, file)).getSize()) });
  const withSize = (file) => { const s = sized(file); return s.width ? s : { file, width: 100, height: 100 }; };
  win.webContents.ipc.handle("images", () => images(root));
  win.webContents.ipc.handle("import-images", async () => {
    try {
      writable();
      const r = await dialog.showOpenDialog(win, { title: "Import images", properties: ["openFile", "multiSelections"], filters: [{ name: "Images", extensions: IMAGE.map((e) => e.slice(1)) }] });
      return r.canceled ? [] : r.filePaths.map((p) => withSize(putImage(root, p, readFileSync(p))));
    } catch (e) {
      return { error: e.message };
    }
  });
  // Electron 45: the clipboard is ClipboardItems read async (readImage and the like are gone).
  win.webContents.ipc.handle("paste-images", async () => {
    try {
      writable();
      const items = await clipboard.read();
      const of = (...types) => { for (const t of types) { const i = items.find((x) => x.types.includes(t)); if (i) return [i, t]; } return []; };
      const [uris] = of("text/uri-list");
      const files = uris ? (await (await uris.getType("text/uri-list")).text()).split(/\r?\n/).filter((u) => u.startsWith("file://")).map((u) => fileURLToPath(u)).filter((p) => IMAGE.some((x) => p.toLowerCase().endsWith(x))) : [];
      if (files.length) return files.map((p) => withSize(putImage(root, p, readFileSync(p))));
      const [picture, type] = of("image/png", "image/jpeg");
      if (!picture) return [];
      const bytes = Buffer.from(await (await picture.getType(type)).arrayBuffer());
      return [withSize(putImage(root, type === "image/png" ? "pasted.png" : "pasted.jpg", bytes))];
    } catch (e) {
      return { error: e.message };
    }
  });
  win.webContents.ipc.handle("tokens", () => readTokens(root).tokens);
  win.webContents.ipc.handle("fonts", async () => {
    const project = [...new Set(listFiles(root, ".css").flatMap((f) => { try { return fontFamilies(read(f) ?? ""); } catch { return []; } }))];
    const [local, google] = await Promise.allSettled([localFonts(), googleFonts()]);
    return { project, local: local.value?.map((f) => f.family) ?? [], google: google.value?.map(({ family, generic }) => ({ family, generic })) ?? [],
      error: [local, google].find((r) => r.reason)?.reason.message };
  });
  // A family from outside the project made its own (D12, D13): its woff2 into fonts/ and an
  // @font-face per face into tokens.css, unless it declares the family already; the same undo
  // step as the font-family write that follows → {value} for it.
  win.webContents.ipc.handle("install-font", async (_event, { family, source }) => {
    writable();
    const css = "tokens.css";
    const { faces, value } = await fetchFaces(root, css, family, source, fontFamilies(read(css) ?? "").includes(family));
    if (faces.length) {
      const w = addFonts(root, css, faces);
      wrote(w.file, w.text);
    }
    return { value };
  });
  // The right button on a page of the canvas (D10): a width of its <section> added or taken off,
  // or made the source, through canvas-edit; one undo step, and the watcher redraws the canvas.
  // {op: "move", x, y, ref}: a plate, or a reference image (`ref`), dragged on the canvas.
  const canvasOps = { add: addWidth, remove: removeWidth, source: setSource };
  // The canvases as `next` leaves them (Map file → text, undefined: gone) with every page whose
  // breakpoints that changes brought along (contract, "rebreak"): its sections keep the page's
  // data-range; when its source moves (`want` {src, source}: Make source; or a new widest width
  // would take an unmarked one) every section that shows it marks it and no other marks one; its
  // <style>s go through `rebreakPage` one change at a time: each new width (a copy of the range
  // that held it: nothing changes on screen), the source, each width gone (a page left on no
  // canvas keeps its source alone). A group's page keeps its Device's breakpoints.
  // → [[file, text]] that differ from the disk, for one undo step.
  const relist = (next, want = {}) => {
    const all = new Map(canvasTexts().map((c) => [c.file, c.html]));
    const specsNow = () => specsFrom([...all].flatMap(([file, html]) => (html === undefined ? [] : [{ file, html }])));
    const before = specsNow().specs;
    for (const [f, t] of next) all.set(f, t);
    const pages = [];
    for (const [src, was] of before) {
      if (isGroup(src)) continue;
      const sections = () => [...all].flatMap(([f, html]) => (html === undefined ? [] : Object.values(Object.groupBy(parseCanvas(html).frames.filter((x) => x.src === src), (x) => x.line)).map((own) => ({ f, own }))));
      const set = ({ f, own }, edit, v) => all.set(f, edit(all.get(f), { line: own[0].line, src }, v));
      for (const s of sections()) if (s.own[0].range !== was.sense) set(s, setRange, was.sense);
      const moved = specsNow().specs.get(src);
      const to = want.src === src ? want.source : was.source;
      if (want.src === src || (moved && moved.source !== was.source && moved.widths.includes(was.source)))
        for (const s of sections()) s.own.some((x) => x.width === to) ? set(s, setSource, to) : s.own.some((x) => x.marked) && set(s, setSource, null);
      const now = specsNow().specs.get(src) ?? { widths: [was.source], source: was.source };
      if (want.src === src && now.source !== to) throw new Error(`${src}: ${to} did not become its source`);
      const ops = [...now.widths.filter((w) => !was.widths.includes(w)).map((w) => ({ add: w })), ...(now.source !== was.source ? [{ source: now.source }] : []),
        ...was.widths.filter((w) => !now.widths.includes(w)).map((w) => ({ remove: w }))];
      const page = ops.length ? read(src) : undefined;
      if (page === undefined) continue;
      let [text, spec] = [page, was];
      for (const op of ops) [text, spec] = [rebreakPage(text, op, spec).text, rebreak([], op, spec).spec];
      if (text !== page) pages.push([src, text]);
    }
    const bad = specsNow().problems[0];
    if (bad) throw new Error(`${bad.file}:${bad.line}: ${bad.text}`);
    return [...[...all].filter(([f, t]) => t !== read(f)), ...pages];
  };
  // `writes` [[file, text | undefined]] in one undo step however long they take (a variation held
  // in place keeps its own).
  const writeAll = (writes) => {
    const mine = writes.length > 1 && !history.held;
    if (mine) history.hold();
    try {
      for (const [f, text] of writes) {
        const abs = resolveInside(root, f);
        if (text === undefined) rmSync(abs);
        else mkdirSync(join(abs, ".."), { recursive: true }), writeFileSync(abs, text);
        wrote(f, text);
      }
    } finally {
      if (mine) history.release();
    }
  };
  win.webContents.ipc.handle("edit-canvas", (_event, { file, op, line, src, width, x, y, ref, path, state }) => {
    try {
      writable();
      ({ file } = loadCanvas(root, file));
      const html = read(file);
      if (html === undefined) throw new Error(`the project has no ${file}`);
      if (op !== "move" && op !== "held" && !Object.hasOwn(canvasOps, op)) throw new Error(`no canvas op "${op}"`);
      const text = op === "move" ? moveTo(html, { line, src, ref: !!ref }, x, y) : op === "held" ? setHeld(html, { line, src }, path, state) : canvasOps[op](html, { line, src }, width);
      writeAll(relist(new Map([[file, text]]), op === "source" ? { src, source: width } : {}));
      return {};
    } catch (e) {
      return { error: e.message };
    }
  });
  // The canvases themselves (D13), each one undo step: {op: "create", name} (an empty canvas, D6) →
  // {file}; {op: "rename", file, name} → {file}; {op: "add" | "remove", file, src} (a page put on
  // canvas `file` or taken off); {op: "move", file, to, src} (taken off `file`, put on `to`). Only
  // files in CANVAS_DIR; every text is made before the first write. A folder with its canvas
  // still in `.canvas.html` (no canvas in CANVAS_DIR) has it moved in first (`migrate`), so no
  // canvas made hides it. → {file, moved} or {error}.
  win.webContents.ipc.handle("edit-canvases", (_event, edit) => {
    let { op, file, to, name, src } = edit;
    try {
      writable();
      if (op === "page") pageFile(root, edit); // a bad name or width before the legacy canvas moves
      const moved = hasCanvases(root) ? null : migrate(root);
      if (moved) {
        known.set(moved.created, read(moved.created)); // the before of this step: its undo keeps it
        if (moved.from) known.delete(moved.from);
        [file, to] = [file, to].map((f) => (f === ".canvas.html" ? moved.created : f));
      }
      const own = (f) => {
        const c = loadCanvas(root, f);
        if (c.file === COMPONENTS) throw new Error("the Components canvas holds the components only");
        if (!ownCanvas(c.file)) throw new Error(`${c.file} is not in ${CANVAS_DIR}/`);
        return c.file;
      };
      const fresh = (n) => {
        const f = `${CANVAS_DIR}/${canvasName(n)}.html`;
        if (f === COMPONENTS) throw new Error(`"${canvasName(n)}" is the Components canvas's name`);
        if (existsSync(join(root, f))) throw new Error(`a canvas ${canvasName(n)} exists already`);
        return f;
      };
      // `src`: one page or several, each canvas written once (one undo step).
      const srcs = [src].flat();
      const pages = () => {
        const all = pagesOf(root), no = srcs.find((s) => !all.includes(s));
        if (no !== undefined || !srcs.length) throw new Error(`no page ${no ?? ""}`);
        return srcs;
      };
      // A reference's width, for the new page to clear it: the image's (PNG or JPEG), else a desktop's.
      const refWidth = (image) => nativeImage.createFromPath(resolveInside(root, image) ?? "").getSize().width || 1440;
      // `from`: the canvas a moved page leaves; its frames go along (widths and marked source), so
      // the page's list stays and no breakpoint loses its values.
      const add = (f, from = null) => pages().reduce((html, page) => {
        const old = from ? parseCanvas(read(own(from))).frames.filter((x) => x.src === page) : [];
        if (!old.length) return addPage(html, page, refWidth);
        let out = addPage(html, page, refWidth, [...new Set(old.map((x) => x.width))].join(" "));
        const [mark, range] = [old.find((x) => x.marked), old.find((x) => x.range)?.range];
        const sec = () => ({ line: parseCanvas(out).frames.find((x) => x.src === page).line, src: page });
        if (mark) out = setSource(out, sec(), mark.width);
        return range ? setRange(out, sec(), range) : out;
      }, read(own(f)));
      const remove = (f) => srcs.reduce(removePage, read(own(f)));
      const writes = op === "create" ? [[fresh(name), newCanvas(name)]]
        : op === "rename" ? [[fresh(name), read(own(file))], [own(file), undefined]]
        : op === "add" ? [[own(file), add(file)]]
        : op === "remove" ? [[own(file), remove(file)]]
        : op === "move" ? [[own(to), add(to, file)], [own(file), remove(file)]]
        : op === "page" ? createPage(root, { file: own(file), text: read(own(file)) }, edit).map((w) => (made.add(w.file), [w.file, w.text]))
        : (() => { throw new Error(`no canvas op "${op}"`); })();
      writeAll(relist(new Map(writes)));
      return { file: writes[0][0], moved };
    } catch (e) {
      return { error: e.message };
    }
  });
  // Undo (Ctrl+Z) covers every change to a text file of the project, the panel's and the AI's:
  // `known` is the last text seen per file, the `before` of the next change. The undo's own
  // writes are already known, so they make no new step, and are in `written`, so no wave.
  const text = /\.(html|css|js|svg)$/;
  const read = (path) => { try { return readFileSync(join(root, path), "utf8"); } catch {} };
  let known, history;
  // The groups' pages; none while components.css does not parse (the folder still opens).
  const groupFiles = () => { try { return readComponents(root).groups.map((g) => g.file); } catch { return []; } };
  const reset = () => {
    const files = ["html", "css", "js", "svg"].flatMap((ext) => listFiles(root, `.${ext}`));
    // listFiles skips dot folders: the app's canvases join by hand, so their writes undo too.
    const app = [...loadCanvases(root).map((c) => c.file).filter((f) => f.startsWith(CANVAS_DIR)), COMPONENTS, ...groupFiles()];
    known = new Map([...files, ...app].map((p) => [p, read(p)]).filter(([, t]) => t !== undefined));
    history = createHistory();
    made.clear();
    open = null;
  };
  reset();
  const changed = (path) => {
    const now = read(path);
    const own = now !== undefined && written.get(path) === now;
    written.delete(path);
    if (text.test(path)) {
      const before = known.get(path);
      if (before !== undefined && now !== undefined && before !== now) history.record(path, before, now, Date.now());
      now === undefined ? known.delete(path) : known.set(path, now);
    }
    win.webContents.send("file-changed", path, own);
  };
  // Returns {done: [files], conflicts: [files]}, or null when there is nothing to undo / redo.
  const step = (r) => {
    if (!r) return null;
    for (const { file, text } of r.writes) {
      const abs = resolveInside(root, file);
      // Only a canvas file is made or deleted (a canvas created or renamed); any other stays as is.
      if (!abs || ((text === undefined || !existsSync(abs)) && !ownFile(file))) continue;
      text === undefined ? rmSync(abs, { force: true }) : (mkdirSync(join(abs, ".."), { recursive: true }), writeFileSync(abs, text));
      text === undefined ? known.delete(file) : known.set(file, text);
      written.set(file, text);
    }
    // The canvas on screen gone and another made in the same step (a rename undone or redone):
    // that one is the canvas to show.
    const made = r.writes.find((w) => w.text !== undefined && ownCanvas(w.file));
    if (made && r.writes.some((w) => w.text === undefined && w.file === shown)) keep(made.file);
    return { done: r.writes.map((w) => w.file), conflicts: r.conflicts };
  };
  win.webContents.ipc.handle("undo", () => ((open = null), step(history.undo(read)))); // an undo ends a variation made in place
  win.webContents.ipc.handle("redo", () => step(history.redo(read)));
  win.webContents.ipc.on("window", (_event, action) => {
    if (action === "close") win.close();
    else if (action === "minimize") win.minimize();
    else if (action === "maximize") win.isMaximized() ? win.unmaximize() : win.maximize();
  });
  let watcher = watchProject(root, changed);
  win.on("closed", () => {
    for (const p of own) tokens.delete(p);
    sendTokens();
    watcher.close();
    server.close();
    vite?.close();
  });

  const url = vite?.url ?? `http://127.0.0.1:${port}/`;
  await win.loadURL(url);
  const project = {
    root, win, port,
    canvas: () => shown, // the file of the canvas the window shows
    open: async (dir) => {
      watcher.close();
      project.root = root = dir;
      win.setTitle(title(root));
      reset();
      watcher = watchProject(root, changed);
      await win.loadURL(url);
    },
  };
  return project;
}

// A folder no window shows, for the MCP (it never opens a window by itself, 0.84.0): only its
// project server, for the off-screen renders.
// Returns {root, port, win: null}; it lives as long as the app.
export async function serveProject(root) {
  const server = await startServer(() => root, null);
  const { port } = server.address();
  tokens.set(String(port), server.token);
  sendTokens();
  return { root, port, win: null };
}
