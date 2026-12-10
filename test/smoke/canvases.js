// gesture · --canvases
// --canvases (site-formato, D13): the list (fluxo 1, main 2 open; solta.html, a page the "AI"
// writes, on no canvas); a click on fluxo shows its frames and is kept in projects.json; a line the "AI" adds to fluxo
// while main is open changes the count, not the frames; the MCP `show` of a page only on main
// switches back. The rest of the smoke runs on main, the pages the module wrote gone and the lint
// still empty.
import { app } from "electron";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { newCanvas } from "../../src/core/canvas/index.js";
import { lint } from "../../src/core/check/index.js";
import { wait } from "./helpers.js";

export default async function canvases(t) {
  const { click, frames, js, painted, pick, png, root, send, tool, until } = t;
  // The canvases of pages; the Components canvas (D16) is checked once, first in the list.
  const rows = () => js(`[...document.querySelectorAll(".panel__row--canvas:not(.is-component)")].map((r) => [...r.children].map((c) => c.textContent).filter(Boolean).join(" ") + (r.ariaCurrent ? "*" : "")).join(" · ")
    + " | " + [...document.querySelectorAll(".panel__row--outside")].map((r) => r.textContent.trim()).join(" ")`);
  const onScreen = () => frames('fs.map(({ f }) => `${f.dataset.src} ${f.dataset.width}`).join(" · ")');
  const loaded = (file) => until(`document.querySelector(".canvas").dataset.canvas === ${JSON.stringify(file)} && document.querySelector(".canvas").dataset.fitted === "true" && fs.length && fs.every(({ d }) => d?.readyState === "complete")`, 10000);
  const fluxo = ".ydem/canvas/fluxo.html", main = ".ydem/canvas/main.html";
  // A page in the format (the lint stays empty: the folder stays editable) on no canvas.
  const page = (title) => `<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n    <meta charset="utf-8">\n    <title>${title}</title>\n    <link rel="stylesheet" href="tokens.css">
    <link rel="stylesheet" href="components.css">\n    <link rel="stylesheet" href="styles.css">\n</head>\n<body>\n    <p>${title}</p>\n</body>\n</html>\n`;
  writeFileSync(join(root, "solta.html"), page("Solta"));
  for (const t0 = Date.now(); !(await rows()).endsWith("| solta.html"); await wait(20)) if (Date.now() - t0 > 3000) break;
  const listed = await rows();
  await js(`document.querySelector('.panel__row--canvas[data-file="${fluxo}"]').click()`);
  await loaded(fluxo);
  const there = await onScreen(), switched = await rows();
  const kept = JSON.parse(readFileSync(join(app.getPath("userData"), "projects.json"), "utf8"))[root]?.canvas;
  await wait(300); // the theme the chrome step put back is still fading on the rows
  await png("smoke-canvases.png");
  const back = await tool("show", { page: "index.html", width: 1440 });
  await loaded(main);
  const shownBack = await onScreen();
  const file = join(root, fluxo);
  writeFileSync(file, readFileSync(file, "utf8").replace("</body>", '    <section class="frame" data-src="index.html" data-widths="360" data-range="max" data-x="0" data-y="1500"></section>\n</body>'));
  for (const t0 = Date.now(); !(await rows()).startsWith("fluxo 2"); await wait(20)) if (Date.now() - t0 > 3000) break;
  const counted = await rows(), still = await onScreen();
  const first = await js(`document.querySelector(".panel__row--canvas").textContent`);
  const canvasOk = listed === "fluxo 1 · main 2* | solta.html" && first.trim() === "Components 0" && !lint(root).length && there === "sobre.html 1440 · sobre.html 360" && switched.startsWith("fluxo 1* · main 2 |") && kept === fluxo
    && back.result?.canvas === "main" && shownBack.startsWith("index.html 1440") && counted.startsWith("fluxo 2 · main 2*") && still === shownBack;
  console.log(`canvases: "${first}" first, "${listed}" · fluxo → ${there} · "${switched}" · projects.json ${kept} · MCP show index.html → ${back.result?.canvas ?? JSON.stringify(back)}: ${shownBack.split(" · ").length} frames · the "AI" adds to fluxo → "${counted}", main ${still === shownBack ? "as it was" : "REDRAWN DIFFERENT"} · ${canvasOk ? "ok" : "WRONG"}`);
  if (!canvasOk) return 1;
  // The canvases themselves (D13), each one undo step and one line of a canvas file: the right
  // button on sobre.html's Layers row, Move to canvas › New canvas…, names "Rascunho Novo"
  // (rascunho-novo.html, sobre.html on it; the + of Canvases makes a design canvas, CL D9: --drawing),
  // a double click renames it "rascunho", the + of solta.html puts it on main, the right button on
  // index.html's row copies it to rascunho, on solta.html's takes it off main; Ctrl+Z × 6 (the new
  // canvas and the move are two steps) gives the files as they were, rascunho's gone.
  const dir = join(root, ".ydem/canvas");
  const files = () => Object.fromEntries(readdirSync(dir).sort().map((f) => [f, readFileSync(join(dir, f), "utf8")]));
  const delta = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].map((f) => !(f in a) ? `+${f}` : !(f in b) ? `−${f}`
    : a[f] === b[f] ? "" : `${f} ${b[f].split("\n").length - a[f].split("\n").length >= 0 ? "+" : ""}${b[f].split("\n").length - a[f].split("\n").length}`).filter(Boolean).join(", ");
  const act = async (fn) => {
    const before = files();
    await fn();
    for (const t0 = Date.now(); delta(before, files()) === ""; await wait(20)) if (Date.now() - t0 > 3000) break;
    await wait(1100); // the next write is a step of its own
    return delta(before, files());
  };
  let shot = 0;
  const typeName = async (text) => (await until('document.activeElement?.classList.contains("panel__field")'), shot++ || await png("smoke-canvas-name.png"),
    js(`(() => { const i = document.activeElement; i.value = ${JSON.stringify(text)}; i.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); })()`));
  const menu = async (src, ...path) => {
    await until(`!!document.querySelector('.panel__page[data-src="${src}"]')`);
    await js(`(() => { const r = document.querySelector('.panel__page[data-src="${src}"]').getBoundingClientRect();
      document.querySelector('.panel__page[data-src="${src}"]').dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: r.left + 20, clientY: r.top + 5 })); })()`);
    for (const [i, name] of path.entries()) {
      if (i && shot++ === 2) await png("smoke-canvas-menu.png"); // the submenu, once
      await js(`[...document.querySelectorAll(".ctx:popover-open .dock__item")].find((b) => b.textContent.trim() === ${JSON.stringify(name)}).click()`), await painted();
    }
  };
  await wait(1100); // apart from the "AI" write above
  const start = files();
  const steps = [
    ["new canvas sobre", await act(async () => (await menu("sobre.html", "Move to canvas", "New canvas…"), await typeName("Rascunho Novo")))],
  ];
  const fresh = /data-src="sobre\.html"/.test(files()["rascunho-novo.html"] ?? "");
  steps.push(["rename", await act(async () => (await js(`document.querySelector('.panel__row--canvas[data-file=".ydem/canvas/rascunho-novo.html"]').dispatchEvent(new MouseEvent("dblclick", { bubbles: true }))`), await typeName("rascunho")))]);
  steps.push(["+ solta", await act(() => js(`document.querySelector('.panel__row--outside[data-src="solta.html"] .panel__add').click()`))]);
  steps.push(["copy index", await act(() => menu("index.html", "Copy to canvas", "rascunho"))]);
  steps.push(["remove solta", await act(() => menu("solta.html", "Remove from main"))]);
  const made = await rows();
  for (let i = 0; i < 6; i++) send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] }), await wait(400);
  await wait(300);
  const undone = delta(start, files());
  const want = [["new canvas sobre", "+rascunho-novo.html, main.html −1"], ["rename", "+rascunho.html, −rascunho-novo.html"], ["+ solta", "main.html +1"],
    ["copy index", "rascunho.html +1"], ["remove solta", "main.html −1"]];
  const fix = (d) => d.replace(/ -(\d)/g, " −$1");
  const editsOk = fresh && steps.every(([, d], i) => fix(d).split(", ").sort().join(", ") === want[i][1].split(", ").sort().join(", ")) && made === "fluxo 2 · main 1* · rascunho 2 | solta.html" && undone === "";
  console.log(`canvases: ${steps.map(([n, d]) => `${n} → ${fix(d)}`).join(" · ")} · list "${made}" · Ctrl+Z × 6 → ${undone || "the files as they were"} · ${editsOk ? "ok" : "WRONG"}`);
  if (!editsOk) return 1;
  // Dragged onto a canvas (D13, canvas-lista.html 3), each one undo step: the "AI" writes an
  // empty canvas vazio and a page contato.html (two pages on no canvas then); sobre.html's Layers
  // row dropped on vazio moves it ("Move to vazio" on the row), index.html's with Ctrl copies it,
  // a click on contato.html and Shift + click on solta.html pick both, and a drag of one, then
  // Add to canvas ▸ vazio on the right button, put the two in one write; Ctrl+Z after each. Ctrl +
  // click takes solta.html out of the picked and back; Esc in the middle of a drag writes nothing.
  writeFileSync(join(dir, "vazio.html"), newCanvas("vazio"));
  writeFileSync(join(root, "contato.html"), page("Contato"));
  for (const t0 = Date.now(); !(await rows()).includes("vazio 0 | contato.html solta.html"); await wait(20)) if (Date.now() - t0 > 3000) break;
  const listed2 = await rows();
  await wait(1100);
  const base = files();
  const center = (q) => js(`(() => { const r = document.querySelector(${JSON.stringify(q)})?.getBoundingClientRect(); return r && { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const vazio = '.panel__row--canvas[data-file=".ydem/canvas/vazio.html"]';
  let badges = [];
  const dragTo = async (from, modifiers = [], esc = false) => {
    const [a, b] = [await center(from), await center(vazio)];
    send({ type: "mouseDown", ...a, button: "left", clickCount: 1 });
    for (let k = 1; k <= 10; k++) send({ type: "mouseMove", x: Math.round(a.x + ((b.x - a.x) * k) / 10), y: Math.round(a.y + ((b.y - a.y) * k) / 10), button: "left", modifiers: [...modifiers, "leftButtonDown"] }), await wait(15);
    await painted();
    if (esc) send({ type: "keyDown", keyCode: "Escape" }), await painted();
    badges.push(await js(`document.querySelector(${JSON.stringify(`${vazio}.is-drop .panel__badge`)})?.textContent.trim() ?? "none"`));
    if (badges.length === 2) await png("smoke-canvas-drag.png");
    send({ type: "mouseUp", ...b, button: "left", clickCount: 1, modifiers });
  };
  const undo = async () => {
    if (delta(base, files()) !== "") send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    for (const t0 = Date.now(); delta(base, files()) !== ""; await wait(20)) if (Date.now() - t0 > 3000) break;
    await wait(300);
    return delta(base, files()) || "as they were";
  };
  const outside = (src) => `.panel__row--outside[data-src="${src}"]`;
  const drags = [];
  drags.push(["drag sobre", await act(() => dragTo('.panel__page[data-src="sobre.html"]')), await undo()]);
  drags.push(["Ctrl + drag index", await act(() => dragTo('.panel__page[data-src="index.html"]', ["control"])), await undo()]);
  click(await center(outside("contato.html")));
  await wait(100);
  click(await center(outside("solta.html")), 1, ["shift"]);
  await wait(100);
  const pickedNow = () => js('[...document.querySelectorAll(".panel__row--outside.is-picked")].map((r) => r.dataset.src).join(" ")');
  const picked = await pickedNow();
  click(await center(outside("solta.html")), 1, ["control"]);
  await wait(100);
  const ctrlOff = await pickedNow();
  click(await center(outside("solta.html")), 1, ["control"]);
  await wait(100);
  const ctrlOn = await pickedNow();
  const escaped = await act(() => dragTo('.panel__page[data-src="sobre.html"]', [], true));
  drags.push(["drag 2 picked", await act(() => dragTo(outside("contato.html"))), await undo()]);
  drags.push(["Add to canvas ▸ 2", await act(async () => {
    await js(`(() => { const e = document.querySelector('${outside("solta.html")}'), r = e.getBoundingClientRect();
      e.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: r.left + 20, clientY: r.top + 5 })); })()`);
    for (const name of ["Add to canvas", "vazio"]) await js(`[...document.querySelectorAll(".ctx:popover-open .dock__item")].find((b) => b.textContent.trim() === ${JSON.stringify(name)}).click()`), await painted();
  }), await undo()]);
  const wantDrag = ["main.html −1, vazio.html +1", "vazio.html +1", "vazio.html +2", "vazio.html +2"];
  const dragOk = listed2.includes("vazio 0 | contato.html solta.html") && badges.join() === "Move to vazio,Copy to vazio,none,Add to vazio" && picked === "contato.html solta.html"
    && ctrlOff === "contato.html" && ctrlOn === "contato.html solta.html" && escaped === ""
    && drags.every(([, d, u], i) => fix(d).split(", ").sort().join(", ") === wantDrag[i] && u === "as they were");
  console.log(`canvases: "${listed2}" · ${drags.map(([n, d, u]) => `${n} → ${fix(d)} (Ctrl+Z: ${u})`).join(" · ")} · badges ${badges.join(", ")} · picked "${picked}", Ctrl+click "${ctrlOff}", again "${ctrlOn}" · Esc mid-drag → ${escaped || "nothing written"} · ${dragOk ? "ok" : "WRONG"}`);
  if (!dragOk) return 1;
  // The canvas on screen renamed, then Ctrl+Z: its old name comes back and stays on screen (it
  // fell to main before 0.67.2); a click on main goes back.
  const onCanvas = (file) => until(`document.querySelector(".canvas").dataset.canvas === ${JSON.stringify(file)}`, 3000).then(() => true, () => false);
  await js(`document.querySelector('${vazio}').click()`);
  const opened = await onCanvas(".ydem/canvas/vazio.html");
  await wait(1100);
  const renamed = await act(async () => (await js(`document.querySelector('${vazio}').dispatchEvent(new MouseEvent("dblclick", { bubbles: true }))`), await typeName("vazio 2")));
  const follows = await onCanvas(".ydem/canvas/vazio-2.html");
  send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
  for (const t0 = Date.now(); !("vazio.html" in files()) || "vazio-2.html" in files(); await wait(20)) if (Date.now() - t0 > 3000) break;
  await wait(300);
  const stays = await onCanvas(".ydem/canvas/vazio.html");
  await js(`document.querySelector('.panel__row--canvas[data-file="${main}"]').click()`);
  const home = await onCanvas(main);
  const renameOk = opened && fix(renamed).split(", ").sort().join(", ") === "+vazio-2.html, −vazio.html" && follows && stays && home;
  console.log(`canvases: vazio on screen ${opened ? "yes" : "NO"} · renamed → ${fix(renamed)}, ${follows ? "on screen" : "NOT ON SCREEN"} · Ctrl+Z → vazio ${stays ? "stays on screen" : `NOT ON SCREEN (${await js('document.querySelector(".canvas").dataset.canvas')})`} · main again ${home ? "yes" : "NO"} · ${renameOk ? "ok" : "WRONG"}`);
  rmSync(join(dir, "vazio.html")), rmSync(join(root, "contato.html")), rmSync(join(root, "solta.html"));
  await until(`!document.querySelector('${vazio}') && !document.querySelector(".panel__row--outside")`);
  const problems = lint(root);
  console.log(`canvases: the pages it wrote gone · lint ${problems.length ? `WRONG ${JSON.stringify(problems).slice(0, 300)}` : "empty"}`);
  if (!renameOk || problems.length) return 1;
  await loaded(main);
  await pick(); // the switch of canvas dropped the selection the next steps start from
}
