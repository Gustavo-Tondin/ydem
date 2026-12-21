// The window itself: its layout (ui.json), its name and buttons, its own buttons, and a state forced
// on the canvas through the DevTools Protocol.
import { productName } from "../../core/kit/index.js";
import { windowButtons } from "../system/window-buttons.js";
import { windowRadius } from "../system/window-radius.js";
import { readUi, writeUi } from "../store.js";

export function register(ipc, c) {
  const { win } = c;
  ipc.handle("get-ui", readUi);
  ipc.handle("set-ui", (_event, { left, right, split, vars }) => writeUi({ left, right, split, vars }));
  ipc.handle("get-info", async () => ({ name: productName, project: c.base(), radius: windowRadius(), buttons: await windowButtons() }));
  // The window as it is on screen, for the picker's dropper: {width, height, data: BGRA}, in device px.
  ipc.handle("capture", async () => {
    const image = await win.webContents.capturePage();
    const scaleFactor = Math.max(...image.getScaleFactors());
    return { ...image.getSize(scaleFactor), data: image.toBitmap({ scaleFactor }) };
  });
  ipc.on("window", (_event, action) => {
    if (action === "close") win.close();
    else if (action === "minimize") win.minimize();
    else if (action === "maximize") win.isMaximized() ? win.unmaximize() : win.maximize();
  });
  // A component's state seen on the canvas (D23): a pseudo-class (":hover") forced on the elements
  // at `path` of the frames of page `src` (all its widths) through the editor window's DevTools
  // Protocol, null takes it off; only on screen. Forcings queue: one at a time.
  const dbg = win.webContents.debugger;
  let forcing = Promise.resolve(), asked = false;
  dbg.on("message", (_event, method) => method === "DOM.documentUpdated" && (asked = false));
  const force = async ({ src, path, state }) => {
    const cdp = (method, params) => dbg.sendCommand(method, params);
    try {
      if (!dbg.isAttached()) (asked = false), dbg.attach("1.3");
    } catch (e) {
      throw new Error(`cannot force ${state ?? "the state off"}: ${e.message} (DevTools open on the editor?)`);
    }
    if (!asked) await cdp("DOM.enable"), await cdp("CSS.enable"), await cdp("DOM.getDocument", { depth: 0 }), (asked = true);
    const { result } = await cdp("Runtime.evaluate", { objectGroup: "force", expression: `[...document.querySelectorAll("iframe")]
      .filter((f) => f.dataset.src === ${JSON.stringify(src)})
      .map((f) => ${JSON.stringify(path)}.reduce((e, i) => e?.children[i], f.contentDocument?.documentElement)).filter(Boolean)` });
    const { result: items } = await cdp("Runtime.getProperties", { objectId: result.objectId, ownProperties: true });
    for (const { name, value } of items) if (/^\d+$/.test(name)) {
      const { nodeId } = await cdp("DOM.requestNode", { objectId: value.objectId });
      await cdp("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: state ? [state.slice(1)] : [] });
    }
    await cdp("Runtime.releaseObjectGroup", { objectGroup: "force" });
  };
  ipc.handle("force-state", (_event, call) => (forcing = forcing.catch(() => {}).then(() => force(call))));
}
