// model · --commands
import { cpSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parseCanvas } from "../../src/core/canvas/index.js";
import { serveProject } from "../../src/main/app.js";
import { wait } from "./helpers.js";

export default async function commands(t) {
  const { frames, js, out, root, send, tool } = t;
  // The MCP's commands (D7) on site-formato: each writes what its button's IPC writes, byte for
  // byte, and one Ctrl+Z gives the files back as they were. Breakpoint add 600, remove 540 and make
  // 768 the source of sobre.html (canvas main); remove 360, on both canvases, one step; Create
  // component "aviso" from the <p> of "Bloco alto" by selector; Page "Contato" 800 wide. With no
  // window (D6), the same bytes straight to disk; D11: a file with a blocking problem refuses (a sheet: every write), a warning does not.
  const MAIN = ".ydem/canvas/main.html";
  const files = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((d) => d.isFile()).map((d) => relative(dir, join(d.parentPath, d.name)));
  const snap = (dir = root) => new Map(files(dir).toSorted().map((f) => [f, readFileSync(join(dir, f), "utf8")]));
  const differ = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((f) => a.get(f) !== b.get(f));
  const lineOf = (src) => parseCanvas(readFileSync(join(root, MAIN), "utf8")).frames.find((f) => f.src === src).line;
  const undo = async () => {
    const before = snap();
    await js("document.activeElement?.blur()");
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    for (const t0 = Date.now(); !differ(snap(), before).length && Date.now() - t0 < 5000; ) await wait(20);
    await wait(300);
  };
  const SEL = '[data-name="Bloco alto"] > p';
  const pathIn = (src, sel) => frames(`(() => { const d = fs.find(({ f }) => f.dataset.src === ${JSON.stringify(src)}).d, e = d.querySelector(${JSON.stringify(sel)}), p = [];
    for (let x = e; x !== d.documentElement; x = x.parentElement) p.unshift([...x.parentElement.children].indexOf(x));
    return p; })()`);
  const cases = [
    ["breakpoint add 600", "breakpoint", { page: "sobre.html", width: 600, op: "add" }, () => ["editCanvas", { file: MAIN, op: "add", line: lineOf("sobre.html"), src: "sobre.html", width: 600 }]],
    ["breakpoint remove 540", "breakpoint", { page: "sobre.html", width: 540, op: "remove" }, () => ["editCanvas", { file: MAIN, op: "remove", line: lineOf("sobre.html"), src: "sobre.html", width: 540 }]],
    ["breakpoint source 768", "breakpoint", { page: "sobre.html", width: 768, op: "source" }, () => ["editCanvas", { file: MAIN, op: "source", line: lineOf("sobre.html"), src: "sobre.html", width: 768 }]],
    ["component aviso", "component", { page: "index.html", selector: SEL, name: "aviso", group: "Avisos" },
      async () => ["editComponents", { op: "create", page: "index.html", path: await pathIn("index.html", SEL), el: { tag: "p", classes: [] }, name: "aviso", group: "Avisos", source: 1440 }]],
    ["rename canvas fluxo", "rename", { canvas: "fluxo", name: "Jornada" }, () => ["editCanvases", { op: "rename", file: ".ydem/canvas/fluxo.html", name: "Jornada" }]],
    ["page Contato", "page", { name: "Contato", width: 800 }, (r) => ["editCanvases", { op: "page", file: MAIN, name: "Contato", width: 800, x: r.x, y: r.y }]],
  ];
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} · ${good ? "ok" : "WRONG"}`), (ok &&= good));
  const byCommand = new Map();
  for (const [label, name, input, button] of cases) {
    await t.fresh();
    const base = snap();
    const r = await tool(name, input);
    const after = snap();
    byCommand.set(label, after);
    await undo();
    const back = differ(snap(), base);
    await t.fresh();
    const [fn, arg] = await button(r.result);
    const b = await js(`window.bridge.${fn}(${JSON.stringify(arg)})`);
    await wait(300);
    const off = differ(after, snap());
    const wrote = differ(after, base);
    check(!r.error && !b?.error && wrote.length && !off.length && !back.length,
      `${label}: ${r.error ?? JSON.stringify(r.result).slice(0, 120)} · wrote ${wrote.join(" ") || "NOTHING"} · the button ${b?.error ?? (off.length ? `DIFFERS in ${off.join(" ")}` : "the same bytes")} · Ctrl+Z → ${back.length ? `LEFT ${back.join(" ")}` : "as before"}`);
  }

  // 360 is on both canvases: the command takes it off both, one Ctrl+Z puts both back.
  await t.fresh();
  const base = snap();
  const r = await tool("breakpoint", { page: "sobre.html", width: 360, op: "remove" });
  const gone = [MAIN, ".ydem/canvas/fluxo.html"].every((f) => !parseCanvas(readFileSync(join(root, f), "utf8")).frames.some((x) => x.src === "sobre.html" && x.width === 360));
  await undo();
  const back = differ(snap(), base);
  check(!r.error && gone && !back.length, `breakpoint remove 360: ${r.error ?? JSON.stringify(r.result)} · off both canvases ${gone ? "yes" : "NO"} · one Ctrl+Z → ${back.length ? `LEFT ${back.join(" ")}` : "as before"}`);

  // A page renamed (no button yet): the file, its frames on both canvases and the links to it; the
  // window shows it in the same frames; the canvas on screen renamed stays on screen; one Ctrl+Z each.
  const inWindow = (src) => frames(`fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(src)}).map(({ f }) => f.dataset.width).join(" ")`);
  for (const [label, input, old, now] of [["page sobre", { page: "sobre.html", name: "Quem somos" }, "sobre.html", "quem-somos.html"], ["canvas main (on screen)", { canvas: "main", name: "Site" }, MAIN, ".ydem/canvas/site.html"]]) {
    await t.fresh();
    const base = snap(), src = old === MAIN ? "sobre.html" : old, shown = await inWindow(src);
    const r = await tool("rename", input);
    const after = snap(), want = new Map([...base].map(([f, x]) => [f === old ? now : f, old === MAIN ? x : x.replaceAll('"sobre.html"', '"quem-somos.html"')]));
    const seen = `fs.filter(({ f }) => f.dataset.src === "${old === MAIN ? src : now}").map(({ f }) => f.dataset.width).join(" ") === ${JSON.stringify(shown)}`;
    const drawn = await t.until(seen, 5000).then(() => true, () => false);
    await wait(300);
    await undo();
    const back = differ(snap(), base), redrawn = await t.until(`fs.filter(({ f }) => f.dataset.src === "${src}").map(({ f }) => f.dataset.width).join(" ") === ${JSON.stringify(shown)}`, 5000).then(() => true, () => false);
    const off = differ(after, want);
    check(!r.error && !off.length && shown && drawn && !back.length && redrawn, `rename ${label}: ${r.error ?? JSON.stringify(r.result)} · ${off.length ? `WRONG in ${off.join(" ")}` : "only its names"} · frames ${shown} ${drawn ? "still there" : "GONE"} · Ctrl+Z → ${back.length ? `LEFT ${back.join(" ")}` : "as before"}${redrawn ? "" : ", NOT REDRAWN"}`);
  }
  await t.fresh();
  const bad = await Promise.all([tool("rename", { page: "index.html", name: "Casa" }), tool("rename", { canvas: "nada", name: "x" }), tool("breakpoint", { page: "nada.html", width: 600, op: "add" }), tool("breakpoint", { page: "sobre.html", width: 1440, op: "add" }), tool("component", { page: "index.html", selector: "p", name: "x" })]);
  check(bad.every((x) => x.error), `refused: ${bad.map((x) => x.error).join(" · ")}`);

  // No window (D6): a copy of the fixture served alone; the same bytes, straight to disk.
  const dir = mkdtempSync(join(out, "commands-served-"));
  cpSync(t.original, dir, { recursive: true, force: true });
  const served = await serveProject(dir);
  const want = byCommand.get("breakpoint add 600");
  await served.edit("breakpoint", { page: "sobre.html", width: 600, op: "add" });
  const off = differ(want, snap(dir));
  // D11: a detail out of the format (a <script>) only warns; a page whose <style> is out of the
  // form refuses a write to it, not one to another page; a sheet that does not parse, every write.
  const add = (f, more) => writeFileSync(join(dir, f), readFileSync(join(dir, f), "utf8").replace(/(<\/body>|\}\n$)/, `${more}$1`));
  const tried = (command, e) => served.edit(command, e).then(() => null, (err) => err.message);
  add("sobre.html", "<script></script>");
  const warned = await tried("page", { name: "Outra" });
  add("sobre.html", '<div data-name="X"><style>b { color: red; }</style><b>x</b></div>');
  const page = await tried("breakpoint", { page: "sobre.html", width: 500, op: "add" });
  const other = await tried("page", { name: "Outra 2" });
  add("styles.css", ".x {");
  const sheet = await tried("page", { name: "Outra 3" });
  check(!off.length && !warned && /^view only: sobre\.html/.test(page ?? "") && !other && /^view only: styles\.css/.test(sheet ?? ""),
    `no window: breakpoint add 600 → ${off.length ? `DIFFERS in ${off.join(" ")}` : "the same bytes as with the window"} · a <script> → ${warned ?? "written"} · sobre.html out of the form → ${page ?? "WRITTEN"}, another page ${other ?? "written"} · styles.css → ${sheet ?? "WRITTEN"}`);

  console.log(log.join("\n"));
  console.log(`commands: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
}
