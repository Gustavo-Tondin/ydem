// Electron entry: the editor's own interface in fixed states, captured, for a change that must not
// show (a refactor): each state starts from the fixture as it is and the editor opened again
// (`fresh` of the smoke's helpers), the light theme set, the pointer moved off, then one capture.
// `--out <dir>`: the PNGs and env.json (session, window, Electron, commit). `--base <dir>`: the
// same run compared with those PNGs, pixel by pixel (`diffBitmaps`, 2 levels of 255); exits 1 when the
// environment or a state differs, with the state, its pixels and a map in --out. `--styles`: also the
// computed style of every element of the editor (and its ::before/::after with content), per state, in
// <state>.styles.gz, compared with the base's when it has them: a change no pixel shows still counts.
// The comparison leaves the custom properties out: a variable shows in the properties that read it,
// and its name is no style (the tokens renamed to roles in 0.116.3 changed no property).
// The working copy sits at a fixed place (the Export dialog shows its path), deleted at the start
// and the end (Chromium writes its profile again on the way out: a user-data folder may stay).
// Usage: electron test/ui-shots.js --out <dir> [--base <dir>] (npm run shots, X11 with no display)
import { app, nativeImage, nativeTheme } from "electron";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { diffBitmaps } from "../src/core/kit/pixel-diff.js";
import { createTabs } from "../src/main/tabs.js";
import { helpers, wait } from "./smoke/helpers.js";

const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? resolve(process.env.INIT_CWD ?? ".", args[args.indexOf(name) + 1]) : null);
const [out, base] = [opt("--out"), opt("--base")];
const styles = args.includes("--styles");
// GPU raster antialiases the edges of a scaled frame by tile, tens of pixels a run apart; the CPU raster, a few.
app.disableHardwareAcceleration();
const fixtures = resolve(import.meta.dirname, "fixtures");
const work = join(tmpdir(), `${JSON.parse(readFileSync(resolve(import.meta.dirname, "../package.json"), "utf8")).productName}-shots`);

// A pixel differs when a channel moves more than 2 of 255: the CPU raster still antialiases a few
// rounded corners one or two levels apart between runs (measured, docs/historico.md).
const FUZZ = 2.5 / (Math.SQRT2 * 255);
// What has to match for two runs to be compared.
const SAME = ["session", "wayland", "gpu", "size", "electron"];

