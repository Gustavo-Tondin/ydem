// Organize: what was written by hand becomes a variable, a Style, a component.
import { organizeEdit, proposals } from "../../core/organize/index.js";
import { attempt } from "./index.js";

export function register(ipc, c) {
  // The proposals of now (none for a folder out of the format), one accepted in one undo step.
  ipc.handle("organize", () => {
    try {
      c.writable();
      return proposals(c.root);
    } catch {
      return [];
    }
  });
  ipc.handle("edit-organize", attempt((_event, edit) => {
    c.writable();
    c.put(organizeEdit(c.root, edit).writes);
    return {};
  }));
}
