// gesture · --variant
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadCanvas } from "../../src/core/canvas.js";
import { wait } from "./helpers.js";

export default async function variant(t) {
  const { click, js, pick, png, root, send, until, win } = t;
  // Right button on sobre.html (site-formato, a copy): remove its 540 from a frame's menu (one
  // line of the canvas), add it back from the plate head's menu (the file as it was), add
  // "Other width…" 600 (one line), make 360 the source (data-source="360", ★ there, Remove
  // off on it); the active bar's "Breakpoint +" opens the widths alone; Ctrl+Z × 4 walks the
  // file back to the start, the canvas redrawn each time. A second apart: one undo step each.
  const file = join(root, loadCanvas(root).file);
  const read = () => readFileSync(file, "utf8");
  const diff = (a, b) => a.split("\n").map((l, i) => [l, b.split("\n")[i]]).filter(([x, y]) => x !== y);
  const sobre = () => js(`JSON.stringify([...document.querySelectorAll(".frame")].map((f) => f.querySelector("iframe")).filter((i) => i?.dataset.src === "sobre.html")
    .map((i) => i.dataset.width + (i.closest(".frame").querySelector(".frame__source") ? "★" : "")))`).then(JSON.parse);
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
  const menu = () => js(`JSON.stringify([...document.querySelectorAll(".ctx:popover-open .dock__item")].map((b) => [...b.querySelectorAll(".dock__name, .dock__key")].map((e) => e.textContent.trim()).join(" ") + (b.disabled ? " (off)" : "")))`).then(JSON.parse);
  const item = async (text) => {
    const q = `[...document.querySelectorAll(".ctx:popover-open .dock__item")].find((b) => b.textContent.trim().startsWith(${JSON.stringify(text)}))`;
    await until(q).catch(() => { throw new Error(`no menu item "${text}"`); }); // a submenu's item comes a frame after the click that opens it
    click(await at(q));
  };
  const changed = async (before) => { for (const t0 = Date.now(); read() === before; await wait(10)) if (Date.now() - t0 > 3000) throw new Error("the canvas file did not change"); };
  const drawn = async (want) => until(`JSON.stringify([...document.querySelectorAll(".frame")].map((f) => f.querySelector("iframe")).filter((i) => i?.dataset.src === "sobre.html").map((i) => i.dataset.width + (i.closest(".frame").querySelector(".frame__source") ? "★" : ""))) === ${JSON.stringify(JSON.stringify(want))}`);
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
  const widths = await menu();
  await item("540");
  await changed(t1);
  const t2 = read();
  await drawn(before);
  await wait(1100);
  await right(frameOf(1440));
  await item("Add breakpoint");
  await item("Other width");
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
  await item("Make source");
  await changed(t3);
  const t4 = read();
  await drawn(["1440", "1024", "768", "600", "540", "360★"]);
  await right(frameOf(360));
  const onSource = await menu();
  send({ type: "keyDown", keyCode: "Escape" });
  await until('!document.querySelector(".ctx:popover-open")');
  // "Breakpoint +" of the active bar (1440: a narrow bar at this zoom has no room for it): the widths alone.
  click(await at(`[...document.querySelectorAll(".frame")].find((f) => f.querySelector('iframe[data-src="sobre.html"][data-width="1440"]'))?.querySelector(".frame__bar")`));
  await until('document.querySelector(".frame__bar.is-active .frame__add")');
  click(await at('document.querySelector(".frame__bar.is-active .frame__add")'));
  await until('document.querySelector(".ctx:popover-open")');
  const plus = await js('JSON.stringify([document.querySelectorAll(".ctx:popover-open .ctx__panel").length, !!document.querySelector(".ctx:popover-open .ctx__widths")])').then(JSON.parse);
  await png("smoke-variacao.png");
  send({ type: "keyDown", keyCode: "Escape" });
  await until('!document.querySelector(".ctx:popover-open")');
  const undone = [];
  for (const want of [t3, t2, t1, t0]) {
    const now = read();
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    await changed(now);
    undone.push(read() === want);
  }
  await drawn(before);
  const d1 = diff(t0, t1), d3 = diff(t2, t3), d4 = diff(t3, t4);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const ok = same(before, ["1440★", "1024", "768", "540", "360"]) && same(onFrame, ["Add breakpoint", "Make source", "Remove breakpoint"])
    && same(onHead, ["Add breakpoint"]) && same(widths.slice(1), ["1440 added (off)", "1024 added (off)", "768 added (off)", "540 Phone", "360 added (off)", "Other width…"])
    && d1.length === 1 && d1[0][1].includes('data-src="sobre.html" data-widths="1440 1024 768 360"') && t2 === t0
    && d3.length === 1 && d3[0][1].includes('data-widths="1440 1024 768 600 540 360"') && d4.length === 1 && d4[0][1].includes('data-source="360"')
    && same(onSource, ["Add breakpoint", "The source (off)", "Remove breakpoint (off)"]) && same(plus, [1, true]) && undone.every(Boolean);
  console.log(`variant: sobre ${before.join(" ")} · frame menu ${onFrame.join(" / ")} · head menu ${onHead.join(" / ")} · widths ${widths.slice(1).join(" / ")}`);
  console.log(`  remove 540 → ${d1.length} line: ${d1[0]?.[1].trim()}`);
  console.log(`  add 540 from the head → ${t2 === t0 ? "the file as it was" : "NOT THE ORIGINAL"} · other 600 → ${d3.length} line: ${d3[0]?.[1].trim()}`);
  console.log(`  make 360 source → ${d4.length} line: ${d4[0]?.[1].trim()} · its menu ${onSource.join(" / ")} · Breakpoint + → ${plus[0]} panel, widths ${plus[1]}`);
  console.log(`  Ctrl+Z × 4 → ${undone.map((u) => (u ? "ok" : "WRONG")).join(" ")} · canvas ${(await sobre()).join(" ")} · ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await pick(); // the selection the next steps start from
}
