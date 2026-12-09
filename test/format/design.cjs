// The design canvas (canvas-livre, session 1): how to draw it and what units mean in a frame,
// measured in this Electron. `electron test/format/design.cjs [folder] [--out <dir>]` (folder:
// test/fixtures/site-desenho; its .ydem/design/explore.html). No video output:
// XDG_SESSION_TYPE=x11 WAYLAND_DISPLAY=.
// (a) Render A = one iframe the size of the world inside a plane moved by a transform (the canvas
//     of today); render B = one iframe the size of the screen, the transform on its <body>. Open
//     time, rAF steps and paints per second in pan and zoom, and the text at 100 % and 25 %.
// (b) vw/vh, cqw/cqh and position: fixed in a frame, one line per case; exits 1 when one changes.
// --out writes the captures. Nothing else is written; the pages of (b) are served from memory.
const { app, BrowserWindow } = require("electron");
const { createServer } = require("node:http");
const { readFile, mkdirSync, writeFileSync } = require("node:fs");
const { extname, join, resolve } = require("node:path");

const args = process.argv.slice(process.argv.findIndex((a) => a.endsWith("design.cjs")) + 1);
const outAt = args.indexOf("--out");
const out = outAt >= 0 ? resolve(args.splice(outAt, 2)[1]) : undefined;
const root = resolve(args[0] ?? join(__dirname, "../fixtures/site-desenho"));
const DESIGN = "/.ydem/design/explore.html";
const [W, H] = [1400, 900];

const host = {
  a: `<!DOCTYPE html><html><head><style>
html, body { margin: 0; height: 100%; overflow: hidden; background: #e5e5e5; }
#plane { position: absolute; left: 0; top: 0; }
iframe { display: block; border: 0; }
</style></head><body><div id="plane"><iframe id="f" sandbox="allow-same-origin" src="${DESIGN}"></iframe></div></body></html>`,
  b: `<!DOCTYPE html><html><head><style>
html, body { margin: 0; height: 100%; overflow: hidden; background: #e5e5e5; }
iframe { position: absolute; left: 0; top: 0; width: 100%; height: 100%; border: 0; display: block; }
</style></head><body><iframe id="f" sandbox="allow-same-origin" src="${DESIGN}"></iframe></body></html>`,
};

// (b): frames 400 wide, one per case, side by side in a 1200 × 800 viewport; the probes are absolute,
// so a Fit content frame is as tall as its one 250 px child.
const cases = [
  ["size", "height: 300px; container-type: size"],
  ["inline", "height: 300px; container-type: inline-size"],
  ["fit-size", "container-type: size"],
  ["fit-inline", "container-type: inline-size"],
  ["size-layout", "height: 300px; container-type: size; contain: layout"],
  ["size-paint", "height: 300px; container-type: size; contain: paint"],
  ["fit-layout", "container-type: inline-size; contain: layout"],
  ["transform", "height: 300px; transform: translate(0)"],
  ["paint", "height: 300px; contain: paint"],
  ["plain", "height: 300px"],
];
host.units = `<!DOCTYPE html><html><head><style>
*, ::before, ::after { box-sizing: border-box; margin: 0; }
:root { --pad: 10cqw; }
.fr { position: absolute; top: 100px; width: 400px; overflow: clip; }
.p { position: absolute; left: 0; top: 0; }
.vw { width: 50vw; height: 50vh; }
.cq { width: 50cqw; height: 50cqh; }
.fx { position: fixed; left: 0; top: 0; width: 10px; height: 10px; }
.t-vw { font-size: clamp(10px, 10vw, 1000px); }
.t-cq { font-size: clamp(10px, 10cqw, 1000px); }
.tok { padding-left: var(--pad); }
.in { height: 250px; }
</style></head><body>
${cases.map(([id, css], i) => `<div class="fr" id="${id}" style="left: ${100 + i * 450}px; ${css}"><i class="p vw"></i><i class="p cq"></i><i class="fx"></i><p class="p t-vw">x</p><p class="p t-cq">x</p><p class="p tok">x</p><div class="in"></div></div>`).join("\n")}
</body></html>`;
// A page of the site, no container: cq units fall back to the small viewport.
host.page = (tall) => `<!DOCTYPE html><html><head><style>* { margin: 0; } i { position: absolute; }</style></head><body>
<i id="cq" style="width: 100cqw; height: 100cqh"></i><i id="vw" style="width: 100vw; height: 100vh"></i><i id="sv" style="width: 100svw; height: 100svh"></i>
${tall ? '<div style="height: 3000px"></div>' : ""}</body></html>`;

