// A page's HTML: what the style panel reads of an element, the edits of html-edit, the images.
import { clipboard, dialog, nativeImage } from "electron";
import { fileURLToPath } from "node:url";
import { componentOwn, isGroup, mainBlocks, pageEdit } from "../../core/components/index.js";
import { IMAGE, clip, images, locate, ownStyle, putImage } from "../../core/document/index.js";
import { exists, readAt, resolveInside } from "../../core/kit/index.js";
import { render } from "../render.js";
import { matchedRules } from "../rules.js";
import { attempt } from "./index.js";

export function register(ipc, c) {
  // The style panel reads the rules from a fresh render of the saved page (`matchedRules`: the
  // element's own <style> is the group with origin "own"). With `path` (child indices from <html>),
  // its own CSS from the file (`own`: `ownStyle`'s {form, decls}, or {error}).
  ipc.handle("inspect", async (_event, { page, width, selector, path, el, state }) => {
    const r = await render(`http://127.0.0.1:${c.port}/project/${encodeURI(page)}`, width, (r) => matchedRules(r.dbg, selector)).catch((e) => {
      // The page deleted (a canvas undone) or the window closed while it rendered: nobody to answer.
      if (c.web.isDestroyed() || !exists(c.root, page)) return null;
      throw e;
    });
    if (!r) return null;
    const html = path && resolveInside(c.root, page) && c.read(page);
    if (html) {
      try {
        r.own = isGroup(page) ? componentOwn(c.root, { page, path, el, state }) : ownStyle(html, path);
      } catch (e) {
        r.own = { error: e.message };
      }
    }
    return r;
  });
  // The own CSS of each element at `paths` of `page`, from the file (Selection colors):
  // [{form, decls} | {error}], one per path.
  ipc.handle("own", (_event, { page, paths }) => {
    const html = page.endsWith(".html") && resolveInside(c.root, page) && c.read(page);
    if (typeof html !== "string") throw new Error(`no page ${page}`);
    return paths.map((p) => {
      try {
        return isGroup(page) ? componentOwn(c.root, { page, path: p }) : ownStyle(html, p);
      } catch (e) {
        return { error: e.message };
      }
    });
  });
  // {page, op, …} → {path, shift?} | {error}; {page, op: "batch", edits: [{op, …}]}: several on one
  // page (the selection of several elements) → {all: [{path, shift?}]}; the page written once, one
  // undo step, one that fails leaves it as it was (`pageEdit`, src/core/components/page-edit.js).
  ipc.handle("edit-html", attempt((_event, edit) => {
    c.writable([edit.page]);
    const { writes, reply } = pageEdit(c.root, edit, { spec: (source) => c.s.specOf(edit.page, source), variation: c.variation });
    c.put(writes);
    return reply;
  }));
  // Ctrl+C: the elements at `items` [{path, el, name?}] of `page` as frame `width` shows them (`clip`)
  // → [{raw, flat, loose}] | {error}; their HTML on the clipboard too. What an instance holds is
  // refused as Ctrl+D's, and so is a part of a main alone. `copied`: whether the clipboard still has them.
  let copied = null;
  ipc.handle("copy-layers", attempt(async (_event, { page, width, items }) => {
    const html = page.endsWith(".html") && resolveInside(c.root, page) && c.read(page);
    if (typeof html !== "string") throw new Error(`no page ${page}`);
    const blocks = isGroup(page) && mainBlocks(c.root);
    const list = items.map(({ path, el, name }) => {
      locate(html, path, el);
      if (blocks ? !el.classes.some((x) => blocks.includes(x)) : false) throw new Error("copy the whole component, not a part of it");
      if (!blocks && path.length > 1) pageEdit(c.root, { page, op: "copy", path, el }, { spec: (source) => c.s.specOf(page, source), variation: c.variation }); // its guard; nothing written
      return clip(html, path, { width, name });
    });
    const text = list.map((x) => x.raw.trim()).join("\n");
    await clipboard.writeText(text);
    copied = text;
    return list;
  }));
  ipc.handle("copied", async () => copied !== null && (await clipboard.readText().catch(() => "")).replace(/\r\n/g, "\n") === copied);
  // Images for a Fill (D28): the project's; Import copies the ones picked into img/; Ctrl+V on the
  // canvas brings image files copied in a file manager, else the picture on the clipboard (as a
  // PNG). Each → [{file, width, height}] (an SVG's size unknown: 100 × 100). Not in the undo.
  const sized = (file) => ({ file, ...(nativeImage.createFromPath(resolveInside(c.root, file)).getSize()) });
  const withSize = (file) => { const s = sized(file); return s.width ? s : { file, width: 100, height: 100 }; };
  ipc.handle("images", () => images(c.root));
  ipc.handle("import-images", attempt(async () => {
    c.writable();
    const r = await dialog.showOpenDialog(c.win, { title: "Import images", properties: ["openFile", "multiSelections"], filters: [{ name: "Images", extensions: IMAGE.map((e) => e.slice(1)) }] });
    return r.canceled ? [] : r.filePaths.map((p) => withSize(putImage(c.root, p, readAt(p))));
  }));
  // Electron 45: the clipboard is ClipboardItems read async (readImage and the like are gone).
  ipc.handle("paste-images", attempt(async () => {
    c.writable();
    const items = await clipboard.read();
    const of = (...types) => { for (const t of types) { const i = items.find((x) => x.types.includes(t)); if (i) return [i, t]; } return []; };
    const [uris] = of("text/uri-list");
    const files = uris ? (await (await uris.getType("text/uri-list")).text()).split(/\r?\n/).filter((u) => u.startsWith("file://")).map((u) => fileURLToPath(u)).filter((p) => IMAGE.some((x) => p.toLowerCase().endsWith(x))) : [];
    if (files.length) return files.map((p) => withSize(putImage(c.root, p, readAt(p))));
    const [picture, type] = of("image/png", "image/jpeg");
    if (!picture) return [];
    const bytes = Buffer.from(await (await picture.getType(type)).arrayBuffer());
    return [withSize(putImage(c.root, type === "image/png" ? "pasted.png" : "pasted.jpg", bytes))];
  }));
}
