// Electron entry: opens a project in the format, captures the canvas, checks that wheel and `F`
// reach it through the pages, that a click selects (box, `selection` over the control socket),
// `P` / `V` switch to Use and back, the layers mark the selection and select by row, the panels
// collapse and come back, the zoom's − and +, H and the dark theme. Then each flag's module, in
// this order (the detail is on top of each module):
//   --read         folders outside the format open View only; Convert to a copy makes them editable
//   --canvases     the canvas list: switch, create, rename, move and copy pages between canvases
//   --screens      the plates: one per page, the bars, Single and Side by side
//   --variant      a plate's widths by the right button: remove, add, other width, make source
//   --arrange      drags a plate and a reference on the canvas
//   --edge         drags a frame's right border: the breakpoint's value, the canvases and the page's <style>s, Esc, Ctrl+Z (C2)
//   --panel        types into the style panel (--undo: Ctrl+Z and Ctrl+Shift+Z over it)
//   --move         drags a layer in the Layers
//   --insert       inserts from the dock (a Text by the tool, Frame); a Rectangle added while the page reloads (held) ends in every frame, selected
//   --text         the Text tool: a click opens a box typed in (Enter writes it, empty it goes unwritten), a drag one that wide, a double click types in a text (P1a 9)
//   --rename       layers by name, renamed by a double click or Enter; the panel names an unnamed layer (D5)
//   --tag          Tag in Typography: Paragraph ↔ Heading 1-6, only the tag in the file (D27)
//   --image        Fill's Image from the folder, Fit, Import, Ctrl+V of a picture on the canvas (D28)
//   --page         the dock's Page: a drag draws a new page, named in place; Ctrl+Z takes it away (D26); the page selected by its plate's name: the Page section (Title, Language, Background, breakpoints), the right panel gone with nothing selected; Height Auto/Fixed (H3) and no scrollbar on a frame (M1); Duplicate page (B3)
//   --commands     the MCP's breakpoint, component and page write what their buttons write; one Ctrl+Z each; no window: straight to disk (D6, D7)
//   --design       a design canvas from the host (CL): create (Ctrl+Z deletes it), each frame op and an insert in a frame one Ctrl+Z each; a width refused; a hand edit undone to the text before
//   --drawing      a design canvas in the window (CL): its row opens one world, frames where the file has them and named; selection, Layers, a panel write with no @media, a frame renamed, + makes a design canvas, the MCP's show of a frame, pan and zoom in paints/s
//   --code         the Code tab of a selected element
//   --export       the folder's menu in the title bar, Export… and its dialog: the folder as a plain site beside it
//   --organize     the folder's menu opens Organize: Link, a token renamed and Created, ×, a component; the cards the same; Ctrl+Z
//   --bp           writes from a frame other than the source
//   --frames       a design canvas's frames by gesture (CL): the dock's Frame draws one (a click: 1440 × 900), handles in px and Fit content, Ctrl+D, the name dragged (magnet, Ctrl+Z), Alt + drag a copy, an element dragged between frames, Frame in a frame, Delete on the right button; a marquee in the world selects frames
//   --source       writes from the frames of a mobile source
//   --breakpoints  Shift + click on bars: one write at several breakpoints, Mixed, Apply to… (C4)
//   --hide         Delete, hide and show at one width
//   --order        reorders at one width in the Layers
//   --drag         drags a selected element on the canvas
//   --multi        selects several elements (Shift, the Layers, the marquee) and writes them together
//   --tokens       picks tokens and fonts from the panel's lists (needs Google Fonts)
//   --layout       Display, Direction, Position, size and the align pad
//   --field-menu   W as Figma's: the computed value as text, a press selects it, the dark menu, a bare number, the drag
//   --fill         Fill, Border and Effects, the gradient
//   --library      the variables and a collection's mode from the panel with nothing selected
//   --token-field  types into fields that show a token, and detaches one
//   --colors       swaps a Selection color from its list
//   --styles       creates a Style from the selection, applies, edits, detaches it, Fluid (D17, D24)
//   --modes        the table of the variables, a container in a mode and its children (D20)
//   --components   Create component, insert an instance, Go to component, the main's style in its class (D16)
//   --enter        a fast series of clicks goes into a child with its parent's box; a click keeps it, Esc goes up (P7)
//   --instances    an instance locked: refusals, Delete hides, ↺, Reset, Make component variable, a new part on 2 pages, a variation made in place (D6, D13)
//   --variants     New variant, rename, a variation's own value, Multi-edit, an instance's Variant, a new part (D16), the Device property (D30), a state held on the canvas and an instance's State (D23)
//   --handles      the gap and padding handles on the canvas; an auto margin marked apart from the gap
//   --resize       the size handles on the canvas
//   --guides       the magnet and Alt's distances
//   --nudge        moves an absolute element by drag and arrows
//   --panels       drags the panels' edges
//   --tabs         the window's tabs and Home: open, switch, close, recents (P1b 3)
//   --updates      a newer version on the title bar, the daily check and its setting, with a fake engine (P1b 5)
//   --fps          pan, zoom and drag in paints a second
//   --edit <file>  how a change on disk reaches the frames
// The app's projects.json goes to a userData of its own under --out. Each flag is a module,
// test/smoke/<flag>.js (--undo is in panel.js), marked `gesture` or `model`, listed in
// test/smoke/flags.js; what they share is in test/smoke/helpers.js, and every check of what a step
// wrote goes through its `wrote`. A failure in the steps above stops the smoke; a module's does not.
// Every flag at once, split over parallel processes: test/battery.js.
// Usage:
//   electron test/smoke.js <folder> --out <dir> [--edit <file relative to folder>] [--read] [--canvases] [--screens] [--variant] [--arrange] [--edge] [--panel] [--undo] [--enter] [--move] [--insert] [--rename] [--page] [--commands] [--design] [--drawing] [--frames] [--clip] [--tag] [--image] [--code] [--bp] [--source] [--breakpoints] [--hide] [--order] [--drag] [--multi] [--tokens] [--layout] [--field-menu] [--fill] [--library] [--token-field] [--colors] [--styles] [--modes] [--components] [--variants] [--instances] [--export] [--organize] [--handles] [--resize] [--guides] [--nudge] [--panels] [--tabs] [--updates] [--fps] [--show]
import { app, nativeTheme, webContents } from "electron";
import { EventEmitter } from "node:events";
import { cpSync, mkdirSync, mkdtempSync } from "node:fs";
import { join, resolve } from "node:path";
import { startControl } from "../src/main/control.js";
import { render } from "../src/main/render.js";
import { createTabs } from "../src/main/tabs.js";
import { createUpdates } from "../src/main/updater.js";
import { early, late, looking } from "./smoke/flags.js";
import { helpers, wait as pause } from "./smoke/helpers.js";

