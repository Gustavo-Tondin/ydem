import { lstatSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { connect } from "node:net";
import { dirname, join } from "node:path";

export const { productName } = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));

// Control socket shared by the app and the MCP server; CONTROL_SOCKET overrides it (tests).
// Without XDG_RUNTIME_DIR the fallback is per user, so no one else can name it first.
export const socketPath = () =>
  process.env.CONTROL_SOCKET ??
  join(process.env.XDG_RUNTIME_DIR ? join(process.env.XDG_RUNTIME_DIR, productName) : join(tmpdir(), `${productName}-${process.getuid()}`), "control.sock");

// Creates the socket's folder and refuses it unless it is a real folder of this user that
// only this user can open: a symlink or a folder planted by someone else would hand them
// the socket and app.log. Returns the folder.
export function socketDir() {
  const dir = dirname(socketPath());
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const st = lstatSync(dir);
  if (!st.isDirectory() || st.uid !== process.getuid() || st.mode & 0o077)
    throw new Error(`unsafe control folder ${dir}: must be a directory owned by you with mode 700`);
  return dir;
}

// True when something accepts connections on the socket (a stale file does not).
export const listening = (path) =>
  new Promise((ok) => connect(path).on("connect", function () { this.end(); ok(true); }).on("error", () => ok(false)));
