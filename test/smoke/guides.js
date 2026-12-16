// gesture · --guides
// --guides (D8, D12, D14): the 1st .card of index.html (site-formato), zoomed in to ~1: its right
// handle taken to 1 page px short of the 2nd card's left side → the magnet's guide on that side
// while held and the width exact in px, to 0.01 (that side − the card's left; D9 of the P1a), a new <style>@scope as the
// card's 1st child (3 lines); 3 px short → past the magnet's reach (2 screen px), no guide; again
// with Ctrl → whole px, no guide; each with its Ctrl+Z. Then,
// fitted, Alt held with the pointer over the Hero's h1 → the gaps between the two boxes; over the
// card itself → its four sides to its parent's (#cards) box; Alt let go → none.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait, wrote } from "./helpers.js";

export default async function guides(t) {
  const { click, frames, js, original, out, painted, pick, png, root, selected, send, settled, until, view } = t;
  await settled();
  const page = "index.html";
  const file = join(root, page);
  const read = () => readFileSync(file, "utf8");
  if (!read().includes('<section class="section" id="cards" data-name="Cards">')) throw new Error("--guides needs site-formato");
  const [CARD, H1] = ["#cards > .card", 'section[data-name="Hero"] > h1'];
  const cardTag = '<article class="card">';
  const all = `fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(page)})`;
  const F = `${all}.findLast(({ f }) => f.dataset.width === "1440")`;
  const rect = (q, i = 0) => frames(`(({ d }) => { const b = d.querySelectorAll(${JSON.stringify(q)})[${i}].getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom }; })(${F})`);
  const screen = (q) => frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(q)}).getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + b.width / 2) * z), y: Math.round(r.top + (b.top + b.height / 2) * z) }; })(${F})`);
  const inside = () => frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(CARD)}).getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + 8) * z), y: Math.round(r.top + (b.top + b.height / 2) * z) }; })(${F})`);
  const center = (q) => js(`(() => { const r = document.querySelector(${JSON.stringify(q)})?.getBoundingClientRect(); return r && { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const versions = `${all}.map(({ f }) => f.dataset.version).join()`;
  const own = () => read().slice(read().indexOf(cardTag) + cardTag.length).match(/^(?:\s*<style>([\s\S]*?)<\/style>)?/)[1]?.replace(/\s+/g, " ").trim() ?? "";
  const orig = read();
  const start = join(out, "guides-start.html");
  writeFileSync(start, orig);
  const side = '.sel__size[data-size="1 0"]';
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} ${good ? "ok" : "WRONG"}`), (ok &&= good));
  const undo = async () => {
    const v = await frames(versions);
    await js("document.activeElement?.blur()");
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    await until(`${versions} !== ${JSON.stringify(v)}`);
    await wait(400);
  };
  // The guides on screen: [left of each in page px] (vertical ones), from the editor's DOM.
  const guides = () => frames(`[...${F}.f.closest(".frame").querySelectorAll(".frame__hit > .line")].map((l) => +parseFloat(l.style.left).toFixed(2))`);
  const pills = async () => (await js('[...document.querySelectorAll(".measure")].map((m) => +m.textContent).sort((a, b) => a - b)')).join(" ");

  send({ type: "keyDown", keyCode: "F" });
  await wait(200);
  const want = await frames(`(() => { const out = []; for (let e = ${F}.d.querySelector(${JSON.stringify(CARD)}); e.parentElement; e = e.parentElement) out.unshift([...e.parentElement.children].indexOf(e) + 1);
    return ":root" + out.map((i) => " > :nth-child(" + i + ")").join(""); })()`);
  click(await inside(), 1, ["control"]);
  await wait(100);
  for (let i = 0; i < 8 && (await selected())?.selector !== want; i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(50);
  const sel = await selected();
  if (sel?.selector !== want || sel.width !== 1440) throw new Error(`--guides: article.card at 1440 not selected (${sel?.label} at ${sel?.width})`);
  await until(`document.querySelector(".style")?.dataset.for === ${JSON.stringify(`${page}|1440|${want}`)}`);
  await wait(200);
  for (let i = 0; i < 12 && +(await view()).split(" ")[2] < 0.9; i++) {
    send({ type: "mouseWheel", ...(await center(side)), deltaX: 0, deltaY: 120, modifiers: ["control"], canScroll: true });
    await wait(60);
  }
  await wait(400);
  const [a, b] = [await rect(CARD), await rect(CARD, 1)];
  const drag = async (dx, modifiers = []) => {
    const z = +(await view()).split(" ")[2];
    const h = await center(side);
    const x = Math.round(dx * z);
    const v = await frames(versions);
    send({ type: "mouseDown", ...h, button: "left", clickCount: 1, modifiers });
    for (let s = 1; s <= 8; s++) send({ type: "mouseMove", x: h.x + Math.round((x * s) / 8), y: h.y, button: "left", modifiers }), await wait(10);
    await painted();
    const held = await guides();
    if (!modifiers.length) await png("smoke-guides-snap.png");
    send({ type: "mouseUp", x: h.x + x, y: h.y, button: "left", clickCount: 1, modifiers });
    await until(`${versions} !== ${JSON.stringify(v)}`), await wait(1100);
    return { z, held, moved: x / z };
  };
  const z = +(await view()).split(" ")[2];
  const r1 = await drag(b.left - a.right - 1);
  const exact = `${+(b.left - a.left).toFixed(2)}px`;
  const w1 = wrote(file, { from: start, lines: "3 0" });
  const own1 = own();
  check(r1.held.length === 1 && Math.abs(r1.held[0] - b.left) < 0.01 && w1.ok && own1 === `@scope { :scope { width: ${exact}; } }` && (await guides()).length === 0,
    `zoom ${z.toFixed(2)} · right side +${r1.moved.toFixed(1)} px, 1 px short of the 2nd card (${b.left.toFixed(1)}) → guide at ${r1.held.join(", ") || "none"} while held, released ${w1.lines}: "${own1}", exact ${exact}`);
  await undo();
  // 3 page px short (≥ 2.2 screen px at this zoom): past the magnet's reach (MAGNET, 2 screen px; the 4 of before took it).
  const r3 = await drag(b.left - a.right - 3);
  const own3 = own();
  check(r3.held.length === 0 && own3 !== `@scope { :scope { width: ${exact}; } }`, `3 px short → ${r3.held.length} guides while held, "${own3}" (not ${exact})`);
  await undo();
  const r2 = await drag(b.left - a.right - 2, ["control"]);
  const stepped = `${Math.round(a.right - a.left + r2.moved)}px`;
  const w2 = wrote(file, { from: start, lines: "3 0" });
  check(r2.held.length === 0 && w2.ok && own() === `@scope { :scope { width: ${stepped}; } }`, `with Ctrl → ${r2.held.length} guides while held, ${w2.lines}: "${own()}" (whole px: ${stepped})`);
  await undo();
  const back = read() === orig && read() === readFileSync(join(original, page), "utf8");
  const problems = lint(root);
  check(back && !problems.length, `Ctrl+Z ×3 → file ${back ? "as the original" : `DIFFERENT ("${own()}")`} · lint ${problems.length ? JSON.stringify(problems).slice(0, 300) : "empty"}`);

  send({ type: "keyDown", keyCode: "F" });
  await wait(400);
  const [card, h1, cards] = [await rect(CARD), await rect(H1), await rect("#cards")];
  const gaps = (p, q) => [p.right <= q.left ? q.left - p.right : q.right <= p.left ? p.left - q.right : null, p.bottom <= q.top ? q.top - p.bottom : q.bottom <= p.top ? p.top - q.bottom : null]
    .filter((v) => v !== null).map(Math.round).sort((x, y) => x - y).join(" ");
  const sides = [card.left - cards.left, cards.right - card.right, card.top - cards.top, cards.bottom - card.bottom].filter((v) => v >= 0.5).map(Math.round).sort((x, y) => x - y).join(" ");
  send({ type: "mouseMove", ...(await screen(H1)) });
  await painted();
  const none = await pills();
  send({ type: "keyDown", keyCode: "Alt" });
  await painted();
  const toH1 = await pills();
  await png("smoke-guides-alt.png");
  send({ type: "mouseMove", ...(await screen(CARD)) });
  await painted();
  const toParent = await pills();
  send({ type: "keyUp", keyCode: "Alt" });
  await painted();
  const after = await pills();
  check(none === "" && toH1 === gaps(card, h1), `Alt over the Hero's h1 → ${toH1 || "none"} px (the boxes: ${gaps(card, h1)}; none before Alt: ${none === "" ? "yes" : none})`);
  check(toParent === sides && after === "", `Alt over the card → ${toParent || "none"} px to #cards (the boxes: ${sides}) · Alt let go → ${after || "none"}`);
  send({ type: "keyDown", keyCode: "F" });
  console.log(`guides: ${page}\n${log.join("\n")}\nguides: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await pick();
}
