// gesture · --resize
// Size handles (sessão 8, D7), real input on index.html (site-formato), the 1st .card (in a grid
// cell, no <style> of its own), zoomed in to ~1 at the handle: the right side 32 page px in → a
// width in rem at 0.25rem, shown while held, on release a new <style>@scope as its 1st child (3
// lines: it goes on its own line); the corner +16 +16 → width and height on that :scope line, one
// Ctrl+Z; the right side 200 px out, past its cell → a bigger rem, never Fill; a double click on
// the side → no width (Hug), the <style> gone with it; Esc in the middle → the file as it was; the
// 768 frame → the width in its @media (540px < width <= 768px), the other widths kept.
// Ctrl+Z back to the original.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait, wrote } from "./helpers.js";

export default async function resize(t) {
  const { click, frames, js, original, out, painted, pick, png, root, selected, send, settled, until, view } = t;
  await settled();
  const page = "index.html";
  const file = join(root, page);
  const read = () => readFileSync(file, "utf8");
  if (!read().includes('<section class="section" id="cards" data-name="Cards">')) throw new Error("--resize needs site-formato");
  const CARD = "#cards > .card";
  const cardTag = '<article class="card">';
  const all = `fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(page)})`;
  const F = (w) => `${all}.findLast(({ f }) => f.dataset.width === "${w}")`;
  const versions = `${all}.map(({ f }) => f.dataset.version).join()`;
  const widths = await frames(`[...new Set(${all}.map(({ f }) => +f.dataset.width))].sort((a, b) => b - a)`);
  const box = (w, k) => frames(`${F(w)}.d.querySelector(${JSON.stringify(CARD)}).getBoundingClientRect().${k}`);
  const width = async (w) => Math.round(await box(w, "width"));
  const inside = (w) => frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(CARD)}).getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + 8) * z), y: Math.round(r.top + (b.top + b.height / 2) * z) }; })(${F(w)})`);
  const center = (q) => js(`(() => { const r = document.querySelector(${JSON.stringify(q)})?.getBoundingClientRect(); return r && { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const selectorOf = (w, q) => frames(`(() => { const out = []; for (let e = ${F(w)}.d.querySelector(${JSON.stringify(q)}); e.parentElement; e = e.parentElement) out.unshift([...e.parentElement.children].indexOf(e) + 1);
    return ":root" + out.map((i) => " > :nth-child(" + i + ")").join(""); })()`);
  // The 1st card's own <style> in the file, whitespace folded ("" without one).
  const own = () => read().slice(read().indexOf(cardTag) + cardTag.length).match(/^(?:\s*<style>([\s\S]*?)<\/style>)?/)[1]?.replace(/\s+/g, " ").trim() ?? "";
  const orig = read();
  let n = 0;
  const snap = () => { const p = join(out, `resize-${n++}.html`); writeFileSync(p, read()); return p; };
  const choose = async (w) => {
    send({ type: "keyDown", keyCode: "F" });
    await wait(200);
    const want = await selectorOf(w, CARD);
    click(await inside(w), 1, ["control"]);
    await wait(100);
    for (let i = 0; i < 8 && (await selected())?.selector !== want; i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(50);
    const sel = await selected();
    if (sel?.selector !== want || sel.width !== w) throw new Error(`--resize: article.card at ${w} not selected (${sel?.label} at ${sel?.width})`);
    await until(`document.querySelector(".style")?.dataset.for === ${JSON.stringify(`${page}|${w}|${want}`)}`);
    await wait(200);
  };
  const side = '.sel__size[data-size="1 0"]';
  const zoomIn = async (q) => {
    for (let i = 0; i < 12 && +(await view()).split(" ")[2] < 0.9; i++) {
      send({ type: "mouseWheel", ...(await center(q)), deltaX: 0, deltaY: 120, modifiers: ["control"], canScroll: true });
      await wait(60);
    }
    await wait(400);
    return +(await view()).split(" ")[2];
  };
  // Drag the handle `q` by `dx`, `dy` page px (× the zoom on screen); `esc` presses Escape before the release.
  const drag = async (q, dx, dy, w = 1440, esc = false) => {
    const z = +(await view()).split(" ")[2];
    const h = await center(q);
    const [x, y] = [Math.round(dx * z), Math.round(dy * z)];
    const [v, before] = [await frames(versions), read()];
    send({ type: "mouseDown", ...h, button: "left", clickCount: 1 });
    for (let s = 1; s <= 8; s++) send({ type: "mouseMove", x: h.x + Math.round((x * s) / 8), y: h.y + Math.round((y * s) / 8), button: "left" }), await wait(10);
    await painted();
    const held = [await width(w), read() === before ? "untouched" : "WRITTEN"];
    if (esc) send({ type: "keyDown", keyCode: "Escape" }), await painted();
    const after = esc && (await width(w));
    send({ type: "mouseUp", x: h.x + x, y: h.y + y, button: "left", clickCount: 1 });
    if (esc) await wait(1100);
    else await until(`${versions} !== ${JSON.stringify(v)}`), await wait(1100);
    return { z, held, after, moved: [x / z, y / z] }; // the page px the app reads
  };
  const undo = async () => {
    const v = await frames(versions);
    await js("document.activeElement?.blur()");
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    await until(`${versions} !== ${JSON.stringify(v)}`);
    await wait(400);
  };
  const rem = (px) => `${+(Math.round(px / 4) / 4).toFixed(4)}rem`; // page px at 0.25rem
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} ${good ? "ok" : "WRONG"}`), (ok &&= good));
  const count = (q) => js(`document.querySelectorAll(${JSON.stringify(q)}).length`);
  const widthsOf = async () => (await Promise.all(widths.map(async (w) => `${w} ${await width(w)}`))).join(" · ");

  // A box a few px high on screen (the header's a.btn, fitted): the side strips are at most half
  // of it thick, so its middle is not a handle (a click there goes in) and its line still is.
  send({ type: "keyDown", keyCode: "F" });
  await wait(200);
  click(await frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(".header > .btn").getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + b.width / 2) * z), y: Math.round(r.top + (b.top + b.height / 2) * z) }; })(${F(1440)})`), 1, ["control"]);
  // The a.btn's own handles, not the ones of the selection before (under load the click lands late).
  await until(`JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null")?.label.startsWith("a.btn") && document.querySelector('.sel__size[data-size="0 -1"]')`);
  await wait(150);
  const under = (fy) => js(`(() => { const r = document.querySelector(".sel").getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height * ${fy}); return e?.matches(".sel__size") ? e.dataset.size : "free"; })()`);
  const small = await js('document.querySelector(".sel").getBoundingClientRect().height');
  const [edge, third] = [await under(0.02), await under(0.35)];
  check(small < 11 && edge === "0 -1" && third === "free", `a.btn ${small.toFixed(1)} px high on screen (the old strip took 4 px of each side) → on its top line "${edge}", at 35% of its height "${third}"`);

  await choose(1440);
  const [handles, corners] = [await count(".sel__size"), await count(".sel__size.is-corner")];
  const z = await zoomIn(side);
  const [w0, exact] = [await width(1440), await box(1440, "width")];
  let from = snap();
  const r1 = await drag(side, -32, 0);
  const w1 = rem(exact + r1.moved[0]);
  const s1 = wrote(file, { from, lines: "3 0", has: `${cardTag}\n                <style>@scope {\n                    :scope { width: ${w1}; }\n                }</style>\n` });
  check(handles === 8 && corners === 4 && r1.held.join() === `${Math.round(w0 / 4) * 4 - 32},untouched` && s1.ok && own() === `@scope { :scope { width: ${w1}; } }`,
    `article.card: ${handles} size handles (${corners} corners) · ${w0} px wide at zoom ${z.toFixed(2)} · right side −32 px → ${r1.held.join(", ")} while held · released ${s1.lines}: "${own()}"`);
  const [one, h1] = [read(), await box(1440, "height")];
  from = snap();
  const r2 = await drag('.sel__size[data-size="1 1"]', 16, 16);
  const [w2, h2] = [rem(parseFloat(w1) * 16 + r2.moved[0]), rem(h1 + r2.moved[1])];
  const s2 = wrote(file, { from, lines: "1 1" });
  const both = s2.ok && own() === `@scope { :scope { width: ${w2}; height: ${h2}; } }`;
  const own2 = own();
  await undo();
  check(both && read() === one, `corner +16 +16 (${Math.round(h1)} px high) → ${s2.lines}: "${own2}" · one Ctrl+Z → ${read() === one ? "the width of before" : `DIFFERENT ("${own()}")`}`);
  from = snap();
  const r3 = await drag(side, 200, 0);
  const w3 = rem(parseFloat(w1) * 16 + r3.moved[0]);
  const s3 = wrote(file, { from, lines: "1 1", lacks: "100%" });
  check(s3.ok && own() === `@scope { :scope { width: ${w3}; } }` && r3.held[0] > w0, `right side +200 px, past its ${w0} px cell → ${r3.held[0]} px while held, ${s3.lines}: "${own()}" (no Fill)`);
  await png("smoke-resize.png");
  const v = await frames(versions);
  click(await center(side), 2);
  await until(`${versions} !== ${JSON.stringify(v)}`).catch(() => {});
  await wait(1100);
  check(read() === orig && (await width(1440)) === w0, `double click on the side → ${read() === orig ? "no width (Hug), the <style> gone, the file as the original" : `DIFFERENT ("${own()}")`} · ${await width(1440)} px`);
  const before = read();
  const r5 = await drag(side, -32, 0, 1440, true);
  check(r5.held[1] === "untouched" && r5.after === w0 && read() === before, `again with Esc → ${r5.held[0]} px while held, ${r5.after} px after Esc, file ${read() === before ? "as it was" : "CHANGED"}`);

  await choose(768);
  await zoomIn(side);
  const [w768, e768, base] = [await width(768), await box(768, "width"), (await widthsOf()).split(" · ")];
  from = snap();
  const r6 = await drag(side, -32, 0, 768);
  const w6 = rem(e768 + r6.moved[0]);
  const s6 = wrote(file, { from, lines: "3 0" });
  const shown = await widthsOf();
  const want6 = widths.map((w, i) => (w === 768 ? `${w} ${Math.round(parseFloat(w6) * 16)}` : base[i])).join(" · ");
  check(s6.ok && own() === `@scope { @media (540px < width <= 768px) { :scope { width: ${w6}; } } }` && shown === want6,
    `768 (${w768} px) right side −32 px → ${s6.lines}: "${own()}" · widths ${shown} (want ${want6})`);
  for (let i = 0; i < 4; i++) await undo();
  const back = read() === orig && read() === readFileSync(join(original, page), "utf8");
  const problems = lint(root);
  check(back && !problems.length, `Ctrl+Z ×4 → file ${back ? "as the original" : `DIFFERENT ("${own()}")`} · lint ${problems.length ? JSON.stringify(problems).slice(0, 300) : "empty"}`);
  send({ type: "keyDown", keyCode: "F" });
  console.log(`resize: ${page}\n${log.join("\n")}\nresize: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await pick();
}