// The states: what each one does after `fresh` (`bare`: with nothing selected).
const tab = (label) => `[...document.querySelectorAll(".panel__tab")].find((b) => b.textContent.trim() === ${JSON.stringify(label)})`;
const STATES = [
  ["canvas", { bare: true }],
  ["text", {}],
  ["container", { go: async (t) => (t.send({ type: "keyDown", keyCode: "Escape" }), await wait(100)) }],
  ["page", { bare: true, go: async (t) => {
    await t.tap('.plate__name');
    await t.until(`document.querySelector('.style [data-section="Page"] [data-head="title"]')?.value`);
  } }],
  ["layers", { go: async (t) => t.tap('.panel__action[aria-label="Expand all"]') }],
  ["components", { bare: true, go: async (t) => (await t.at(tab("Components")), await t.until('document.querySelector(".components")')) }],
  ["assets", { bare: true, go: async (t) => (await t.at(tab("Assets")), await t.until('document.querySelector("nav.panel [data-table]")')) }],
  ["variables", { bare: true, go: async (t) => {
    await t.at(tab("Assets"));
    await t.until('document.querySelector("nav.panel [data-table]")');
    await t.tap("nav.panel [data-table]");
    await t.until('document.querySelector(".vars [data-cell]")');
  } }],
  ["frame-menu", { bare: true, go: async (t) => {
    const p = await t.js(`(() => { const r = document.querySelector('.frame .frame__hit').getBoundingClientRect(); return { x: Math.round(r.left + 20), y: Math.round(r.top + 20) }; })()`);
    t.send({ type: "mouseDown", ...p, button: "right", clickCount: 1 });
    t.send({ type: "mouseUp", ...p, button: "right", clickCount: 1 });
    await t.until('document.querySelector(".ctx:popover-open")');
  } }],
  ["dock-menu", { bare: true, go: async (t) => (await t.tap(".dock__caret"), await t.until('document.querySelector("#dock-tools:popover-open")')) }],
  ["code", { go: async (t) => (await t.at(tab("Code")), await t.until('document.querySelector("[data-code] .code__line")')) }],
  ["export", { bare: true, go: async (t) => {
    await t.tap("[data-folder-menu]");
    await t.until('document.querySelector("#folder-menu").matches(":popover-open") && !document.querySelector("[data-export]").disabled');
    await t.tap("[data-export]");
    await t.until('document.querySelector("[data-export-dialog]").open && document.querySelector("[data-export-to]").textContent');
  } }],
  ["organize", { bare: true, go: async (t) => {
    await t.tap("[data-folder-menu]");
    await t.until('document.querySelector("#folder-menu").matches(":popover-open") && !document.querySelector("[data-organize-menu]").disabled');
    await t.tap("[data-organize-menu]");
    await t.until('document.querySelector("[data-organize] .tokens__note")');
  } }],
  ["dark", { dark: true }],
  // A Style's edit (StyleEdit, its own section.style), Fluid on: the rows with the width's pick. The
  // fixture has no Style: one of text goes into the working copy's styles.css first.
  ["style-edit", { bare: true, go: async (t) => {
    const file = join(work, "projeto", "styles.css"), css = readFileSync(file, "utf8");
    writeFileSync(file, css.replace(/\}\s*$/, "\n    .body-text {\n        font-size: 1.25rem;\n        line-height: 1.5;\n    }\n}\n"));
    await t.at(tab("Assets"));
    await t.until('document.querySelector(\'[data-style-row="body-text"]\')');
    await t.at('document.querySelector(\'[data-style-row="body-text"]\')');
    await t.until('document.querySelector(\'[data-style-edit="body-text"] [data-fluid]\')');
    await t.at('document.querySelector(\'[data-style-edit="body-text"] [data-fluid]\')');
    await t.until('document.querySelector(\'[data-fluid-row="1"] input\')');
  } }],
  ["convert", { bare: true, go: async (t) => {
    const dir = join(work, "exemplo");
    cpSync(join(fixtures, "site-exemplo"), dir, { recursive: true });
    await t.project.open(dir);
    await t.until('document.querySelector(".canvas")?.dataset.fitted === "true" && fs.length && fs.every(({ d }) => d?.readyState === "complete") && document.querySelector("[data-view-only]")', 15000);
  } }],
  // The design canvas of site-desenho: its row opens the world, a frame's name selects the frame.
  ["drawing", { bare: true, go: async (t) => {
    const dir = join(work, "desenho"), file = ".ydem/design/explore.html";
    cpSync(join(fixtures, "site-desenho"), dir, { recursive: true });
    await t.project.open(dir);
    await t.until(`document.querySelector('.panel__row--canvas[data-file="${file}"]')`, 15000);
    await t.js(`document.querySelector('.panel__row--canvas[data-file="${file}"]').click()`);
    await t.until(`document.querySelector(".canvas").dataset.canvas === "${file}" && document.querySelector(".canvas").dataset.fitted === "true" && fs.length && fs.every(({ d }) => d?.readyState === "complete")`, 15000);
    await t.tap('.design__name[data-index="1"]');
  } }],
];

// A capture once the window stops changing. The plane keeps `will-change: transform`, so its frames
// stay rastered at the scale they had when they loaded (timing, not state): first the pulse the
// canvas gives after a zoom (`.is-fresh`, platform-gotchas) once the window is settled (two
// captures in a row, 300 ms apart, the same), then settled again.
const settle = async (t) => {
  let last = null;
  for (const t0 = Date.now(); Date.now() - t0 < 15000; ) {
    await wait(300);
    await t.painted();
    const shot = await t.win.webContents.capturePage();
    if (last?.toBitmap().equals(shot.toBitmap())) return shot;
    last = shot;
  }
  throw new Error("the window never stopped changing");
};
const pulse = (t) => t.js('(() => { const p = document.querySelector(".canvas__plane"); if (p && !p.classList.contains("is-fresh")) p.classList.add("is-fresh"), requestAnimationFrame(() => requestAnimationFrame(() => p.classList.remove("is-fresh"))); })()');
const still = async (t) => (await settle(t), await pulse(t), settle(t));

// Every element's computed style, keyed by its place in the tree (tag and index, no class); the
// server's port, which changes each run, out of the url()s.
const DUMP = `(() => {
  const at = (e) => { const p = []; for (; e.parentElement; e = e.parentElement) p.unshift(e.localName + ":" + [...e.parentElement.children].indexOf(e)); return p.join(">"); };
  const all = (cs) => Array.from(cs, (p) => p + ":" + cs.getPropertyValue(p)).join(";").replaceAll(location.host, "host");
  const out = {};
  for (const e of document.querySelectorAll("*")) {
    out[at(e)] = all(getComputedStyle(e));
    for (const pe of ["::before", "::after"]) { const cs = getComputedStyle(e, pe); if (cs.content !== "none") out[at(e) + pe] = all(cs); }
  }
  return JSON.stringify(out);
})()`;
// The elements and properties that differ, at most `max` lines.
const styleDiff = (a, b, max = 12) => {
  const lines = [];
  const props = (s) => new Map(s.split(";").map((d) => [d.slice(0, d.indexOf(":")), d.slice(d.indexOf(":") + 1)]));
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (a[k] === b[k]) continue;
    if (!a[k] || !b[k]) { lines.push(`${k}: ${a[k] ? "gone" : "new"}`); continue; }
    const [x, y] = [props(a[k]), props(b[k])];
    for (const [p, v] of y) if (!p.startsWith("--") && x.get(p) !== v) lines.push(`${k} ${p}: ${x.get(p)} → ${v}`);
  }
  return { count: lines.length, text: lines.slice(0, max).join("\n    ") };
};

