// The window's IPC, one file per core module it serves. Each `register(ipc, c)` adds its handlers;
// `c` is the window's project as openProject keeps it (src/main/app.js): `root`, `web`, `win`, `port`,
// `s` (structure.js), `history`, `shown`, `variation`, `made`, and `read`, `writable`, `wrote`,
// `put`, `step`, `keep`, `progress`, `pause`/`resume` (the watcher), `reopen(dir)`. Fields change
// with `reopen` and `reset`: a handler reads them at each call.
import * as canvas from "./canvas.js";
import * as check from "./check.js";
import * as components from "./components.js";
import * as convert from "./convert.js";
import * as design from "./design.js";
import * as document from "./document.js";
import * as exports from "./export.js";
import * as fonts from "./fonts.js";
import * as history from "./history.js";
import * as organize from "./organize.js";
import * as sheets from "./sheets.js";
import * as tokens from "./tokens.js";
import * as window from "./window.js";

export const register = (ipc, c) => {
  for (const m of [canvas, check, components, convert, design, document, exports, fonts, history, organize, sheets, tokens, window]) m.register(ipc, c);
};

// A handler whose failure goes back to the editor as {error}.
export const attempt = (f) => async (...args) => {
  try {
    return await f(...args);
  } catch (e) {
    return { error: e.message };
  }
};
