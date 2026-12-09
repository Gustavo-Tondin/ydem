// The variables in collections, each with its modes (D20), and the tokens the style fields list (D8).
import { modeEdit, readModes, readTokens } from "../../core/tokens/index.js";
import { attempt } from "./index.js";

export function register(ipc, c) {
  ipc.handle("modes", () => readModes(c.root));
  // Every file an edit changes in one undo step (src/core/tokens/modes.js) → {} | {error}.
  ipc.handle("edit-modes", attempt((_event, edit) => {
    c.writable();
    c.put(modeEdit(c.root, edit).writes);
    return {};
  }));
  ipc.handle("tokens", () => readTokens(c.root).tokens);
}
