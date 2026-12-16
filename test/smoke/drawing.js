// gesture · --drawing
import { app } from "electron";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { framesOf } from "../../src/core/format/index.js";
import { wait, wrote } from "./helpers.js";

export default async function drawing(t) {
  // The design canvas in the window (CL session 5, site-desenho): its row in Canvases (its own icon,
  // its count of frames) opens it (kept in projects.json) as one world, no plate, no breakpoint bar, each frame where the
  // file puts it and its name over it; a click goes into a frame, its name selects it, off the
  // frames nothing, Esc goes up to the frame and then off; the Layers list the frames at the top; a
  // padding typed in the panel is the :scope's, no @media; a frame renamed by a double click on
  // its name; the + of Canvases makes a design canvas, a double click on its row names it (its
  // <title>; Ctrl+Z × 2 deletes it); the MCP's show reaches
  // a frame from another canvas; the canvas of breakpoints as it was; pan and zoom in paints/s, not
  // slower than on the canvas of breakpoints. The Text tool goes in a frame, never in the world (P1a 9).
  const { click, frames, js, out, painted, png, root, selected, send, settled, show, tool, until, win } = t;
  const FILE = ".ydem/design/explore.html", MAIN = ".ydem/canvas/main.html";
  const read = (f = FILE) => readFileSync(join(root, f), "utf8");
  const file = framesOf(read());
  let ok = true;
  const check = (good, line) => (console.log(`  ${line} · ${good ? "ok" : "WRONG"}`), (ok &&= !!good), good);
  const loaded = (f) => until(`document.querySelector(".canvas").dataset.canvas === ${JSON.stringify(f)} && document.querySelector(".canvas").dataset.fitted === "true" && fs.length && fs.every(({ f, d }) => d?.readyState === "complete" && d.URL.endsWith(encodeURI(f.dataset.src)))`, 10000);
  const row = (f) => `.panel__row--canvas[data-file="${f}"]`;
  const center = (q) => js(`(() => { const r = document.querySelector(${JSON.stringify(q)})?.getBoundingClientRect(); return r && { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  // A point of the world on screen: an element's (`q` in the canvas's document) centre, or an offset of the iframe's corner.
  const point = (q, fx = 0.5, fy = 0.5) => frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(q)}).getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + b.width * ${fx}) * z), y: Math.round(r.top + (b.top + b.height * ${fy}) * z) }; })(fs[0])`);
  const path = async () => (await selected())?.selector.match(/\d+/g)?.map((n) => n - 1).join(" ") ?? "none";

  // Pan and zoom, paints a second (offscreen at 240), as --fps's wheel: on the breakpoint canvas for the log, then on the design canvas (7).
  if (!show) win.webContents.setFrameRate(240);
  send({ type: "keyDown", keyCode: "F" });
  await wait(200);
  const rate = async (ctrl) => {
    let n = 0;
    const count = () => n++;
    win.webContents.on("paint", count);
    const ms = await js(`new Promise((done) => {
      const el = document.querySelector(".canvas"); const t0 = performance.now();
      const step = (t) => {
        const s = Math.sin((t - t0) / 300) * 8;
        el.dispatchEvent(new WheelEvent("wheel", { deltaX: ${ctrl} ? 0 : s, deltaY: s, ctrlKey: ${ctrl}, clientX: innerWidth / 2, clientY: innerHeight / 2, cancelable: true }));
        t - t0 < 2000 ? requestAnimationFrame(step) : done(t - t0);
      };
      requestAnimationFrame(step);
    })`);
    win.webContents.off("paint", count);
    return Math.round((n * 1000) / ms);
  };
  const [panMain, zoomMain] = [await rate(false), await rate(true)];
  send({ type: "keyDown", keyCode: "F" });
  await wait(200);
  // The breakpoint canvas as it opens, to compare at the end.
  const before = await frames('fs.map(({ f }) => `${f.dataset.src} ${f.dataset.width}`).join(" · ")');
  const bars = await js('document.querySelectorAll(".frame__bar").length');

  // 1. The row and the world.
  const icon = (f) => `document.querySelector('${row(f)}')?.querySelector(".icon").style.getPropertyValue("--icon")`;
  const listed = await js(`(() => { const r = document.querySelector('${row(FILE)}'); return r && { text: r.textContent.trim().replace(/\\s+/g, " "), own: ![${icon(MAIN)}, document.querySelector(".panel__row--canvas.is-component .icon").style.getPropertyValue("--icon")].includes(${icon(FILE)}) }; })()`);
  await js(`document.querySelector('${row(FILE)}').click()`);
  await loaded(FILE);
  await settled();
  const world = await js(`(() => {
    const c = document.querySelector(".canvas"), [vx, vy, vz] = c.dataset.view.split(" ").map(Number), cr = c.getBoundingClientRect();
    const f = document.querySelector("iframe"), r = f.getBoundingClientRect(), z = r.width / f.dataset.width, d = f.contentDocument;
    const plane = (sx, sy) => [(sx - cr.left - vx) / vz, (sy - cr.top - vy) / vz].map((v) => Math.round(v * 10) / 10);
    return { iframes: document.querySelectorAll("iframe").length, src: f.dataset.src, plates: document.querySelectorAll(".plate").length, bars: document.querySelectorAll(".frame__bar").length,
      at: [...d.body.children].map((k) => { const b = k.getBoundingClientRect(); return plane(r.left + b.left * z, r.top + b.top * z); }),
      names: [...document.querySelectorAll(".design__name")].map((n) => { const b = n.getBoundingClientRect(); return { text: n.textContent.trim(), at: plane(b.left, b.bottom) }; }) };
  })()`);
  const kept = JSON.parse(readFileSync(join(app.getPath("userData"), "projects.json"), "utf8"))[root]?.canvas;
  const placed = file.frames.every((f, i) => world.at[i] && Math.abs(world.at[i][0] - f.x) < 1 && Math.abs(world.at[i][1] - f.y) < 1);
  const named = file.frames.every((f, i) => world.names[i]?.text === f.name && Math.abs(world.names[i].at[0] - f.x) < 1 && Math.abs(world.names[i].at[1] - f.y) < 1);
  check(listed?.text === `Explore ${file.frames.length}` && listed.own && world.iframes === 1 && world.src === FILE && !world.plates && !world.bars && placed && named && kept === FILE,
    `row "${listed?.text}" (${listed?.own ? "its own icon" : "THE SAME ICON"}) → ${world.iframes} iframe of ${world.src}, ${world.plates} plates, ${world.bars} bars; ${file.frames.length} frames ${placed ? "at the file's x, y" : `MISPLACED ${JSON.stringify(world.at.slice(0, 3))}`}, names ${named ? "over them" : `WRONG ${JSON.stringify(world.names.slice(0, 3))}`}; projects.json ${kept}`);
  await png("smoke-drawing.png");

  // 2. Selection: a click into Home 390's title selects its Hero (the frame's child), Esc goes up
  //    to the frame and off; its name selects the frame; off every frame, nothing.
  const h390 = file.frames.find((f) => f.name === "Home 390"), n390 = h390.path[1];
  click(await point(`body > :nth-child(${n390 + 1}) h1`));
  await wait(150);
  const first = await path(), page = (await selected())?.page;
  const layerRows = await js(`(() => { const rows = [...document.querySelectorAll(".panel__layers .layers__row")];
    return { top: rows.filter((r) => r.dataset.path?.split(" ").length === 2).map((r) => r.querySelector(".layers__name").textContent.trim()), heads: document.querySelectorAll(".panel__layers .layers__row--breakpoint, .panel__layers .panel__page").length,
      picked: rows.find((r) => r.ariaSelected === "true")?.dataset.path }; })()`);
  send({ type: "keyDown", keyCode: "Escape" }), await wait(100);
  const up = await path();
  const labelOn = await js(`document.querySelector('.design__name[data-index="${n390}"]').classList.contains("is-selected")`);
  send({ type: "keyDown", keyCode: "Escape" }), await wait(100);
  const off = await path();
  click(await center(`.design__name[data-index="${n390}"]`));
  await wait(150);
  const byName = await path();
  click(await frames("(({ f }) => { const r = f.getBoundingClientRect(); return { x: Math.round(r.left + 6), y: Math.round(r.top + 6) }; })(fs[0])"));
  await wait(150);
  const empty = await path();
  check(page === FILE && first === `1 ${n390} 2` && layerRows.heads === 0 && layerRows.top.join() === file.frames.map((f) => f.name).join() && layerRows.picked === first && up === `1 ${n390}` && labelOn && off === "none" && byName === `1 ${n390}` && empty === "none",
    `click on Home 390's h1 → ${first} (${page}), Layers: ${layerRows.top.length} frames at the top, ${layerRows.heads} page/breakpoint rows, row ${layerRows.picked}; Esc → ${up} (name ${labelOn ? "blue" : "NOT MARKED"}), Esc → ${off}; its name → ${byName}; off the frames → ${empty}`);

  // 3. The panel: Home 390's Cards (its <style> exists) padding 1.5rem: one line, the :scope's.
  click(await point(`body > :nth-child(${n390 + 1}) > [data-name="Cards"]`, 0.02, 0.02));
  await wait(150);
  const cards = await selected();
  await until(`document.querySelector(".style")?.dataset.for?.endsWith(${JSON.stringify(cards?.selector ?? "?")})`, 6000);
  await wait(300);
  const from = join(out, "drawing-from.html");
  writeFileSync(from, read());
  const v = await frames("fs[0].f.dataset.version");
  click(await center('.style [data-prop="padding"]'));
  await wait(80);
  await js("document.activeElement.select?.()");
  await win.webContents.insertText("1.5rem");
  await painted();
  send({ type: "keyDown", keyCode: "Return" });
  for (const t0 = Date.now(); readFileSync(from, "utf8") === read(); await wait(20)) if (Date.now() - t0 > 6000) break;
  await until(`fs[0].f.dataset.version !== ${JSON.stringify(v)}`, 8000).catch(() => {});
  await settled();
  const w = wrote(join(root, FILE), { from, lines: "1 1", has: /:scope \{[^}]*padding: 1\.5rem/, lacks: "@media" });
  const pad = await frames(`getComputedStyle(fs[0].d.querySelector('body > :nth-child(${n390 + 1}) > [data-name="Cards"]')).paddingTop`);
  check(cards?.name === "Cards" && w.ok && pad === "24px" && !lint(root).length, `Cards of Home 390 (${cards?.selector}) padding "1.5rem" → ${FILE} ${w.lines}${w.ok ? ", the :scope's, no @media" : " WRONG TEXT"}, padding-top ${pad}, lint ${lint(root).length ? "NOT EMPTY" : "empty"}`);
  await wait(1100);

  // 4. A frame renamed on its name (one line), Ctrl+Z back.
  const r0 = read();
  await js(`document.querySelector('.design__name[data-index="${n390}"]').dispatchEvent(new MouseEvent("dblclick", { bubbles: true }))`);
  await until('document.activeElement?.classList.contains("design__field")');
  await js(`(() => { const i = document.activeElement; i.value = "Celular"; i.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); })()`);
  for (const t0 = Date.now(); read() === r0; await wait(20)) if (Date.now() - t0 > 4000) break;
  const renamed = read(), shownName = await until(`document.querySelector('.design__name[data-index="${n390}"]')?.textContent.trim() === "Celular"`).then(() => true, () => false);
  await wait(1100);
  send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
  for (const t0 = Date.now(); read() !== r0; await wait(20)) if (Date.now() - t0 > 4000) break;
  check(renamed.includes('data-name="Celular"') && renamed.split("\n").length === r0.split("\n").length && shownName && read() === r0,
    `double click on "Home 390", "Celular" → ${renamed.includes('data-name="Celular"') ? "data-name written" : "NOT WRITTEN"}, ${shownName ? "shown" : "NOT SHOWN"}; Ctrl+Z → ${read() === r0 ? "as it was" : "DIFFERENT"}`);
  await wait(1100);

  // 5. The + of Canvases: a design canvas, opened; Ctrl+Z deletes it.
  const NEW = join(root, ".ydem/design/rascunho.html");
  await js('document.querySelector("[data-new-canvas]").click()');
  await until('document.activeElement?.classList.contains("panel__field")');
  await js(`(() => { const i = document.activeElement; i.value = "Rascunho"; i.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); })()`);
  const made = await loaded(".ydem/design/rascunho.html").then(() => true, () => false);
  await until(`!!document.querySelector('${row(".ydem/design/rascunho.html")}')`).catch(() => {});
  const madeRow = await js(`document.querySelector('${row(".ydem/design/rascunho.html")}')?.textContent.trim().replace(/\\s+/g, " ") ?? "none"`);
  const emptyWorld = await frames("fs.map(({ f }) => `${f.dataset.src} ${f.dataset.width} × ${Math.round(f.offsetHeight)}`).join()");
  const titled = existsSync(NEW) && /<title>Rascunho<\/title>/.test(readFileSync(NEW, "utf8"));
  // A double click on its row renames it: its <title>, the file stays.
  await wait(1100);
  await js(`document.querySelector('${row(".ydem/design/rascunho.html")}').dispatchEvent(new MouseEvent("dblclick", { bubbles: true }))`);
  await until('document.activeElement?.classList.contains("panel__field")');
  await js(`(() => { const i = document.activeElement; i.value = "Rabisco"; i.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); })()`);
  await until(`document.querySelector('${row(".ydem/design/rascunho.html")}')?.textContent.trim().startsWith("Rabisco")`).catch(() => {});
  const retitled = existsSync(NEW) && /<title>Rabisco<\/title>/.test(readFileSync(NEW, "utf8"));
  const renamedRow = await js(`document.querySelector('${row(".ydem/design/rascunho.html")}')?.textContent.trim().replace(/\\s+/g, " ") ?? "none"`);
  for (let i = 0; i < 2; i++) await wait(1100), send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
  for (const t0 = Date.now(); existsSync(NEW); await wait(20)) if (Date.now() - t0 > 4000) break;
  check(made && titled && madeRow === "Rascunho 0" && retitled && renamedRow === "Rabisco 0" && !existsSync(NEW),
    `+ "Rascunho" → ${made ? "opened" : "NOT OPENED"} (${titled ? "its <title>" : "NO TITLE"}), row "${madeRow}", world ${emptyWorld}; double click, "Rabisco" → row "${renamedRow}", ${retitled ? "<title> written" : "TITLE NOT WRITTEN"}; Ctrl+Z × 2 → ${existsSync(NEW) ? "STILL THERE" : "deleted"}`);

  // 6. From the breakpoint canvas, the MCP's show of a frame switches to the design canvas.
  await js(`document.querySelector('${row(MAIN)}').click()`);
  await loaded(MAIN);
  await settled();
  const back = await frames('fs.map(({ f }) => `${f.dataset.src} ${f.dataset.width}`).join(" · ")');
  const backBars = await js('document.querySelectorAll(".frame__bar").length');
  const shown = await tool("show", { page: FILE, frame: "Sobre 768" });
  const there = await loaded(FILE).then(() => true, () => false);
  const bad = await tool("show", { page: FILE, frame: "Nada" });
  check(back === before && backBars === bars && there && shown.result?.canvas === "Explore" && /no frame "Nada"/.test(bad.error ?? ""),
    `main again: ${back === before ? "the same frames" : `DIFFERENT (${back})`}, ${backBars} bars; MCP show "Sobre 768" → ${shown.result?.canvas ?? JSON.stringify(shown)} ${there ? "on screen" : "NOT SHOWN"}; "Nada" → ${bad.error ?? "NO ERROR"}`);

  // 7. On the design canvas.
  send({ type: "keyDown", keyCode: "F" });
  await wait(200);
  const [pan, zoom] = [await rate(false), await rate(true)];
  // Against the breakpoint canvas of the same run: the app's own canvas does not reach the 224-240
  // of the page alone measured in CL session 1, so that is no floor here.
  check(show || (pan >= 0.9 * panMain && zoom >= 0.9 * zoomMain), `pan ${show ? "(counted offscreen only)" : `${pan} paints/s`} · zoom ${show ? "" : `${zoom} paints/s`} (the breakpoint canvas: pan ${panMain}, zoom ${zoomMain})`);

  // 8. The Text tool (P1a 9) on the design canvas: in the world, off the frames, it says where text
  // goes and writes nothing; in a frame, a click and "Nota" + Enter write one <p> in it, one line.
  const was = read();
  send({ type: "keyDown", keyCode: "F" }); // the pan and zoom of 7 left the world elsewhere
  await wait(300);
  const [l, r] = [await point('[data-name="Home 1440"]', 1, 0.5), await point('[data-name="Home 1024"]', 0, 0.5)];
  const corner = { x: Math.round((l.x + r.x) / 2), y: l.y }; // between two frames
  send({ type: "keyDown", keyCode: "T" });
  click(corner);
  await wait(300);
  const said = await js('document.querySelector(".notice")?.textContent.trim() ?? ""');
  send({ type: "keyDown", keyCode: "Escape" });
  send({ type: "keyDown", keyCode: "T" });
  click(await point('[data-name="Hero"]', 0.5, 0.95));
  await until('fs.some(({ d }) => d.activeElement?.getAttribute("contenteditable"))', 3000).catch(() => {});
  await win.webContents.insertText("Nota");
  send({ type: "keyDown", keyCode: "Return" });
  for (const t0 = Date.now(); read() === was && Date.now() - t0 < 5000; ) await wait(10);
  const [x, y] = [was.split("\n"), read().split("\n")];
  const plus = y.filter((l) => !x.includes(l)).map((l) => l.trim());
  check(said === "Text goes in a frame" && y.length === x.length + 1 && plus.length === 1 && /^<p data-name="Text \d+">Nota<\/p>$/.test(plus[0]) && !framesOf(read()).problems.length && !lint(root).length,
    `Text: off the frames "${said}"; in Hero ${JSON.stringify(plus)}, the frames as they were`);

  console.log(`drawing: ${ok ? "ok" : "WRONG"}`);
  if (!ok) return 1;
}
