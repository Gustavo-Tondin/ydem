import { test } from "node:test";
import assert from "node:assert/strict";
import { niriRadius, windowRadius } from "../../src/main/system/window-radius.js";

const files = {
  "/c/config.kdl": `prefer-no-csd
include "./cfg/layout.kdl"
// window-rule { geometry-corner-radius 99; }
/* window-rule {
  geometry-corner-radius 98
} */
include "./cfg/rules.kdl"
layout { gaps 8; }
include "./cfg/late.kdl"
`,
  "/c/cfg/layout.kdl": `layout { focus-ring { width 2; } }\nwindow-rule { geometry-corner-radius 12; }\n`,
  "/c/cfg/rules.kdl": `    window-rule {
        geometry-corner-radius 20 // every window
        clip-to-geometry true
    }
    window-rule {
        match app-id="^steam$"
        geometry-corner-radius 4
    }
`,
  "/c/cfg/late.kdl": `window-rule { background-effect { blur true; } }\ninclude "../config.kdl"\n`,
};
const read = (p) => {
  if (!(p in files)) throw new Error(`ENOENT ${p}`);
  return files[p];
};

test("niriRadius: the last window-rule without match, through includes, comments out", () => {
  assert.equal(niriRadius("/c/config.kdl", read), 20, "12 then 20; the steam rule and the commented ones do not count; a cycle stops");
  assert.equal(niriRadius("/c/cfg/layout.kdl", read), 12);
  assert.equal(niriRadius("/c/cfg/late.kdl", read), 20);
});

test("windowRadius: only under niri, null when the config is missing", () => {
  assert.equal(windowRadius({ NIRI_SOCKET: "/run/niri.sock", NIRI_CONFIG: "/c/config.kdl" }, read), 20);
  assert.equal(windowRadius({ XDG_CURRENT_DESKTOP: "niri", XDG_CONFIG_HOME: "/c-missing" }, read), null);
  assert.equal(windowRadius({ XDG_CURRENT_DESKTOP: "GNOME", NIRI_CONFIG: "/c/config.kdl" }, read), null);
  assert.equal(windowRadius({ XDG_CURRENT_DESKTOP: "niri", XDG_CONFIG_HOME: "/" }, (p) => (p === "/niri/config.kdl" ? files["/c/cfg/layout.kdl"] : read(p))), 12);
});
