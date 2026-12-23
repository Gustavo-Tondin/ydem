// What every smoke module shares: the window's handles, real input and the selection the
// modules start from (`helpers(t)` puts them on `t`), and `wrote`, the one place that says
// what a step left in a file.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { request } from "node:http";
import { dirname, join, relative } from "node:path";

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// git's numstat of `from` → `file` as "added removed"; "0 0" when they are the same.
export const numstat = (from, file) =>
  spawnSync("git", ["diff", "--no-index", "--numstat", from, file], { encoding: "utf8" }).stdout.trim().split(/\s+/).slice(0, 2).join(" ") || "0 0";

// What a step left in `file`, against `from` (its text before the step, kept in a file): `lines`
// is the numstat it must have, `has` the texts (or RegExps) the file must now hold, `lacks` those
// it must not. `{ ok, lines, text }`: `lines` and `text` for the log line.
export const wrote = (file, { from, lines, has = [], lacks = [] } = {}) => {
  const text = readFileSync(file, "utf8");
  const n = from === undefined ? null : numstat(from, file);
  const holds = (h) => (h instanceof RegExp ? h.test(text) : text.includes(h));
  const ok = (lines === undefined || n === lines) && [has].flat().every(holds) && ![lacks].flat().some(holds);
  return { ok, lines: n, text };
};

// How many times `file` changes from now on, read every 2 ms (an empty read, the write's own
// truncation, does not count): `watch(file)` → a function that stops and says it. One action of the panel = 1.
export const watch = (file) => {
  const seen = [readFileSync(file, "utf8")];
  const t = setInterval(() => { const x = readFileSync(file, "utf8"); if (x && x !== seen.at(-1)) seen.push(x); }, 2);
  return () => (clearInterval(t), seen.length - 1);
};

