// gesture · --arrange
import { nativeImage } from "electron";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { GAP, loadCanvas } from "../../src/core/canvas/index.js";
import { lint } from "../../src/core/check/index.js";
import { wait } from "./helpers.js";

export default async function arrange(t) {
  const { click, frames, js, painted, png, root, selected, send, target, tool, until, view, win } = t;
  // Plates and references moved on the canvas (site-formato, a copy), real input at the fitted
  // zoom (plane px = screen px ÷ zoom): sobre.html's plate dragged by its head → one line of the
  // canvas file, data-x and data-y exact, its pages not loaded again and the selection kept; Esc
  // in the middle → the file as it was; released 2 screen px from index.html's left side → the
  // same x, the guide drawn while held; with Ctrl → no guide, the x as dragged; the reference
  // by its image (5 px down: the MCP's compare still pairs it with index.html 360); Ctrl+Z × 4.
  // Then 600 typed in the width field on index.html: its line and the reference 680 to the right in one
  // write, Remove breakpoint brings both back, Ctrl+Z × 2 walks through the two.
  // Then the page as a background (B1): index.html's 768 dragged 60 px down by its bar → every
  // width in data-at from the corner, data-size around the frames, the others where they were;
  // the background's right border 50 px out → data-size that much wider; the 360 dragged by its page
  // with Alt → its place alone changes, the selection kept; the border 3000 px in → the background
  // stops at the frames; Tidy up in the head's menu → the original line; Ctrl+Z × 5 walks back.
  const file = join(root, loadCanvas(root).file);
  if (!readFileSync(file, "utf8").includes('data-src="img/ref/index-360.png" data-x="4532" data-y="0"')) throw new Error("--arrange needs site-formato's reference");
  const read = () => readFileSync(file, "utf8");
  const diff = (a, b) => a.split("\n").map((l, i) => [l, b.split("\n")[i]]).filter(([x, y]) => x !== y).map(([, y]) => y.trim());
  const at = (q) => js(`(() => { const e = ${q}; if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left + Math.min(r.width / 2, 40)), y: Math.round(r.top + Math.min(r.height / 2, 40)) }; })()`);
  const corner = (q) => js(`(() => { const r = document.querySelector(${JSON.stringify(q)}).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; })()`);
  const [head, image] = ['document.querySelector(\'.plate[data-section="1"] .plate__head\')', 'document.querySelector(".ref img")'];
  const changed = async (before) => { for (const t0 = Date.now(); read() === before; await wait(10)) if (Date.now() - t0 > 3000) throw new Error("the canvas file did not change"); };
  // Press on `q`, drag by dx, dy screen px, release (Esc before it with `esc`). → what `probe` saw while held.
  const drag = async (q, dx, dy, probe, { ctrl = false, esc = false, alt = false } = {}) => {
    const [p, modifiers, before] = [await at(q), [...(ctrl ? ["control"] : []), ...(alt ? ["alt"] : [])], read()];
    send({ type: "mouseDown", ...p, button: "left", clickCount: 1, modifiers });
    for (let i = 1; i <= 8; i++) send({ type: "mouseMove", x: p.x + Math.round((dx * i) / 8), y: p.y + Math.round((dy * i) / 8), button: "left", modifiers }), await wait(10);
    await painted();
    const held = [await probe(), read() === before ? "untouched" : "WRITTEN"];
    if (esc) send({ type: "keyDown", keyCode: "Escape" }), await painted();
    send({ type: "mouseUp", x: p.x + dx, y: p.y + dy, button: "left", clickCount: 1, modifiers });
    if (!esc) await changed(before);
    await wait(1100); // the canvas read again; the next write is a step of its own
    return held;
  };
  const lines = () => js('document.querySelectorAll(".canvas__plane > .line").length');
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} ${good ? "ok" : "WRONG"}`), (ok &&= good));
  send({ type: "keyDown", keyCode: "F" });
  await wait(200);
  const z = +(await view()).split(" ")[2];
  const px = (n) => Math.round(n / z); // plane px of a drag of n screen px
  click(target, 1, ["control"]);
  await wait(100);
  const picked = await selected();
  await frames('fs.forEach(({ w }) => (w.__arrange = true))');
  const t0 = read();

  const c0 = await corner('.plate[data-section="1"]');
  const h1 = await drag(head, 20, 10, () => corner('.plate[data-section="1"]'));
  const [t1, c1, kept, still] = [read(), await corner('.plate[data-section="1"]'), await frames("fs.length === 10 && fs.every(({ w }) => w.__arrange)"), await selected()];
  check(diff(t0, t1).join() === `<section class="frame" data-src="sobre.html" data-widths="1440 1024 768 540 360" data-source="1440" data-range="max" data-x="${px(20)}" data-y="${1100 + px(10)}"></section>`
    && h1.join() === `${c0[0] + 20},${c0[1] + 10},untouched` && c1.join() === h1[0].join() && kept && still?.selector === picked?.selector && still.page === picked.page,
    `sobre.html's head dragged 20,10 px at zoom ${z.toFixed(3)} → held at ${h1[0]} (was ${c0}), ${h1[1]} · released: ${diff(t0, t1).length} line: ${diff(t0, t1)[0]} · plate at ${c1} · pages ${kept ? "kept" : "LOADED AGAIN"} · selection ${still?.label ?? "LOST"}`);

  const h2 = await drag(head, 60, 30, () => corner('.plate[data-section="1"]'), { esc: true });
  const c2 = await corner('.plate[data-section="1"]');
  check(read() === t1 && h2[1] === "untouched" && h2[0][0] === c1[0] + 60 && Math.abs(h2[0][1] - c1[1] - 30) <= 4 && c2.join() === c1.join(), `dragged 60,30 and Esc → held at ${h2[0]}, back at ${c2} · the file ${read() === t1 ? "as it was" : "CHANGED"}`);

  const h3 = await drag(head, -19, 0, lines); // 20 screen px from index.html's left: 1 short (the magnet's reach is 2)
  const t3 = read();
  check(diff(t1, t3).join().includes(`data-x="0" data-y="${1100 + px(10)}"`) && diff(t1, t3).length === 1 && h3[0] >= 1, `released 1 px from index.html's left → ${h3[0]} guide while held · ${diff(t1, t3)[0]}`);

  const h4 = await drag(head, 3, 0, lines, { ctrl: true });
  const t4 = read();
  check(diff(t3, t4).join().includes(`data-x="${px(3)}" data-y="${1100 + px(10)}"`) && h4[0] === 0, `with Ctrl, 3 px → ${h4[0]} guides · ${diff(t3, t4)[0]}`);

  const r0 = await corner(".ref");
  const h5 = await drag(image, 12, 1, () => corner(".ref"), { ctrl: true });
  const t5 = read();
  const pairs = (await tool("compare", {})).result?.all?.map((c) => `${c.image} × ${c.alone ? "nothing" : `${c.page} ${c.frameWidth}`}`).join(" · ");
  check(diff(t4, t5).join() === `<figure class="ref" data-src="img/ref/index-360.png" data-x="${4532 + px(12)}" data-y="${px(1)}"></figure>` && h5.join() === `${r0[0] + 12},${r0[1] + 1},untouched`
    && pairs === "img/ref/index-360.png × index.html 360", `the reference dragged 12,1 px → ${diff(t4, t5).length} line: ${diff(t4, t5)[0]} · compare: ${pairs}`);

  const undone = [];
  for (const want of [t4, t3, t1, t0]) {
    const now = read();
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    await changed(now);
    undone.push(read() === want);
    await wait(300);
  }
  check(undone.every(Boolean) && (await corner('.plate[data-section="1"]')).join() === c0.join() && (await corner(".ref")).join() === r0.join() && (await frames("fs.every(({ w }) => w.__arrange)")),
    `Ctrl+Z × 4 → ${undone.map((u) => (u ? "ok" : "WRONG")).join(" ")} · plate and reference where they were`);

  // A width beside the reference: the menu of index.html's 1440 frame.
  const frameOf = (w) => `[...document.querySelectorAll(".frame")].find((f) => f.querySelector('iframe[data-src="index.html"][data-width="${w}"]'))?.querySelector(".frame__hit")`;
  const right = async (q) => {
    const p = await at(q);
    send({ type: "mouseDown", ...p, button: "right", clickCount: 1 });
    send({ type: "mouseUp", ...p, button: "right", clickCount: 1 });
    await until('document.querySelector(".ctx:popover-open")');
  };
  const item = async (text) => {
    await until(`[...document.querySelectorAll(".ctx .dock__item")].some((b) => b.textContent.trim().startsWith(${JSON.stringify(text)}))`);
    click(await at(`[...document.querySelectorAll(".ctx .dock__item")].find((b) => b.textContent.trim().startsWith(${JSON.stringify(text)}))`));
  };
  const drawn = (n) => until(`fs.filter(({ f }) => f.dataset.src === "index.html").length === ${n} && fs.every(({ d }) => d?.readyState === "complete" && d.body)`);
  await png("smoke-arrange-antes.png");
  await wait(1100);
  await right(frameOf(1440));
  await item("Add breakpoint");
  await until('document.querySelector(".ctx:popover-open .ctx__other")');
  click(await at('document.querySelector(".ctx:popover-open .ctx__other")'));
  await until('document.activeElement?.classList.contains("ctx__other")');
  await win.webContents.insertText("600");
  await until('document.activeElement?.value === "600"'); // Enter on a field still empty adds nothing
  send({ type: "keyDown", keyCode: "Return" });
  await changed(t0);
  const t6 = read();
  await drawn(6);
  await wait(1100);
  const gap = await js(`(() => { const [f, r] = [[...document.querySelectorAll(".frame")].find((f) => f.querySelector('iframe[data-src="index.html"][data-width="360"]')), document.querySelector(".ref")].map((e) => e.getBoundingClientRect()); return r.left - f.right; })()`);
  await png("smoke-arrange-600.png");
  check(diff(t0, t6).join(" | ") === '<section class="frame" data-src="index.html" data-widths="1440 1024 768 600 540 360" data-source="1440" data-range="max" data-x="0" data-y="0"></section> | <figure class="ref" data-src="img/ref/index-360.png" data-x="5212" data-y="0"></figure>'
    && gap > 0, `Other width 600 on index.html → ${diff(t0, t6).length} lines: ${diff(t0, t6).join(" | ")} · the reference ${Math.round(gap)} px right of the 360`);
  await right(frameOf(600));
  await item("Remove breakpoint");
  await changed(t6);
  const t7 = read();
  await drawn(5);
  await wait(1100);
  const walk = [];
  for (const want of [t6, t0]) {
    const now = read();
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    await changed(now);
    walk.push(read() === want);
    await wait(300);
  }
  await drawn(5);
  check(t7 === t0 && walk.every(Boolean), `Remove breakpoint 600 → ${t7 === t0 ? "the file as it was" : `NOT THE ORIGINAL: ${diff(t0, t7).join(" | ")}`} · Ctrl+Z × 2 (both lines back, then the original) → ${walk.map((u) => (u ? "ok" : "WRONG")).join(" ")}`);

  // The reference's image written again on disk (the "AI": its top 200 px) shows the new file,
  // and the old one back.
  const refFile = join(root, "img/ref/index-360.png");
  const natural = () => js('(() => { const i = document.querySelector(".ref img"); return i.complete ? `${i.naturalWidth}×${i.naturalHeight}` : ""; })()');
  const shownAs = async (bytes, want) => {
    writeFileSync(refFile, bytes);
    for (const t0 = Date.now(); (await natural()) !== want && Date.now() - t0 < 3000; ) await wait(20);
    return natural();
  };
  const [png0, n0] = [readFileSync(refFile), await natural()];
  const cut = nativeImage.createFromBuffer(png0).crop({ x: 0, y: 0, width: 360, height: 200 }).toPNG();
  const [n1, n2] = [await shownAs(cut, "360×200"), await shownAs(png0, n0)];
  check(n0.startsWith("360×") && n1 === "360×200" && n2 === n0, `the reference's file rewritten (${n0} → 360×200) → the canvas shows ${n1 || "nothing"} · the old file back → ${n2 || "nothing"}`);
  // The page as a background (B1).
  const row = [1440, 1024, 768, 540, 360];
  const xs = row.map((w, i) => row.slice(0, i).reduce((a, v) => a + v + GAP, 0));
  const W = xs.at(-1) + 360;
  const frameEl = (w) => `[...document.querySelectorAll(".frame")].find((f) => f.querySelector('iframe[data-src="index.html"][data-width="${w}"]'))`;
  const spot = (w) => js(`(() => { const r = ${frameEl(w)}.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; })()`);
  const line = () => read().split("\n").find((l) => l.includes('data-src="index.html"')).trim();
  const b0 = await Promise.all(row.map(spot));
  const before0 = read();
  await drag(`${frameEl(768)}.querySelector(".frame__bar")`, 0, 60, () => null, { ctrl: true });
  const [l1, b1] = [line(), await Promise.all(row.map(spot))];
  const at1 = row.map((w, i) => `${w} ${xs[i]} ${w === 768 ? px(60) : 0}`).join(", ");
  check(l1.includes(`data-x="0" data-y="0" data-at="${at1}" data-size="${W} `) && diff(before0, read()).length === 1
    && b1.every((b, i) => (row[i] === 768 ? b[0] === b0[i][0] && b[1] === b0[i][1] + 60 : b.join() === b0[i].join())),
    `the 768 dragged 60 px down by its bar → ${l1} · on screen ${row.map((w, i) => `${w} ${b1[i][1] - b0[i][1]}`).join(", ")}`);
  const hb = +l1.match(/data-size="\d+ (\d+)"/)[1];
  const edge = (axis) => `document.querySelector('.plate[data-section="0"] .plate__edge--${axis}')`;
  const s1 = read();
  await drag(edge("x"), 50, 0, () => null);
  const l2 = line();
  check(l2.endsWith(`data-at="${at1}" data-size="${W + px(50)} ${hb}"></section>`), `the background's right border 50 px out → ${l2}`);
  const s2 = read(), sel2 = await selected();
  await drag(`${frameEl(360)}.querySelector(".frame__hit")`, 30, 0, () => null, { ctrl: true, alt: true });
  const [l3, sel3] = [line(), await selected()];
  const at3 = row.map((w, i) => `${w} ${xs[i] + (w === 360 ? px(30) : 0)} ${w === 768 ? px(60) : 0}`).join(", ");
  check(l3.endsWith(`data-at="${at3}" data-size="${W + px(50)} ${hb}"></section>`) && sel3?.selector === sel2?.selector && sel3?.page === sel2?.page,
    `the 360 dragged 30 px by its page with Alt → ${l3} · selection ${sel3?.label ?? "none"} ${sel3?.selector === sel2?.selector ? "kept" : "CHANGED"}`);
  await png("smoke-arrange-solto.png");
  const s3 = read();
  await drag(edge("xy"), -3000, -3000, () => null);
  const l4 = line();
  check(l4.endsWith(`data-at="${at3}" data-size="${W + px(30)} ${hb}"></section>`), `the corner 3000 px in → the background at its frames: ${l4}`);
  const s4 = read();
  await right(`document.querySelector('.plate[data-section="0"] .plate__head')`);
  await item("Tidy up");
  await changed(s4);
  await wait(1100);
  const b5 = await Promise.all(row.map(spot));
  check(read() === before0 && b5.every((b, i) => b.join() === b0[i].join()), `Tidy up → ${read() === before0 ? "the original line" : line()} · the frames ${b5.every((b, i) => b.join() === b0[i].join()) ? "back in the row" : "ELSEWHERE"}`);
  const back = [];
  for (const want of [s4, s3, s2, s1, before0]) {
    const now = read();
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    await changed(now);
    back.push(read() === want);
    await wait(300);
  }
  check(back.every(Boolean), `Ctrl+Z × 5 → ${back.map((u) => (u ? "ok" : "WRONG")).join(" ")}`);
  const problems = lint(root);
  check(!problems.length, `end → lint ${problems.length ? JSON.stringify(problems).slice(0, 200) : "empty"}`);
  console.log(`arrange:\n${log.join("\n")}\n  ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  click(target, 1, ["control"]); // the selection the next steps start from
  await wait(100);
}
