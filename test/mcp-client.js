// Drives the MCP server over stdio like an AI client: calls every tool on a fixture and
// fails on empty or wrong answers. The app starts hidden on a private socket, with no window
// (the MCP never opens one by itself), and is closed at the end. With --appimage, the server is the
// packaged app's (`<AppImage> --mcp`). Usage: node test/mcp-client.js <folder> [--out <dir for PNGs>] [--appimage <file>]
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, relative, resolve } from "node:path";
import { instructions } from "../src/mcp/instructions.js";

const args = process.argv.slice(2);
const given = resolve(args[0] ?? "test/fixtures/site-formato");
// Off Wayland (the battery's X11) text renders with other metrics and index.html is 30 px shorter at
// 360: the fixtures run from a copy where site-formato's references are this session's captures
// (test/fixtures/x11-refs, at the same paths); the compares still ask for 0 px.
const x11 = basename(given) === "site-formato" && !(process.env.XDG_SESSION_TYPE === "wayland" && process.env.WAYLAND_DISPLAY);
const copies = x11 && mkdtempSync(join(tmpdir(), "mcp-client-x11-"));
if (copies) cpSync(resolve(given, ".."), copies, { recursive: true }), cpSync(join(copies, "x11-refs"), join(copies, "site-formato"), { recursive: true });
const folder = copies ? join(copies, "site-formato") : given;
// index.html's height at 360 in this session: its reference's.
const tall = readFileSync(join(folder, "img/ref/index-360.png")).readUInt32BE(20);
const out = args.includes("--out") ? resolve(args[args.indexOf("--out") + 1]) : null;
const appimage = args.includes("--appimage") ? resolve(args[args.indexOf("--appimage") + 1]) : null;
const sock = mkdtempSync(join(tmpdir(), "mcp-client-"));
// The server of a session on `dir`, with the app on the private socket.
const serve = (dir) => ({
  ...(appimage ? { command: appimage, args: ["--mcp", dir, "--hidden"] }
    : { command: process.execPath, args: [new URL("../src/mcp/server.js", import.meta.url).pathname, dir, "--hidden"] }),
  env: { ...process.env, CONTROL_SOCKET: join(sock, "control.sock") }, stderr: "inherit",
});
const WIDTHS = [1440, 1024, 768, 540, 360];
if (out) mkdirSync(out, { recursive: true });
// Line of the first `text` in a file of the fixture, as `grep -n` gives it.
const line = (file, text) => readFileSync(join(folder, file), "utf8").split("\n").findIndex((l) => l === text || l.trim() === text) + 1;

const client = new Client({ name: "mcp-client-test", version: "1" });
await client.connect(new StdioClientTransport(serve(folder)));

let pid;
let failed = 0;
const call = async (name, input = {}) => {
  const t0 = performance.now();
  const r = await client.callTool({ name, arguments: input });
  const ms = Math.round(performance.now() - t0);
  return { ...r, ms, text: r.content.filter((c) => c.type === "text").map((c) => c.text).join("\n") };
};
const step = async (label, fn) => {
  try {
    console.log(`ok   ${label}${(await fn()) ?? ""}`);
  } catch (err) {
    failed++;
    console.log(`FAIL ${label}\n     ${err.message.split("\n").join("\n     ")}`);
  }
};
const alive = (p) => { try { return process.kill(p, 0); } catch { return false; } };
const pngWidth = (b64) => Buffer.from(b64, "base64").readUInt32BE(16);
const pngHeight = (b64) => Buffer.from(b64, "base64").readUInt32BE(20);

