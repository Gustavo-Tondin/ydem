// gesture · --handles
// Handles on the canvas (sessão 8), real input on index.html (site-formato): the canvas zoomed in
// to ~1 at the handle, a drag of 16 page px (screen px ÷ zoom) is +16px (D9 of the P1a), shown while held, one
// line of the element's <style>@scope on release. The source frame (1440): the Hero's padding is
// var(--pad-section) (its Estilo .section) → ticks, no handle; #cards' gap 1.5rem → 40px (its
// :scope line); again with Esc in the middle → the file as it was, the selection kept; the top of
// the Hero's a.btn (.btn's 0.75rem 1.5rem) dragged down → 28px 24px (both words in px) in a new one-line <style>
// that takes in its style="" (the attribute goes). The 768 frame: #cards' gap → its
// @media (540px < width <= 768px) line, 1440, 540 and 360 kept. Ctrl+Z ×3. An auto margin in a flex
// with a gap: its own dashed mark, the gap tick in the gap, the parent's Layout naming the kid (P1a 8).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait, wrote } from "./helpers.js";

export default async function handles(t) {
  const { click, frames, js, original, out, painted, pick, png, root, selected, send, settled, until, view } = t;
  await settled();
  const page = "index.html";
  const file = join(root, page);
  const read = () => readFileSync(file, "utf8");
  if (!read().includes('<section class="section" id="cards" data-name="Cards">')) throw new Error("--handles needs site-formato");
  const all = `fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(page)})`;
  const F = (w) => `${all}.findLast(({ f }) => f.dataset.width === "${w}")`;
  const versions = `${all}.map(({ f }) => f.dataset.version).join()`;
  const widths = await frames(`[...new Set(${all}.map(({ f }) => +f.dataset.width))].sort((a, b) => b - a)`);
  const cs = (w, q, prop) => frames(`getComputedStyle(${F(w)}.d.querySelector(${JSON.stringify(q)})).getPropertyValue(${JSON.stringify(prop)})`);
  const every = async (q, prop) => (await Promise.all(widths.map(async (w) => `${w} ${await cs(w, q, prop)}`))).join(" · ");
  const inside = (w, q, dx = 8, dy = null) => frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(q)}).getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + Math.max(${dx}, 3 / z)) * z), y: Math.round(r.top + (b.top + ${dy === null ? "b.height / 2" : `Math.max(${dy}, 3 / z)`}) * z) }; })(${F(w)})`);
  const center = (q) => js(`(() => { const r = document.querySelector(${JSON.stringify(q)})?.getBoundingClientRect(); return r && { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  // The selector the canvas publishes for `q` in the frame `w` (child indices from <html>; the <style> counts).
  const selectorOf = (w, q) => frames(`(() => { const out = []; for (let e = ${F(w)}.d.querySelector(${JSON.stringify(q)}); e.parentElement; e = e.parentElement) out.unshift([...e.parentElement.children].indexOf(e) + 1);
    return ":root" + out.map((i) => " > :nth-child(" + i + ")").join(""); })()`);
  // The element's own <style> in the file, after the start tag that begins with `tag`, whitespace
  // folded ("" without one); `tagOf` its start tag.
  const ownOf = (tag) => read().slice(read().indexOf(tag)).match(/^[^>]*>(?:\s*<style>([\s\S]*?)<\/style>)?/)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
  const tagOf = (tag) => read().slice(read().indexOf(tag)).match(/^[^>]*>/)?.[0] ?? "";
  const orig = read();
  let n = 0;
  const snap = () => { const p = join(out, `handles-${n++}.html`); writeFileSync(p, read()); return p; };
  // Ctrl + click (the deepest element there), then Esc up to `q`; the panel read for it.
  const choose = async (w, q, dx = 8, dy = null) => {
    send({ type: "keyDown", keyCode: "F" });
    await wait(200);
    const want = await selectorOf(w, q);
    const p = await inside(w, q, dx, dy);
    click(p, 1, ["control"]);
    await wait(100);
    for (let i = 0; i < 8 && (await selected())?.selector !== want; i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(50);
    const sel = await selected();
    if (sel?.selector !== want || sel.width !== w) throw new Error(`--handles: ${q} at ${w} not selected (${sel?.label} ${sel?.selector} at ${sel?.width}; want ${want}, clicked ${JSON.stringify(p)} on ${await js(`document.elementFromPoint(${p.x}, ${p.y})?.className`)})`);
    await until(`document.querySelector(".style")?.dataset.for === ${JSON.stringify(`${page}|${w}|${want}`)}`);
    await wait(200);
    return sel;
  };
  // Ctrl + wheel at the handle until the zoom is ~1.
  const zoomIn = async (q) => {
    for (let i = 0; i < 12 && +(await view()).split(" ")[2] < 0.9; i++) {
      send({ type: "mouseWheel", ...(await center(q)), deltaX: 0, deltaY: 120, modifiers: ["control"], canScroll: true });
      await wait(60);
    }
    await wait(400);
    return +(await view()).split(" ")[2];
  };
  // Drag the handle `q` by 16 page px (`axis` x or y); `esc` presses Escape before the release.
  const drag = async (q, axis, probe, esc = false) => {
    const z = await zoomIn(q);
    const h = await center(q);
    const d = Math.round(16 * z);
    const [v, before] = [await frames(versions), read()];
    send({ type: "mouseDown", ...h, button: "left", clickCount: 1 });
    for (let s = 1; s <= 8; s++) send({ type: "mouseMove", x: h.x + (axis === "x" ? Math.round((d * s) / 8) : 0), y: h.y + (axis === "y" ? Math.round((d * s) / 8) : 0), button: "left" }), await wait(10);
    await painted();
    const held = [await probe(), read() === before ? "untouched" : "WRITTEN"];
    if (esc) send({ type: "keyDown", keyCode: "Escape" }), await painted();
    const after = esc && (await probe());
    send({ type: "mouseUp", x: h.x + (axis === "x" ? d : 0), y: h.y + (axis === "y" ? d : 0), button: "left", clickCount: 1 });
    if (esc) await wait(1100);
    else await until(`${versions} !== ${JSON.stringify(v)}`), await wait(1100);
    return { z, d, held, after };
  };
  const undo = async () => {
    const v = await frames(versions);
    await js("document.activeElement?.blur()");
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    await until(`${versions} !== ${JSON.stringify(v)}`);
    await wait(400);
  };
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} ${good ? "ok" : "WRONG"}`), (ok &&= good));
  const count = (q) => js(`document.querySelectorAll(${JSON.stringify(q)}).length`);
  const [HERO, CARDS, BTN] = ['section[data-name="Hero"]', "#cards", 'section[data-name="Hero"] > a.btn'];
  const cardsTag = '<section class="section" id="cards"';
  // The cards' three range branches the fixture has (each width inherits only from the source).
  const M = ["540px < width <= 768px", "360px < width <= 540px", "width <= 360px"].map((r) => `@media (${r}) { :scope { grid-template-columns: 1fr; } }`);
  const btnTag = '<a class="btn" href="#cards"';

  await choose(1440, HERO, 6, 6);
  const [ticks, grips] = [await count(".sel__tick--pad"), await count(".sel__grip--pad")];
  check(ticks === 4 && grips === 0, `Hero (padding: var(--pad-section) from .section): ${ticks} padding ticks, ${grips} handles`);

  await choose(1440, CARDS, 6);
  const gaps = await count(".sel__grip--gap");
  const gap = () => cs(1440, CARDS, "column-gap");
  let from = snap();
  const g1 = await drag(".sel__grip--gap", "x", gap);
  const own1 = `@scope { :scope { display: grid; grid-template-columns: repeat(3, 1fr); gap: 40px; } ${M[0]} ${M[1]} ${M[2]} }`;
  const w1 = wrote(file, { from, lines: "1 1" });
  check(gaps === 2 && g1.held.join() === "40px,untouched" && w1.ok && ownOf(cardsTag) === own1 && (await every(CARDS, "row-gap")) === widths.map((w) => `${w} 40px`).join(" · "),
    `#cards: ${gaps} gap handles · dragged ${g1.d} px at zoom ${g1.z.toFixed(2)} → ${g1.held.join(", ")} while held · released ${w1.lines}: "${ownOf(cardsTag)}" · row-gap ${await every(CARDS, "row-gap")}`);
  const before = read();
  const g2 = await drag(".sel__grip--gap", "x", gap, true);
  const kept = (await selected())?.selector === (await selectorOf(1440, CARDS));
  check(g2.held.join() === "56px,untouched" && g2.after === "40px" && read() === before && kept,
    `again with Esc → ${g2.held[0]} while held, ${g2.after} after Esc, file ${read() === before ? "as it was" : "CHANGED"}, ${kept ? "#cards kept" : "selection LOST"}`);

  await choose(1440, BTN);
  const pad = () => cs(1440, BTN, "padding");
  from = snap();
  const p1 = await drag('.sel__grip--pad[data-side="0"]', "y", pad);
  const own2 = "@scope { :scope { --btn-bg: var(--color-accent); padding: 28px 24px; } }";
  const w2 = wrote(file, { from, lines: "1 1", has: `${btnTag}><style>@scope { :scope { --btn-bg: var(--color-accent); padding: 28px 24px; } }</style>Ver os cards</a>` });
  check(p1.held.join() === "28px 24px,untouched" && w2.ok && ownOf(btnTag) === own2 && !tagOf(btnTag).includes("style=") && (await cs(1440, BTN, "background-color")) === "rgb(247, 75, 42)",
    `Hero a.btn top dragged ${p1.d} px down → ${p1.held.join(", ")} while held · released ${w2.lines}: "${ownOf(btnTag)}", tag ${tagOf(btnTag)} · background ${await cs(1440, BTN, "background-color")}`);
  await png("smoke-handles.png");

  await choose(768, CARDS, 6);
  from = snap();
  const g3 = await drag(".sel__grip--gap", "y", () => cs(768, CARDS, "row-gap"));
  const m768 = "@media (540px < width <= 768px) { :scope { grid-template-columns: 1fr; gap: 56px; } }";
  const own3 = `@scope { :scope { display: grid; grid-template-columns: repeat(3, 1fr); gap: 40px; } ${m768} ${M[1]} ${M[2]} }`;
  const w3 = wrote(file, { from, lines: "1 1", has: m768 });
  const rows = await every(CARDS, "row-gap");
  check(g3.held.join() === "56px,untouched" && w3.ok && ownOf(cardsTag) === own3 && rows === widths.map((w) => `${w} ${w === 768 ? 56 : 40}px`).join(" · "),
    `768 gap dragged ${g3.d} px down → ${g3.held.join(", ")} while held · released ${w3.lines}: "${ownOf(cardsTag)}" · row-gap ${rows}`);
  for (let i = 0; i < 3; i++) await undo();
  const back = read() === orig && read() === readFileSync(join(original, page), "utf8");
  const problems = lint(root);
  check(back && !problems.length, `Ctrl+Z ×3 → file ${back ? "as the original" : "DIFFERENT"} · lint ${problems.length ? JSON.stringify(problems).slice(0, 300) : "empty"}`);

  // An auto margin (P1a 8) in a flex with a gap: the header gets gap 2rem and its a.btn margin-left:
  // auto (written in the copy). The header selected: the gap tick sits right after the logo (in the
  // gap, not in the middle of the space), the auto margin is a dashed line of its own from there to
  // the a.btn, labelled "auto", and the Layout section says the a.btn pushes from its left.
  writeFileSync(file, orig.replace('<header class="header">', '<header class="header">\n        <style>@scope { :scope { gap: 2rem; } }</style>')
    .replace('<a class="btn" href="#contato">Contato</a>', '<a class="btn" href="#contato"><style>@scope { :scope { margin-left: auto; } }</style>Contato</a>'));
  await until(`${F(1440)}.d.querySelector(".header > .btn")?.firstElementChild?.localName === "style"`, 6000);
  await settled();
  await choose(1440, ".header", 4);
  const want = await frames(`(({ d }) => { const [h, l, b] = [".header", ".header__logo", ".header > .btn"].map((q) => d.querySelector(q).getBoundingClientRect()); return { tick: l.right - h.left + 16, auto: b.left - l.right - 32 }; })(${F(1440)})`);
  const got = await js(`(() => { const s = document.querySelector('.sel[data-selection]'), px = (e) => e && parseFloat(e.style.left), a = s?.querySelector(".line.is-auto");
    return { tick: px(s?.querySelector(".sel__tick--gap")), auto: a && parseFloat(a.style.width), label: s?.querySelector(".measure--auto")?.textContent, pushes: document.querySelector("[data-pushes]")?.textContent.replace(/\\s+/g, " ").trim() ?? "" }; })()`);
  await zoomIn(".sel[data-selection] .measure--auto");
  await wait(300);
  await png("smoke-handles-auto.png");
  check(Math.abs(got.tick - want.tick) < 1 && Math.abs(got.auto - want.auto) < 1 && got.label === "auto" && /a\.btn · left/.test(got.pushes),
    `header with gap 32px and a.btn margin-left: auto → gap tick at ${got.tick} (want ${Math.round(want.tick)}), auto line ${Math.round(got.auto)} px (want ${Math.round(want.auto)}) "${got.label}", panel "${got.pushes}"`);
  writeFileSync(file, orig);
  await until(`!${F(1440)}.d.querySelector(".header > .btn > style")`, 6000);
  await settled();

  send({ type: "keyDown", keyCode: "F" });
  console.log(`handles: ${page}\n${log.join("\n")}\nhandles: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await pick();
}
