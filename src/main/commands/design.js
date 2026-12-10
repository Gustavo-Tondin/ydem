// The design canvases (CL): a new one and the edits of its frames (`design` of structure.js);
// what goes inside a frame is edit-html's.
import { attempt } from "./index.js";

export function register(ipc, c) {
  ipc.handle("edit-design", attempt((_event, e) => c.s.design(e)));
}
