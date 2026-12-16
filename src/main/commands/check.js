// D11: a folder edits unless a sheet is locked; a file with a "block" problem is not written.
import { lint, locks } from "../../core/check/index.js";

export function register(ipc, c) {
  // {access: "edit" | "read", count: the lint's problems, locked: the files not written}. Asked
  // again at every call (the AI may fix or break it meanwhile); every write checks its own files
  // before it writes (`c.writable`).
  ipc.handle("get-access", () => {
    const problems = lint(c.root), { folder, files } = locks(problems);
    return { access: folder ? "read" : "edit", count: problems.length, locked: files };
  });
}
