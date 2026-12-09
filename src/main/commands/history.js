// Undo (Ctrl+Z) and redo, over every change to a text file of the project (src/main/app.js).
export function register(ipc, c) {
  // An undo ends a variation made in place.
  ipc.handle("undo", () => ((c.variation = null), c.step(c.history.undo(c.read))));
  ipc.handle("redo", () => c.step(c.history.redo(c.read)));
}