export function helpers(t) {
  const { win, out } = t;
  const js = (code) => win.webContents.executeJavaScript(code).catch((err) => { throw new Error(`${err.message}\n  in: ${code.slice(0, 300)}`); });
  // `fs` = every frame as {f: iframe, w: window, d: document}.
  const frames = (expr) =>
    js(`(() => { const fs = [...document.querySelectorAll("iframe")].map((f) => ({ f, w: f.contentWindow, d: f.contentDocument })); return ${expr}; })()`);
  const painted = () => js("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))");
  const until = async (expr, ms = 5000) => {
    for (const t0 = Date.now(); !(await frames(expr)); await wait(5))
      if (Date.now() - t0 > ms) throw new Error(`timeout waiting for: ${expr}`);
  };
  const png = async (name) => {
    await painted();
    const image = await win.webContents.capturePage();
    writeFileSync(join(out, name), image.toPNG());
    console.log(`png: ${join(out, name)}`);
  };
  const view = () => js('document.querySelector(".canvas").dataset.view');
  const send = (e) => win.webContents.sendInputEvent(e);
  // The first heading or paragraph with no element inside (Ctrl+click goes to the deepest) of a
  // frame that does not scroll inside; the <style>@scope of the format is not an element inside.
  // Measured again where earlier steps may have moved it (--panel changes padding).
  const aim = () => frames(`(({ f, d }) => {
    const kids = (e) => [...e.children].filter((c) => c.localName !== "style");
    const el = [...d.body.querySelectorAll("h1, h2, p")].find((e) => !kids(e).length) ?? kids(d.body)[0], r = f.getBoundingClientRect(), z = r.width / f.dataset.width;
    const e = el.getBoundingClientRect();
    let depth = 0;
    for (let p = el; p.parentElement; p = p.parentElement) depth++;
    const n = el.nextElementSibling?.getBoundingClientRect();
    return { x: Math.round(r.left + (e.left + e.width / 2) * z), y: Math.round(r.top + (e.top + Math.min(e.height / 2, 4)) * z), tag: el.tagName.toLowerCase(), depth,
      next: n && { x: Math.round(r.left + (n.left + 4) * z), y: Math.round(r.top + (n.top + n.height / 2) * z), tag: el.nextElementSibling.tagName.toLowerCase() } };
  })(fs.find(({ f }) => f.dataset.scrolls !== "true"))`);
  const click = (p, n = 1, modifiers = []) => {
    for (let c = 1; c <= n; c++) send({ type: "mouseDown", ...p, button: "left", clickCount: c, modifiers }), send({ type: "mouseUp", ...p, button: "left", clickCount: c, modifiers });
  };
  const selected = async () => JSON.parse((await js('document.querySelector("[data-selection]")?.dataset.selection ?? "null"')));
  const depthOf = (s) => s?.selector.split(" > ").length - 1;
  // An MCP tool over the control socket.
  const tool = (name, input = {}) => new Promise((ok, fail) => request({ socketPath: process.env.CONTROL_SOCKET, path: `/${name}`, method: "POST" }, async (res) => {
    let t = "";
    for await (const c of res) t += c;
    ok(JSON.parse(t));
  }).on("error", fail).end(JSON.stringify(input)));
  // A row of the Layers: its path, text, centre, the tag's and the caret's centres, in view or not.
  const rowAt = (q) => js(`(() => { const e = document.querySelector(${JSON.stringify(q)}); if (!e) return null;
    const r = e.getBoundingClientRect(), l = e.closest(".panel__layers").getBoundingClientRect(), c = e.querySelector(".layers__caret").getBoundingClientRect();
    const t = e.querySelector(".layers__name").getBoundingClientRect();
    return { path: e.dataset.path, text: e.textContent.replace(/\\s+/g, ""), x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2),
      tag: { x: Math.round(t.left + t.width / 2), y: Math.round(t.top + t.height / 2) },
      caret: { x: Math.round(c.left + c.width / 2), y: Math.round(c.top + c.height / 2) }, seen: r.top >= l.top - 1 && r.bottom <= l.bottom + 1 }; })()`);
  const selectorOf = (p) => `:root${p.split(" ").map((i) => ` > :nth-child(${+i + 1})`).join("")}`;
  const tap = async (q) => {
    click(await js(`(() => { const r = document.querySelector(${JSON.stringify(q)}).getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`));
    await Promise.all([wait(150), painted()]);
  };
  // The dock's Text (P1a 9): the tool, a click at `p` on a page, `text` typed in the box, Enter.
  const typeText = async (p, text = "Texto") => {
    await tap(".dock__tool[data-tool=text]");
    await until('document.querySelector(".canvas").dataset.mode === "text"');
    click(p);
    await until('fs.some(({ d }) => d.activeElement?.getAttribute("contenteditable"))');
    await win.webContents.insertText(text);
    send({ type: "keyDown", keyCode: "Return" });
  };
  // What a module starts from, whatever ran before it: every frame loaded, no reload on its way in
  // behind one (a write the module before left) and no wave still crossing.
  const settled = () => until('fs.length && fs.every(({ f, d }) => d?.readyState === "complete" && d.body && !("busy" in f.dataset) && !f.nextElementSibling?.matches("iframe"))', 10000);
  // The selection the modules start from: Ctrl + click on the target, measured again and waited
  // for (under load the click lands after a fixed wait).
  const pick = async () => {
    await settled();
    click(await aim(), 1, ["control"]);
    await until(`(() => { const s = JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null"); return s?.label.startsWith("${t.target.tag}") && s.selector.split(" > ").length - 1 === ${t.target.depth}; })()`);
  };
  // What every module starts from, whatever ran before it: the copy back to the fixture's bytes
  // (the files that differ written again, the ones a module made gone), the app's projects.json
  // and ui.json gone, the editor opened again (no selection, no history, the canvas fitted as at
  // the start: `t.fitted`), every frame settled, then the selection the modules start from.
  // `prepare(root)`: files a module writes before the editor opens (a component made by the core):
  // the editor may open on another canvas (Components, the first), so no selection is made.
  const fresh = async (prepare) => {
    const { root, original, userData, project } = t;
    // The old page goes first: told of the files put back, it would keep its canvas in projects.json again.
    await win.webContents.loadURL("about:blank");
    if (root !== original) {
      const files = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((d) => d.isFile()).map((d) => relative(dir, join(d.parentPath, d.name)));
      const fixture = new Set(files(original));
      for (const f of files(root)) if (!fixture.has(f)) rmSync(join(root, f));
      for (const f of fixture) {
        const [from, to] = [join(original, f), join(root, f)];
        if (!existsSync(to) || !readFileSync(from).equals(readFileSync(to))) mkdirSync(dirname(to), { recursive: true }), copyFileSync(from, to);
      }
    }
    await prepare?.(root);
    for (const f of ["projects.json", "ui.json"]) rmSync(join(userData, f), { force: true });
    await project.open(root);
    await until(`document.querySelector(".canvas")?.dataset.fitted === "true"${prepare ? "" : ` && document.querySelector(".canvas").dataset.view === ${JSON.stringify(t.fitted)}`}`, 15000).catch(async (e) => { throw new Error(`${e.message}\n  open on ${await js('JSON.stringify({ ...document.querySelector(".canvas")?.dataset })')}`); });
    await settled();
    await wait(300);
    if (!prepare) await pick();
  };
  return Object.assign(t, { js, frames, painted, until, png, view, send, aim, click, selected, depthOf, tool, rowAt, selectorOf, tap, typeText, settled, pick, fresh });
}