const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const cwd = process.env.INIT_CWD ?? ".";
const out = resolve(cwd, opt("--out") ?? ".");
const edit = opt("--edit");
const on = (flag) => args.includes(flag) || (flag === "--panel" && args.includes("--undo"));
// A module that returns non-zero or throws fails, and the next one runs anyway; the smoke exits 1
// at the end if any failed. Each one after --read starts from the fixture as it is and the editor
// as it opens (`fresh`): none leans on another. `smoke --flag: ok|FAIL · N s` is what
// test/battery.js reads.
const failed = [];
const run = async (t, flags) => {
  for (const flag of flags.filter(on)) {
    const t0 = Date.now();
    const code = await (async () => {
      if (!early.includes(flag)) await t.fresh();
      return (await import(`./smoke/${flag.slice(2)}.js`)).default(t);
    })().catch((err) => (console.error(err), 1));
    if (code) failed.push(flag);
    console.log(`smoke ${flag}: ${code ? "FAIL" : "ok"} · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
};

// A start that hangs (seen only inside the battery, inside openProject) says where and what the
// page still waits for, and fails in 60 s.
let stage = "ready";
const stuck = async () => {
  const wc = webContents.getAllWebContents()[0];
  const code = `JSON.stringify({ state: document.readyState, frames: [...document.querySelectorAll("iframe")].map((f) => [f.src, f.contentDocument?.readyState]), loaded: performance.getEntriesByType("resource").map((r) => r.name) })`;
  const page = await Promise.race([pause(4000).then(() => "the renderer does not answer"), (async () => {
    if (!wc) return "no window";
    wc.debugger.attach();
    return (await wc.debugger.sendCommand("Runtime.evaluate", { expression: code })).result.value;
  })().catch((e) => e.message)]);
  console.log(`start STUCK at "${stage}" for 60 s · ${wc?.getURL()} loading ${wc?.isLoading()} · ${page}`);
  process.exit(1);
};

async function main() {
  if (!args[0] || args[0].startsWith("--")) throw new Error("usage: smoke <folder> --out <dir> [--edit <file>] [--fps] [--show]");
  mkdirSync(out, { recursive: true });
  const original = resolve(cwd, args[0]);
  let root = original;
  if (edit || [...early, ...late].some((f) => on(f) && !looking.includes(f))) {
    // Edit a copy: the fixture in the repo stays untouched.
    cpSync(root, join(out, "projeto"), { recursive: true });
    root = join(out, "projeto");
  }

  const show = args.includes("--show");
  const userData = mkdtempSync(join(out, "user-data-")); // never the real one
  app.setPath("userData", userData);
  process.env.CONTROL_SOCKET = join(mkdtempSync(join(out, "control-")), "control.sock"); // its own socket (mode 700): an open app keeps its own
  const starting = !show && setTimeout(stuck, 60e3); // --show waits for the focus
  stage = "openProject";
  // What electron-updater would do (--updates drives it); nothing here asks for a version by itself.
  const engine = Object.assign(new EventEmitter(), {
    asked: 0, swapped: 0, fails: false, answer: null, finish: null,
    async checkForUpdates() {
      this.asked++;
      if (this.fails) throw new Error("no network");
      return { isUpdateAvailable: !!this.answer, updateInfo: { version: this.answer } };
    },
    downloadUpdate() {
      if (this.fails) return Promise.reject(new Error("no network"));
      return new Promise((done) => (this.finish = done, this.emit("download-progress", { percent: 42.7 })));
    },
    quitAndInstall() { this.swapped++, this.emit("error", new Error("the folder is read-only")); },
  });
  const updates = createUpdates({ can: true, engine: async () => engine });
  const tabs = createTabs({ show, updates });
  const project = await tabs.open(root);
  stage = "startControl";
  const win = { webContents: project.web, isFocused: () => project.win.isFocused() }; // the view of its tab
  await startControl(async (_folder, { page } = {}) => ({ project, page }), () => [project.root]); // one window: every call is its
  // A window nobody sees gets no frames from the compositor (niri opens it off view).
  if (show) for (console.log("waiting for the window to get focus…"); !win.isFocused(); ) await pause(100);
  const t = helpers({ win, tabs, updates, engine, out, args, edit, undo: args.includes("--undo"), project, root, original, userData, show });
  const { js, frames, painted, until, png, view, send, aim, click, selected, depthOf, tool, rowAt, selectorOf, tap } = t;
  // A pause also waits for two frames painted: with the CPU taken the input arrives later.
  const wait = (ms) => Promise.all([pause(ms), painted()]);
  stage = "frames";

  await until('document.querySelector(".canvas")?.dataset.fitted === "true" && fs.every(({ d }) => d?.readyState === "complete")');
  const list = await frames(`fs.map(({ f, w }) => ({ src: f.dataset.src, width: f.dataset.width, h: f.offsetHeight,
    scrolls: f.dataset.scrolls, status: w.performance.getEntriesByType("navigation")[0]?.responseStatus }))`);
  for (const f of list) console.log(`frame: ${f.src} · ${f.width} · ${f.h} px${f.scrolls === "true" ? " · scrolls" : ""} · HTTP ${f.status}`);
  clearTimeout(starting);
  if (!list.length || list.some((f) => f.status !== 200)) throw new Error("no frames, or a frame loaded with HTTP ≠ 200");
  await png("smoke-canvas.png");

  // Real input over a frame that does not scroll inside: wheel pans the canvas, `F` fits again.
  const fitted = (t.fitted = await view());
  const at = await frames("(({ f }) => { const r = f.getBoundingClientRect(); return { x: Math.round(r.left + 20), y: Math.round(r.top + 20) }; })(fs.find(({ f }) => f.dataset.scrolls !== 'true'))");
  win.webContents.sendInputEvent({ type: "mouseWheel", ...at, deltaX: 0, deltaY: -120, canScroll: true });
  await wait(100);
  const panned = await view();
  win.webContents.sendInputEvent({ type: "keyDown", keyCode: "F" });
  await wait(100);
  const back = await view();
  // Space + drag over the same frame.
  send({ type: "keyDown", keyCode: "Space" });
  await wait(50);
  send({ type: "mouseDown", ...at, button: "left", clickCount: 1 });
  send({ type: "mouseMove", x: at.x + 100, y: at.y + 50, button: "left" });
  send({ type: "mouseUp", x: at.x + 100, y: at.y + 50, button: "left", clickCount: 1 });
  send({ type: "keyUp", keyCode: "Space" });
  await wait(100);
  const [dx, dy] = (await view()).split(" ").map((n, i) => Math.round(n - fitted.split(" ")[i]));
  send({ type: "keyDown", keyCode: "F" });
  await wait(100);
  const inputOk = panned !== fitted && back === fitted && dx === 100 && dy === 50;
  console.log(`input: wheel over a frame ${panned !== fitted ? "pans" : "DOES NOT pan"} · F ${back === fitted ? "fits" : "DOES NOT fit"} · space+drag moves ${dx},${dy} (want 100,50)`);
  if (!inputOk) return 1;

  // Select with real input on an element of a frame that does not scroll inside, in Figma's
  // order: a click selects the frame (body), each further fast click one level in, Esc one level
  // out, Ctrl + click straight to it. Then the box on the canvas must be the one an off-screen
  // render gives for the published selector.
  const target = await aim();
  Object.assign(t, { target, list, at });
  await run(t, early); // --read
  // One fast series of clicks: the first one already below <body> (as in Figma), each further
  // one a stop deeper, until the target.
  const chain = [];
  const steps = [];
  for (let c = 1; c <= 12 && !(steps.at(-1) >= target.depth); c++) {
    send({ type: "mouseDown", ...target, button: "left", clickCount: c });
    send({ type: "mouseUp", ...target, button: "left", clickCount: c });
    await wait(20);
    chain.push((await selected())?.label);
    steps.push(depthOf(await selected()));
  }
  send({ type: "keyDown", keyCode: "Escape" });
  await wait(50);
  const out1 = depthOf(await selected());
  // One padding tick per side with padding (Figma's marks), drawn for the parent.
  const padSides = (await selected()).padding.filter((v) => v > 0).length;
  const padTicks = await js('document.querySelectorAll(".sel__tick--pad").length');
  for (let i = 0; i < 12 && (await selected()); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(30);
  const cleared = !(await selected());
  // Nothing selected: the right panel's tokens, at most 12 rows a group; "Show all" opens the rest
  // of a longer one and closes it again.
  if (cleared && (await until('document.querySelector("aside .tokens [data-group]")', 3000).then(() => true, () => false))) {
    const groups = `[...document.querySelectorAll("aside .tokens [data-group]")]`;
    const count = (when) => js(`${groups}.map((g) => g.querySelectorAll("[data-token]").length + "/" + g.querySelector(".tokens__note").textContent).join(" ")`).then((t) => `${when} ${t}`);
    const shut = await count("shut");
    const long = await js(`${groups}.find((g) => g.querySelector("[data-more]"))?.dataset.group ?? ""`);
    const toggle = () => js(`document.querySelector('aside .tokens [data-group="${long}"] [data-more]').click()`).then(painted);
    const [open, again] = long ? [await toggle().then(() => count("all")), await toggle().then(() => count("shut"))] : ["", ""];
    const fits = (t) => t.split(" ").slice(1).every((x) => { const [n, of] = x.split("/").map(Number); return n === Math.min(of, 12); });
    const good = fits(shut) && (!long || (again === shut && open.split(" ").slice(1).some((x) => x.split("/")[0] === x.split("/")[1] && +x.split("/")[0] > 12)));
    console.log(`tokens: ${shut}${long ? ` · Show all ${long} → ${open} · Show less → ${again}` : " · no group over 12"} · ${good ? "ok" : "WRONG"}`);
    if (!good) return 1;
  }
  click(target, 1, ["control"]);
  await wait(100);
  let sel = await selected();
  // A click at that depth selects the sibling under the pointer, not the frame.
  let sibling = "no sibling to try";
  if (target.next) {
    click(target.next);
    await wait(100);
    const s2 = await selected();
    sibling = s2?.label.startsWith(target.next.tag) && depthOf(s2) === target.depth ? `click on the sibling → ${s2.label}` : `click on the sibling WRONG ${s2?.label}`;
    click(target, 1, ["control"]);
    await wait(100);
    sel = await selected();
  }
  // The frame's label selects the page's <body>.
  const label = await frames(`(({ f }) => { const r = f.closest(".frame").querySelector(".frame__bar").getBoundingClientRect(); return { x: Math.round(r.left + 6), y: Math.round(r.top + r.height / 2) }; })(fs.find(({ f }) => f.dataset.src === ${JSON.stringify(sel.page)} && f.dataset.width === "${sel.width}"))`);
  click(label);
  await wait(100);
  const byLabel = (await selected())?.label;
  // <body>'s size label may sit over the target (a heading at the top of the page): Esc first.
  send({ type: "keyDown", keyCode: "Escape" });
  await wait(50);
  click(target, 1, ["control"]);
  await wait(100);
  sel = await selected();
  const orderOk = !sibling.includes("WRONG") && byLabel?.split(".")[0] === "body" && steps[0] > 1 && steps.every((d, i) => !i || d > steps[i - 1]) && steps.at(-1) === target.depth && out1 === target.depth - 1 && padTicks === padSides && cleared && depthOf(sel) === target.depth;
  console.log(`order: ${chain.length} fast clicks → ${chain.join(" → ")} · Esc → depth ${out1} (${padTicks} padding ticks, ${padSides} sides with padding) · Esc… → ${cleared ? "nothing" : "STILL SELECTED"} · Ctrl+click → ${sel?.label} · ${sibling} · frame label → ${byLabel} · ${orderOk ? "ok" : "WRONG"}`);
  if (!sel) return console.log("select: Ctrl + click selected NOTHING"), 1;
  const box = await render(`http://127.0.0.1:${project.port}/project/${encodeURI(sel.page)}`, sel.width, (r) => r.run("box", { selector: sel.selector }));
  const mcp = (await tool("selection")).result;
  await png("smoke-selecao.png");
  const boxOk = sel.label.startsWith(target.tag) && box.every((v, i) => Math.abs(v - sel.box[i]) <= 1);
  const mcpOk = mcp?.selector === sel.selector && mcp.rules.groups.length > 0;
  console.log(`select: ${sel.label} in ${sel.page}@${sel.width} · canvas [${sel.box}] · render [${box}] ${boxOk ? "same" : "DIFFER"} · selection over the socket ${mcpOk ? `same selector, ${mcp.rules.groups.length} rules` : `WRONG ${JSON.stringify(mcp)?.slice(0, 200)}`}`);

  // Layers: the Ctrl + click above marks its row (ancestors open, row in view); the pointer over
  // the parent's row outlines it on the page; a click on that row selects it on the canvas; its
  // caret closes and opens it again.
  const rows = () => js('document.querySelectorAll(".layers__row").length');
  const hovs = () => js('document.querySelectorAll(".hov").length');
  const mark = await rowAt('.layers__row[aria-selected="true"]');
  const up = mark?.path.split(" ").slice(0, -1).join(" ");
  const parentRow = mark && (await rowAt(`.layers__row[data-path="${up}"]`));
  // The row shows the layer's name (F1): its data-name, else (a heading) its text, never tag.class.
  const name = await frames(`(({ d }) => { const e = d.querySelector(${JSON.stringify(sel.selector)}); return (e?.getAttribute("data-name") ?? e?.textContent.trim().replace(/\\s+/g, " ")) ?? ""; })(fs.find(({ f }) => f.dataset.src === ${JSON.stringify(sel.page)}))`);
  let layersOk = !!(mark && parentRow) && selectorOf(mark.path) === sel.selector && mark.text === name.replace(/\s+/g, "") && mark.seen;
  if (layersOk) {
    send({ type: "mouseMove", x: parentRow.x, y: parentRow.y });
    await wait(50);
    const hovered = await hovs();
    click(parentRow);
    await wait(100);
    const viaRow = (await selected())?.selector;
    const marked = (await rowAt('.layers__row[aria-selected="true"]'))?.path;
    const n0 = await rows();
    click(parentRow.caret);
    await wait(50);
    const n1 = await rows();
    click(parentRow.caret);
    await wait(50);
    const n2 = await rows();
    const kept = (await selected())?.selector;
    // Keys on the focused row (the click focused it): ↓ selects and focuses the next row, ↑ comes
    // back, ← closes the open row, → opens it again.
    const nextPath = await js(`document.querySelector('.layers__row[data-path="${up}"]')?.nextElementSibling?.dataset.path ?? null`);
    const press1 = async (k) => (send({ type: "keyDown", keyCode: k }), await wait(100), [(await rowAt('.layers__row[aria-selected="true"]'))?.path, await js("document.activeElement?.dataset?.path ?? null")]);
    const [down1, up1] = [await press1("Down"), await press1("Up")];
    await press1("Left");
    const nL = await rows();
    await press1("Right");
    const nR = await rows();
    const keysOk = !!nextPath && down1.every((p) => p === nextPath) && up1.every((p) => p === up) && nL === n1 && nR === n0 && (await selected())?.selector === viaRow;
    // Open all and close all from the title (the selection's row stays shown, marked); the
    // Components tab leaves the layers in view.
    const press = async (q) => {
      const p = await js(`(() => { const r = document.querySelector(${JSON.stringify(q)}).getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
      click(p);
      await wait(100);
    };
    await press('.panel__action[aria-label="Expand all"]');
    const n3 = await rows();
    await press('.panel__action[aria-label="Collapse all"]');
    const n4 = await rows();
    const folded = await rowAt('.layers__row[aria-selected="true"]');
    await press(".panel__tab:nth-child(2)");
    // The Components tab takes the place of the layers (D14), the canvases stay above.
    const withComponents = await js('!!document.querySelector(".components") && !!document.querySelector(".panel__row--canvas") && document.querySelectorAll(".layers__row").length');
    await press(".panel__tab:nth-child(1)");
    // With nothing selected (Esc out), the layers still list every frame, the last one still open.
    for (let i = 0; i < 8 && (await selected()); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(50);
    const bare = await js('JSON.stringify([document.querySelectorAll(".layers__row--breakpoint").length, document.querySelectorAll(".layers__row").length])').then(JSON.parse);
    // The caret of a page's row folds its breakpoints away and back (8b).
    const shownRows = () => js('[...document.querySelectorAll(".layers__row--breakpoint")].filter((r) => r.offsetParent).length');
    await press(".panel__page .panel__caret");
    const pageFolded = await shownRows();
    await press(".panel__page .panel__caret");
    const pageOk = pageFolded < bare[0] && (await shownRows()) === bare[0] && !(await selected());
    const foldOk = n3 > n0 && n4 <= n0 && n4 < n3 && folded?.path === up && folded.seen && withComponents === 0 && !(await selected()) && bare[0] === list.length && bare[1] > 0 && pageOk;
    send({ type: "mouseMove", x: target.x, y: target.y });
    await wait(50);
    const left = await hovs();
    layersOk = hovered === 1 && viaRow === selectorOf(up) && marked === up && n1 < n0 && n2 === n0 && kept === viaRow && left === 0 && foldOk && keysOk;
    await png("smoke-camadas.png");
    console.log(`layers: Ctrl+click → row "${mark.text}" marked${mark.seen ? ", in view" : ""} · pointer on "${parentRow.text}" → ${hovered} outline · click → selection ${viaRow === selectorOf(up) ? "same selector" : `WRONG ${viaRow}`}, row ${marked === up ? "marked" : "NOT marked"} · caret ${n0} → ${n1} → ${n2} rows · keys ↓ ${down1[0] === nextPath ? "next row" : `WRONG ${down1}`}${down1[1] === nextPath ? " (focused)" : " NOT FOCUSED"} ↑ ${up1[0] === up ? "back" : `WRONG ${up1}`} ← ${nL} → ${nR} rows · pointer out → ${left} outline · open all ${n3}, close all ${n4} rows, selection's row ${folded?.path === up && folded.seen ? "shown" : "NOT shown"} · Components tab → ${withComponents} layer rows, canvases kept · nothing selected → ${bare[0]}/${list.length} frame rows, ${bare[1]} layer rows · page caret → ${pageFolded} frame rows, again → all${pageOk ? "" : " WRONG"} · ${layersOk ? "ok" : "FAIL"}`);
    click(target, 1, ["control"]);
    await wait(100);
    sel = await selected();
  } else console.log(`layers: Ctrl+click → row ${JSON.stringify(mark)} for ${sel.selector} · FAIL`);

  // P: the pointer goes to the page (a click arrives there) and the selection is hidden and kept; V: back.
  send({ type: "keyDown", keyCode: "P" });
  await wait(50);
  await frames('fs.forEach(({ w, d }) => ((w.__clicks = 0), d.addEventListener("click", () => w.__clicks++)))');
  click(target);
  await wait(100);
  const clicks = await frames("fs.reduce((n, { w }) => n + w.__clicks, 0)");
  const hidden = await js('getComputedStyle(document.querySelector("[data-selection]")).display === "none"');
  const kept = (await selected())?.selector === sel.selector;
  const usingMode = await js('document.querySelector(".canvas").dataset.mode');
  await png("smoke-usar.png");
  send({ type: "keyDown", keyCode: "V" });
  await wait(50);
  click(target);
  await wait(100);
  const selectMode = await js('document.querySelector(".canvas").dataset.mode');
  const again = await frames("fs.reduce((n, { w }) => n + w.__clicks, 0)");
  const useOk = usingMode === "use" && clicks === 1 && hidden && kept && selectMode === "select" && again === 1;
  console.log(`use: P → ${usingMode} · page got ${clicks} click(s) · selection ${hidden ? "hidden" : "SHOWN"}, ${kept ? "kept" : "CHANGED"} · V → ${selectMode} · page clicks after V ${again}`);
  if (!(orderOk && boxOk && mcpOk && layersOk && useOk)) return 1;

  // The window's chrome (0.29.0), real input: each side panel collapses from the icon on its top
  // and comes back from the canvas corner; the panels float over the canvas (P1a 1), so neither its
  // width nor the pages on screen change; − and +
  // of the zoom are one wheel notch each; H takes the hand (a drag pans, no selection); then a
  // capture in the dark theme.
  const where = () => js('(() => { const f = document.querySelector("iframe").getBoundingClientRect(), c = document.querySelector(".app__canvas"); return `${Math.round(f.left)},${Math.round(f.top)} ${c.offsetWidth}`; })()');
  const at0 = await where();
  await tap(".panel__collapse--left");
  await tap(".panel__collapse--right");
  const closed = await where();
  const hiddenBoth = await js('[...document.querySelectorAll(".panel")].every((p) => p.hidden) && document.querySelectorAll(".app__reopen").length === 2');
  await png("smoke-recolhido.png");
  await tap(".app__reopen");
  await tap(".app__reopen--right");
  const reopened = await where();
  const z = async () => [Number((await view()).split(" ")[2]), await js('document.querySelector(".zoom__value").textContent')];
  const [z0] = await z();
  await tap('.zoom__step[aria-label="Zoom in"]');
  const [z1, shownZ] = await z();
  await tap('.zoom__step[aria-label="Zoom out"]');
  const [z2] = await z();
  send({ type: "keyDown", keyCode: "H" });
  await wait(50);
  const hand = [await js('document.querySelector(".canvas").dataset.mode'), await js('document.querySelector(".dock__tip")?.textContent')];
  const v0 = await view();
  send({ type: "mouseDown", ...target, button: "left", clickCount: 1 });
  send({ type: "mouseMove", x: target.x + 40, y: target.y + 20, button: "left" });
  send({ type: "mouseUp", x: target.x + 40, y: target.y + 20, button: "left", clickCount: 1 });
  await wait(100);
  const handMoved = (await view()).split(" ").map((n, i) => Math.round(n - v0.split(" ")[i])).slice(0, 2).join();
  // Drag back: the next steps click at `target`, measured with the canvas where it was.
  send({ type: "mouseDown", x: target.x + 40, y: target.y + 20, button: "left", clickCount: 1 });
  send({ type: "mouseMove", ...target, button: "left" });
  send({ type: "mouseUp", ...target, button: "left", clickCount: 1 });
  await wait(100);
  const handBack = (await view()).split(" ").slice(0, 2).every((n, i) => Math.abs(n - v0.split(" ")[i]) < 0.5);
  // The tile's corners: the compositor's window radius minus the gutter, or the design's 1.75rem.
  const corner = await js(`window.bridge.getInfo().then(({ radius }) => { const app = getComputedStyle(document.querySelector(".app")), gutter = parseFloat(app.paddingBottom);
    return { radius, gutter, want: radius === null ? 28 : Math.max(0, radius - gutter), got: parseFloat(getComputedStyle(document.querySelector(".panel")).borderBottomLeftRadius) }; })`);
  const cornerOk = corner.gutter === 6 && corner.got === corner.want;
  console.log(`window: system radius ${corner.radius ?? "unknown"} px, gutter ${corner.gutter} px → tile corner ${corner.got} px (want ${corner.want}) · ${cornerOk ? "ok" : "FAIL"}`);
  if (!cornerOk) return 1;
  // The dock's caret opens the tools menu (Select, Use, Hand, the active one checked); a pick
  // sets the tool and closes it; Esc closes it and leaves the selection alone.
  const menuState = () => js(`(() => { const m = document.querySelector("#dock-tools");
    return { open: m.matches(":popover-open"), items: [...m.querySelectorAll(".dock__item")].map((b) => b.querySelector(".dock__name").textContent + b.querySelector(".dock__key").textContent + (b.getAttribute("aria-checked") === "true" ? "*" : "")).join(" "),
      mode: document.querySelector(".canvas").dataset.mode, tip: document.querySelector(".dock__tip")?.textContent ?? null, sel: document.querySelector("[data-selection]")?.dataset.selection ?? null }; })()`);
  await tap(".dock__caret");
  const menuOpen = await menuState();
  await png("smoke-menu.png");
  await tap('.dock__item[aria-checked="false"]:nth-child(2)');
  const menuPicked = await menuState();
  await tap(".dock__caret");
  send({ type: "keyDown", keyCode: "Escape" });
  await wait(100);
  const menuEsc = await menuState();
  const menuOk = menuOpen.open && menuOpen.items === "SelectV UseP HandH*" && menuOpen.tip === null && !menuPicked.open && menuPicked.mode === "use" && menuPicked.tip === "USE (P)"
    && !menuEsc.open && menuEsc.sel === menuPicked.sel && menuEsc.mode === "use";
  console.log(`dock menu: caret → ${menuOpen.open ? "open" : "CLOSED"} "${menuOpen.items}" · Use → ${menuPicked.open ? "STILL OPEN" : "closed"}, ${menuPicked.mode}, "${menuPicked.tip}" · Esc → ${menuEsc.open ? "STILL OPEN" : "closed"}, selection ${menuEsc.sel === menuPicked.sel ? `kept (${menuEsc.sel ? JSON.parse(menuEsc.sel).selector : "none"})` : "CHANGED"} · ${menuOk ? "ok" : "FAIL"}`);
  if (!menuOk) return 1;
  // The tip shows only under the pointer; the radii inside the dock and the menu are concentric.
  const tipAt = () => js(`getComputedStyle(document.querySelector(".dock__tip")).opacity`);
  send({ type: "mouseMove", x: 5, y: 300 });
  await wait(250);
  const tipAway = await tipAt();
  send({ type: "mouseMove", ...(await js(`(() => { const r = document.querySelector(".dock__tool").getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`)) });
  await wait(250);
  const tipOver = await tipAt();
  send({ type: "mouseMove", x: 5, y: 300 });
  const radii = await js(`(() => { const px = (q, p) => parseFloat(getComputedStyle(document.querySelector(q))[p]);
    return [px(".dock", "borderTopLeftRadius") - px(".dock", "paddingTop"), px(".dock__tool", "borderTopLeftRadius"), px(".dock__caret", "borderTopLeftRadius"),
      px("#dock-tools", "borderTopLeftRadius") - px("#dock-tools", "paddingTop"), px("#dock-tools .dock__item", "borderTopLeftRadius")]; })()`);
  const tipOk = tipAway === "0" && tipOver === "1" && radii[0] === radii[1] && radii[1] === radii[2] && radii[3] === radii[4];
  console.log(`dock tip: away ${tipAway}, over the tool ${tipOver} · radii dock − pad ${radii[0]} = tool ${radii[1]} = caret ${radii[2]} · menu − pad ${radii[3]} = item ${radii[4]} · ${tipOk ? "ok" : "FAIL"}`);
  if (!tipOk) return 1;
  send({ type: "keyDown", keyCode: "V" });
  await wait(50);
  nativeTheme.themeSource = "dark";
  await wait(200);
  const floor = await js("getComputedStyle(document.body).backgroundColor");
  await png("smoke-escuro.png");
  nativeTheme.themeSource = "system";
  const near = (a, b) => Math.abs(a / b - 1) < 0.001;
  const [pos0, w0] = at0.split(" "), [posC, wC] = closed.split(" ");
  const chromeOk = posC === pos0 && wC === w0 && hiddenBoth && reopened === at0 && near(z1, z0 * Math.exp(0.5)) && shownZ === `${Math.round(z1 * 100)}%` && near(z2, z0)
    && hand[0] === "hand" && hand[1] === "HAND (H)" && handMoved === "40,20" && handBack && floor === "rgb(24, 22, 20)";
  console.log(`chrome: both panels collapsed → canvas ${w0} → ${wC} px wide (want the same), first frame ${posC === pos0 ? "kept at" : "MOVED from"} ${pos0}${posC === pos0 ? "" : ` to ${posC}`}, ${hiddenBoth ? "2 reopen buttons" : "PANELS OR BUTTONS WRONG"} · reopened ${reopened === at0 ? "as before" : `DIFFERENT ${reopened}`}`);
  console.log(`  zoom + ${z0.toFixed(3)} → ${z1.toFixed(3)} (×${(z1 / z0).toFixed(4)}, "${shownZ}") · − → ${z2.toFixed(3)} · H → ${hand[0]} "${hand[1]}" · drag ${handMoved} (want 40,20), ${handBack ? "back" : "NOT BACK"} · dark floor ${floor} · ${chromeOk ? "ok" : "FAIL"}`);
  if (!chromeOk) return 1;

  await run(t, edit ? [...late, "--edit"] : late);
  if (failed.length) console.log(`smoke failed: ${failed.join(" ")}`);
  return failed.length ? 1 : 0;
}

app.whenReady()
  .then(main)
  .then((code) => app.exit(code))
  .catch((err) => (console.error(err), app.exit(1)));
