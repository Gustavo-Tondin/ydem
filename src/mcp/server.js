#!/usr/bin/env node
// MCP stdio server: tools that see and check this session's project through the app's control
// socket, and three commands that change its structure as the app's buttons do (breakpoint,
// component, page). Every call names the session's folder (this server's, until `open`
// changes it), so sessions on other folders never see each other's. It never opens a window by
// itself: a folder in no tab is rendered off screen, and only `open` and `show` open one.
// Starts the app, with no window, when it is closed.
// Usage: node src/mcp/server.js [folder, default the working directory] [--hidden]
//    or, packaged: <AppImage> --mcp [folder] [--hidden]
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { spawn } from "node:child_process";
import { existsSync, openSync } from "node:fs";
import { request } from "node:http";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { listening, productName, projectDir, socketDir, socketPath } from "../core/kit/index.js";
import { instructions } from "./instructions.js";

const repo = fileURLToPath(new URL("../..", import.meta.url));
// Run from inside the packaged app (`--mcp`): the app is the AppImage file (an APPIMAGE inherited
// from another AppImage, the terminal's, would not be ours).
const appimage = /\.asar\/?$/.test(repo) ? process.env.APPIMAGE : undefined;
const args = process.argv.slice(2);
let folder = resolve(args.find((a) => !a.startsWith("--")) ?? process.cwd()); // this session's project
const flags = args.filter((a) => a.startsWith("--"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// App closed → start it with no folder and no window (--background), detached (it outlives this
// server), and wait for the socket: the AppImage this server runs from, else the repo's Electron.
let starting = null;
function startApp() {
  return (starting ??= (async () => {
    if (!appimage && !existsSync(join(repo, "dist", "index.html"))) throw new Error(`editor not built: cd ${repo} && npx vite build`);
    const log = join(socketDir(), "app.log");
    const out = openSync(log, "a");
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE; // set when the host is itself Electron; it would run main.js as plain Node
    const [command, ...argv] = appimage ? [appimage] : [createRequire(import.meta.url)("electron"), repo];
    spawn(command, [...argv, "--background", ...flags], { cwd: appimage ? dirname(appimage) : repo, detached: true, stdio: ["ignore", out, out], env }).unref();
    for (const t0 = Date.now(); !(await listening(socketPath())); await wait(200))
      if (Date.now() - t0 > 15000)
        throw new Error(`${productName} did not start in 15 s (log: ${log}). Open it by hand: ${appimage ?? `cd ${repo} && npm start --`} ${folder}`);
  })().finally(() => (starting = null)));
}

function post(tool, body, timeout) {
  return new Promise((ok, fail) => {
    const req = request({ socketPath: socketPath(), path: `/${tool}`, method: "POST" }, async (res) => {
      let text = "";
      for await (const chunk of res) text += chunk;
      const answer = JSON.parse(text);
      answer.error === undefined ? ok(answer) : fail(new Error(answer.error));
    });
    req.setTimeout(timeout, () => req.destroy(new Error(`${productName} did not answer ${tool} in ${timeout / 1000} s`)));
    req.on("error", fail);
    req.end(JSON.stringify(body));
  });
}

async function call(tool, input, timeout = 30000) {
  const body = { folder, ...input };
  try {
    return await post(tool, body, timeout);
  } catch (err) {
    if (!["ENOENT", "ECONNREFUSED"].includes(err.code)) throw err;
    projectDir(body.folder); // home or above it (or no folder): refused before the app starts for nothing
    await startApp();
    return post(tool, body, timeout);
  }
}

const text = (t) => ({ content: [{ type: "text", text: t }] });
const server = new McpServer({ name: productName, version: "1" }, { instructions });
// Each answer ends saying where it came from when that is not the session folder's tab:
// another tab (a page under the folder) or none.
const where = ({ window, root, page }) =>
  !window ? `${folder} is not open in ${productName}: worked on the files, rendered off screen, no window. To see it on the canvas, offer the user to open it (show or open).`
  : root ? `answered by the tab of ${root} (page ${page})` : null;
function tool(name, description, inputSchema, format, timeout, prepare = (input) => input) {
  server.registerTool(name, { description, inputSchema }, async (input) => {
    try {
      const answer = await call(name, prepare(input), timeout);
      const r = format(answer.result, { ...input, ...(answer.page && { page: answer.page }) }), note = where(answer);
      if (note) r.content.push({ type: "text", text: note });
      return r;
    } catch (err) {
      return { ...text(err.message), isError: true };
    }
  });
}

const page = z.string().describe("page path relative to the project, e.g. index.html");
const width = z.number().int().describe("viewport width in px (200-3840)");
const selector = z.string().optional().describe("CSS selector; only this element");
// A design canvas (.ydem/design/<name>.html): frames of any size, no breakpoint; one renders alone.
const frame = z.string().optional().describe("with page a design canvas (.ydem/design/<name>.html): the frame, by its name (project_info lists them); rendered alone at 0,0 at its own width and height, so pass no width");
const pageWidth = width.optional().describe("viewport width in px (200-3840); not with frame");

// `format:` line of project_info and check: the lint's problems [{file, line, rule, text, severity}],
// `max` at most, the blocking ones first; `components` (check): what the lint leaves to the
// components, which does not stop the app. D11: a "block" problem locks its file in the app (one in
// a sheet, the folder); a warning does not stop it.
const problems = (f, max) => [...f.slice(0, max).map((p) => `  - ${p.file}:${p.line} ${p.rule}${p.severity === "block" ? " (blocks)" : ""}: ${p.text}`), ...(f.length > max ? [`  … and ${f.length - max} more`] : [])];
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const formatLines = (f, max = 10, components = []) => {
  const block = f.filter((p) => p.severity === "block"), files = [...new Set(block.map((p) => p.file))];
  const say = [
    block.length && `${block.length} blocking (${files.some((x) => x.endsWith(".css")) ? "the app only views the folder" : `the app does not write ${files.join(", ")}`} until fixed)`,
    f.length > block.length && `${plural(f.length - block.length, "warning")} (the app still edits)`,
  ].filter(Boolean);
  return [say.length ? `format: ${say.join(", ")}` : "format: clean", ...problems([...block, ...f.filter((p) => p.severity !== "block")], max),
    ...(components.length ? [`components: ${plural(components.length, "problem")} (the app still edits)`, ...problems(components, max)] : [])];
};

tool("project_info", "This session's project (the folder it works on; the app's tabs, if any, are listed): folder, tabs open in the app, whether the folder is in the format (a blocking problem locks its file in the app, one in a sheet the folder; a warning does not), pages (and those on no canvas), stylesheets, scripts, every canvas (file and pages), the design canvases (file and frames, name W×H, fit: as tall as its content), the Components canvas (each group's page, widths and components), and the frames, reference images and warnings of the default one.", {}, (r) => {
  const list = (name, items) => `${name} (${items.length}): ${items.join(", ") || "none"}`;
  const byPage = Object.entries(Object.groupBy(r.frames, (f) => f.src)).map(([src, fs]) => `${src} ${fs.map((f) => f.width).join(" ")}`);
  return text([
    `folder: ${r.folder}`, ...formatLines(r.format), `app pid: ${r.pid}`, `tabs (${r.tabs.length}): ${r.tabs.map((t) => (t === r.front ? `${t} (in front)` : t)).join(", ") || "none"}`,
    list("pages", r.pages), ...(r.outside.length ? [list("not on a canvas", r.outside)] : []), list("stylesheets", r.css), list("scripts", r.js),
    `canvases (${r.canvases.length}): ${r.canvases.map((c) => `${c.name}${c.name === r.name ? " (default)" : ""} ${c.file}: ${c.pages.join(", ") || "no pages"}`).join(" · ")}`,
    `design canvases (${r.designs.length}): ${r.designs.map((d) => `${d.name} ${d.file}: ${d.frames.map((f) => `"${f.name}" ${f.w}×${f.h ?? "fit"}`).join(", ") || "no frames"}${d.problems ? ` (${plural(d.problems, "problem")}: check)` : ""}`).join(" · ") || "none"}`,
    `Components canvas (${plural(r.groups.length, "group")}): ${r.groups.map((g) => `${g.name} ${g.file} ${g.widths.join(" ")}: ${g.components.map((c) => `.${c}`).join(", ") || "no components"}`).join(" · ") || "no components yet"}`,
    `frames (${r.frames.length}): ${byPage.join(" · ") || "none"}`,
    `references (${r.refs.length}): ${r.refs.map((f) => `${f.src} at ${f.x},${f.y}`).join(" · ") || "none"}`,
    `canvas warnings: ${r.warnings.join("; ") || "none"}`,
  ].join("\n"));
});

tool("screenshot", "PNG of a page (or a component group's page, .ydem/components/<group>.html) rendered off screen at `width`, full height (or one element with `selector`); of a design canvas, one `frame` at its own size. Independent of the canvas zoom. Then one line: the problems `check` finds there that came (+) or went (−) since the last `check` of that page and width.",
  { page, width: pageWidth, frame, selector,
    clip: z.string().optional().describe('only this area, "x y width height" in page px; the layout does not change'),
    maxHeight: z.number().int().optional().describe("cut the capture at this height (default 16000); the layout does not change"),
    state: z.string().optional().describe('with selector: the element hovered, focused… (":hover", ":focus-visible") or with a class on (".is-open"), transitions finished') },
  (r) => ({ content: [{ type: "image", data: r.png, mimeType: "image/png" },
    ...[...r.notes, ...(r.marked ? [`wave on the canvas: ${r.marked.join(", ") || "none (page not on the canvas)"}`] : [])].map((n) => ({ type: "text", text: n }))] }));

// Text of one comparison: counts, then the regions that differ, most pixels first.
function compareLines(r, label, shown) {
  const pct = (n) => `${n} px (${((100 * n) / (r.width * r.height)).toFixed(2)} %)`;
  const box = (g) => `[${g.x},${g.y},${g.width},${g.height}] ${g.px} px · ${Math.round(100 * g.density)} % of the box`;
  return [`${label}: ${r.width}×${r.height} compared`, `differ at 0 %: ${pct(r.exact)}`, `differ at ${r.fuzz} %: ${pct(r.fuzzy)}`,
    r.regions.length ? `regions at ${r.fuzz} % (${r.regions.length}${r.regions.length > shown ? `, the ${shown} largest` : ""}):` : `regions at ${r.fuzz} %: none`,
    ...r.regions.slice(0, shown).map((g) => `  ${box(g)}`), ...r.notes];
}

tool("compare", "Pixels that differ between a page rendered at `width` and an image of the project (a Figma export, a print), over their intersection from the top-left corner. Counts with no tolerance and at `fuzz`, the regions that differ as boxes [x,y,w,h] with how much of each box differs (text antialias: thin, sparse strips; a block out of place: one dense box), plus a map: the page faded, differences in red, the largest regions outlined in blue. Without page, width and image: every reference image of every canvas against the frame beside it (on its left, same row), text only.",
  { page: page.optional(), width: width.optional(),
    image: z.string().optional().describe("PNG or JPEG path relative to the project, e.g. img/ref/home.png"),
    fuzz: z.number().optional().describe("colour tolerance in % (default 10)") },
  (r, input) => {
    if (!r.all) return { content: [{ type: "text", text: compareLines(r, `${input.page} at ${input.width} × ${input.image}`, 10).join("\n") },
      { type: "image", data: r.map, mimeType: "image/png" }] };
    const lines = r.all.flatMap((c) => c.alone ? [`${c.image}: no frame beside it (same row, on its left); not compared`, ""]
      : [...compareLines(c, `${c.page} at ${c.frameWidth} × ${c.image}`, 5), ""]);
    return text([`${r.all.length} references on the canvas:`, "", ...lines, "a map of one: compare with its page, width and image"].join("\n"));
  }, 120000);

tool("tree", 'Layout tree of a page at `width` (of a design canvas, of one `frame`, from its corner): one line per element, `tag.classes (its data-name) [x,y,w,h] "own text…"`, indented by depth.',
  { page, width: pageWidth, frame, selector, depth: z.number().int().optional().describe("levels below the root (default 6)") },
  (lines) => text(lines.join("\n")));

// Lines of a `matchedRules` result: a header per rule, `  prop: value` with what beats it.
// Where a rule comes from in the format: the element's own CSS, a Style, a component, the reset or
// the tokens of tokens.css; nothing for a sheet out of the format.
const origin = (g) => g.origin !== "rule" ? "own" : /^styles\.css:/.test(g.where) ? "Style" : /^components\.css:/.test(g.where) ? "component"
  : /^tokens\.css:/.test(g.where) ? (/^\*|::before|::after/.test(g.selector) ? "reset" : "tokens") : "";
function ruleLines(selector, { count, groups }, state = "") {
  const label = (g) => [origin(g), ...g.conditions, g.selector ?? 'style=""'].filter(Boolean).join(" ");
  const name = (g) => `${g.inherited ? `inherited${g.from ? ` from ${g.from}` : ""} ` : ""}${label(g)}${g.where ? ` (${g.where})` : ""}`;
  const note = (d) => d.status === "invalid" ? " · invalid, ignored"
    : d.status === "loses" ? ` · loses to ${name(d.lost[0].by)}`
    : d.status === "partly" ? ` · partly overridden by ${d.lost.map((l) => `${name(l.by)}: ${l.longhands.slice(0, 3).join(", ")}${l.longhands.length > 3 ? ", …" : ""}`).join("; ")}`
    : "";
  const forced = state ? (state.startsWith(":") ? ` with ${state} forced` : ` with class ${state.slice(1)} put on`) : "";
  return [count > 1 ? `${count} elements match ${selector}; rules of the first${forced}, highest priority first:` : `rules of ${selector}${forced}, highest priority first:`,
    ...groups.flatMap((g) => [`${g.inherited ? `inherited${g.from ? ` from ${g.from}` : ""} · ` : ""}${label(g)}${g.where ? ` · ${g.where}` : ""}`, ...g.decls.map((d) => `  ${d.name}: ${d.value}${d.computed ? ` = ${d.computed}` : ""}${note(d)}`)])];
}

tool("rules", "CSS rules that match an element at `width`, highest priority first, each with where it comes from in the format (own: the element's <style> or style=\"\"; Style; component; reset; tokens), file:line and @media; declarations that do not win say what beats them, and one that wins with var() shows its computed value after `=`. Ends with the inherited color and font that reach the element. Browser defaults are left out. `state` shows the element as when hovered, focused or with a class on. On a design canvas, inside its `frame`.",
  { page, width: pageWidth, frame, selector: z.string().describe("CSS selector; the first match is shown"),
    state: z.string().optional().describe('a pseudo-class forced on the element (":hover", ":focus-visible", ":active") or a class put on it (".is-open")') },
  (r, input) => text(ruleLines(input.selector, r, input.state).join("\n")));

tool("selection", "What the user selected on the canvas: page, frame width, element, its box with padding and margin, a selector that matches only it, and its CSS rules (as `rules`). With several selected: the one clicked last, then a line for each of the others.", {}, (s) => {
  if (!s) return text("nothing selected on the canvas");
  const sides = (v) => v.join(" ");
  return text([`selected: ${s.label}${s.name ? ` (${s.name})` : ""} in ${s.page} at ${s.width}`,
    `box: [${s.box}] · padding ${sides(s.padding)} · margin ${sides(s.margin)}`,
    `selector: ${s.selector}`, ...(s.also ? [`also selected (${s.also.length}):`, ...s.also.map((o) => `  ${o.label}${o.name ? ` (${o.name})` : ""} [${o.box}] · ${o.selector}`)] : []), ...ruleLines(s.selector, s.rules)].join("\n"));
});

tool("check", "Problems of a page (or of every page and component group page, without `page`): first what breaks the format (the lint of project_info, all of it; with a page, its own and the sheets') and what the components do not allow (instance-shape: an instance not as its main; part-outside: a .c__p inside no .c; component-var: a component's --variable set outside one; duplicate-variant: two mains of one variation, a state drawn as a main), the layers with no data-name (a warning: the app still edits), then at each width: overflow-x, outside-parent, text-clipped, zero-size, overlap (a positioned element on top of a link, button or field), squashed (a field or button lower than a line of its own text), low-contrast (text against the background-color behind it below WCAG AA; not over images or gradients), no-alt (img without alt), no-name (link, button or field with no accessible name), broken-link (a link to a file not in the project, or to a #fragment the page lacks), duplicate-id, no-title, no-lang, small-target (a link, button or field under 24×24 px with another one closer than 24 px; WCAG 2.5.8), broken-image, load-error, load-timeout, console-error. A design canvas (.ydem/design/<name>.html): each frame alone at its own width (or only `frame`), and its viewport units (design: vw/vh in a frame are the canvas's, not the frame's; cqw is).",
  { page: page.optional().describe("page path relative to the project, e.g. index.html; without it, every page, group and design canvas frame (about 0.7 s per page and width: pass widths to cut it)"),
    frame,
    widths: z.array(z.number().int()).optional().describe("default 1440 1024 768 540 360; a frame is checked at its own width") },
  ({ pages, issues, format, components, unnamed = [], design = [] }, input) => {
    const widths = (input.widths ?? [1440, 1024, 768, 540, 360]).join(" ");
    const top = [...formatLines(format, 50, components),
      ...(unnamed.length ? [`layers: ${plural(unnamed.length, "layer")} with no name (a warning; give each data-name="…")`, ...problems(unnamed, 20)] : []),
      ...(design.length ? [`design: ${plural(design.length, "viewport unit")} where a frame needs its own (a warning: the app still edits)`, ...problems(design, 20)] : [])];
    const lines = (list) => Object.values(Object.groupBy(list, (i) => `${i.type}|${i.selector}`))
      .map((g) => `${g[0].type} · ${g[0].selector || "-"} · ${g.map((i) => i.width).join(" ")} · ${g[0].detail}`);
    const head = "(type · selector · widths · detail at the first width)";
    if (pages.length === 1 && input.page !== undefined)
      return text([...top, ...(issues.length ? [`${issues.length} problems in ${pages[0]} ${head}:`, ...lines(issues)] : [`no problems in ${pages[0]} at ${pages[0].includes(" › ") ? "its own width" : widths}`])].join("\n"));
    const by = Object.groupBy(issues, (i) => i.page);
    const clean = pages.filter((p) => !by[p]);
    const frames = pages.filter((p) => p.includes(" › ")).length;
    return text([...top, `${issues.length} problems in ${pages.length - clean.length} of ${pages.length - frames} pages at ${widths}${frames ? ` and ${frames} frames at their own width` : ""} ${head}:`,
      ...pages.filter((p) => by[p]).flatMap((p) => [`${p} (${by[p].length}):`, ...lines(by[p]).map((l) => `  ${l}`)]),
      ...(clean.length ? [`no problems: ${clean.join(", ")}`] : [])].join("\n"));
  }, 600000);

tool("tokens", "The variables of tokens.css by collection: each collection's modes (the default first) and how many containers set each, then each variable with its value in the default and in every mode that changes it, file:line and how many var() use it in the project (`unused` when none). Then any other custom property on :root or [data-*] (a value per width, another sheet), as `name: value · selector · file:line`.", {}, (r) => {
  const used = (name) => { const n = r.tokens.find((t) => t.name === name)?.used; return n ? `used ${n}` : "unused"; };
  const shown = new Set();
  const lines = r.collections.flatMap((c) => [
    c.name ? `collection ${c.name} · modes: ${c.modes.map((m, i) => `${m.name || "(unnamed)"}${i ? "" : " (default)"}${r.used[`${c.name}=${m.name}`] ? ` on ${plural(r.used[`${c.name}=${m.name}`], "container")}` : ""}`).join(", ")} · a container takes one with data-${c.name}="<mode>"`
      : "variables of no collection (:root):",
    ...c.vars.map((v) => {
      const at = c.modes.filter((m) => v.values[m.name]).map((m, i) => (i ? `${m.name} ${v.values[m.name].value}` : v.values[m.name].value));
      for (const x of Object.values(v.values)) shown.add(`tokens.css:${x.line}`);
      return `  ${v.name}: ${at.join(" · ")} · tokens.css:${Object.values(v.values)[0].line} · ${used(v.name)}`;
    })]);
  const rest = r.tokens.filter((t) => !shown.has(`${t.file}:${t.line}`));
  return text([...lines, ...(rest.length && lines.length ? ["other custom properties:"] : []),
    ...rest.map((t) => `${t.name}: ${t.value} · ${t.selector}${t.media ? ` ${t.media}` : ""} · ${t.file}:${t.line} · ${t.used ? `used ${t.used}` : "unused"}`),
    ...r.warnings.map((w) => `warning: ${w}`)].join("\n") || "no tokens");
});

// "5 elements in 3 pages"
// Organize's proposals: one line each, then its places (5 at most): `file:line layer · property`.
const WHAT = { link: "same as", token: "new variable", style: "new Style", component: "new component" };
const organizeLines = (list) => !list ? ["to organize: none (the folder is not in the format)"] : [`to organize (${list.length}):`,
  ...list.flatMap((p) => [`${p.kind} · ${p.value} → ${WHAT[p.kind]} ${p.kind === "link" || p.kind === "token" ? "--" : "."}${p.name} · ${plural(p.places.length, "place")}`,
    ...p.places.slice(0, 5).map((x) => `  ${x.file}:${x.line} ${x.layer}${x.prop ? ` · ${x.prop}` : ""}`), ...(p.places.length > 5 ? [`  … and ${p.places.length - 5} more`] : [])])];
const carried = (c) => `${plural(c.used, "element")} in ${plural(c.pages, "page")}`;
tool("styles", "Before giving an element a class: the Styles of styles.css (a preset of one panel section, Typography, Fill, Border or Effects; applied by its class) and the components of components.css (where the main is, parts, variations, states), each with file:line and its use in the pages (`unused` when none); then the classes the pages use that no sheet defines, and any class outside the format. With `organize`: what the elements' own CSS repeats, as the app's Organize proposes it (a value equal to a variable, a new variable, a Style, a component), each with a name and its places; to fold one in, edit the files: give it a better name, merge two, or leave it.",
  {
    unused: z.boolean().optional().describe("only the unused Styles and components, and the classes with no rule"),
    organize: z.boolean().optional().describe("add what repeats: values to link or make variables, Styles and components to create"),
  },
  (r, input) => {
    const keep = (list) => list.filter((c) => !input.unused || !c.used);
    const comp = (c) => [`.${c.name}`, c.group ? `main in ${c.group}` : "no main (only in components.css)",
      ...[["parts", c.parts], ["variations", c.variants], ["states", c.states]].filter(([, l]) => l.length).map(([k, l]) => `${k} ${l.join(" ")}`),
      `components.css:${c.line}`, c.used ? `${plural(c.used, "instance")} in ${plural(c.pages, "page")}` : "unused"].join(" · ");
    return text([`Styles (${r.styles.length}, ${r.styles.filter((x) => !x.used).length} unused)${input.unused ? ", only the unused" : ""}:`,
      ...keep(r.styles).map((x) => `.${x.name} · ${x.kind ?? "mixed sections"} · styles.css:${x.line} · ${x.used ? carried(x) : "unused"}`),
      `components (${r.components.length}, ${r.components.filter((x) => !x.used).length} unused):`, ...keep(r.components).map(comp),
      `classes in the pages with no rule (${r.unruled.length}):`, ...r.unruled.map((c) => `.${c.name} · ${carried(c)}`),
      ...(r.other.length ? [`classes outside the format (${r.other.length}):`, ...keep(r.other).map((c) => `.${c.name} · ${c.file}:${c.line} · ${c.used ? carried(c) : "unused"}`)] : []),
      ...r.warnings.map((w) => `warning: ${w}`), ...(input.organize ? organizeLines(r.organize) : [])].join("\n"));
  });

tool("show", "Make the canvas frame a page (all its widths, or only `width`) so the user sees what you are talking about. Brings the folder's tab to the front, opened if there is none (the window takes no focus). A page only on another canvas switches the tab to that canvas. A design canvas: its frames, or the one `frame` names.",
  { page, width: width.optional(), frame },
  (r, input) => text(`canvas ${r.canvas} shows ${input.frame ?? input.page}${input.width ? ` at ${input.width}` : ""} (${r.frames} frames) · view ${r.view}`));

tool("open", "Work on another folder: the app opens it in a tab (behind the one the user is in), and every other tool of this session then works on it. Other sessions keep their folders and tabs. The folder needs an .html page; home and / are refused.",
  { folder: z.string().describe("project folder, absolute or relative to where this server runs") },
  (r) => ((folder = r.folder), text(`app shows ${r.folder} · pages (${r.pages.length}): ${r.pages.join(", ") || "none"}`)),
  undefined, (input) => ({ folder: resolve(input.folder) }));

// The commands: the app's own edits, by name; with the folder open in the app one Ctrl+Z each.
const undo = "Only in a folder in the format. With the folder open in the app, one Ctrl+Z undoes it; without, it is written straight.";
const listed = (r) => `widths ${r.widths.toSorted((a, b) => b - a).join(" ")} · source ${r.source}${r.sense ? ` · ${r.sense === "max" ? "≤" : "≥"}` : ""}${r.heights ? ` · height ${Object.entries(r.heights).toReversed().map(([w, h]) => `${w}: ${h}`).join(", ")}, the rest Auto` : ""}`;
tool("breakpoint", `Add, remove or make the source a breakpoint of a page, change its value, switch the page's sense, or set a width's Height (Auto: as tall as the page; Fixed: the window an app screen stands for, 100vh is it, the frame cut there), as the canvas's right button, a frame's dragged border and the Page section do: the page's frames and every <style> of it follow (a new width starts with the values of the range it lands in; a removed one takes its values away; a moved one keeps its values, between its neighbours; a switched sense keeps each frame as it is). \`add\` goes on the canvas the window shows (or would open on) when the page is there, else on the first with it; \`remove\` takes it off every canvas. ${undo}`,
  { page, width: z.number().int().optional().describe("the breakpoint's width in px (200-3840); not with op sense"),
    op: z.enum(["add", "remove", "source", "sense", "move", "height"]).describe("add it, remove it, make it the page's source, switch the page's sense, move its value to `to`, or set its Height"),
    height: z.number().int().nullable().optional().describe("with op height: the window's height in px (100-16000), Fixed; null or none: Auto"),
    to: z.number().int().optional().describe("with op move: the width's new value, between its neighbours (200-3840)"),
    sense: z.enum(["max", "min"]).optional().describe("max: ≤, each width tops its range; min: ≥, each floors it. With add, the first breakpoint's (later ones follow the page's); with op sense, the new one") },
  (r) => text(`${r.page}: ${listed(r)}`));

tool("component", `Create component, as the app's button does: the element becomes the main of a new component in its group's page (.ydem/components/<group>.html, on the Components canvas), its own CSS goes to the component's class in components.css, and it stays where it is as the first instance. Name the element by \`selector\` (one match) or \`path\`. ${undo}`,
  { page, selector: z.string().optional().describe("CSS selector of the one element"),
    path: z.array(z.number().int()).optional().describe("child indices from <html>, the <style> counted (e.g. [1, 0, 2])"),
    name: z.string().describe("the component's class: lowercase letters, digits and single hyphens"),
    group: z.string().optional().describe("its group, a page of the Components canvas (default Components)") },
  (r) => text(`.${r.name}: main in ${r.main.file} (path ${r.main.path.join(" ")}) · the element is its instance at path ${r.path.join(" ")}`));

tool("rename", `Rename a layer, a page or a canvas. A layer (\`page\` with \`selector\`, one match, or \`path\`), as a double click on its row in Layers does: its data-name, the rest of the file as it was. A page (\`page\` alone): its file, in the same folder; its frames on every canvas and the links to it in every page follow; not an index.html. A canvas of breakpoints (\`canvas\` alone), as a double click on its row: its file. ${undo}`,
  { page: page.optional(), canvas: z.string().optional().describe("a canvas's name or file, to rename it instead"), selector: z.string().optional().describe("CSS selector of the one element"),
    path: z.array(z.number().int()).optional().describe("child indices from <html>, the <style> counted (e.g. [1, 0, 2])"),
    name: z.string().describe("the new name: a layer's as the user reads it (\"Hero\", \"Card grid\"); a page's or canvas's gives its file, in lowercase with hyphens") },
  (r) => text(r.canvas ? `canvas ${r.from} is ${r.canvas}` : r.path ? `${r.page}: path ${r.path.join(" ")} is "${r.name}"` : `${r.from} is ${r.page}${r.files ? ` · ${plural(r.files, "more file")} followed` : ""}`));

tool("page", `A new page, as the dock's Page does: <name>.html at the project's root, in the format (the sheets linked, an empty body), with one frame on a canvas, to the right of what is there. With \`duplicate\`, Duplicate page instead: that page copied as <page>-copy.html beside it (its title with " copy"), its frames like the original's. ${undo}`,
  { name: z.string().optional().describe("the page's name; its file is the name in lowercase with hyphens (not with duplicate)"),
    duplicate: page.optional().describe("a page to copy instead of a new one"),
    width: z.number().int().optional().describe("the frame's width in px (default 1440)"),
    canvas: z.string().optional().describe("the canvas's name or file (default the one the window shows, else the first)") },
  (r) => text(`${r.page} on ${r.canvas} at ${r.x},${r.y}${r.moved ? ` (the canvas moved from ${r.moved.from ?? "the default"} to ${r.moved.created})` : ""}`));

await server.connect(new StdioServerTransport());
