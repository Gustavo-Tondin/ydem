import { BrowserWindow, net, session } from "electron";
import { VIEWPORT, fitHeight } from "../core/format/index.js";
import { probe } from "./probe.js";
import { CSP } from "./server.js";

// A file:// render (the converter reading a site from disk) goes through a session of its own
// whose file protocol adds the CSP the server sends: no script of a project runs there either.
// `served`: url → the HTML a render gives in place of that file (the converter's page as its
// scripts left it).
let files;
const served = new Map();
const fileSession = () => {
  if (files) return files;
  files = session.fromPartition("render-files");
  files.protocol.handle("file", async (req) => {
    if (served.has(req.url)) return new Response(served.get(req.url), { headers: { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": CSP } });
    const r = await net.fetch(req, { bypassCustomProtocolHandlers: true });
    const headers = new Headers(r.headers);
    headers.set("Content-Security-Policy", CSP);
    return new Response(r.body, { status: r.status, headers });
  });
  return files;
};

// Waits for fonts and images, at most 5 s; lazy images load now (the capture shows the
// whole page). Returns the images still loading.
const settled = `(async () => {
  const imgs = [...document.images];
  // What each image had, for a snapshot of the DOM (the converter's) to put back.
  window.__lazy ??= new Map();
  for (const i of imgs) window.__lazy.has(i) || window.__lazy.set(i, i.getAttribute("loading")), (i.loading = "eager");
  const loaded = (i) => i.complete || new Promise((r) => (i.addEventListener("load", r), i.addEventListener("error", r)));
  await Promise.race([Promise.all([document.fonts.ready, ...imgs.map(loaded)]), new Promise((r) => setTimeout(r, 5000))]);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return imgs.filter((i) => !i.complete).map((i) => i.getAttribute("src"));
})()`;

// Scrolls through the page once, like a visitor, so scroll-triggered reveals show up in a
// full-page capture; then back to the top with the transitions finished (at most 3 s).
const visited = `(async () => {
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight)
    (scrollTo({ top: y, behavior: "instant" }), await frame());
  scrollTo({ top: 0, behavior: "instant" });
  await frame();
  const moving = document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => {}));
  await Promise.race([Promise.all(moving), new Promise((r) => setTimeout(r, 3000))]);
})()`;

// `opts.css` for a design canvas's frame at `path` ([1, i], framesOf's): alone at 0,0, the others hidden.
export const alone = (path) => ((n) => `body > :not(:nth-child(${n})) { display: none !important } body > :nth-child(${n}) { left: 0 !important; top: 0 !important }`)(path[1] + 1);

// Tallest window a render opens; longer pages are cut there.
const MAX_HEIGHT = 16000;

// Renders `url` off screen at `width`, as tall as the page (same rule as a canvas frame),
// runs `fn({run, capture, pdf, dbg, height, scrolls, full, fixed, errors, pending})` and closes the window.
// `run(kind, opts)` calls `probe` in the page; `capture(rect?)` returns a PNG buffer of
// the whole page (`full` px tall, even when it scrolls inside) or of `rect`; `dbg` is the
// attached webContents.debugger. `opts.session`: the window's session (else the default, or the
// file one for file://); `opts.html`: for a file:// url, the HTML served in place of the file;
// `opts.offline`: no WebRTC outside the session's proxy (the converter's run of a site's scripts).
// `opts.height`: Height Fixed (H3), the window that tall and the page cut there (`full` is it).
// `opts.css`: a user stylesheet put on the page before it is measured (a design canvas's frame
// alone, src/main/control.js); the file does not change, and `rules` leaves it out (not regular).
// Scrollbars are hidden: a page screenshot has none, and they would eat 15 px of width.
export async function render(url, width, fn, opts = {}) {
  const win = new BrowserWindow({
    width, height: VIEWPORT, show: false, useContentSize: true, enableLargerThanScreen: true,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, offscreen: true, backgroundThrottling: false,
      ...(url.startsWith("file:") && { session: fileSession() }), ...(opts.session && { session: opts.session }) },
  });
  if (opts.html !== undefined) served.set(url, opts.html);
  if (opts.offline) win.webContents.setWebRTCIPHandlingPolicy("disable_non_proxied_udp");
  const errors = [];
  // The CSP blocks the page's scripts: those refusals are no error of the page.
  win.webContents.on("console-message", (e) => e.level === "error" && !e.message.includes(CSP.split(";")[0]) && errors.push(`${e.message} (${e.sourceId.split("/").pop()}:${e.lineNumber})`));
  const js = (code) => win.webContents.executeJavaScript(code);
  const cdp = (method, params) => win.webContents.debugger.sendCommand(method, params);
  const resize = async (h) => {
    win.setContentSize(width, h);
    await js(`new Promise((r) => { const ok = () => innerHeight === ${h} ? r() : requestAnimationFrame(ok); ok(); })`);
  };
  try {
    // CDP needs a renderer, and the setting only takes effect on the next navigation.
    await win.loadURL("about:blank");
    win.webContents.debugger.attach("1.3");
    await cdp("Emulation.setScrollbarsHidden", { hidden: true });
    await win.loadURL(url);
    if (opts.css) await win.webContents.insertCSS(opts.css, { cssOrigin: "user" });
    await js(settled);
    const scrollHeight = () => js("document.documentElement.scrollHeight");
    let height = opts.height, scrolls = false;
    if (height) await resize(height);
    else {
      const a = await scrollHeight();
      await resize(VIEWPORT + 100);
      ({ height, scrolls } = fitHeight(a, await scrollHeight()));
      await resize(Math.min(height, MAX_HEIGHT));
    }
    await js(visited);
    const pending = await js(settled);
    const full = opts.height ?? Math.min(await scrollHeight(), MAX_HEIGHT);
    return await fn({
      height, scrolls, full, errors, pending, width, fixed: !!opts.height, dbg: win.webContents.debugger,
      run: async (kind, opts) => {
        const r = await js(`(() => { try { return { ok: (${probe})(${JSON.stringify(kind)}, ${JSON.stringify(opts ?? {})}) }; }
          catch (e) { return { error: e.message }; } })()`);
        if (r.error) throw new Error(r.error);
        return r.ok;
      },
      // Electron's printToPDF (the protocol's is not open to the debugger).
      pdf: (options) => win.webContents.printToPDF(options),
      // Beyond the viewport without resizing it, so 100vh stays what the frame shows; `format`
      // png | jpeg | webp, `scale` 1 to 3 (Export of the selection).
      capture: async (rect = { x: 0, y: 0, width, height: full }, { format = "png", scale = 1 } = {}) => {
        const { data } = await cdp("Page.captureScreenshot", { format, ...(format !== "png" && { quality: 92 }), captureBeyondViewport: true, clip: { ...rect, scale } });
        return Buffer.from(data, "base64");
      },
    });
  } finally {
    win.destroy();
    if (opts.html !== undefined) served.delete(url);
  }
}
