// gesture · --page
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { parseCanvas } from "../../src/core/canvas/index.js";
import { wait } from "./helpers.js";

export default async function page(t) {
  const { click, frames, js, png, root, send, tap, until } = t;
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

  const key = async (keyCode, modifiers = [], file = canvasFile) => {
    const before = existsSync(file) && readFileSync(file, "utf8");
    await js("document.activeElement?.blur()");
    send({ type: "keyDown", keyCode, modifiers });
    for (const t0 = Date.now(); (existsSync(file) && readFileSync(file, "utf8")) === before && Date.now() - t0 < 5000; ) await wait(10);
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

  // Page in the panel (D6): a click on a plate's name selects the page (the plate in blue, the right
  // panel with only the Page section, Title, Language and Background, and the breakpoints, the
  // primary starred); Title, Language and Background each write one line of index.html, Ctrl+Z each;
  // a click on the empty canvas selects nothing and the right panel goes (as pen.dev).
  const indexFile = join(root, "index.html");
  const index0 = readFileSync(indexFile, "utf8");
  const nameAt = (src) => js(`(() => { const e = [...document.querySelectorAll(".plate__name")].find((n) => n.textContent === ${JSON.stringify(src)});
    const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const rightShown = () => js('!document.querySelector(".panel--right").hidden');
  click(await nameAt("index.html"));
  await until('document.querySelector(\'.style [data-section="Page"] [data-head="title"]\')?.value');
  const panel = await js(`(() => ({ blue: [...document.querySelectorAll(".plate.is-selected .plate__name")].map((e) => e.textContent).join(), title: document.querySelector('[data-head="title"]').value,
    lang: document.querySelector('[data-head="lang"]').value, sections: [...document.querySelectorAll(".style [data-section]")].map((e) => e.dataset.section).join(" "),
    widths: [...document.querySelectorAll(".style [data-breakpoint]")].map((r) => r.querySelector(".style__breakpoint-width").textContent.trim() + (r.querySelector("[data-primary].is-on") ? "*" : "")).join(" ") }))()`);
  const shown = await rightShown();
  await png("smoke-page-section.png");
  const head = async (q, value) => {
    const before = readFileSync(indexFile, "utf8");
    await js(`(() => { const i = document.querySelector('.style [data-section="Page"] ${q}'); i.focus(); i.select(); })()`);
    await t.win.webContents.insertText(value);
    send({ type: "keyDown", keyCode: "Enter" }), send({ type: "keyUp", keyCode: "Enter" });
    for (const t0 = Date.now(); readFileSync(indexFile, "utf8") === before && Date.now() - t0 < 5000; ) await wait(10);
    const [a, b] = [before.split("\n"), readFileSync(indexFile, "utf8").split("\n")];
    const changed = b.filter((l) => !a.includes(l)).map((l) => l.trim()).join(" | ");
    const kept = !lint(root).length;
    await wait(1100);
    await key("Z", ["control"], indexFile);
    return `${changed}${kept ? "" : " LINT"}${readFileSync(indexFile, "utf8") === index0 ? "" : " NOT UNDONE"}`;
  };
  const title = await head('[data-head="title"]', "Início");
  const lang = await head('[data-head="lang"]', "en");
  const bg = await head('[data-prop="background-color"]', "#fafafa");
  // The breakpoints' buttons: − on 540 takes it off index.html's section, the star on 1024 makes it
  // the primary (data-source), Ctrl+Z each; + opens the frame menu's Add breakpoint.
  const centre = (q) => js(`(() => { const r = document.querySelector(${JSON.stringify(q)}).getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const indexLine = () => readFileSync(canvasFile, "utf8").split("\n").find((l) => l.includes('data-src="index.html"')).trim();
  const line0 = indexLine();
  const press = async (q) => {
    const before = readFileSync(canvasFile, "utf8");
    click(await centre(q));
    for (const t0 = Date.now(); readFileSync(canvasFile, "utf8") === before && Date.now() - t0 < 5000; ) await wait(10);
    const got = indexLine().match(/data-widths="([^"]*)"|data-source="(\d+)"/g).join(" ");
    await wait(1100);
    await key("Z", ["control"]);
    await until('document.querySelector(\'.style [data-section="Breakpoints"] [data-breakpoint="540"]\')');
    return got + (indexLine() === line0 ? "" : " NOT UNDONE");
  };
  const removed = await press('.style [data-breakpoint="540"] [data-remove]');
  const primary = await press('.style [data-breakpoint="1024"] [data-primary]');
  click(await centre(".style [data-add-breakpoint]"));
  await until('document.querySelector(".ctx:popover-open")');
  const adds = await js(`document.querySelector('.ctx:popover-open .ctx__widths[aria-label="Add breakpoint"]') ? "Add breakpoint" : "NO MENU"`);
  send({ type: "keyDown", keyCode: "Escape" });
  await wait(200);
  const widthsOk = removed === 'data-widths="1440 1024 768 360" data-source="1440"' && primary === 'data-widths="1440 1024 768 540 360" data-source="1024"' && adds === "Add breakpoint";
  console.log(`  Page breakpoints: − 540 → ${removed} · star 1024 → ${primary} · each Ctrl+Z · + → ${adds} · ${widthsOk ? "ok" : "FAIL"}`);
  // Height (H3) of the page's width: Auto at first (the frame's height grey, hint Auto); "800" typed =
  // data-height "<w> 800" on index.html's section, the frame 800 tall, the field 800 · Fixed; the
  // caret's menu: Fixed height (800) checked, Auto; Auto takes data-height off, the frame its own
  // height again; Ctrl+Z × 2 to the canvas as it was. No frame has a scrollbar (M1): the page's
  // width is the frame's.
  const H = `document.querySelector('.style [data-page="height"] input')`;
  const hw = await js(`document.querySelector('.style [data-page="height"] .prop-row__label').title.match(/\\d+/)[0]`);
  const frameH = () => frames(`Math.round(parseFloat(fs.find(({ f }) => f.dataset.src === "index.html" && f.dataset.width === "${hw}").f.style.height))`);
  const hfield = () => js(`[${H}.value, "computed" in ${H}.dataset, ${H}.closest(".style__field").querySelector(".style__hint")?.textContent].join(" | ")`);
  const auto0 = await hfield();
  const h0 = await frameH();
  const heightAttr = () => indexLine().match(/data-height="[^"]*"/)?.[0] ?? "none";
  const wrote = async (act) => {
    const before = readFileSync(canvasFile, "utf8");
    await act();
    for (const t0 = Date.now(); readFileSync(canvasFile, "utf8") === before && Date.now() - t0 < 5000; ) await wait(10);
    await wait(400);
  };
  await wrote(async () => {
    click(await centre('.style [data-page="height"] input'));
    await wait(80);
    await t.win.webContents.insertText("800");
    send({ type: "keyDown", keyCode: "Return" });
  });
  const fixedAttr = heightAttr(), fixedH = await frameH(), fixedField = await hfield();
  send({ type: "mouseMove", ...(await centre('.style [data-page="height"] input')) });
  await until(`getComputedStyle(${H}.closest(".style__field").querySelector(".style__var")).display !== "none"`);
  click(await centre('.style [data-page="height"] .style__var'));
  await until('!!document.querySelector(".style__suggest--menu .style__option")');
  const hmenu = await js(`[...document.querySelectorAll(".style__suggest--menu .style__option")].map((r) => (r.querySelector(".style__check .icon") ? "✓" : "") + r.querySelector(".style__option-name").textContent).join(", ")`);
  await png("smoke-page-height.png");
  await wait(1100);
  await wrote(async () => click(await js(`(() => { const r = [...document.querySelectorAll(".style__suggest--menu .style__option")].find((o) => o.textContent.includes("Auto")).getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`)));
  const autoAttr = heightAttr();
  for (const t0 = Date.now(); (await frameH()) !== h0 && Date.now() - t0 < 3000; ) await wait(20);
  const autoH = await frameH();
  await wait(1100);
  await key("Z", ["control"]);
  await wait(1100);
  await key("Z", ["control"]);
  const hUndone = indexLine() === line0;
  const bars = await frames(`fs.filter(({ d }) => d?.documentElement).map(({ f, d }) => [f.dataset.width, d.documentElement.clientWidth, getComputedStyle(d.documentElement).scrollbarWidth]).filter(([w, c, b]) => +w !== c || b !== "none").map((x) => x.join(":")).join(" ")`);
  // Height is the page's on every canvas: 360 Fixed 700 on main, index.html put on fluxo (1440 only,
  // Auto) and 360 added there → fluxo's section gets data-height "360 700"; Ctrl+Z × 3, both canvases back.
  const fluxoFile = join(root, ".ydem/canvas/fluxo.html");
  const [main0, fluxo0] = [canvasFile, fluxoFile].map((f) => readFileSync(f, "utf8"));
  const lineOf = (file, src) => parseCanvas(readFileSync(file, "utf8")).frames.find((f) => f.src === src)?.line;
  const ipc = async (call) => {
    const r = await js(call);
    await wait(1100);
    return r?.error ?? "";
  };
  const errs = [
    await ipc(`window.bridge.editCanvas({ file: ".ydem/canvas/main.html", op: "height", line: ${lineOf(canvasFile, "index.html")}, src: "index.html", width: 360, height: 700 })`),
    await ipc(`window.bridge.editCanvases({ op: "add", file: ".ydem/canvas/fluxo.html", src: "index.html" })`),
  ];
  errs.push(await ipc(`window.bridge.editCanvas({ file: ".ydem/canvas/fluxo.html", op: "add", line: ${lineOf(fluxoFile, "index.html")}, src: "index.html", width: 360 })`));
  const fluxoLine = readFileSync(fluxoFile, "utf8").split("\n").find((l) => l.includes('data-src="index.html"'))?.trim() ?? "";
  for (let i = 0; i < 3; i++) await key("Z", ["control"]), await wait(1100);
  const spread = fluxoLine.match(/data-widths="[^"]*"|data-height="[^"]*"/g)?.join(" ") ?? "none";
  const spreadOk = !errs.some(Boolean) && spread === 'data-widths="1440 360" data-height="360 700"' && readFileSync(canvasFile, "utf8") === main0 && readFileSync(fluxoFile, "utf8") === fluxo0;
  console.log(`  Height on every canvas: 360 Fixed 700 on main, index.html put on fluxo, + 360 there → ${spread}${errs.some(Boolean) ? ` · errors ${errs.join(" | ")}` : ""} · Ctrl+Z × 3 → ${readFileSync(canvasFile, "utf8") === main0 && readFileSync(fluxoFile, "utf8") === fluxo0 ? "both as before" : "WRONG"} · ${spreadOk ? "ok" : "FAIL"}`);
  const heightOk = spreadOk && auto0.endsWith(" | true | Auto") && fixedAttr === `data-height="${hw} 800"` && fixedH === 800 && fixedField === "800 | false | Fixed" && hmenu === "✓Fixed height (800), Auto"
    && autoAttr === "none" && autoH === h0 && hUndone && !bars;
  console.log(`  Height at ${hw}: Auto "${auto0}" (frame ${h0}) · "800" → ${fixedAttr}, frame ${fixedH}, field "${fixedField}" · menu ${hmenu} · Auto → ${autoAttr}, frame ${autoH} · Ctrl+Z × 2 → ${hUndone ? "as before" : "WRONG"} · frames with a scrollbar: ${bars || "none"} · ${heightOk ? "ok" : "FAIL"}`);
  const bare = await js(`(() => { const c = document.querySelector(".canvas"), r = c.getBoundingClientRect();
    for (let y = r.bottom - 30; y > r.top + 30; y -= 20) for (let x = r.left + 20; x < r.right - 20; x += 20) { const e = document.elementFromPoint(x, y); if (e === c || e?.classList.contains("canvas__plane")) return { x: Math.round(x), y: Math.round(y) }; }
    return null; })()`);
  click(bare);
  await wait(300);
  // the canvas takes the panel's place (no empty column left where it was)
  const wide = await js('Math.round(innerWidth - document.querySelector(".app__canvas").getBoundingClientRect().right)');
  const reopen = () => js('!!document.querySelector(".app__reopen--right")');
  const gone = !(await rightShown()) && !(await js('!!document.querySelector(".plate.is-selected")')) && wide < 16 && !(await reopen());
  // Collapsed by hand: its reopen button shows with a selection only; it brings the panel back.
  click(await nameAt("index.html"));
  await until('document.querySelector(\'.style [data-section="Page"]\')');
  await tap('.panel--right [aria-label="Collapse right panel"]');
  const handButton = await reopen();
  click(bare);
  await wait(300);
  const noneButton = await reopen();
  click(await nameAt("index.html"));
  await until('document.querySelector(".app__reopen--right")');
  await tap(".app__reopen--right");
  const back = await rightShown();
  click(bare);
  await wait(300);
  const handOk = handButton && !noneButton && back;
  const sectionOk = shown && panel.blue === "index.html" && panel.sections === "Selection Page Breakpoints" && panel.title && panel.widths === "1440* ≤ 1024 ≤ 768 ≤ 540 ≤ 360"
    && handOk && title === "<title>Início</title>" && lang === '<html lang="en">' && bg === "<style>@scope { | :scope { background-color: #fafafa; } | }</style>" && gone;
  console.log(`  Page section: plate ${panel.blue} in blue · right panel ${shown ? "shown" : "HIDDEN"} · ${panel.sections} · title "${panel.title}" lang "${panel.lang}" · breakpoints ${panel.widths} · Title → ${title} · Language → ${lang} · Background → ${bg} · each Ctrl+Z · empty canvas → ${gone ? "nothing selected, panel gone" : "PANEL STAYS"}, canvas ${wide} px from the window's edge, no reopen button · collapsed by hand: button ${handButton ? "shown" : "MISSING"}, nothing selected ${noneButton ? "BUTTON STAYS" : "no button"}, reopened ${back ? "ok" : "NO"} · ${sectionOk ? "ok" : "FAIL"}`);

  // Duplicate page (B3): right button on sobre.html's name, Duplicate page: sobre-copy.html the same
  // bytes but its title, its section beside the original's with the same widths, the lint empty;
  // Ctrl+Z takes both away (the file too).
  const sobre = readFileSync(join(root, "sobre.html"), "utf8");
  const copyFile = join(root, "sobre-copy.html");
  const at2 = await nameAt("sobre.html");
  send({ type: "mouseDown", ...at2, button: "right", clickCount: 1 }), send({ type: "mouseUp", ...at2, button: "right", clickCount: 1 });
  await until('document.querySelector(".ctx:popover-open")');
  const plateMenu = await items(".dock__item");
  click(await js(`(() => { const r = [...document.querySelectorAll(".ctx:popover-open .dock__item")].find((b) => b.textContent.includes("Duplicate page")).getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`));
  for (const t0 = Date.now(); !existsSync(copyFile) && Date.now() - t0 < 5000; ) await wait(10);
  await until('document.querySelector(\'iframe[data-src="sobre-copy.html"]\')');
  const title2 = sobre.match(/<title>(.*)<\/title>/)[1];
  const bytes = existsSync(copyFile) && readFileSync(copyFile, "utf8") === sobre.replace(`<title>${title2}</title>`, `<title>${title2} copy</title>`);
  const after = parseCanvas(readFileSync(canvasFile, "utf8")).frames;
  const [orig, dup] = ["sobre.html", "sobre-copy.html"].map((s) => after.filter((f) => f.src === s).map((f) => f.width).join(" "));
  const dupLint = lint(root);
  await png("smoke-duplicate-page.png");
  await wait(1100);
  await key("Z", ["control"]);
  const dupUndone = !existsSync(copyFile) && readFileSync(canvasFile, "utf8") === canvas0;
  const dupOk = plateMenu.includes("Duplicate page") && bytes && orig && dup === orig && !dupLint.length && dupUndone;
  console.log(`  Duplicate page: plate menu ${plateMenu.join(" / ")} · sobre-copy.html ${bytes ? "the same bytes but the title" : "DIFFERS"} · widths ${dup} (original ${orig}) · lint ${dupLint.length ? JSON.stringify(dupLint).slice(0, 200) : "empty"} · Ctrl+Z → ${dupUndone ? "both gone" : "WRONG"} · ${dupOk ? "ok" : "FAIL"}`);
  if (!pageOk || !sectionOk || !widthsOk || !heightOk || !dupOk) return 1;
}
