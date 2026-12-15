// Export (design/ydem-ui/formato-exportar.html), the Export of the selection, Copy HTML / Copy CSS.
import { clipboard, dialog, shell } from "electron";
import { basename, dirname, join } from "node:path";
import { homedir } from "node:os";
import { isGroup } from "../../core/components/index.js";
import { locate } from "../../core/document/index.js";
import { SHEETS } from "../../core/format/index.js";
import { exportFolder, exportSelection } from "../../core/export/index.js";
import { existsAt, resolveInside } from "../../core/kit/index.js";
import { same, sameSummary } from "../convert.js";
import { exportShots } from "../shots.js";
import { attempt } from "./index.js";

const tilde = (p) => ({ path: p, shown: p.startsWith(`${homedir()}/`) ? `~${p.slice(homedir().length)}` : p });

export function register(ipc, c) {
  // The folder as a plain site in a new folder, `<folder>-site` beside it, or in the place Change…
  // picks (`export-target` true; TEST_EXPORT_TO picks for the smoke) → {path, shown: with ~} | null;
  // `export` writes it (`exportFolder`) and compares every page × width of the canvases with it in
  // pixels (`same`) → {site, name, frames, same, worst} | {error}. `show-folder` "project" | "site"
  // opens one in the file manager.
  let target = null, site = null;
  const siteIn = (place) => {
    let to = join(place, `${c.base()}-site`);
    for (let i = 2; existsAt(to); i++) to = join(place, `${c.base()}-site-${i}`);
    return (target = to);
  };
  ipc.handle("export-target", async (_event, change) => {
    if (!change) return tilde(siteIn(dirname(c.root)));
    const place = process.env.TEST_EXPORT_TO ?? (await dialog.showOpenDialog(c.win, { title: "Where the site goes", properties: ["openDirectory", "createDirectory"] })).filePaths[0];
    return place ? tilde(siteIn(place)) : null;
  });
  ipc.handle("export", attempt(async () => {
    c.writable();
    if (!target) throw new Error("no place for the site");
    exportFolder(c.root, target);
    [site, target] = [target, null];
    const rows = await same(c.root, site, { onStep: c.progress });
    return { site, name: basename(site), ...sameSummary(rows) };
  }));
  ipc.handle("show-folder", (_event, which) => void shell.openPath(which === "site" && site ? site : c.root));
  // Export of the selection (Design's last section): its rows {format, scale} as files in a
  // folder the user picks (TEST_EXPORT_TO picks for the smoke), `exportShots` → {files, dir} |
  // {canceled} | {error}.
  ipc.handle("export-shots", attempt(async (_event, { page, width, selector, name, path, el, rows }) => {
    if (!page.endsWith(".html") || !resolveInside(c.root, page)) throw new Error(`no page ${page}`);
    if (!/^[a-z0-9][\w-]*$/i.test(name)) throw new Error(`not a file name: ${name}`);
    const dir = process.env.TEST_EXPORT_TO ?? (await dialog.showOpenDialog(c.win, { title: `Where ${name} goes`, properties: ["openDirectory", "createDirectory"] })).filePaths[0];
    if (!dir) return { canceled: true };
    return { files: await exportShots(c.root, { url: `http://127.0.0.1:${c.port}/project/${encodeURI(page)}`, page, width, selector, name, path, el, rows, dir }), dir: tilde(dir).shown };
  }));
  // Copy HTML / Copy CSS (the Code tab, the right button on a layer): the element at `path` of
  // `page` as Export writes it, and the CSS it needs (`exportSelection`) → {html, css} | {error};
  // `copy` "html" | "css" puts that one on the clipboard too.
  ipc.handle("plain", attempt(async (_event, { page, path, el, copy }) => {
    const html = page.endsWith(".html") && resolveInside(c.root, page) && c.read(page);
    if (typeof html !== "string") throw new Error(`no page ${page}`);
    const l = locate(html, path, el).sourceCodeLocation;
    if (!l) throw new Error("the element has no place in the file");
    const r = exportSelection(html, [l.startOffset, l.endOffset], { dir: isGroup(page) ? "" : dirname(page).replace(/^\.$/, ""), sheets: SHEETS.map((f) => [f, c.read(f) ?? ""]) });
    if (copy) await clipboard.writeText(r[copy]);
    return r;
  }));
}
