// gesture · --clip
import { clipboard } from "electron";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { framesOf } from "../../src/core/format/index.js";
import { wait } from "./helpers.js";

export default async function clip(t) {
  // Ctrl+C and Ctrl+V between canvases (site-desenho): a page's frame copied and pasted on the design
  // canvas with nothing selected is a new frame in the middle of the screen, as its width shows it;
  // again, a copy beside it; with another frame selected it goes inside it; an element alone gets a frame
  // of its own, and in a page goes right after an element that holds nothing; the page on another
  // canvas of breakpoints is a copy of its file there. One Ctrl+Z each. The lint stays empty.
  const { js, png, root, send, settled, until } = t;
  const FILE = ".ydem/design/explore.html", FLOW = ".ydem/canvas/fluxo.html", MAIN = ".ydem/canvas/main.html";
  const read = (f = FILE) => readFileSync(join(root, f), "utf8");
  const all = () => framesOf(read()).frames;
  let ok = true;
  const check = (good, line) => (console.log(`  ${line} · ${good ? "ok" : "WRONG"}`), (ok &&= !!good));
  const ctrl = (keyCode) => send({ type: "keyDown", keyCode, modifiers: ["control"] });
  const notice = () => js('document.querySelector(".canvas__notice, .notice")?.textContent.trim() ?? ""');
  const changed = async (f, before) => { for (const t0 = Date.now(); read(f) === before && Date.now() - t0 < 6000; ) await wait(20); await settled(); await wait(400); return read(f) !== before; };
  const open = async (f) => { await js(`document.querySelector('.panel__row--canvas[data-file="${f}"]').click()`); await until(`document.querySelector(".canvas").dataset.canvas === ${JSON.stringify(f)} && document.querySelector(".canvas").dataset.fitted === "true"`, 10000); await settled(); await wait(300); };
  const sel = async () => JSON.parse(await js('document.querySelector("[data-selection]")?.dataset.selection ?? "null"'));
  const pathOf = (s) => (s?.selector.match(/\d+/g) ?? []).map((n) => n - 1);
  const click = async (q) => { const p = await js(`(() => { const r = document.querySelector(${JSON.stringify(q)}).getBoundingClientRect(); return { x: Math.round(r.left + Math.min(r.width / 2, 20)), y: Math.round(r.top + r.height / 2) }; })()`); t.click(p); await wait(300); };
  const copy = async () => { await clipboard.writeText(""); ctrl("C"); for (const t0 = Date.now(); !(await clipboard.readText()) && Date.now() - t0 < 4000; ) await wait(20); await wait(150); };
  const paste = async (f = FILE) => { const b = read(f); ctrl("V"); return changed(f, b); };

  // 1. The 360 frame of index.html (its bar) → the design canvas, nothing selected.
  send({ type: "keyDown", keyCode: "F" });
  await wait(400);
  await click('.frame[data-key^="index.html|360|"] .frame__bar');
  const from = await sel();
  await copy();
  await open(FILE);
  const n = all().length, zero = read();
  // The middle of what shows before the paste: the right panel comes with the selection.
  const mid = await js(`(() => { const c = document.querySelector(".canvas"), r = c.getBoundingClientRect(), [x, y, z] = c.dataset.view.split(" ").map(Number); return [r.left, r.top, x, y, z]; })()`);
  await paste();
  const f = all().at(-1), at = await js(`(() => { const c = document.querySelector(".canvas"), r = c.getBoundingClientRect(), [x, y, z] = c.dataset.view.split(" ").map(Number); const w = document.querySelector('[data-selection]').getBoundingClientRect();
    return [Math.round((r.width / 2 - x) / z), Math.round((r.height / 2 - y) / z), r.width / z, Math.round(w.height / z)]; })()`);
  const shownAt = mid[0] + mid[2] + f.x * mid[4]; // its left on screen
  check(all().length === n + 1 && f.w === 360 && f.fit && shownAt > 262 && shownAt < 1440 - 60 && f.y > at[1] - 2500 && f.y < at[1] && at[3] < 4000 && !/@media \(/.test(read().split("\n").slice(f.line - 1).join("\n")) && pathOf(await sel()).join() === f.path.join() && !lint(root).length,
    `Ctrl+C on ${from?.page} 360, Ctrl+V on the design canvas → "${f.name}" ${f.x},${f.y} ${f.w}×${f.h ?? "fit"} (${at[3]} px tall, at ${Math.round(shownAt)} px of the screen), selected ${pathOf(await sel())}, lint ${lint(root).map((p) => p.text ?? p.rule).join("; ") || "empty"}`);

  await png("clip.png");

  // 2. Again with it selected: a copy beside it, not inside; two Ctrl+Z bring the file back.
  await paste();
  const two = all().length;
  await wait(1100);
  for (let i = 0; i < 2; i++) { const b = read(); ctrl("Z"); await changed(FILE, b); }
  check(two === n + 2 && read() === zero, `Ctrl+V again → ${two - n} frames; Ctrl+Z twice → ${read() === zero ? "the file as it was" : "NOT AS IT WAS"}`);

  // 3. Another frame selected: inside it, last.
  await click('.design__name[data-index="1"]');
  await paste();
  for (const t0 = Date.now(); pathOf(await sel()).length !== 3 && Date.now() - t0 < 4000; ) await wait(50); // the reload draws it selected
  const inside = pathOf(await sel());
  check(all().length === n && inside.length === 3 && inside[1] === 1 && !lint(root).length, `Ctrl+V with frame 1 selected → inside it, at ${inside}`);
  await wait(1100);
  let b = read(); ctrl("Z"); await changed(FILE, b);

  // 4. A layer of a page alone, nothing selected on the canvas: in a frame of its own.
  await open(MAIN);
  const h1 = await t.frames(`(() => { const x = fs.find((x) => x.f.closest(".frame").dataset.key.startsWith("index.html|1440|")); const e = x.d.querySelector("h1"), r = x.f.getBoundingClientRect(), z = r.width / x.f.dataset.width, b = e.getBoundingClientRect(); return { x: Math.round(r.left + (b.left + 20) * z), y: Math.round(r.top + (b.top + b.height / 2) * z) }; })()`);
  t.click(h1, 1, ["control"]);
  await wait(400);
  const h = await sel();
  await copy();
  const page = read("index.html");
  await paste("index.html");
  const next = pathOf(await sel()), was = pathOf(h);
  check(read("index.html").match(/<h1/g).length === page.match(/<h1/g).length + 1 && next.at(-1) === was.at(-1) + 1 && next.length === was.length, `Ctrl+C, Ctrl+V on ${h?.label} of ${h?.page} → right after it (${was} → ${next})`);
  await wait(1100);
  b = read("index.html"); ctrl("Z"); await changed("index.html", b);
  await open(FILE);
  await paste();
  const own = all().at(-1);
  check(all().length === n + 1 && !own.fit && /<h1/.test(read().split("\n").slice(own.line - 1).join("\n")) && !lint(root).length, `the h1 on the design canvas → frame "${own.name}" ${own.w}×${own.h}, lint ${lint(root).map((p) => p.text ?? p.rule).join("; ") || "empty"}`);

  // 5. A page on another canvas of breakpoints: a copy of its file, with its widths.
  await open(MAIN);
  await click('.frame[data-key^="index.html|360|"] .frame__bar');
  await copy();
  await open(FLOW);
  const flow = await paste(FLOW);
  check(flow && existsSync(join(root, "index-copy.html")) && /data-src="index-copy\.html" data-widths="1440 1024 768 540 360"/.test(read(FLOW)) && !lint(root).length, `index.html on ${FLOW} → index-copy.html ${existsSync(join(root, "index-copy.html")) ? "made" : "MISSING"}, lint ${lint(root).map((p) => p.text ?? p.rule).join("; ") || "empty"} · ${await notice()}`);

  // 6. A text copied elsewhere is no layer: nothing written.
  await clipboard.writeText("texto");
  const still = read(FLOW);
  ctrl("V");
  await wait(600);
  check(read(FLOW) === still, `other text on the clipboard → nothing written`);
  return ok ? 0 : 1;
}