async function main() {
  if (!out) throw new Error("usage: ui-shots --out <dir> [--base <dir>]");
  mkdirSync(out, { recursive: true });
  rmSync(work, { recursive: true, force: true });
  const root = join(work, "projeto");
  cpSync(join(fixtures, "site-formato"), root, { recursive: true });
  const userData = join(work, "user-data");
  mkdirSync(userData);
  app.setPath("userData", userData);
  process.env.CONTROL_SOCKET = join(userData, "control.sock");
  nativeTheme.themeSource = "light";
  const project = await createTabs({ show: false }).open(root);
  const win = { webContents: project.web, getContentSize: () => project.win.getContentSize() };
  const t = helpers({ win, out, args, project, root, original: join(fixtures, "site-formato"), userData });
  // A point inside the element, scrolled into view first: `at(q)` clicks it.
  t.at = async (q) => (t.click(await t.js(`(() => { const e = ${q}; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`)), await wait(150));
  await t.until('document.querySelector(".canvas")?.dataset.fitted === "true" && fs.length && fs.every(({ d }) => d?.readyState === "complete")', 15000);
  t.fitted = await t.view();
  t.target = await t.aim();

  const commit = spawnSync("git", ["describe", "--always", "--dirty"], { cwd: import.meta.dirname, encoding: "utf8" }).stdout.trim();
  const env = { session: process.env.XDG_SESSION_TYPE ?? "", wayland: !!process.env.WAYLAND_DISPLAY, gpu: app.getGPUFeatureStatus().gpu_compositing, size: win.getContentSize().join("×"), electron: process.versions.electron, commit };
  writeFileSync(join(out, "env.json"), JSON.stringify(env, null, 2) + "\n");
  const want = base && JSON.parse(readFileSync(join(base, "env.json"), "utf8"));
  const off = want ? SAME.filter((k) => want[k] !== env[k]) : [];
  if (off.length) return console.log(`env differs from the base: ${off.map((k) => `${k} ${env[k]} (base ${want[k]})`).join(" · ")}`), 1;

  let bad = 0;
  for (const [name, { bare, dark, go }] of STATES) {
    nativeTheme.themeSource = dark ? "dark" : "light";
    await t.fresh(bare ? async () => {} : undefined);
    await go?.(t);
    t.send({ type: "mouseMove", x: 1, y: 1 });
    const shot = await still(t);
    writeFileSync(join(out, `${name}.png`), shot.toPNG());
    let restyled = 0;
    if (styles) {
      const now = await t.js(DUMP);
      writeFileSync(join(out, `${name}.styles.gz`), gzipSync(now));
      const file = base && join(base, `${name}.styles.gz`);
      if (file && existsSync(file)) {
        const { count, text } = styleDiff(JSON.parse(gunzipSync(readFileSync(file))), JSON.parse(now));
        if (count) (restyled = count), console.log(`styles: ${name} · ${count} DIFFER\n    ${text}`);
      }
    }
    if (!base) { console.log(`shot: ${name}`); continue; }
    const file = join(base, `${name}.png`);
    const was = existsSync(file) ? nativeImage.createFromPath(file) : null;
    const [a, b] = [was?.getSize(), shot.getSize()];
    if (!was || a.width !== b.width || a.height !== b.height) { bad++; console.log(`shot: ${name} · ${was ? `size ${b.width}×${b.height}, base ${a.width}×${a.height}` : "NOT IN THE BASE"}`); continue; }
    const { exact, fuzzy, map } = diffBitmaps(was.toBitmap(), shot.toBitmap(), FUZZ);
    if (fuzzy || restyled) bad++;
    if (fuzzy) writeFileSync(join(out, `${name}-diff.png`), nativeImage.createFromBitmap(map, b).toPNG());
    console.log(`shot: ${name} · ${fuzzy ? `${fuzzy} px DIFFER` : "0 px"}${exact && !fuzzy ? ` (${exact} px within 2 levels)` : ""}`);
  }
  nativeTheme.themeSource = "system";
  rmSync(work, { recursive: true, force: true });
  if (base) console.log(bad ? `${bad} of ${STATES.length} states differ` : `${STATES.length} states, 0 px`);
  return bad ? 1 : 0;
}

app.whenReady()
  .then(main)
  .then((code) => app.exit(code))
  .catch((err) => (console.error(err), app.exit(1)));
