import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_BUTTONS, parseButtons } from "../../src/main/system/window-buttons.js";

test("parseButtons: the sides and order of GNOME's button-layout, unknown names dropped", () => {
  assert.deepEqual(parseButtons("'appmenu:minimize,maximize,close'\n"), { left: [], right: ["minimize", "maximize", "close"] });
  assert.deepEqual(parseButtons("close,minimize:appmenu"), { left: ["close", "minimize"], right: [] });
  assert.deepEqual(parseButtons("icon:close"), { left: [], right: ["close"] });
  assert.deepEqual(parseButtons("minimize,spacer,close"), { left: [], right: ["minimize", "close"] });
});

test("parseButtons: no button the bar can draw is the default, never a window without close", () => {
  for (const v of ["", "appmenu:", "':'", null, undefined, "menu:icon"]) assert.deepEqual(parseButtons(v), DEFAULT_BUTTONS);
});
