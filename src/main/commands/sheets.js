// The sheets: a token of tokens.css, and the Styles (D17).
import { editStylesheet, readStyles, styleEdit } from "../../core/sheets/index.js";
import { attempt } from "./index.js";

export function register(ipc, c) {
  // A token (`:root` or `[data-*]`) of a stylesheet: the only write into one (`editStylesheet`).
  ipc.handle("set-style", (_event, edit) => {
    c.writable();
    const w = editStylesheet(c.root, edit);
    if (w) c.wrote(w.file, w.text);
  });
  // Create from the selection, apply, detach, edit, rename, drop; the sheet and the page written
  // together, one undo step → {path, shift} | {error}.
  ipc.handle("styles", () => readStyles(c.root));
  ipc.handle("edit-styles", attempt((_event, edit) => {
    c.writable();
    const { writes, path, shift } = styleEdit(c.root, edit);
    c.put(writes);
    return { path, shift };
  }));
}
