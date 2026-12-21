// gesture · --variant
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadCanvas } from "../../src/core/canvas/index.js";
import { wait } from "./helpers.js";

export default async function variant(t) {
  const { click, js, pick, png, root, send, settled, until, win } = t;
  // Right button on sobre.html (site-formato, a copy): remove its 540 from a frame's menu (one
  // line of the canvas), add it back from the plate head's menu (the file as it was), type 600 in
  // the width field always there (one line), make 360 the source (data-source="360", Primary there, Remove
  // off on it); ≥ on the Add breakpoint toggle, there with any number of widths (D3, P1a 1): the
  // menu stays open with ≥ pressed, data-range="min" on its two canvases and sobre.html's @media
  // rewritten, each frame the same box by box, the bars ≥; the active bar's "Breakpoint +" opens
  // the widths alone; Ctrl+Z × 5 walks the files back to the start, the canvas redrawn each time.
  // A second apart: one undo step each.
  const file = join(root, loadCanvas(root).file);
  const read = () => readFileSync(file, "utf8");
  const diff = (a, b) => a.split("\n").map((l, i) => [l, b.split("\n")[i]]).filter(([x, y]) => x !== y);
  const sobre = () => js(`JSON.stringify([...document.querySelectorAll(".frame")].map((f) => f.querySelector("iframe")).filter((i) => i?.dataset.src === "sobre.html")
    .map((i) => i.dataset.width + (i.closest(".frame").querySelector(".frame__bar.is-source") ? "★" : "")))`).then(JSON.parse);
  const at = (q) => js(`(() => { const e = ${q}; if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left + Math.min(r.width / 2, 40)), y: Math.round(r.top + Math.min(r.height / 2, 40)) }; })()`);
  const frameOf = (w) => `[...document.querySelectorAll(".frame")].find((f) => f.querySelector('iframe[data-src="sobre.html"][data-width="${w}"]'))?.querySelector(".frame__hit")`;
  const right = async (q) => {
    const p = await at(q);
    if (!p) throw new Error(`nothing to right-click: ${q}`);
    // The menu opens on the press (as Linux does) and stays open after the release.
    send({ type: "mouseDown", ...p, button: "right", clickCount: 1 });
    send({ type: "mouseUp", ...p, button: "right", clickCount: 1 });
    await wait(100);
    await until('document.querySelector(".ctx:popover-open")');
  };
  const menu = (q = "") => js(`JSON.stringify([...document.querySelectorAll(".ctx:popover-open ${q} .dock__item")].map((b) => [...b.querySelectorAll(".dock__name, .dock__key")].map((e) => e.textContent.trim()).join(" ") + (b.disabled ? " (off)" : "")))`).then(JSON.parse);
  const item = async (text) => {
    const q = `[...document.querySelectorAll(".ctx:popover-open .dock__item")].find((b) => b.textContent.trim().startsWith(${JSON.stringify(text)}))`;
    await until(q).catch(() => { throw new Error(`no menu item "${text}"`); }); // a submenu's item comes a frame after the click that opens it
    click(await at(q));
  };
  const changed = async (before) => { for (const t0 = Date.now(); read() === before; await wait(10)) if (Date.now() - t0 > 3000) throw new Error("the canvas file did not change"); };
  const drawn = async (want) => until(`JSON.stringify([...document.querySelectorAll(".frame")].map((f) => f.querySelector("iframe")).filter((i) => i?.dataset.src === "sobre.html").map((i) => i.dataset.width + (i.closest(".frame").querySelector(".frame__bar.is-source") ? "★" : ""))) === ${JSON.stringify(JSON.stringify(want))}`);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const t0 = read();
  send({ type: "keyDown", keyCode: "F" });
  await wait(100);
  const before = await sobre();
  await right(frameOf(540));
  const onFrame = await menu();
  await item("Remove breakpoint");
  await changed(t0);
  const t1 = read();
  await drawn(["1440★", "1024", "768", "360"]);
  await wait(1100);
  await right('document.querySelector(\'.plate[data-section="1"] .plate__head\')');
  const onHead = await menu();
  await item("Add breakpoint");
  await until('document.querySelector(".ctx__widths")');
  const widths = await menu(".ctx__widths");
  await item("≤ 540");
  await changed(t1);
  const t2 = read();
  await drawn(before);
  await wait(1100);
  await right(frameOf(1440));
  await item("Add breakpoint");
  await until('document.querySelector(".ctx:popover-open .ctx__other")');
  click(await at('document.querySelector(".ctx:popover-open .ctx__other")'));
  await until('document.activeElement?.classList.contains("ctx__other")');
  await win.webContents.insertText("600");
  await until('document.activeElement?.value === "600"'); // Enter on a field still empty adds nothing
  send({ type: "keyDown", keyCode: "Return" });
  await changed(t2);
  const t3 = read();
  await drawn(["1440★", "1024", "768", "600", "540", "360"]);
  await wait(1100);
  // The row is wider now: fit again, or the 360 is under the right panel.
  send({ type: "keyDown", keyCode: "F" });
  await wait(100);
  await right(frameOf(360));
  await item("Make primary");
  await changed(t3);
  const t4 = read();
  await drawn(["1440", "1024", "768", "600", "540", "360★"]);
  await right(frameOf(360));
  const onSource = await menu();
  send({ type: "keyDown", keyCode: "Escape" });
  await until('!document.querySelector(".ctx:popover-open")');
  // Switch to ≥: every box of every sobre frame where it was; both canvases and the page, one step.
  const page = join(root, "sobre.html"), other = join(root, ".ydem/canvas/fluxo.html");
  const [p4, o4] = [readFileSync(page, "utf8"), readFileSync(other, "utf8")];
  const boxes = () => js(`JSON.stringify([...document.querySelectorAll('iframe[data-src="sobre.html"]')].map((f) => ({ f, d: f.contentDocument })).map(({ f, d }) => [f.dataset.width, f.dataset.version, [...d.body.querySelectorAll("*")].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(","); }).join(" ")]))`).then(JSON.parse);
  // The frames drawn above may still be loading: what the switch is measured against waits for them.
  await settled();
  await until('fs.every(({ d }) => d.fonts.status === "loaded")');
  const b4 = await boxes();
  await right(frameOf(1024));
  const onBp = await menu();
  await item("Add breakpoint");
  await until('document.querySelector(".ctx:popover-open .ctx__sense")');
  const pressed = () => js('document.querySelector(".ctx:popover-open .ctx__sense-option[aria-pressed=true]")?.textContent ?? ""');
  const sense0 = await pressed();
  click(await at(`[...document.querySelectorAll(".ctx:popover-open .ctx__sense-option")].find((b) => b.textContent.startsWith("≥"))`));
  await changed(t4);
  const t5 = read();
  await until(`fs.filter(({ f }) => f.dataset.src === "sobre.html").every(({ f, d }) => +f.dataset.version > +${JSON.stringify(Object.fromEntries(b4.map(([w, v]) => [w, v])))}[f.dataset.width] && d?.readyState === "complete")`);
  await wait(300);
  // A loaded machine redraws a moment later: the boxes are read again until they settle (3 s at most).
  const at4 = (b) => JSON.stringify(b.map(([w, , x]) => [w, x]));
  let b5 = await boxes();
  for (const t0 = Date.now(); at4(b5) !== at4(b4) && Date.now() - t0 < 3000; ) await wait(100), (b5 = await boxes());
  // Which boxes moved, for the log: width, how many boxes before → after, the first one that differs.
  const movedAt = () => b4.flatMap(([w, , x], i) => { const [a, b] = [x.split(" "), (b5[i]?.[2] ?? "").split(" ")], n = a.findIndex((v, k) => v !== b[k]); return n < 0 ? [] : [`${w}: ${a.length} → ${b.length}, #${n} ${a[n]} → ${b[n]}`]; }).join(" | ");
  const marks = await js(`JSON.stringify([...document.querySelectorAll(".frame")].filter((f) => f.querySelector('iframe[data-src="sobre.html"]')).map((f) => f.querySelector(".frame__bar b").textContent))`).then(JSON.parse);
  const p5 = readFileSync(page, "utf8"), o5 = readFileSync(other, "utf8");
  const sense5 = await pressed(), openAfter = await js('!!document.querySelector(".ctx:popover-open .ctx__sense")');
  send({ type: "keyDown", keyCode: "Escape" });
  await until('!document.querySelector(".ctx:popover-open")');
  const switched = diff(t4, t5).length === 1 && / data-range="min"/.test(diff(t4, t5)[0][1]) && / data-range="min"/.test(o5) && p5 !== p4 && !/<= *\d+px|< width <=/.test(p5)
    && same(b5.map(([w, , x]) => [w, x]), b4.map(([w, , x]) => [w, x])) && same(marks, ["≥ 1440", "≥ 1024", "≥ 768", "≥ 600", "≥ 540", "360"])
    && sense0 === "≤ Max width" && sense5 === "≥ Min width" && openAfter;
  await wait(1100);
  // "Breakpoint +" of the active bar (1440: a narrow bar at this zoom has no room for it): the widths alone.
  click(await at(`[...document.querySelectorAll(".frame")].find((f) => f.querySelector('iframe[data-src="sobre.html"][data-width="1440"]'))?.querySelector(".frame__bar")`));
  await until('document.querySelector(".frame__bar.is-active .frame__add")');
  click(await at('document.querySelector(".frame__bar.is-active .frame__add")'));
  await until('document.querySelector(".ctx:popover-open")');
  const plus = await js('JSON.stringify([document.querySelectorAll(".ctx:popover-open .ctx__panel").length, !!document.querySelector(".ctx:popover-open .ctx__widths")])').then(JSON.parse);
  await png("smoke-variacao.png");
  send({ type: "keyDown", keyCode: "Escape" });
  await until('!document.querySelector(".ctx:popover-open")');
  const now5 = read();
  send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
  await changed(now5);
  const unswitched = read() === t4 && readFileSync(page, "utf8") === p4 && readFileSync(other, "utf8") === o4;
  const undone = [];
  for (const want of [t3, t2, t1, t0]) {
    const now = read();
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    await changed(now);
    undone.push(read() === want);
  }
  await drawn(before);
  const d1 = diff(t0, t1), d3 = diff(t2, t3), d4 = diff(t3, t4);
  const ok = same(before, ["1440★", "1024", "768", "540", "360"]) && same(onFrame, ["Add breakpoint", "Make primary", "Switch to ≥", "Remove breakpoint"])
    && same(onHead, ["Add breakpoint", "Switch to ≥", "Duplicate page"]) && same(widths, ["1440 primary (off)", "≤ 1024 added (off)", "≤ 768 added (off)", "≤ 540 361–540", "≤ 360 added (off)"])
    && d1.length === 1 && d1[0][1].includes('data-src="sobre.html" data-widths="1440 1024 768 360"') && t2 === t0
    && d3.length === 1 && d3[0][1].includes('data-widths="1440 1024 768 600 540 360"') && d4.length === 1 && d4[0][1].includes('data-source="360"')
    && same(onSource, ["Add breakpoint", "The primary (off)", "Switch to ≥", "Remove breakpoint (off)"]) && same(onBp, onFrame.with(1, "Make primary")) && switched && unswitched
    && same(plus, [1, true]) && undone.every(Boolean);
  console.log(`variant: sobre ${before.join(" ")} · frame menu ${onFrame.join(" / ")} · head menu ${onHead.join(" / ")} · widths ${widths.join(" / ")}`);
  console.log(`  remove 540 → ${d1.length} line: ${d1[0]?.[1].trim()}`);
  console.log(`  add 540 from the head → ${t2 === t0 ? "the file as it was" : "NOT THE ORIGINAL"} · other 600 → ${d3.length} line: ${d3[0]?.[1].trim()}`);
  console.log(`  make 360 source → ${d4.length} line: ${d4[0]?.[1].trim()} · its menu ${onSource.join(" / ")} · Breakpoint + → ${plus[0]} panel, widths ${plus[1]}`);
  console.log(`  toggle ${sense0} → ${sense5}, menu ${openAfter ? "kept open" : "CLOSED"} · Switch to ≥ → ${diff(t4, t5).length} canvas line, fluxo ${/ data-range="min"/.test(o5) ? "min" : "WRONG"}, sobre.html ${p5 === p4 ? "UNCHANGED" : "rewritten"}, boxes ${same(b5.map(([w, , x]) => [w, x]), b4.map(([w, , x]) => [w, x])) ? "the same" : `MOVED ${movedAt()}`}, bars ${marks.join(" ")} · Ctrl+Z → ${unswitched ? "the three files back" : "WRONG"}`);
  console.log(`  Ctrl+Z × 4 → ${undone.map((u) => (u ? "ok" : "WRONG")).join(" ")} · canvas ${(await sobre()).join(" ")} · ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await pick(); // the selection the next steps start from
}
