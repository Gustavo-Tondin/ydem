// gesture · --frames
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { framesOf } from "../../src/core/format/index.js";
import { wait } from "./helpers.js";

export default async function framesGestures(t) {
  // A frame's gestures on the design canvas (CL session 6, site-desenho): no Page in the dock; A
  // arms Frame: a click off the frames makes a 1440 × 900 "Frame 1", a drag one of its size, each
  // selected; a size handle writes px, a double click on the bottom one Fit content (container-type
  // inline-size); Ctrl+D a copy to its right (on an element, the element's copy after it; Ctrl+Alt+G
  // and Ctrl+Backspace wrap and take out, an element or a frame); the name dragged moves it (one Ctrl+Z), with Alt a
  // copy; near another frame's top it sticks to it (the guide drawn); an element dragged from one
  // frame into another, the frame it goes into outlined; Frame clicked in a frame puts a Frame
  // (div) in it; the right button on a name deletes the frame; a drag in the world off the frames draws
  // a marquee that selects the frames it crosses (P1a 8). The lint stays empty.
  const { click, frames, js, root, send, settled, until } = t;
  const FILE = ".ydem/design/explore.html";
  const read = () => readFileSync(join(root, FILE), "utf8");
  const all = () => framesOf(read()).frames;
  const byName = (n) => all().find((f) => f.name === n);
  const geo = (n) => ((f) => (f ? `${f.x},${f.y} ${f.w}×${f.h ?? "fit"}` : "none"))(byName(n));
  let ok = true;
  const check = (good, line) => (console.log(`  ${line} · ${good ? "ok" : "WRONG"}`), (ok &&= !!good), good);
  const changed = async (before, ms = 5000) => { for (const t0 = Date.now(); read() === before; await wait(20)) if (Date.now() - t0 > ms) return false; return true; };
  const loaded = () => until(`document.querySelector(".canvas").dataset.canvas === ${JSON.stringify(FILE)} && fs.length === 1 && fs[0].d?.readyState === "complete" && fs[0].d.body.children.length === ${all().length}`, 10000);
  const view = async () => (await js('document.querySelector(".canvas").dataset.view')).split(" ").map(Number);
  // A plane point (the file's coordinates) on screen.
  // A plane point (the file's coordinates) on screen; one off the canvas on screen throws.
  const screen = async (px, py) => {
    const [[vx, vy, z], r] = [await view(), await js('(() => { const r = document.querySelector(".canvas").getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()')];
    const p = { x: Math.round(r[0] + vx + px * z), y: Math.round(r[1] + vy + py * z) };
    if (p.x < r[0] + 8 || p.x > r[2] - 8 || p.y < r[1] + 8 || p.y > r[3] - 8) throw new Error(`--frames: ${px}, ${py} is off the canvas on screen`);
    return p;
  };
  // An element of the world (`q` in its document) on screen, at fx, fy of its box.
  const point = (q, fx = 0.5, fy = 0.5) => frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(q)}).getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + b.width * ${fx}) * z), y: Math.round(r.top + (b.top + b.height * ${fy}) * z) }; })(fs[0])`);
  const center = (q) => js(`(() => { const r = document.querySelector(${JSON.stringify(q)})?.getBoundingClientRect(); return r && { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const sel = async () => (JSON.parse(await js('document.querySelector("[data-selection]")?.dataset.selection ?? "null"'))?.selector.match(/\d+/g) ?? []).map((n) => n - 1).join(" ") || "none";
  const name = (n) => `.design__name[data-index="${byName(n).path[1]}"]`;
  const drag = async (from, to, modifiers = [], during = null) => {
    send({ type: "mouseDown", ...from, button: "left", clickCount: 1, modifiers });
    for (let k = 1; k <= 10; k++) send({ type: "mouseMove", x: Math.round(from.x + ((to.x - from.x) * k) / 10), y: Math.round(from.y + ((to.y - from.y) * k) / 10), button: "left", modifiers }), await wait(15);
    // What `during` sees while held: read again until it shows, up to 1 s (a loaded machine paints late).
    let seen = during && (await js(during));
    for (const t0 = Date.now(); during && !seen && Date.now() - t0 < 1000; await wait(10)) seen = await js(during);
    send({ type: "mouseUp", ...to, button: "left", clickCount: 1, modifiers });
    return seen;
  };
  const key = (keyCode, modifiers = []) => send({ type: "keyDown", keyCode, modifiers });
  const ctrlZ = () => key("Z", ["control"]);
  const panel = (sel) => until(`document.querySelector(".style")?.dataset.for?.endsWith(${JSON.stringify(sel)})`, 6000).then(() => wait(300));
  const selectorOf = (path) => `:root${path.map((i) => ` > :nth-child(${i + 1})`).join("")}`;

  await js(`document.querySelector('.panel__row--canvas[data-file="${FILE}"]').click()`);
  await loaded();
  await settled();
  for (let i = 0; i < 2; i++) await js('document.querySelector(\'.zoom__step[aria-label="Zoom out"]\').click()'); // room around the frames
  await wait(300);
  const n0 = all().length;
  const right = Math.max(...all().map((f) => f.x + f.w));

  // 1. The dock: no Page; A arms Frame (pressed, the cursor a cross); a click off the frames: Frame 1, 1440 × 900, selected; back to Select.
  const pageTool = await js('!!document.querySelector(\'.dock__tool[data-tool="page"]\') || [...document.querySelectorAll(".dock__caret")].some((c) => c.title.includes("Page"))');
  key("A");
  await wait(100);
  const armed = await js('document.querySelector(\'.dock__tool[data-tool="frame"]\')?.ariaPressed === "true" && document.querySelector(".canvas").dataset.mode === "frame"');
  let before = read();
  click(await screen(right + 400, 0));
  await changed(before);
  await loaded();
  await until(`document.querySelector("[data-selection]") && JSON.parse(document.querySelector("[data-selection]").dataset.selection).selector === ${JSON.stringify(selectorOf([1, n0]))}`).catch(() => {});
  const mode = await js('document.querySelector(".canvas").dataset.mode');
  const f1 = byName("Frame 1");
  check(!pageTool && armed && f1?.w === 1440 && f1.h === 900 && Math.abs(f1.x - (right + 400)) < 20 && Math.abs(f1.y) < 20 && (await sel()) === `1 ${n0}` && mode === "select" && !lint(root).length,
    `dock ${pageTool ? "WITH PAGE" : "without Page"}; A → ${armed ? "Frame armed" : "NOT ARMED"}; a click off the frames → Frame 1 ${geo("Frame 1")}, selected ${await sel()}, back to ${mode}, lint ${lint(root).length ? "NOT EMPTY" : "empty"}`);
  await wait(1100);

  // 2. A drag with Frame: Frame 2 of the drag's size where it started.
  key("A");
  await wait(100);
  const z = (await view())[2];
  const [a, b] = [await screen(right + 400, 1200), await screen(right + 400 + 400, 1200 + 250)];
  before = read();
  await drag(a, b);
  await changed(before);
  await loaded();
  const f2 = byName("Frame 2"), tol = 2 / z;
  await until(`JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null")?.selector === ${JSON.stringify(selectorOf([1, n0 + 1]))}`).catch(() => {});
  check(f2 && Math.abs(f2.w - 400) <= tol && Math.abs(f2.h - 250) <= tol && Math.abs(f2.x - (right + 400)) <= tol && Math.abs(f2.y - 1200) <= tol && (await sel()) === `1 ${n0 + 1}`,
    `drag of 400 × 250 plane px with Frame → Frame 2 ${geo("Frame 2")} (±${tol.toFixed(1)}), selected ${await sel()}`);
  await wait(1100);

  // 3. Frame 1 selected by its name: its right handle dragged to about 390 wide (px in the file),
  //    then a double click on its bottom handle: Fit content.
  click(await center(name("Frame 1")));
  await wait(150);
  await panel(selectorOf([1, n0]));
  const h = await center('.sel__size[data-size="1 0"]');
  before = read();
  await drag(h, { x: Math.round(h.x - 1050 * z), y: h.y });
  await changed(before);
  await loaded();
  const sized = byName("Frame 1"), wpx = /left: [-\d.]+px; top: [-\d.]+px; width: [\d.]+px; height: 900px/.test(read().split('data-name="Frame 1"')[1]?.split("</style>")[0] ?? "");
  await wait(1100);
  await panel(selectorOf([1, n0]));
  before = read();
  await js('document.querySelector(\'.sel__size[data-size="0 1"]\').dispatchEvent(new MouseEvent("dblclick", { bubbles: true }))');
  await changed(before);
  await loaded();
  const fit = byName("Frame 1"), own = read().split('data-name="Frame 1"')[1]?.split("</style>")[0] ?? "";
  check(Math.abs(sized.w - 390) <= 8 && sized.h === 900 && wpx && fit.fit && fit.w === sized.w && /container-type: inline-size/.test(own) && !/height/.test(own) && !lint(root).length,
    `right handle −1050 → Frame 1 ${sized.w}×${sized.h} ${wpx ? "in px" : "NOT IN PX"}; double click on the bottom handle → ${geo("Frame 1")}, ${/container-type: inline-size/.test(own) ? "container-type inline-size" : "CONTAINER-TYPE WRONG"}, lint ${lint(root).length ? "NOT EMPTY" : "empty"}`);
  await wait(1100);

  // 4. Ctrl+D: Frame 1 copy to its right, at its y, selected.
  before = read();
  key("D", ["control"]);
  await changed(before);
  await loaded();
  const c1 = byName("Frame 1 copy");
  await until(`JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null")?.selector === ${JSON.stringify(selectorOf(c1?.path ?? [0]))}`).catch(() => {});
  check(c1 && c1.y === fit.y && c1.x > fit.x + fit.w && c1.w === fit.w && c1.fit && (await sel()) === c1.path.join(" "), `Ctrl+D → Frame 1 copy ${geo("Frame 1 copy")}, selected ${await sel()}`);
  await wait(1100);

  // 5. Frame 1 copy dragged by its name 300 px right and 1 screen px down: its top sticks to another frame's
  //    (the guide drawn while held); one Ctrl+Z puts it back. With Ctrl, no magnet: it goes 200 px down.
  const c0 = byName("Frame 1 copy");
  let from = await center(name("Frame 1 copy"));
  before = read();
  const guides = await drag(from, { x: Math.round(from.x + 300 * z), y: from.y + 1 }, [], 'document.querySelectorAll(".canvas__plane > .line").length');
  await changed(before);
  const moved = byName("Frame 1 copy");
  await wait(1100);
  ctrlZ();
  await changed(read() === before ? "" : read());
  const undone = read() === before;
  await loaded();
  await wait(1100);
  from = await center(name("Frame 1 copy"));
  before = read();
  await drag(from, { x: from.x, y: Math.round(from.y + 200 * z) }, ["control"]);
  await changed(before);
  const free = byName("Frame 1 copy");
  const tops = all().filter((o) => o.name !== "Frame 1 copy").map((o) => o.y);
  check(Math.abs(moved.x - (c0.x + 300)) <= tol && tops.includes(moved.y) && guides > 0 && undone && Math.abs(free.y - (c0.y + 200)) <= tol && free.x === c0.x && !lint(root).length,
    `name dragged +300, +1 screen px → ${moved.x},${moved.y} (top ${tops.includes(moved.y) ? "stuck to another frame's" : "STUCK TO NONE"}, ${guides} guide${guides === 1 ? "" : "s"} while held); Ctrl+Z → ${undone ? "as it was" : "DIFFERENT"}; with Ctrl +200 → ${free.x},${free.y}`);
  await loaded();
  await wait(1100);

  // 6. Alt + drag on Frame 2's name: a copy where it is dropped, Frame 2 stays.
  const f2a = byName("Frame 2");
  from = await center(name("Frame 2"));
  before = read();
  await drag(from, { x: from.x, y: Math.round(from.y + 700 * z) }, ["alt", "control"]);
  await changed(before);
  await loaded();
  const alt = byName("Frame 2 copy");
  check(geo("Frame 2") === `${f2a.x},${f2a.y} ${f2a.w}×${f2a.h}` && alt && alt.x === f2a.x && Math.abs(alt.y - (f2a.y + 700)) <= tol && alt.w === f2a.w,
    `Alt + drag on Frame 2's name +700 → Frame 2 ${geo("Frame 2")} stays, Frame 2 copy ${geo("Frame 2 copy")}`);
  await wait(1100);

  // 7. Home 390's Cards dragged into Frame 2: Frame 2 outlined while held; it leaves Home 390.
  const h390 = byName("Home 390"), q = `body > :nth-child(${h390.path[1] + 1}) > [data-name="Cards"]`;
  click(await point(q, 0.02, 0.02));
  await wait(150);
  const picked = await sel();
  from = await point(q, 0.1, 0.1);
  const into = await point(`body > :nth-child(${byName("Frame 2").path[1] + 1})`, 0.5, 0.5);
  before = read();
  const lit = await drag(from, into, [], `(() => { const h = [...document.querySelectorAll(".frame__hit .hov")]; return h.length; })()`);
  await changed(before);
  await loaded();
  const cardsIn = (f) => new RegExp(`data-name="Cards"`).test(read().split(`data-name="${f}"`)[1]?.split(/\n {4}<\/div>/)[0] ?? "");
  check(picked === `1 ${h390.path[1]} 3` && lit > 0 && cardsIn("Frame 2") && !cardsIn("Home 390") && !lint(root).length,
    `Cards of Home 390 (${picked}) dragged into Frame 2 → ${lit ? "Frame 2 outlined" : "NOTHING OUTLINED"}; ${cardsIn("Frame 2") ? "in Frame 2" : "NOT IN FRAME 2"}, ${cardsIn("Home 390") ? "STILL IN HOME 390" : "out of Home 390"}; lint ${lint(root).length ? "NOT EMPTY" : "empty"}`);
  await wait(1100);

  // 8. Frame clicked in Frame 2 copy (empty): a Frame (div) 160 × 160 inside it; Esc with Frame armed: Select.
  key("A");
  await wait(100);
  before = read();
  click(await point(`body > :nth-child(${byName("Frame 2 copy").path[1] + 1})`, 0.5, 0.5));
  await changed(before);
  await loaded();
  const inner = read().split('data-name="Frame 2 copy"')[1] ?? "";
  key("A");
  await wait(100);
  key("Escape");
  await wait(100);
  const esc = await js('document.querySelector(".canvas").dataset.mode');
  check(/<div data-name="Frame[^"]*">\s*<style>@scope \{ :scope \{ width: 160px; height: 160px; \} \}<\/style>/.test(inner.split(/\n {4}<\/div>/)[0]) && all().length === n0 + 4 && esc === "select" && !lint(root).length,
    `Frame clicked in Frame 2 copy → ${/width: 160px; height: 160px/.test(inner.split(/\n {4}<\/div>/)[0]) ? "a Frame 160 × 160 in it" : "NO FRAME IN IT"}, ${all().length - n0} new frames on the canvas; A, Esc → ${esc}`);
  await wait(1100);

  // 9. The right button on Frame 1's name: Delete.
  const nm = await center(name("Frame 1"));
  send({ type: "mouseDown", ...nm, button: "right", clickCount: 1 }), send({ type: "mouseUp", ...nm, button: "right", clickCount: 1 });
  await until('[...document.querySelectorAll(".ctx .dock__name")].some((n) => n.textContent === "Delete")').catch(() => {});
  const items = await js('[...document.querySelectorAll(".ctx .dock__item")].filter((b) => b.checkVisibility()).map((b) => b.textContent.trim()).join(", ")');
  before = read();
  await js('[...document.querySelectorAll(".ctx .dock__item")].find((b) => b.textContent.trim() === "Delete").click()');
  await changed(before);
  await loaded();
  await settled();
  check(items === "Duplicate, Delete" && !byName("Frame 1") && !lint(root).length, `right button on Frame 1's name → "${items}"; Delete → ${byName("Frame 1") ? "STILL THERE" : "gone"}`);
  await wait(1100);

  // 10. Ctrl+D on the <body>'s first frame (index 0, the first one drawn on a new canvas: P1a 3,
  //     it did nothing): Home 1440 copy right after it, selected. With an element inside a frame
  //     selected, Ctrl+D copies it right after it, selected (P1a 7).
  click(await center(name("Home 1440")));
  await panel(selectorOf([1, 0]));
  before = read();
  key("D", ["control"]);
  await changed(before);
  await loaded();
  const first = byName("Home 1440 copy");
  await until(`JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null")?.selector === ${JSON.stringify(selectorOf([1, 1]))}`).catch(() => {});
  const dup = first?.path.join() === "1,1" && (await sel()) === "1 1";
  await wait(1100);
  click(await point('[data-name="Home 1440"] > :last-child'));
  await until(`(JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null")?.selector.match(/>/g) ?? []).length > 2`).catch(() => {});
  const deep = (await sel()).split(" ").map(Number);
  const kids = async () => (await until('fs[0]?.d?.querySelector(\'[data-name="Home 1440"]\')'), frames('fs[0].d.querySelector(\'[data-name="Home 1440"]\').children.length')); // a reload may still be on
  const k0 = await kids();
  const copied = deep.with(-1, deep.at(-1) + 1);
  before = read();
  key("D", ["control"]);
  await changed(before);
  await loaded();
  await until(`JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null")?.selector === ${JSON.stringify(selectorOf(copied))}`).catch(() => {});
  check(dup && deep.length > 2 && (await kids()) === k0 + 1 && (await sel()) === copied.join(" ") && !lint(root).length,
    `Ctrl+D on the first frame → Home 1440 copy ${first ? `at [${first.path}]` : "NONE"}, selected ${dup ? "1 1" : "WRONG"}; an element inside (${deep.join(" ")}) + Ctrl+D → ${(await kids()) - k0} copy, selected ${await sel()}`);
  await wait(1100);

  // 11. Ctrl+Alt+G on that copy: a Frame at its place with it inside, selected; Ctrl+Backspace gives
  //     the file back as it was, the copy selected; Ctrl+Z puts the Frame back. On a frame of the
  //     canvas (Home 1440 copy, its name clicked): a new frame around it, at its place on the canvas;
  //     Ctrl+Backspace, the file as it was.
  const plain = read();
  key("G", ["control", "alt"]);
  await changed(plain);
  await loaded();
  await until(`JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null")?.selector === ${JSON.stringify(selectorOf(copied))}`).catch(() => {});
  const wrapped = read();
  await until(`/^Frame \\d+$/.test(fs[0].d.querySelector(${JSON.stringify(selectorOf(copied).replace(":root", "html"))})?.dataset.name ?? "")`, 5000).catch(() => {}); // the name comes with the reload
  const box = await frames(`fs[0].d.querySelector(${JSON.stringify(selectorOf(copied).replace(":root", "html"))})?.dataset.name ?? ""`);
  const held = await frames(`fs[0].d.querySelector(${JSON.stringify(selectorOf(copied).replace(":root", "html"))})?.children.length ?? 0`);
  await wait(1100);
  key("Backspace", ["control"]);
  await changed(wrapped);
  await loaded();
  const back = read() === plain;
  await until(`JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null")?.selector === ${JSON.stringify(selectorOf(copied))}`).catch(() => {});
  const selBack = await sel();
  await wait(1100);
  ctrlZ();
  await changed(plain);
  const rewrapped = read() === wrapped;
  await wait(1100);
  ctrlZ();
  await changed(wrapped);
  check(/^Frame \d+$/.test(box) && held === 1 && back && selBack === copied.join(" ") && rewrapped && read() === plain && !lint(root).length,
    `Ctrl+Alt+G → "${box}" holding ${held}; Ctrl+Backspace → file ${back ? "as it was" : "CHANGED"}, selected ${selBack}; Ctrl+Z → ${rewrapped ? "the Frame back" : "WRONG"}, again → ${read() === plain ? "as it was" : "WRONG"}`);
  await loaded();
  await wait(1100);
  const at = geo("Home 1440 copy");
  click(await center(name("Home 1440 copy")));
  await panel(selectorOf([1, 1]));
  key("G", ["control", "alt"]);
  await changed(plain);
  await loaded();
  const outer = all().find((f) => f.path.join() === "1,1");
  const around = outer && `${outer.x},${outer.y} ${outer.w}×${outer.h ?? "fit"}`;
  await wait(1100);
  key("Backspace", ["control"]);
  const twice = read();
  await changed(twice);
  await loaded();
  check(outer && /^Frame \d+$/.test(outer.name) && around === at && read() === plain && !lint(root).length,
    `the frame Home 1440 copy (${at}) + Ctrl+Alt+G → "${outer?.name}" ${around}; Ctrl+Backspace → file ${read() === plain ? "as it was" : "CHANGED"}`);

  // 11. The marquee (P1a 8): a drag from the world left of every frame over Home 1440 to the middle of
  // Home 1024 selects the frames it crosses, those two among them, as frames; nothing is written.
  for (let i = 0; i < 4; i++) key("Escape"), await wait(50);
  const [h1, h2] = [byName("Home 1440"), byName("Home 1024")];
  const quiet = read();
  const start = await screen(Math.min(...all().map((f) => f.x)) - 150, h1.y + 40);
  const band = await drag(start, await point(`[data-name="Home 1024"]`, 0.5, 0.3), [], '!!document.querySelector(".marquee")');
  await wait(300);
  const swept = await js('[...document.querySelectorAll("[data-selection], [data-also]")].map((e) => JSON.parse(e.dataset.selection ?? e.dataset.also).selector.match(/\\d+/g).map((n) => n - 1).join(" "))');
  check(band && swept.length >= 2 && swept.every((p) => /^1 \d+$/.test(p)) && [h1, h2].every((f) => swept.includes(f.path.join(" "))) && read() === quiet,
    `marquee in the world over Home 1440 to Home 1024 → ${band ? "drawn" : "NOT DRAWN"}, selected [${swept.join(" · ")}], file ${read() === quiet ? "untouched" : "CHANGED"}`);

  console.log(`frames: ${ok ? "ok" : "WRONG"}`);
  if (!ok) return 1;
}
