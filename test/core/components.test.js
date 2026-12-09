import { test } from "node:test";
import assert from "node:assert/strict";
import { describe } from "../../src/core/sheets/components.js";

test("describe: the note without the name and the vars", () => {
  assert.deepEqual(describe("icon: a glyph as a mask · vars: --icon, --icon-size", "icon"), { note: "a glyph as a mask", vars: ["--icon", "--icon-size"] });
  assert.deepEqual(describe("square button", "icon-btn"), { note: "square button", vars: [] });
});