const TYPES = { ".html": "text/html", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const mem = { "/__a.html": host.a, "/__b.html": host.b, "/__units.html": host.units, "/__page.html": host.page(false), "/__tall.html": host.page(true) }[path];
  if (mem) return res.writeHead(200, { "content-type": "text/html" }), res.end(mem);
  const file = join(root, path);
  if (!file.startsWith(root)) return res.writeHead(403), res.end();
  readFile(file, (err, data) => (err ? (res.writeHead(404), res.end()) : (res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }), res.end(data))));
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const windowAt = (width, height) => new BrowserWindow({ show: false, width, height, useContentSize: true, webPreferences: { offscreen: true } });

// In the host window: the view (x, y, z) and its gestures. A moves #plane; B the iframe's <body>
// (a style the editor would put, never written). will-change: transform while moving; fresh() lets
// go of it for two frames, so the layer is drawn again at the new scale (as Canvas.svelte does).
const driver = (mode) => `(async () => {
  const f = document.getElementById("f"), doc = f.contentDocument;
  await doc.fonts.ready;
  const B = ${mode === "b"};
  if (B) doc.documentElement.style.overflow = "hidden";
  const t = B ? doc.body : document.getElementById("plane");
  t.style.transformOrigin = "0 0"; t.style.willChange = "transform";
  const frames = [...doc.body.children].filter((e) => e.tagName !== "STYLE");
  const world = () => ({ w: Math.max(...frames.map((e) => e.offsetLeft + e.offsetWidth)), h: Math.max(...frames.map((e) => e.offsetTop + e.offsetHeight)) });
  if (!B) for (let i = 0; i < 2; i++) { const s = world(); f.style.width = s.w + 100 + "px"; f.style.height = s.h + 100 + "px"; }
  const set = (v) => (t.style.transform = "translate(" + v.x + "px, " + v.y + "px) scale(" + v.z + ")");
  const raf = () => new Promise((r) => requestAnimationFrame(r));
  const fresh = async () => { t.style.willChange = "auto"; await raf(); await raf(); t.style.willChange = "transform"; };
  const s = world(), z = Math.min(${W} / s.w, ${H} / s.h) * 0.95;
  const fit = { x: (${W} - s.w * z) / 2, y: (${H} - s.h * z) / 2, z };
  const drive = (kind, ms, v) => new Promise((done) => {
    let n = 0; const t0 = performance.now();
    const step = (now) => {
      const k = (now - t0) / 300;
      if (kind === "pan") set({ x: v.x + Math.sin(k) * 400, y: v.y + Math.cos(k) * 200, z: v.z });
      else { const z = v.z * Math.exp(Math.sin(k) * 0.7), cx = ${W / 2}, cy = ${H / 2}; set({ x: cx - ((cx - v.x) * z) / v.z, y: cy - ((cy - v.y) * z) / v.z, z }); }
      n++;
      now - t0 < ms ? requestAnimationFrame(step) : (set(v), done(Math.round((n * 1000) / (now - t0))));
    };
    requestAnimationFrame(step);
  });
  // A zoom gesture from v0 to v1 in 20 frames.
  const glide = async (v0, v1) => { for (let i = 1; i <= 20; i++) { const k = i / 20; set({ x: v0.x + (v1.x - v0.x) * k, y: v0.y + (v1.y - v0.y) * k, z: v0.z * Math.pow(v1.z / v0.z, k) }); await raf(); } };
  set(fit); await fresh(); await raf();
  // A frame dragged 200 px past the world's edge and back, ten times: ms per move with the layout
  // it forces. A also resizes its iframe (the whole document is laid out again); B moves the frame.
  const grow = () => {
    const t0 = performance.now(), left = frames[0].style.left;
    for (let i = 0; i < 10; i++) {
      frames[0].style.left = (i % 2 ? 0 : -200) + "px";
      if (!B) f.style.width = s.w + 100 + (i % 2 ? 0 : 200) + "px";
      frames.forEach((e) => e.offsetHeight);
    }
    frames[0].style.left = left;
    return +((performance.now() - t0) / 10).toFixed(1);
  };
  window.__m = { set, fresh, drive, glide, grow, fit, world: s, frames: frames.length };
  return { world: s, fit, frames: frames.length };
})()`;