try { fixture: {
  await step("instructions come with initialize", () => {
    assert.equal(client.getInstructions(), instructions);
    return ` · ${instructions.length} characters`;
  });

  const tools = (await client.listTools()).tools.map((t) => t.name).sort();
  await step(`tools: ${tools.join(" ")}`, () => assert.deepEqual(tools, ["breakpoint", "check", "compare", "component", "open", "page", "project_info", "rename", "rules", "screenshot", "selection", "show", "styles", "tokens", "tree"]));

  // App closed: the MCP starts it with no window; the tools work on the files, off screen.
  const closed = `${folder} is not open in ydem: worked on the files, rendered off screen, no window. To see it on the canvas, offer the user to open it (show or open).`;
  await step("project_info (starts the app, with no window)", async () => {
    const r = await call("project_info");
    assert.ok(!r.isError, r.text);
    pid = Number(r.text.match(/app pid: (\d+)/)[1]);
    assert.match(r.text, /^windows \(0\): none$/m, r.text);
    assert.match(r.text, /^format: clean$/m, r.text);
    assert.ok(r.text.endsWith(`\n${closed}`), r.text);
    assert.match(r.text, /^pages \(2\): index\.html, sobre\.html$/m, r.text);
    assert.match(r.text, /frames \(10\)/);
    assert.match(r.text, /^canvases \(2\): fluxo \.ydem\/canvas\/fluxo\.html: sobre\.html · main \(default\) \.ydem\/canvas\/main\.html: index\.html, sobre\.html$/m, r.text);
    assert.match(r.text, /^references \(1\): img\/ref\/index-360\.png at 4532,0$/m, r.text);
    assert.ok(!r.text.includes("not on a canvas"), r.text);
    assert.match(r.text, /^stylesheets \(3\): components\.css, styles\.css, tokens\.css\nscripts \(0\): none$/m, r.text);
    assert.match(r.text, /^Components canvas \(0 groups\): no components yet$/m, r.text);
    return ` · ${r.ms} ms\n${r.text.replace(/^/gm, "     ")}`;
  });

  await step("app closed: screenshot and selection with no window, the same app after each render", async () => {
    const r = await call("screenshot", { page: "index.html", width: 360 });
    const img = r.content.find((c) => c.type === "image");
    assert.ok(img, r.text);
    assert.equal(pngWidth(img.data), 360);
    assert.ok(r.text.endsWith(closed) && !r.text.includes("wave"), r.text); // no wave: no canvas on screen
    assert.equal((await call("selection")).text, `nothing selected on the canvas\n${closed}`);
    const info = await call("project_info");
    assert.equal(Number(info.text.match(/app pid: (\d+)/)[1]), pid, "the app quit with its last render window");
    assert.match(info.text, /^windows \(0\): none$/m);
  });

  await step("open the session's folder: its window, then no note", async () => {
    const r = await call("open", { folder });
    assert.ok(!r.isError, r.text);
    const info = await call("project_info");
    assert.match(info.text, new RegExp(`^windows \\(1\\): ${folder}$`, "m"), info.text);
    assert.ok(!info.text.includes("is not open"), info.text);
  });

  for (const w of [360, 1440])
    await step(`screenshot index.html ${w}`, async () => {
      const r = await call("screenshot", { page: "index.html", width: w });
      const img = r.content.find((c) => c.type === "image");
      assert.ok(img, r.text);
      assert.equal(pngWidth(img.data), w);
      assert.match(r.text, new RegExp(`^wave on the canvas: index\\.html ${w}$`, "m"), "wave on that frame only");
      assert.match(r.text, new RegExp(`^check: 1 problem at ${w} now; no check of index\\.html at ${w} yet$`, "m"), r.text);
      if (out) writeFileSync(join(out, `mcp-index-${w}.png`), Buffer.from(img.data, "base64"));
      return ` · ${pngWidth(img.data)}×${pngHeight(img.data)} · ${r.ms} ms${r.text ? ` · ${r.text}` : ""}`;
    });

  await step("screenshot sobre.html 1440 selector .card", async () => {
    const r = await call("screenshot", { page: "sobre.html", width: 1440, selector: '[data-name="Cards"] > .card:nth-of-type(3)' });
    const img = r.content.find((c) => c.type === "image");
    assert.ok(img, r.text);
    assert.ok(pngWidth(img.data) < 1440 && pngWidth(img.data) > 100, `width ${pngWidth(img.data)}`);
    assert.match(r.text, /^wave on the canvas: sobre\.html 1440$/m, "wave on that frame only");
    if (out) writeFileSync(join(out, "mcp-sobre-card.png"), Buffer.from(img.data, "base64"));
    return ` · ${pngWidth(img.data)}×${pngHeight(img.data)} · ${r.text}`;
  });

  await step("screenshot with state: the hovered and the active .btn differ from the normal one, which is stable", async () => {
    const shot = async (state) => (await call("screenshot", { page: "sobre.html", width: 1440, selector: ".btn", ...(state && { state }) })).content.find((c) => c.type === "image").data;
    const [normal, again, hover, active] = [await shot(), await shot(), await shot(":hover"), await shot(".is-active")];
    assert.equal(normal, again, "two plain captures are the same bytes");
    assert.notEqual(hover, normal, "opacity 0.85 on :hover");
    assert.notEqual(active, normal, "underline on .is-active");
    assert.notEqual(active, hover);
    const bad = await call("screenshot", { page: "sobre.html", width: 1440, state: ":hover" });
    assert.ok(bad.isError && /state needs the selector/.test(bad.text), bad.text);
  });

  await step("screenshot sobre.html 900 (width not on the canvas): wave on all its frames", async () => {
    const r = await call("screenshot", { page: "sobre.html", width: 900 });
    assert.match(r.text, /^wave on the canvas: sobre\.html 1440, sobre\.html 1024, sobre\.html 768, sobre\.html 540, sobre\.html 360$/m);
    return ` · ${r.text}`;
  });

  await step('screenshot index.html 1440 clip "100 200 300 150"', async () => {
    const r = await call("screenshot", { page: "index.html", width: 1440, clip: "100 200 300 150" });
    const img = r.content.find((c) => c.type === "image");
    assert.deepEqual([pngWidth(img.data), pngHeight(img.data)], [300, 150], r.text);
    if (out) writeFileSync(join(out, "mcp-index-clip.png"), Buffer.from(img.data, "base64"));
  });

  await step("screenshot clip past the right edge is cut to the page, with a note", async () => {
    const r = await call("screenshot", { page: "index.html", width: 1440, clip: "1300 0 300 100" });
    const img = r.content.find((c) => c.type === "image");
    assert.deepEqual([pngWidth(img.data), pngHeight(img.data)], [140, 100], r.text);
    assert.match(r.text, /clip cut to the page: 140×100 at 1300,0/);
  });

  // index.html follows the viewport height: a shorter window would lay it out differently.
  await step("screenshot maxHeight 600 = clip 0 0 1440 600 (the layout does not change)", async () => {
    const png = async (input) => Buffer.from((await call("screenshot", { page: "index.html", width: 1440, ...input })).content[0].data, "base64");
    const [cut, clip] = [await png({ maxHeight: 600 }), await png({ clip: "0 0 1440 600" })];
    assert.equal(pngHeight(cut.toString("base64")), 600);
    assert.ok(cut.equals(clip), "maxHeight and clip captures differ");
  });

  await step("compare index.html 360 × its own capture: 0 px", async () => {
    const r = await call("compare", { page: "index.html", width: 360, image: "img/ref/index-360.png" });
    assert.ok(!r.isError, r.text);
    assert.match(r.text, new RegExp(`: 360×${tall} compared\ndiffer at 0 %: 0 px \\(0\\.00 %\\)\ndiffer at 10 %: 0 px \\(0\\.00 %\\)\nregions at 10 %: none$`));
    return ` · ${r.ms} ms`;
  });

  await step("compare × a cropped copy with a 20×10 rectangle: 200 px and a size note", async () => {
    const r = await call("compare", { page: "index.html", width: 360, image: "img/ref/index-360-alterada.png" });
    assert.match(r.text, /: 360×900 compared\ndiffer at 0 %: 200 px \(0\.06 %\)\ndiffer at 10 %: 200 px /, r.text);
    assert.match(r.text, new RegExp(`sizes differ: page 360×${tall}, image 360×900`));
    assert.match(r.text, /^regions at 10 % \(1\):\n  \[\d+,\d+,20,10\] 200 px · 100 % of the box$/m, r.text);
    const map = r.content.find((c) => c.type === "image");
    assert.deepEqual([pngWidth(map.data), pngHeight(map.data)], [360, 900]);
    if (out) writeFileSync(join(out, "mcp-compare-map.png"), Buffer.from(map.data, "base64"));
    return ` · ${r.ms} ms\n${r.text.replace(/^/gm, "     ")}`;
  });

  await step("compare with no page: every reference against the frame beside it", async () => {
    const r = await call("compare", {});
    assert.ok(!r.isError, r.text);
    assert.match(r.text, new RegExp(`^1 references on the canvas:\n\nindex\\.html at 360 × img/ref/index-360\\.png: 360×${tall} compared\ndiffer at 0 %: 0 px`), r.text);
    assert.ok(!r.content.some((c) => c.type === "image"), "no maps");
    return ` · ${r.ms} ms`;
  });

  await step("tree index.html 360", async () => {
    const r = await call("tree", { page: "index.html", width: 360, depth: 3 });
    assert.match(r.text, new RegExp(`^body\\.page \\[0,0,360,${tall}\\]`));
    assert.match(r.text, /h1\.title \[\d+,\d+,\d+,\d+\] "Uma página para o canvas\."/);
    return ` · ${r.text.split("\n").length} lines\n${r.text.split("\n").slice(0, 6).join("\n").replace(/^/gm, "     ")}`;
  });

  await step("rules .btn: file:line of the rule", async () => {
    const r = await call("rules", { page: "index.html", width: 1440, selector: ".btn" });
    assert.match(r.text, /^3 elements match \.btn;/, r.text);
    assert.ok(r.text.includes(`\ncomponent .btn · components.css:${line("components.css", ".btn {")}\n`), r.text);
    return ` · ${r.ms} ms\n${r.text.replace(/^/gm, "     ")}`;
  });

  await step("rules with state: :hover forced and a class put on, a bad state refused", async () => {
    const hover = await call("rules", { page: "sobre.html", width: 1440, selector: ".btn", state: ":hover" });
    assert.match(hover.text, /^rules of \.btn with :hover forced, highest priority first:$/m, hover.text);
    assert.match(hover.text, new RegExp(`^component \\.btn:hover · components\\.css:${line("components.css", ".btn:hover {")}\n  opacity: 0\\.85$`, "m"), hover.text);
    const plain = await call("rules", { page: "sobre.html", width: 1440, selector: ".btn" });
    assert.ok(!plain.text.includes(".btn:hover") && !plain.text.includes("is-active"), plain.text);
    const cls = await call("rules", { page: "sobre.html", width: 1440, selector: ".btn", state: ".is-active" });
    assert.match(cls.text, /with class is-active put on/, cls.text);
    assert.match(cls.text, new RegExp(`^component \\.btn\\.is-active · components\\.css:${line("components.css", ".btn.is-active {")}\n  text-decoration: underline$`, "m"), cls.text);
    const bad = await call("rules", { page: "sobre.html", width: 1440, selector: ".btn", state: "hover" });
    assert.ok(bad.isError && /state is a pseudo-class/.test(bad.text), bad.text);
  });

  await step("rules: the style attribute beats the component variable", async () => {
    const r = await call("rules", { page: "index.html", width: 1440, selector: '[data-name="Hero"] .btn' });
    assert.match(r.text, /^own style=""\n  --btn-bg: var\(--color-accent\) = #f74b2a$/m, r.text);
    assert.match(r.text, /^  --btn-bg: var\(--color-primary\) · loses to own style=""$/m, r.text);
  });

  await step("rules: planted conflict .card × .card--destaque", async () => {
    const r = await call("rules", { page: "index.html", width: 1440, selector: ".card--destaque" });
    const at = `components.css:${line("components.css", ".card--destaque {")}`;
    assert.match(r.text, new RegExp(`^component \\.card--destaque · ${at}\n  --card-border: var\\(--color-accent\\) = #f74b2a\n  --card-pad: 2.5rem$`, "m"), r.text);
    assert.ok(r.text.includes(`  --card-border: var(--color-surface) · loses to component .card--destaque (${at})`), r.text);
    assert.ok(r.text.includes(`  --card-pad: 2rem · loses to component .card--destaque (${at})`), r.text);
    return `\n${r.text.replace(/^/gm, "     ")}`;
  });

  // The element's own <style>@scope: its :scope rule is a rule of the page, at the line of the page.
  await step("rules on an element with <style>@scope: the :scope rule of the page, the @media only where it applies", async () => {
    const at = `index.html:${line("index.html", "                :scope { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.5rem; }")}`;
    const narrow = await call("rules", { page: "index.html", width: 360, selector: '[data-name="Cards"]' });
    const media = `own @media (width <= 360px) :scope · index.html:${line("index.html", "                @media (width <= 360px) { :scope { grid-template-columns: 1fr; } }")}`;
    assert.ok(narrow.text.includes(`${media}\n  grid-template-columns: 1fr\nown :scope · ${at}\n`), narrow.text);
    assert.ok(narrow.text.includes(`  grid-template-columns: repeat(3, 1fr) · loses to ${media.replace(" · ", " (")})`), narrow.text);
    const wide = await call("rules", { page: "index.html", width: 1440, selector: '[data-name="Cards"]' });
    assert.ok(wide.text.includes(`\nown :scope · ${at}\n  display: grid\n  grid-template-columns: repeat(3, 1fr)\n  gap: 1.5rem\n`), wide.text);
    assert.ok(!wide.text.includes("@media"), wide.text);
  });

  await step("rules .title: inherited color, not the font it overrides", async () => {
    const r = await call("rules", { page: "index.html", width: 1440, selector: ".title" });
    const body = `inherited from body.page · Style .page · styles.css:${line("styles.css", ".page {")}`;
    assert.ok(r.text.endsWith(`${body}\n  color: var(--color-text) = rgb(27, 26, 28)`), r.text);
    return `\n${r.text.replace(/^/gm, "     ")}`;
  });

  // The fixture's layers with no data-name: a warning after the format (F1, D5), not a problem.
  const unnamed = (lines) => `layers: ${lines.length} layers with no name (a warning; give each data-name="…")\n${lines.map((l) => `  - ${l} has no data-name`).join("\n")}\n`;
  const sobreUnnamed = unnamed(["sobre.html:17 layer-unnamed: <main>", 'sobre.html:19 layer-unnamed: <h1 class="title">', 'sobre.html:20 layer-unnamed: <p class="lead">']);
  await step("check sobre.html at two widths: no problems, its unnamed layers warned", async () => {
    const r = await call("check", { page: "sobre.html", widths: [360, 1440] });
    assert.equal(r.text, `format: clean\n${sobreUnnamed}no problems in sobre.html at 360 1440`);
  });

  await step("check with no page: every page, the clean one listed", async () => {
    const r = await call("check", { widths: [1440] });
    assert.match(r.text, /^1 problems in 1 of 2 pages at 1440 \(type · selector · widths · detail at the first width\):$/m, r.text);
    assert.match(r.text, /^index\.html \(1\):\n  low-contrast · section\.section:nth-of-type\(1\) > a\.btn · 1440 · /m, r.text);
    assert.match(r.text, /^format: clean\n/, r.text);
    assert.match(r.text, /\nno problems: sobre\.html$/, r.text);
    return ` · ${r.ms} ms`;
  });

  await step("check index.html: only the hero button's contrast (light text on the accent, a real AA failure)", async () => {
    const r = await call("check", { page: "index.html" });
    const indexUnnamed = unnamed(["index.html:17 layer-unnamed: <main>", 'index.html:19 layer-unnamed: <h1 class="title">', 'index.html:20 layer-unnamed: <p class="lead">',
      'index.html:47 layer-unnamed: <h2 class="h4">', "index.html:48 layer-unnamed: <p>", 'index.html:52 layer-unnamed: <h2 class="title">']);
    assert.equal(r.text, `format: clean\n${indexUnnamed}5 problems in index.html (type · selector · widths · detail at the first width):\nlow-contrast · section.section:nth-of-type(1) > a.btn · ${WIDTHS.join(" ")} · 3.01:1, needs 4.5:1 (#f1ede9 on #f74b2a, 16 px)`);
    return ` · ${r.ms} ms`;
  });

  await step("screenshot after a check of that page and width: the same problems", async () => {
    const r = await call("screenshot", { page: "index.html", width: 360 });
    assert.match(r.text, /^check: as the last one at 360, 1 problem$/m, r.text);
    return ` · ${r.text.split("\n")[0]}`;
  });

  await step("check sobre.html: no problems", async () => {
    const r = await call("check", { page: "sobre.html" });
    assert.equal(r.text, `format: clean\n${sobreUnnamed}no problems in sobre.html at ${WIDTHS.join(" ")}`);
    return ` · ${r.ms} ms`;
  });

  await step("selection with nothing selected", async () => {
    const r = await call("selection");
    assert.ok(!r.isError, r.text);
    assert.equal(r.text, "nothing selected on the canvas");
  });

  await step("styles: the Styles with their section, the components with parts, variations, states and instances", async () => {
    const r = await call("styles");
    assert.match(r.text, /^Styles \(5, 0 unused\):$/m, r.text);
    // The fixture's Styles predate D17: each mixes sections (margin with the font).
    assert.match(r.text, new RegExp(`^\\.title · mixed sections · styles\\.css:${line("styles.css", ".title {")} · 3 elements in 2 pages$`, "m"), r.text);
    assert.match(r.text, /^components \(4, 0 unused\):$/m, r.text);
    assert.match(r.text, new RegExp(`^\\.btn · no main \\(only in components\\.css\\) · states :hover \\.is-active · components\\.css:${line("components.css", ".btn {")} · 4 instances in 2 pages$`, "m"), r.text);
    assert.match(r.text, new RegExp(`^\\.card · no main \\(only in components\\.css\\) · parts text · variations destaque · components\\.css:${line("components.css", ".card {")} · 6 instances in 2 pages$`, "m"), r.text);
    assert.match(r.text, /^classes in the pages with no rule \(0\):$/m, r.text);
    assert.ok(!r.text.includes("outside the format") && !/^\.is-active/m.test(r.text), r.text); // a state is the component's
    const u = await call("styles", { unused: true });
    assert.deepEqual(u.text.split("\n"), ["Styles (5, 0 unused), only the unused:", "components (4, 0 unused):", "classes in the pages with no rule (0):"], u.text);
    return `\n${r.text.replace(/^/gm, "     ")}`;
  });

  await step("tokens: by collection, the default's value then each mode's, then use", async () => {
    const r = await call("tokens");
    assert.match(r.text, /^collection mode · modes: claro \(default\), escuro · a container takes one with data-mode="<mode>"$/m, r.text);
    assert.match(r.text, /^  --color-bg: #f1ede9 · escuro #1b1a1c · tokens\.css:6 · used 5$/m, r.text);
    assert.match(r.text, /^  --radius-s: 0\.5rem · tokens\.css:15 · unused$/m, r.text);
    assert.ok(!r.text.includes("other custom properties"), r.text);
    return `\n${r.text.split("\n").slice(0, 5).join("\n").replace(/^/gm, "     ")}`;
  });

  await step("show sobre.html 360", async () => {
    const r = await call("show", { page: "sobre.html", width: 360 });
    assert.ok(!r.isError, r.text);
    assert.match(r.text, /^canvas main shows sobre\.html at 360 \(1 frames\)/, r.text); // the canvas on screen, though fluxo has it too
    const z = Number(r.text.split(" ").at(-1));
    assert.ok(z > 0.3, r.text); // one 360 frame fills the window much more than all ten
    return ` · ${r.text}`;
  });

  await step("open another folder, then back by a relative path", async () => {
    writeFileSync(join(sock, "pagina.html"), "<!DOCTYPE html><title>outra</title><p>outra pasta</p>");
    let r = await call("open", { folder: sock });
    assert.equal(r.text, `app shows ${sock} · pages (1): pagina.html`);
    mkdirSync(join(sock, "sub"));
    writeFileSync(join(sock, "sub", "b.html"), "<!DOCTYPE html><title>b</title><p>b</p>");
    writeFileSync(join(sock, "app.js"), "");
    r = await call("project_info");
    assert.match(r.text, new RegExp(`^folder: ${sock}$`, "m"));
    assert.match(r.text, /frames \(1\): pagina\.html 1440/); // default canvas: the root's pages
    assert.match(r.text, /^pages \(2\): pagina\.html, sub\/b\.html\nnot on a canvas \(1\): sub\/b\.html\nstylesheets \(0\): none\nscripts \(1\): app\.js$/m, r.text);
    r = await call("screenshot", { page: "pagina.html", width: 360 });
    assert.ok(r.content.some((c) => c.type === "image"), r.text);
    r = await call("open", { folder: relative(process.cwd(), folder) || "." });
    assert.match(r.text, /pages \(2\): index\.html, sobre\.html$/, r.text);
    r = await call("project_info");
    assert.match(r.text, /frames \(10\)/);
  });

  await step("styles with organize: what repeats, each with its places; none out of the format", async () => {
    const org = join(sock, "org");
    cpSync(folder, org, { recursive: true });
    const h3 = (t) => `<article data-name="Card"><h3><style>@scope { :scope { font-size: 1.25rem; font-weight: 600; color: #F74B2A; } }</style>${t}</h3></article>\n`;
    writeFileSync(join(org, "index.html"), readFileSync(join(org, "index.html"), "utf8").replace("</main>", `${h3("Um")}${h3("Dois")}${h3("Três")}</main>`));
    assert.ok(!(await call("open", { folder: org })).isError);
    try {
      const r = await call("styles", { organize: true });
      assert.match(r.text, /^to organize \(\d+\):$/m, r.text);
      assert.match(r.text, /^link · #f74b2a → same as --color-accent · 3 places\n  index\.html:\d+ Card \/ h3 · color$/m, r.text);
      assert.match(r.text, /^style · font-size: 1\.25rem; font-weight: 600 → new Style \.[a-z0-9-]+ · 3 places$/m, r.text);
      assert.ok(!(await call("styles")).text.includes("to organize"));
      assert.ok(!(await call("open", { folder: sock })).isError);
      assert.match((await call("styles", { organize: true })).text, /^to organize: none \(the folder is not in the format\)$/m);
      return `\n${r.text.slice(r.text.indexOf("to organize")).split("\n").slice(0, 8).join("\n").replace(/^/gm, "     ")}`;
    } finally {
      await call("open", { folder });
    }
  });

  await step("check on a folder out of the format: the lint's problems first, the page's and the sheets' only", async () => {
    assert.ok(!(await call("open", { folder: sock })).isError);
    try {
      const r = await call("check", { page: "pagina.html", widths: [360] });
      // D11: the missing sheet blocks (the folder), the page's links only warn; the blocking first.
      assert.match(r.text, /^format: \d+ blocking \(the app only views the folder until fixed\), \d+ warnings? \(the app still edits\)\n  - components\.css:0 sheet-missing \(blocks\): /, r.text);
      assert.match(r.text, /^  - pagina\.html:1 html-sheets: links no stylesheet; the format links tokens\.css, components\.css, styles\.css, in this order$/m, r.text);
      assert.ok(!r.text.includes("sub/b.html"), r.text);
      return `\n${r.text.replace(/^/gm, "     ")}`;
    } finally {
      await call("open", { folder });
    }
  });

  // A second session (another MCP server on the same app) on a folder no window shows: no window
  // for it, the right render, and neither sees the other's folder, even after one calls open.
  await step("app open without the folder: a second session renders it with no window", async () => {
    const other = resolve(folder, "../site-formato-mobile");
    const second = new Client({ name: "mcp-client-test-2", version: "1" });
    await second.connect(new StdioClientTransport(serve(other)));
    const info = async (c) => (await c.callTool({ name: "project_info", arguments: {} })).content.map((c) => c.text).join("\n");
    try {
      const windows = (await info(client)).match(/^windows .*$/m)[0];
      let a = await info(client), b = await info(second);
      assert.match(b, new RegExp(`^folder: ${other}$`, "m"), b);
      assert.match(a, new RegExp(`^folder: ${folder}$`, "m"), a);
      assert.equal(b.match(/app pid: (\d+)/)[1], String(pid)); // the same app
      assert.ok(b.endsWith(`\n${other} is not open in ydem: worked on the files, rendered off screen, no window. To see it on the canvas, offer the user to open it (show or open).`), b);
      const shot = await second.callTool({ name: "screenshot", arguments: { page: "index.html", width: 360 } });
      assert.ok(!shot.isError && shot.content.some((c) => c.type === "image"), shot.content[0]?.text);
      assert.equal(pngWidth(shot.content[0].data), 360);
      assert.ok(!shot.content.some((c) => c.text?.startsWith("wave")), "no wave with no window");
      const tree = (await second.callTool({ name: "tree", arguments: { page: "index.html", width: 360, depth: 3 } })).content[0].text;
      assert.match(tree, /^ {6}h1 \(hero__title\) \[[\d,]+\] "Primeiro o celular\."$/m, tree); // site-formato-mobile's page, not site-formato's
      assert.equal((await info(client)).match(/^windows .*$/m)[0], windows, "a window opened for the second session");
      const r = await call("open", { folder: sock }); // the first session moves; the second stays
      assert.ok(!r.isError, r.text);
      b = await info(second);
      assert.match(b, new RegExp(`^folder: ${other}$`, "m"), b);
      assert.match(await info(client), new RegExp(`^folder: ${sock}$`, "m"));
      assert.ok(!(await call("open", { folder })).isError);
      a = await info(client);
      assert.match(a, /frames \(10\)/, a);
    } finally {
      await second.close();
    }
  });

  // A session on a folder above an open window: a page under it is that window's page (with its
  // wave); a page under no window works with no window, and none opens.
  await step("a page under a folder open in its own window: that window, no new one", async () => {
    const parent = resolve(folder, "..");
    const third = new Client({ name: "mcp-client-test-3", version: "1" });
    await third.connect(new StdioClientTransport(serve(parent)));
    const texts = (r) => r.content.filter((c) => c.type === "text").map((c) => c.text);
    try {
      const windows = (await call("project_info")).text.match(/^windows .*$/m)[0];
      let r = await third.callTool({ name: "screenshot", arguments: { page: `${basename(folder)}/index.html`, width: 360 } });
      assert.ok(!r.isError && r.content[0].type === "image", texts(r).join("\n"));
      assert.deepEqual(texts(r).slice(-2), ["wave on the canvas: index.html 360", `answered by the window of ${folder} (page index.html)`], texts(r).join("\n"));
      r = await third.callTool({ name: "show", arguments: { page: `${basename(folder)}/sobre.html`, width: 360 } });
      assert.match(texts(r)[0], /^canvas main shows sobre\.html at 360 \(1 frames\)/, texts(r).join("\n"));
      r = await third.callTool({ name: "tree", arguments: { page: "site-formato-mobile/index.html", width: 360, depth: 3 } });
      assert.match(texts(r)[0], /"Primeiro o celular\."/);
      assert.equal(texts(r)[1], `${parent} is not open in ydem: worked on the files, rendered off screen, no window. To see it on the canvas, offer the user to open it (show or open).`);
      r = await third.callTool({ name: "show", arguments: { page: "site-formato-mobile/index.html" } });
      assert.ok(r.isError && /is on no canvas/.test(texts(r)[0]), texts(r).join("\n"));
      assert.equal((await call("project_info")).text.match(/^windows .*$/m)[0], windows);
    } finally {
      await third.close();
    }
  });

  // The commands (D7) in a session on a copy no window shows (D6): written straight to disk, in
  // the format still; a bad name comes back as an error and writes nothing.
  await step("commands on a folder with no window: page, breakpoint, component, rename, duplicate", async () => {
    const copy = join(sock, "copia");
    cpSync(folder, copy, { recursive: true });
    const fourth = new Client({ name: "mcp-client-test-4", version: "1" });
    await fourth.connect(new StdioClientTransport(serve(copy)));
    const run = async (name, input) => {
      const r = await fourth.callTool({ name, arguments: input });
      return { error: r.isError, text: r.content.map((c) => c.text).join("\n") };
    };
    try {
      const page = await run("page", { name: "Contato", width: 800 });
      assert.match(page.text, /^contato\.html on \.ydem\/canvas\/main\.html at \d+,0\n.* is not open in ydem/, page.text);
      const bp = await run("breakpoint", { page: "contato.html", width: 360, op: "add", sense: "min" });
      assert.equal(bp.text.split("\n")[0], "contato.html: widths 800 360 · source 800 · ≥", bp.text);
      // the sense switched, the next breakpoint follows it, another sense is refused
      const sw = await run("breakpoint", { page: "contato.html", op: "sense", sense: "max" });
      assert.equal(sw.text.split("\n")[0], "contato.html: widths 800 360 · source 800 · ≤", sw.text);
      const off = await run("breakpoint", { page: "contato.html", width: 540, op: "add", sense: "min" });
      assert.ok(off.error && /has its breakpoints ≤: switch its sense first/.test(off.text), off.text);
      // a width's value moved (a frame's border dragged): between its neighbours, the canvas with it
      const mv = await run("breakpoint", { page: "contato.html", width: 360, op: "move", to: 390 });
      assert.equal(mv.text.split("\n")[0], "contato.html: widths 800 390 · source 800 · ≤", mv.text);
      const cross = await run("breakpoint", { page: "contato.html", width: 390, op: "move", to: 900 });
      assert.ok(cross.error && /not between 200 and 800/.test(cross.text), cross.text);
      // Height (H3): Fixed at 390 = a 700 px window, the capture cut there, the canvas line with data-height; null back to Auto
      const tall = await run("breakpoint", { page: "contato.html", width: 390, op: "height", height: 700 });
      assert.equal(tall.text.split("\n")[0], "contato.html: widths 800 390 · source 800 · ≤ · height 390: 700, the rest Auto", tall.text);
      assert.match(readFileSync(join(copy, ".ydem/canvas/main.html"), "utf8"), /data-src="contato\.html"[^>]* data-height="390 700"/);
      const cut = await fourth.callTool({ name: "screenshot", arguments: { page: "contato.html", width: 390 } });
      const png = Buffer.from(cut.content.find((c) => c.type === "image").data, "base64");
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [390, 700]);
      assert.match(cut.content.map((c) => c.text ?? "").join("\n"), /Height Fixed: a 700 px window/);
      const bodyAt = (await fourth.callTool({ name: "tree", arguments: { page: "contato.html", width: 390, depth: 1 } })).content[0].text;
      assert.match(bodyAt, /^\s*body\b[^\n]*\[0,0,390,/m, bodyAt);
      const auto = await run("breakpoint", { page: "contato.html", width: 390, op: "height", height: null });
      assert.equal(auto.text.split("\n")[0], "contato.html: widths 800 390 · source 800 · ≤", auto.text);
      const comp = await run("component", { page: "index.html", selector: '[data-name="Bloco alto"] > p', name: "aviso", group: "Avisos" });
      assert.match(comp.text, /^\.aviso: main in \.ydem\/components\/avisos\.html \(path [\d ]+\) · the element is its instance at path [\d ]+/, comp.text);
      assert.match(readFileSync(join(copy, "components.css"), "utf8"), /\.aviso \{/);
      const main = readFileSync(join(copy, ".ydem/canvas/main.html"), "utf8");
      assert.match(main, /data-src="contato\.html" data-widths="800 390" data-x="\d+" data-y="0" data-range="max"/, main);
      const bad = await run("component", { page: "index.html", selector: "p", name: "y" });
      assert.ok(bad.error && /matches \d+ elements, not one/.test(bad.text), bad.text);
      // rename (F2): only the data-name in the start tag; check of the page with every layer named has no warning
      const before = readFileSync(join(copy, "sobre.html"), "utf8");
      const rn = await run("rename", { page: "sobre.html", selector: "main", name: "Conteúdo" });
      assert.match(rn.text, /^sobre\.html: path 1 \d+ is "Conteúdo"/, rn.text);
      await run("rename", { page: "sobre.html", selector: "h1.title", name: "Título" });
      await run("rename", { page: "sobre.html", path: rn.text.match(/path ([\d ]+) is/)[1].split(" ").map(Number).concat([0, 1]), name: "  Linha   fina " });
      assert.equal(readFileSync(join(copy, "sobre.html"), "utf8"), before.replace("<main>", '<main data-name="Conteúdo">').replace('<h1 class="title">', '<h1 class="title" data-name="Título">').replace('<p class="lead">', '<p class="lead" data-name="Linha fina">'));
      const empty = await run("rename", { page: "sobre.html", selector: "main", name: " " });
      assert.ok(empty.error && /cannot be empty/.test(empty.text), empty.text);
      const named = await run("check", { page: "sobre.html", widths: [1440] });
      assert.equal(named.text.split("\n").slice(0, 2).join("\n"), "format: clean\nno problems in sobre.html at 1440", named.text);
      // rename: a page's file with its frames and links; a canvas; both named or neither is an error
      const pg = await run("rename", { page: "contato.html", name: "Fale conosco" });
      assert.match(pg.text, /^contato\.html is fale-conosco\.html · 1 more file followed/, pg.text);
      assert.match(readFileSync(join(copy, ".ydem/canvas/main.html"), "utf8"), /data-src="fale-conosco\.html" data-widths="800 390"/);
      await run("rename", { page: "fale-conosco.html", name: "Contato" });
      const cv = await run("rename", { canvas: "fluxo", name: "Jornada" });
      assert.match(cv.text, /^canvas \.ydem\/canvas\/fluxo\.html is \.ydem\/canvas\/jornada\.html/, cv.text);
      const both = await run("rename", { page: "contato.html", canvas: "main", name: "x" });
      assert.ok(both.error && /pass page or canvas/.test(both.text), both.text);
      // Duplicate page (B3): <page>-copy.html, its title with " copy", its section like the original's
      const dup = await run("page", { duplicate: "contato.html" });
      assert.match(dup.text, /^contato-copy\.html on \.ydem\/canvas\/main\.html at \d+,0/, dup.text);
      assert.match(readFileSync(join(copy, ".ydem/canvas/main.html"), "utf8"), /data-src="contato-copy\.html" data-widths="800 390" data-x="\d+" data-y="0" data-range="max"/);
      assert.equal(readFileSync(join(copy, "contato-copy.html"), "utf8"), readFileSync(join(copy, "contato.html"), "utf8").replace("<title>Contato</title>", "<title>Contato copy</title>"));
      const none = await run("page", {});
      assert.ok(none.error && /pass name \(a new page\) or duplicate/.test(none.text), none.text);
      const info = (await fourth.callTool({ name: "project_info", arguments: {} })).content[0].text;
      assert.match(info, /^format: clean$/m, info);
      assert.match(info, /^Components canvas \(1 group\): Avisos \.ydem\/components\/avisos\.html 320: \.aviso$/m, info);
      return ` · ${page.text.split("\n")[0]} · ${bp.text.split("\n")[0]} · ${sw.text.split("\n")[0]} · ${mv.text.split("\n")[0]} · ${comp.text.split("\n")[0]}`;
    } finally {
      await fourth.close();
    }
  });

  // The Components canvas in sight (H15, H16): a group's page renders and `check` with no page
  // goes through it; `screenshot` says what came since the last `check` there (F-a).
  await step("component groups: screenshot, check with no page, what came since the last check", async () => {
    const copy = join(sock, "copia");
    const fifth = new Client({ name: "mcp-client-test-5", version: "1" });
    await fifth.connect(new StdioClientTransport(serve(copy)));
    const run = async (name, input) => {
      const r = await fifth.callTool({ name, arguments: input });
      return { error: r.isError, image: r.content.find((c) => c.type === "image")?.data, text: r.content.filter((c) => c.type === "text").map((c) => c.text).join("\n") };
    };
    try {
      const shot = await run("screenshot", { page: ".ydem/components/avisos.html", width: 320 });
      assert.ok(!shot.error && shot.image && pngWidth(shot.image) === 320, shot.text);
      const all = await run("check", { widths: [360] });
      assert.match(all.text, /\.ydem\/components\/avisos\.html/, all.text);
      assert.match(all.text, /in \d+ of 5 pages at 360/, all.text); // index, sobre, contato, contato-copy and the group
      await run("check", { page: "index.html", widths: [360] });
      const file = join(copy, "index.html");
      writeFileSync(file, readFileSync(file, "utf8").replace('href="mailto:exemplo@example.com"', 'href="nada.html"'));
      const after = await run("screenshot", { page: "index.html", width: 360 });
      assert.match(after.text, /^since the last check at 360: \+1 \(broken-link section\.section:nth-of-type\(4\) > a\.btn\); 2 problems now$/m, after.text);
      return ` · ${all.text.split("\n").find((l) => /pages at/.test(l))} · ${after.text.split("\n")[0]}`;
    } finally {
      await fifth.close();
    }
  });

  // The design canvas (CL): project_info lists its frames; screenshot, tree, rules and check take a
  // frame by name, alone at 0,0 at its own size; check says the viewport units (design).
  await step("design canvas: a frame in project_info, screenshot, tree, rules and check; bad frames refused", async () => {
    const desenho = resolve(folder, "../site-desenho");
    const sixth = new Client({ name: "mcp-client-test-6", version: "1" });
    await sixth.connect(new StdioClientTransport(serve(desenho)));
    const run = async (name, input) => {
      const r = await sixth.callTool({ name, arguments: input });
      return { error: r.isError, image: r.content.find((c) => c.type === "image")?.data, text: r.content.filter((c) => c.type === "text").map((c) => c.text).join("\n") };
    };
    const E = ".ydem/design/explore.html";
    try {
      const info = await run("project_info", {});
      assert.match(info.text, /^design canvases \(1\): Explore \.ydem\/design\/explore\.html: "Home 1440" 1440×900, "Home 1024" 1024×768, "Home 390" 390×844, .*"Sobre 390 inteira" 390×fit, .*"Referências" 1440×900$/m, info.text);
      const fixed = await run("screenshot", { page: E, frame: "Home 390" });
      assert.deepEqual([pngWidth(fixed.image), pngHeight(fixed.image)], [390, 844], fixed.text);
      const fit = await run("screenshot", { page: E, frame: "Sobre 390 inteira" });
      assert.ok(pngWidth(fit.image) === 390 && pngHeight(fit.image) > 844, `Fit content ${pngWidth(fit.image)}×${pngHeight(fit.image)}`);
      const hero = await run("screenshot", { page: E, frame: "Home 1024", selector: '[data-name="Hero"]' });
      assert.ok(pngWidth(hero.image) === 1024 && pngHeight(hero.image) < 768, `Hero ${pngWidth(hero.image)}×${pngHeight(hero.image)}`);
      if (out) for (const [n, r] of [["fixed", fixed], ["fit", fit], ["hero", hero]]) writeFileSync(join(out, `mcp-design-${n}.png`), Buffer.from(r.image, "base64"));
      const tree = await run("tree", { page: E, frame: "Home 390", depth: 1 });
      assert.match(tree.text, /^div\.page \(Home 390\) \[0,0,390,844\]\n {2}header\.header \[0,0,390,\d+\]/, tree.text);
      const own = await run("rules", { page: E, frame: "Home 1440", selector: ".page" });
      assert.match(own.text, /^own :scope · \.ydem\/design\/explore\.html:13\n {2}position: absolute$/m, own.text);
      const one = await run("check", { page: E, frame: "Home 390" });
      assert.match(one.text, /^design: 4 viewport units where a frame needs its own/m, one.text);
      assert.match(one.text, /^ {2}- styles\.css:16 sheet-viewport: font: 7vw/m, one.text);
      assert.match(one.text, /^1 problems in \.ydem\/design\/explore\.html › Home 390 .*:\nlow-contrast · div\.page:nth-of-type\(3\) > section\.section:nth-of-type\(1\) > a\.btn · 390 · /m, one.text);
      const again = await run("screenshot", { page: E, frame: "Home 390" });
      assert.match(again.text, /^check: as the last one at 390, 1 problem$/m, again.text);
      const all = await run("check", { widths: [360] });
      assert.match(all.text, /in 9 of 3 pages at 360 and 12 frames at their own width/, all.text);
      assert.match(all.text, /^no problems: sobre\.html, \.ydem\/components\/blocos\.html, \.ydem\/design\/explore\.html › Contato 1440,/m, all.text);
      for (const [name, input, want] of [
        ["screenshot", { page: E }, /is a design canvas: pass its frame by name; frames: "Home 1440", /],
        ["screenshot", { page: E, frame: "Nada" }, /no frame "Nada" in \.ydem\/design\/explore\.html/],
        ["tree", { page: E, frame: "Home 390", width: 500 }, /renders at its own width, 390: pass no width/],
        ["screenshot", { page: "index.html", width: 360, frame: "Home 390" }, /frame is for a design canvas/],
        ["check", { page: "index.html", frame: "Home 390" }, /frame is for a design canvas/],
      ]) {
        const r = await run(name, input);
        assert.ok(r.error && want.test(r.text), `${name} ${JSON.stringify(input)}: ${r.text}`);
      }
      return ` · ${fixed.text.split("\n")[0]} · fit ${pngWidth(fit.image)}×${pngHeight(fit.image)} · ${all.text.split("\n").find((l) => /pages at/.test(l))}`;
    } finally {
      await sixth.close();
    }
  });

  await step("bad input comes back as an error", async () => {
    symlinkSync(process.env.HOME, join(sock, "casa"));
    for (const [name, input, want] of [
      ["screenshot", { page: "../secret.html", width: 360 }, /unknown page/],
      ["tree", { page: "index.html", width: 50 }, /bad width/],
      ["tree", { page: "index.html", width: 360, selector: ".nada" }, /no element matches/],
      ["show", { page: "quebrada.html" }, /is on no canvas; fluxo: sobre\.html · main: index\.html, sobre\.html/],
      ["rules", { page: "index.html", width: 360, selector: ".nada" }, /no element matches/],
      ["rules", { page: "index.html", width: 360, selector: "[[" }, /bad selector/],
      ["compare", { page: "index.html", width: 360, image: "../segredo.png" }, /unknown image/],
      ["compare", { page: "index.html", width: 360, image: "styles.css" }, /not a PNG or JPEG/],
      ["compare", { page: "index.html" }, /pass page, width and image, or none/],
      ["screenshot", { page: "index.html", width: 360, clip: "1 2 3" }, /bad clip/],
      ["screenshot", { page: "index.html", width: 360, clip: "0 0 10 10", selector: "h1" }, /selector or clip/],
      ["screenshot", { page: "index.html", width: 360, clip: "5000 0 10 10" }, /outside the page/],
      ["open", { folder: "/nao/existe" }, /no folder/],
      ["open", { folder: "/" }, /home or above/],
      ["open", { folder: process.env.HOME }, /home or above/],
      ["open", { folder: join(sock, "casa") }, /home or above/], // symlink to home
      ["open", { folder: resolve(folder, "img") }, /no \.html page/],
    ]) {
      const r = await call(name, input);
      assert.ok(r.isError, `${name} ${JSON.stringify(input)} should fail`);
      assert.match(r.text, want);
    }
  });
} } finally {
  await client.close();
  if (pid) {
    process.kill(pid);
    for (let t = 0; t < 50 && alive(pid); t++) await new Promise((r) => setTimeout(r, 100));
    if (alive(pid)) (console.log(`app ${pid} ignored SIGTERM; killed`), process.kill(pid, "SIGKILL"));
  }
  if (failed) console.log(`app log: ${join(sock, "app.log")}`);
  else rmSync(sock, { recursive: true, force: true });
  if (copies) rmSync(copies, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all ok");
process.exit(failed ? 1 : 0);
