// Convert to a copy and Convert this folder (D11): a folder out of the format into the format.
import { dialog } from "electron";
import { basename, join } from "node:path";
import { APP_DIR, hasCanvases, migrate } from "../../core/canvas/index.js";
import { designFiles } from "../../core/design/index.js";
import { canWrite, dropTemp, exists, existsAt, listFiles, mtime, productName, swapFolder, tempFolder } from "../../core/kit/index.js";
import { convert, same, sameSummary } from "../convert.js";
import { attempt } from "./index.js";

// A free name for a copy of `dir` in `place`: its own name, else -copy, -copy-2…
function copyName(place, dir) {
  const name = basename(dir);
  let to = join(place, name);
  for (let i = 1; existsAt(to); i++) to = join(place, `${name}-copy${i > 1 ? `-${i}` : ""}`);
  return to;
}

export function register(ipc, c) {
  // The folder, as it is, converted into the format in folder `to`; a copy with no canvas in
  // CANVAS_DIR gets one (`migrate`: the legacy .canvas.html moved in, else one 1440 frame per page
  // at the root); every page × width of the original's canvases compared in pixels with the copy's
  // (`same`; a page its scripts change, as they left it). → {frames: pairs compared, same, worst,
  // lint: the copy's blocking problems (D11; warnings do not stop the app), losses: [{kind, what, why}]}. Each page and pair as it starts goes to
  // the editor as "progress" {phase: "convert" | "compare", at, total}.
  const convertInto = async (to) => {
    const r = await convert(c.root, to, { onStep: c.progress });
    if (!hasCanvases(to)) migrate(to);
    const rows = await same(c.root, to, { dom: r.dom, onStep: c.progress });
    return { ...sameSummary(rows), lint: r.lint.filter((p) => p.severity === "block").length, losses: r.losses.map(({ kind, what, why }) => ({ kind, what, why })) };
  };
  let copied = null;
  // Convert to a copy: in a new folder where the user picks (TEST_COPY_TO picks for the smoke),
  // named by `copyName` → {copy, name, …convertInto} | {canceled} | {error}. `open-copy` then opens
  // that copy in this window.
  ipc.handle("convert", attempt(async () => {
    const place = process.env.TEST_COPY_TO ?? (await dialog.showOpenDialog(c.win, { title: "Where the copy goes", properties: ["openDirectory", "createDirectory"] })).filePaths[0];
    if (!place) return { canceled: true };
    const to = copyName(place, c.root);
    const r = await convertInto(to);
    copied = to;
    return { copy: to, name: basename(to), ...r };
  }));
  // Convert this folder: converted first into the system's temp folder and compared; then,
  // only with no blocking problem in the lint (D11) and the folder's pages, sheets and design canvases as they were when it started, the
  // folder's entries go into APP_DIR/original and the converted files come in (`swapFolder`).
  // Refused, with nothing touched, when the folder or APP_DIR cannot be written or
  // APP_DIR/original exists. The watcher is off during the swap and the undo history starts again
  // after it. → the result of `convert` with {here: true} | {error}; `open-copy` reopens it.
  ipc.handle("convert-here", async () => {
    const root = c.root;
    const keep = join(APP_DIR, "original");
    const tmp = tempFolder(`${productName}-convert-`);
    let off = false;
    const stamp = () => [...["html", "css"].flatMap((ext) => listFiles(root, `.${ext}`)), ...designFiles(root)].map((f) => `${f} ${mtime(root, f)}`).join("\n");
    try {
      if (exists(root, keep)) throw new Error(`${keep} exists`);
      const shut = [".", APP_DIR].find((d) => !canWrite(root, d));
      if (shut) throw new Error(`${shut === "." ? basename(root) : APP_DIR} cannot be written; nothing changed`);
      const before = stamp();
      const to = join(tmp, basename(root));
      const r = await convertInto(to);
      if (r.lint) throw new Error(`the converted folder has ${r.lint} blocking problem${r.lint === 1 ? "" : "s"}; nothing changed`);
      if (stamp() !== before) throw new Error("the folder changed while converting; nothing changed");
      c.pause();
      off = true;
      swapFolder(root, to, keep);
      copied = root;
      return { here: true, copy: root, name: basename(root), ...r };
    } catch (e) {
      return { error: e.message };
    } finally {
      dropTemp(tmp);
      // The watcher's last timers (50 ms) land before the history starts again.
      if (off) {
        await new Promise((r) => setTimeout(r, 100));
        c.resume();
      }
    }
  });
  ipc.handle("open-copy", () => void (copied && setImmediate(() => c.reopen(copied))));
}
