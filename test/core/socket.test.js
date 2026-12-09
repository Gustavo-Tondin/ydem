import { test, after } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { socketDir } from "../../src/core/kit/socket.js";

const tmp = mkdtempSync(join(tmpdir(), "socket-"));
after(() => (delete process.env.CONTROL_SOCKET, rmSync(tmp, { recursive: true })));
const use = (dir) => (process.env.CONTROL_SOCKET = join(tmp, dir, "control.sock"));

test("creates a private folder for the socket", () => {
  use("ok");
  assert.equal(socketDir(), join(tmp, "ok"));
});

test("refuses a symlink or a folder others can open", () => {
  mkdirSync(join(tmp, "real"), { mode: 0o700 });
  symlinkSync(join(tmp, "real"), join(tmp, "link"));
  use("link");
  assert.throws(socketDir, /unsafe control folder/);
  mkdirSync(join(tmp, "open"));
  chmodSync(join(tmp, "open"), 0o755);
  use("open");
  assert.throws(socketDir, /unsafe control folder/);
});