// Mean |laplacian| of the grey of a BGRA bitmap: higher is sharper.
const sharpness = (bmp, w, h) => {
  const g = (x, y) => { const i = (y * w + x) * 4; return 0.114 * bmp[i] + 0.587 * bmp[i + 1] + 0.299 * bmp[i + 2]; };
  let sum = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) sum += Math.abs(4 * g(x, y) - g(x - 1, y) - g(x + 1, y) - g(x, y - 1) - g(x, y + 1));
  return +(sum / ((w - 2) * (h - 2))).toFixed(2);
};

let failed = 0;
const line = (ok, name, got) => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name.padEnd(66)} ${got}`);
};

app.on("window-all-closed", () => {});
app.whenReady().then(async () => {
  try {
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const base = `http://127.0.0.1:${server.address().port}`;
    const { diffBitmaps } = await import("../../src/core/kit/pixel-diff.js");
    if (out) mkdirSync(out, { recursive: true });
    const shot = async (win, name) => {
      await wait(300);
      const img = await win.webContents.capturePage({ x: 0, y: 0, width: W, height: H });
      if (out) writeFileSync(join(out, `${name}.png`), img.toPNG());
      return img.toBitmap();
    };

    // The design file drawn as a page (no transform), the reference at 100 %.
    const plainWin = windowAt(W, H);
    await plainWin.loadURL(base + DESIGN);
    await plainWin.webContents.executeJavaScript('document.documentElement.style.overflow = "hidden"; document.fonts.ready.then(() => 1)');
    const plain = await shot(plainWin, "plain-100");
    plainWin.destroy();

    console.log(`(a) render: ${W}×${H} window, ${root.split("/").pop()}${DESIGN}`);
    const bitmaps = {};
    for (const run of [1, 2])
      for (const mode of ["a", "b"]) {
        const win = windowAt(W, H);
        win.webContents.setFrameRate(240); // offscreen default is 60
        let paints = 0;
        win.webContents.on("paint", () => paints++);
        const t0 = performance.now();
        await win.loadURL(`${base}/__${mode}.html`);
        const info = await win.webContents.executeJavaScript(driver(mode));
        const open = Math.round(performance.now() - t0);
        const grow = await win.webContents.executeJavaScript("__m.grow()");
        const measure = async (kind, v) => {
          await wait(200);
          paints = 0;
          const t1 = performance.now();
          const steps = await win.webContents.executeJavaScript(`__m.drive("${kind}", 2000, ${v})`);
          return `${steps}/${Math.round((paints * 1000) / (performance.now() - t1))}`;
        };
        const fit = await measure("pan", "__m.fit");
        const zoom = await measure("zoom", "__m.fit");
        const close = await measure("pan", "{ x: 0, y: 0, z: 1 }");
        const zoomClose = await measure("zoom", "{ x: 0, y: 0, z: 1 }");
        // Text: from 25 % to 100 % on the 1st frame, before and after fresh(); then back to 25 %.
        const js = (s) => win.webContents.executeJavaScript(s);
        const q = "{ x: 0, y: 0, z: 0.25 }", one = "{ x: 0, y: 0, z: 1 }";
        await js(`__m.set(${q}), __m.fresh()`);
        await js(`__m.glide(${q}, ${one})`);
        const stale = await shot(win, `${mode}${run}-100-stale`);
        await js("__m.fresh()");
        const sharp = await shot(win, `${mode}${run}-100`);
        await js(`__m.glide(${one}, ${q}).then(() => __m.fresh())`);
        const quarter = await shot(win, `${mode}${run}-25`);
        if (run === 1) bitmaps[mode] = quarter;
        const d = (x) => { const r = diffBitmaps(x, plain, 0.1); return `${r.exact} px (${r.fuzzy} > 10 %)`; };
        console.log(`${mode.toUpperCase()} run ${run}: ${info.frames} frames, world ${info.world.w}×${info.world.h}, fit ${Math.round(info.fit.z * 100)} % · open ${open} ms · a frame past the edge ${grow} ms · rAF/paints per s: pan ${fit} · zoom ${zoom} · pan at 100 % ${close} · zoom at 100 % ${zoomClose}`);
        console.log(`${mode.toUpperCase()} run ${run}: text at 100 % vs the page: right after zooming in ${d(stale)}, sharpness ${sharpness(stale, W, H)} · after fresh ${d(sharp)}, sharpness ${sharpness(sharp, W, H)} (page ${sharpness(plain, W, H)}) · at 25 % sharpness ${sharpness(quarter, W, H)}`);
        win.destroy();
      }
    const ab = diffBitmaps(bitmaps.a, bitmaps.b, 0.1);
    console.log(`A × B at 25 %: ${ab.exact} px differ (${ab.fuzzy} > 10 %)`);

    // (b) units and fixed in a frame, a 1200 × 800 viewport.
    console.log("(b) units in a frame 400 wide (300 tall when Fixed), viewport 1200×800");
    const uw = windowAt(1200, 800);
    await uw.loadURL(`${base}/__units.html`);
    const got = await uw.webContents.executeJavaScript(`(() => {
      const r = (e) => e.getBoundingClientRect(), o = {};
      for (const f of document.querySelectorAll(".fr")) {
        const q = (s) => f.querySelector(s), b = r(f), fx = r(q(".fx"));
        o[f.id] = { h: Math.round(b.height), vw: r(q(".vw")).width + "×" + r(q(".vw")).height, cq: r(q(".cq")).width + "×" + r(q(".cq")).height,
          fixed: fx.left === b.left && fx.top === b.top ? "frame" : fx.left === 0 && fx.top === 0 ? "viewport" : fx.left + "," + fx.top,
          tvw: getComputedStyle(q(".t-vw")).fontSize, tcq: getComputedStyle(q(".t-cq")).fontSize, tok: getComputedStyle(q(".tok")).paddingLeft };
      }
      return o;
    })()`);
    // container-type alone holds no position: fixed (no layout containment since 2022); contain does.
    const want = {
      size: { h: 300, vw: "600×400", cq: "200×150", fixed: "viewport", tvw: "120px", tcq: "40px", tok: "40px" },
      inline: { h: 300, vw: "600×400", cq: "200×400", fixed: "viewport", tvw: "120px", tcq: "40px", tok: "40px" },
      "fit-size": { h: 0, vw: "600×400", cq: "200×0", fixed: "viewport", tvw: "120px", tcq: "40px", tok: "40px" },
      "fit-inline": { h: 250, vw: "600×400", cq: "200×400", fixed: "viewport", tvw: "120px", tcq: "40px", tok: "40px" },
      "size-layout": { h: 300, vw: "600×400", cq: "200×150", fixed: "frame", tvw: "120px", tcq: "40px", tok: "40px" },
      "size-paint": { h: 300, vw: "600×400", cq: "200×150", fixed: "frame", tvw: "120px", tcq: "40px", tok: "40px" },
      "fit-layout": { h: 250, vw: "600×400", cq: "200×400", fixed: "frame", tvw: "120px", tcq: "40px", tok: "40px" },
      transform: { h: 300, vw: "600×400", cq: "600×400", fixed: "frame", tvw: "120px", tcq: "120px", tok: "120px" },
      paint: { h: 300, vw: "600×400", cq: "600×400", fixed: "frame", tvw: "120px", tcq: "120px", tok: "120px" },
      plain: { h: 300, vw: "600×400", cq: "600×400", fixed: "viewport", tvw: "120px", tcq: "120px", tok: "120px" },
    };
    const NAMES = { h: "frame height", vw: "50vw × 50vh", cq: "50cqw × 50cqh", fixed: "position: fixed at 0 0 sits on", tvw: "clamp(10px, 10vw, …)", tcq: "clamp(10px, 10cqw, …)", tok: "--pad: 10cqw on :root, used in the frame" };
    for (const [id, css] of cases)
      for (const k of Object.keys(NAMES)) line(String(got[id][k]) === String(want[id][k]), `${id} (${css}): ${NAMES[k]}`, `${got[id][k]}${String(got[id][k]) === String(want[id][k]) ? "" : ` (want ${want[id][k]})`}`);
    uw.destroy();

    // A page of the site has no container: 100cqw is 100vw there (and with a scrollbar?).
    for (const [page, label] of [["__page", "no scrollbar"], ["__tall", "with a vertical scrollbar"]]) {
      const pw = windowAt(1200, 800);
      await pw.loadURL(`${base}/${page}.html`);
      const p = await pw.webContents.executeJavaScript(`Object.fromEntries(["cq", "vw", "sv"].map((id) => { const b = document.getElementById(id).getBoundingClientRect(); return [id, b.width + "×" + b.height]; }))`);
      line(p.cq === p.sv, `page without container, ${label}: 100cqw × 100cqh = 100svw × 100svh`, `cq ${p.cq} · vw ${p.vw} · svw ${p.sv}`);
      pw.destroy();
    }
    console.log(`electron ${process.versions.electron} · chrome ${process.versions.chrome} · ${failed ? `${failed} failed` : "all ok"}`);
  } catch (e) {
    console.log("ERROR", e);
    failed++;
  }
  server.close();
  app.exit(failed ? 1 : 0);
});
