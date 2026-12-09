import { tmpdir } from "node:os";
import { connect } from "node:net";
import { dirname, join } from "node:path";
import { appPackage, controlFolder } from "./fsio.js";

export const { productName } = appPackage();

// Control socket shared by the app and the MCP server; CONTROL_SOCKET overrides it (tests).
// Without XDG_RUNTIME_DIR the fallback is per user, so no one else can name it first.
export const socketPath = () =>
  process.env.CONTROL_SOCKET ??
  join(process.env.XDG_RUNTIME_DIR ? join(process.env.XDG_RUNTIME_DIR, productName) : join(tmpdir(), `${productName}-${process.getuid()}`), "control.sock");

// Creates the socket's folder, refused unless only this user can open it (`controlFolder`). → the folder.
export const socketDir = () => controlFolder(dirname(socketPath()));

// True when something accepts connections on the socket (a stale file does not).
export const listening = (path) =>
  new Promise((ok) => connect(path).on("connect", function () { this.end(); ok(true); }).on("error", () => ok(false)));
