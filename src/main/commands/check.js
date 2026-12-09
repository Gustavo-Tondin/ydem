// Decision 5: a folder in the format (`lint` empty) is edited, any other only viewed.
import { lint } from "../../core/check/index.js";

export function register(ipc, c) {
  // {access: "edit" | "read", count: the lint's problems}. Asked again at every call (the AI may
  // fix or break it meanwhile), and by every IPC that writes into the project before it does.
  ipc.handle("get-access", () => {
    const count = lint(c.root).length;
    return { access: count ? "read" : "edit", count };
  });
}
