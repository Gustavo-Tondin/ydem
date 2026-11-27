// gesture · --page
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/format.js";
import { parseCanvas } from "../../src/core/canvas.js";
import { wait } from "./helpers.js";

export default async function page(t) {
  const { click, js, png, root, send, tap, until } = t;
  // Real input (D22, D26): the dock's Frame caret, Page; a drag on an empty spot of the canvas
  // draws the page's frame; on the release the name field opens on it, "page-1" selected; typed
  // "Contato" and Enter: contato.html at the root, in the format (the lint stays empty), and a
  // frame for it on the canvas the drag's width wide (in page px) where the drag began, the Frame
  // button now showing Page. Ctrl+Z takes both away (the page file too), Ctrl+Shift+Z puts them
  // back. Its first breakpoint (D3): the menu asks the sense, ≥ Min width picked, 360 added with
  // data-range="min" in one step; Ctrl+Z. Page again, a click alone and Esc: nothing written.
  const canvasFile = join(root, ".ydem/canvas/main.html");
  const canvas0 = readFileSync(canvasFile, "utf8");
  const pageFile = join(root, "contato.html");
  // An empty spot of the canvas with room for the drag (zoomed out twice): the canvas itself under its corners.
  for (let i = 0; i < 2; i++) await tap('.zoom__step[aria-label="Zoom out"]');
  await wait(300);
  const [dx, dy] = [120, 80];
  const p0 = await js(`(() => { const c = document.querySelector(".canvas"), r = c.getBoundingClientRect();
    const bare = (x, y) => { const e = document.elementFromPoint(x, y); return e === c || e?.classList.contains("canvas__plane"); };
    for (let y = r.top + 40; y < r.bottom - ${dy} - 60; y += 20) for (let x = r.left + 20; x < r.right - ${dx} - 20; x += 20)
      if (bare(x, y) && bare(x + ${dx}, y + ${dy}) && bare(x + ${dx}, y) && bare(x, y + ${dy}) && bare(x + ${dx / 2}, y + ${dy / 2})) return { x: Math.round(x), y: Math.round(y) };
    return null; })()`);
  if (!p0) return console.log("page: no empty spot on the canvas · FAIL"), 1;
  const z = +(await js('document.querySelector(".canvas").dataset.view')).split(" ")[2];
  await tap('.dock__caret[title="Frame, Page"]');
  await tap('.dock__menu:popover-open .dock__item:nth-child(2)');
  const mode = await js('document.querySelector(".canvas").dataset.mode');
  send({ type: "mouseDown", ...p0, button: "left", clickCount: 1 });
  for (let i = 1; i <= 8; i++) send({ type: "mouseMove", x: p0.x + Math.round((dx * i) / 8), y: p0.y + Math.round((dy * i) / 8), button: "left" }), await wait(10);
  send({ type: "mouseUp", x: p0.x + dx, y: p0.y + dy, button: "left", clickCount: 1 });
  await until('document.activeElement?.classList.contains("draw__name")');
  const field = await js('(() => { const i = document.activeElement; return { value: i.value, all: i.selectionStart === 0 && i.selectionEnd === i.value.length }; })()');
  await t.win.webContents.insertText("Contato");
  send({ type: "keyDown", keyCode: "Enter" }), send({ type: "keyUp", keyCode: "Enter" });
  for (const t0 = Date.now(); !existsSync(pageFile) && Date.now() - t0 < 5000; ) await wait(10);
  await until('document.querySelector(\'iframe[data-src="contato.html"]\')');
  await wait(300);
  const frame = parseCanvas(readFileSync(canvasFile, "utf8")).frames.find((f) => f.src === "contato.html");
  const want = Math.round(dx / z);
  const at = await js(`(() => { const r = document.querySelector('iframe[data-src="contato.html"]')?.closest(".frame").getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top) }; })()`);
  const button = await js('document.querySelectorAll(".dock__tool")[1].dataset.tool');
  const problems = lint(root);
  const made = existsSync(pageFile) && /<link rel="stylesheet" href="styles\.css">/.test(readFileSync(pageFile, "utf8"));
  // Where the frame shows: where the drag began, give or take the chrome a new plate's run adds.
  const near = Math.abs(at.x - p0.x) <= 2 && Math.abs(at.y - p0.y) <= 2;
  const drawOk = mode === "page" && field.value === "page-1" && field.all && made && frame?.width === want && near && button === "page" && !problems.length
    && (await js('document.querySelector(".canvas").dataset.mode')) === "select";
  console.log(`  Page: mode ${mode} · drag ${dx}×${dy} at zoom ${z} → field "${field.value}"${field.all ? " selected" : " NOT SELECTED"} · "Contato" Enter → contato.html ${made ? "in the format" : "MISSING"}, frame ${frame ? `${frame.width} wide at ${frame.x}, ${frame.y}` : "NONE"} (want ${want}) shown at ${at.x}, ${at.y} (drag from ${p0.x}, ${p0.y}) · Frame button ${button} · lint ${problems.length ? JSON.stringify(problems).slice(0, 200) : "empty"} · ${drawOk ? "ok" : "FAIL"}`);
  await png("smoke-page.png");

  const key = async (keyCode, modifiers = []) => {
    const before = readFileSync(canvasFile, "utf8");
    await js("document.activeElement?.blur()");
    send({ type: "keyDown", keyCode, modifiers });
    for (const t0 = Date.now(); readFileSync(canvasFile, "utf8") === before && Date.now() - t0 < 5000; ) await wait(10);
    await wait(300);
  };
  await wait(1100); // its own undo step
  await key("Z", ["control"]);
  const undone = !existsSync(pageFile) && readFileSync(canvasFile, "utf8") === canvas0;
  await key("Z", ["control", "shift"]);
  const redone = existsSync(pageFile) && /contato\.html/.test(readFileSync(canvasFile, "utf8"));
  // The first breakpoint: right button on the frame, Add breakpoint, ≥ Min width, 360.
  const canvas1 = readFileSync(canvasFile, "utf8");
  await until('document.querySelector(\'iframe[data-src="contato.html"]\')');
  const hit = await js(`(() => { const r = document.querySelector('iframe[data-src="contato.html"]').closest(".frame").querySelector(".frame__hit").getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + Math.min(r.height / 2, 30)) }; })()`);
  send({ type: "mouseDown", ...hit, button: "right", clickCount: 1 });
  send({ type: "mouseUp", ...hit, button: "right", clickCount: 1 });
  await until('document.querySelector(".ctx:popover-open")');
  const items = (q) => js(`JSON.stringify([...document.querySelectorAll(".ctx:popover-open ${q}")].map((b) => [...b.querySelectorAll(".dock__name, .dock__key")].map((e) => e.textContent.trim()).join(" ") + (b.disabled ? " (off)" : "")))`).then(JSON.parse);
  const onFrame = await items(".dock__item");
  await tap('.ctx:popover-open .dock__item[aria-haspopup="menu"]');
  await until('document.querySelector(".ctx__sense")');
  const asked = [await js('document.querySelector(".ctx__widths .ctx__note").textContent'), ...(await items(".ctx__widths .dock__item"))];
  await tap('.ctx__sense-option:not([aria-pressed="true"])');
  await wait(50);
  const ge = await items(".ctx__widths .dock__item");
  await png("smoke-primeiro-breakpoint.png");
  await tap('.ctx__widths .dock__item:nth-of-type(5)'); // 360
  for (const t0 = Date.now(); readFileSync(canvasFile, "utf8") === canvas1 && Date.now() - t0 < 5000; ) await wait(10);
  const line = readFileSync(canvasFile, "utf8").split("\n").find((l) => l.includes('data-src="contato.html"'));
  const firstOk = !onFrame.some((i) => i.startsWith("Switch")) && asked[0] === "First breakpoint of contato.html" && asked.some((i) => /^≤ 768 0–768$/.test(i))
    && ge.some((i) => /^≥ 768 0–\d+$/.test(i)) && /data-widths="\d+ 360"/.test(line) && / data-range="min"/.test(line) && !lint(root).length;
  console.log(`  first breakpoint: frame menu ${onFrame.join(" / ")} · "${asked[0]}" ${asked.slice(1, 3).join(" / ")}… · ≥ → ${ge.slice(1, 3).join(" / ")}… · 360 → ${line?.trim()} · ${firstOk ? "ok" : "FAIL"}`);
  await wait(1100);
  await key("Z", ["control"]);
  const firstUndone = readFileSync(canvasFile, "utf8") === canvas1;
  await key("Z", ["control"]);
  // A click alone opens the field for a 1440 one; Esc drops it, nothing written.
  await tap('.dock__tool[data-tool="page"]');
  click(p0);
  await until('document.activeElement?.classList.contains("draw__name")');
  send({ type: "keyDown", keyCode: "Escape" });
  await wait(300);
  const dropped = !(await js('!!document.querySelector(".draw")')) && readFileSync(canvasFile, "utf8") === canvas0 && !existsSync(pageFile);
  const pageOk = drawOk && undone && redone && firstOk && firstUndone && dropped;
  console.log(`page: Ctrl+Z → ${undone ? "page and frame gone" : "WRONG"} · Ctrl+Shift+Z → ${redone ? "back" : "WRONG"} · first breakpoint Ctrl+Z → ${firstUndone ? "one step" : "WRONG"} · click alone, Esc → ${dropped ? "nothing written" : "WRONG"} · ${pageOk ? "ok" : "FAIL"}`);
  if (!pageOk) return 1;
}
