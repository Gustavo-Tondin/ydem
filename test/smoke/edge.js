// gesture · --edge
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { loadCanvas } from "../../src/core/canvas/index.js";
import { lint } from "../../src/core/check/index.js";
import { wait } from "./helpers.js";

export default async function edge(t) {
  const { click, js, painted, png, root, selected, send, target, until, view } = t;
  // A frame's right border dragged (C2, site-formato, a copy), real input at the fitted zoom:
  // index.html's 768 taken 28 plane px left → while held only that frame narrower, its page laid
  // out at the new width, the width by the pointer, nothing written; released → its value in the
  // canvas line, the reference behind it as much to the left, the one <style> with its range
  // re-derived, the rest of index.html as it was; the release to the frame loaded, timed. 540's
  // border taken past the new value stops one px short of it, Esc writes nothing. Ctrl+Z → both
  // files back. sobre.html's 360 (on two canvases) → both canvases; the source's 1440 → its mark
  // follows, the selection stays in it; Ctrl+Z × 2. Another folder: only the time from the release
  // to the frame loaded, its width with the most overrides taken 28 px narrower.
  const canvas = join(root, loadCanvas(root).file), fluxo = join(root, ".ydem/canvas/fluxo.html"), page = join(root, "index.html"), sobre = join(root, "sobre.html");
  const read = (f = canvas) => readFileSync(f, "utf8");
  const diff = (a, b) => a.split("\n").map((l, i) => [l, b.split("\n")[i]]).filter(([x, y]) => x !== y).map(([, y]) => y.trim());
  const changed = async (before, f = canvas) => { for (const t0 = Date.now(); read(f) === before; await wait(5)) if (Date.now() - t0 > 3000) throw new Error(`${f} did not change`); };
  const frameOf = (src, w) => `[...document.querySelectorAll(".frame")].find((f) => f.querySelector('iframe[data-src="${src}"][data-width="${w}"]'))`;
  // The border's strip; `inside`: a point of it left of the border (only there when the frame is selected).
  const edgeAt = (src, w, inside = false) => js(`(() => { const f = ${frameOf(src, w)}, r = f.querySelector(".frame__edge").getBoundingClientRect(), b = f.getBoundingClientRect();
    return { x: Math.round(${inside} ? (r.left + b.right) / 2 - 0.5 : r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  // 2 s of the border held and moved every 4 ms (±100 plane px), then Esc: the editor's frames a
  // second and its gaps between two frames (95th percentile and worst, ms): what a stutter is.
  const smooth = async (src, w) => {
    const p = await edgeAt(src, w);
    await js(`(() => { const g = (window.__gaps = []); let t = performance.now(); window.__stop = false;
      const f = (n) => (g.push(n - t), (t = n), window.__stop || requestAnimationFrame(f)); requestAnimationFrame(f); })()`);
    send({ type: "mouseDown", ...p, button: "left", clickCount: 1 });
    const t0 = performance.now();
    for (let i = 0; performance.now() - t0 < 2000; i++) send({ type: "mouseMove", x: p.x + Math.round(Math.sin(i / 25) * 100 * z), y: p.y, button: "left" }), await wait(4);
    const g = await js("(window.__stop = true), window.__gaps.slice(1).sort((a, b) => a - b)");
    send({ type: "keyDown", keyCode: "Escape" });
    send({ type: "mouseUp", ...p, button: "left", clickCount: 1 });
    await wait(300);
    return `${Math.round((g.length * 1000) / (performance.now() - t0))} frames/s, gap p95 ${Math.round(g[Math.floor(g.length * 0.95)])} ms, worst ${Math.round(g.at(-1))} ms`;
  };
  // The frame of `src` at `w` loaded, not the one held at that width (its key has the width).
  const loaded = (src, w) => until(`fs.some(({ f, d }) => f.dataset.src === "${src}" && f.dataset.width === "${w}" && f.closest(".frame").dataset.key.includes("|${w}|") && d?.readyState === "complete" && d.body)`);
  // Its page reloaded behind it after the release (the app's write): what the release costs.
  const reloaded = (src, w) => until(`fs.some(({ f }) => f.dataset.src === "${src}" && f.dataset.width === "${w}" && f.dataset.how === "reload")`);
  // Press on the border of `src` at `w`, go dx screen px, release (Esc before it with `esc`) → what
  // `look` saw of that frame (by its key: the width it shows changes) while held.
  const drag = async (src, w, dx, { esc = false, shot = null, inside = false } = {}) => {
    const [p, before, key] = [await edgeAt(src, w, inside), read(), await js(`${frameOf(src, w)}.dataset.key`)];
    const probe = () => look(key);
    await js(`document.querySelector('.frame[data-key="${key}"]').__held = true`); // the same element after the release: no blank frame
    send({ type: "mouseDown", ...p, button: "left", clickCount: 1 });
    for (let i = 1; i <= 8; i++) send({ type: "mouseMove", x: p.x + Math.round((dx * i) / 8), y: p.y, button: "left" }), await wait(20);
    await painted();
    const held = { ...(await probe()), file: read() === before ? "untouched" : "WRITTEN" };
    if (shot) await png(shot);
    if (esc) send({ type: "keyDown", keyCode: "Escape" }), await painted();
    send({ type: "mouseUp", x: p.x + dx, y: p.y, button: "left", clickCount: 1 });
    const t0 = Date.now();
    if (!esc) await changed(before);
    return { held, t0 };
  };
  const look = (key) => js(`(() => { const f = document.querySelector('.frame[data-key="${key}"]'), i = f?.querySelector("iframe"), z = +document.querySelector(".canvas").dataset.view.split(" ")[2];
    const cards = i?.contentDocument.querySelector("#cards");
    return { frame: f && Math.round(f.getBoundingClientRect().width / z), inner: i?.contentWindow.innerWidth, label: document.querySelector(".canvas__width")?.textContent ?? null,
      cols: cards && getComputedStyle(cards).gridTemplateColumns.split(" ").length }; })()`);
  const undo = async (files) => {
    const now = files.map((f) => read(f));
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    await changed(now[0], files[0]);
    await wait(300);
  };
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} ${good ? "ok" : "WRONG"}`), (ok &&= good));
  send({ type: "keyDown", keyCode: "F" });
  await wait(200);
  const z = +(await view()).split(" ")[2];
  const c0 = read();
  const dx = Math.round(-28 * z), want = Math.round(768 + dx / z);
  if (!existsSync(fluxo) || !c0.includes('data-src="index.html" data-widths="1440 1024 768 540 360"')) {
    const f = await js(`(() => { const n = (f) => parseInt(f.querySelector(".frame__overrides")?.textContent ?? "0");
      const i = [...document.querySelectorAll(".frame")].filter((f) => !f.querySelector(".frame__bar.is-source") && f.querySelector(".frame__edge")).sort((a, b) => n(b) - n(a))[0]?.querySelector("iframe");
      return i && [i.dataset.src, +i.dataset.width]; })()`);
    const at = Math.round(f[1] + dx / z);
    const fluid = await smooth(f[0], f[1]);
    const was = read(join(root, f[0])), r = { ...(await drag(f[0], f[1], dx)), page: was };
    await reloaded(f[0], at);
    const ms = Date.now() - r.t0;
    await wait(1100);
    const [p0, c1, p1] = [r.page, read(), read(join(root, f[0]))];
    await undo([canvas]);
    console.log(`edge (timing): ${f[0]} ${f[1]} → ${at} · held 2 s: ${fluid} · its page reloaded ${ms} ms after the release · ${diff(c0, c1).length} canvas line(s), ${diff(p0, p1).length} page line(s) · Ctrl+Z ${read() === c0 ? "back" : "NOT BACK"}`);
    return read() === c0 ? undefined : 1;
  }
  const [p0, f0, s0] = [read(page), read(fluxo), read(sobre)];

  // 768 → want
  const a = await drag("index.html", 768, dx, { shot: "smoke-edge-held.png" });
  await reloaded("index.html", want);
  const ms = Date.now() - a.t0;
  const kept = await js(`!!document.querySelector('.frame[data-key="index.html|${want}|0"]')?.__held`);
  await wait(1100); // the next write is a step of its own
  const [c1, p1] = [read(), read(page)];
  const rest = (s) => s.replace(/@media \(540px < width <= \d+px\)/, "");
  check(a.held.frame === want && a.held.inner === want && a.held.label === String(want) && a.held.file === "untouched",
    `768's border ${dx} screen px at zoom ${z.toFixed(3)} → held: frame ${a.held.frame}, page laid out at ${a.held.inner}, label ${a.held.label}, the file ${a.held.file}`);
  check(diff(c0, c1).join(" | ") === `<section class="frame" data-src="index.html" data-widths="1440 1024 ${want} 540 360" data-source="1440" data-range="max" data-x="0" data-y="0"></section> | <figure class="ref" data-src="img/ref/index-360.png" data-x="${4532 + want - 768}" data-y="0"></figure>`
    && diff(p0, p1).join() === `@media (540px < width <= ${want}px) { :scope { grid-template-columns: 1fr; } }` && rest(p1) === rest(p0) && kept,
    `released → canvas: ${diff(c0, c1).join(" | ")} · index.html: ${diff(p0, p1).length} line: ${diff(p0, p1)[0]} · its page reloaded ${ms} ms after the release, ${kept ? "the same frame (its page reloaded behind)" : "A NEW FRAME (blank while it loads)"}`);
  await png("smoke-edge-768.png");

  // 741 widened into 1024's range (to 900): while held the Cards keep 741's one column (the
  // page's ranges as the new list writes them), released the same; Ctrl+Z
  const w9 = Math.round(want + Math.round(159 * z) / z);
  const g = await drag("index.html", want, Math.round(159 * z));
  await loaded("index.html", w9);
  await wait(1100);
  const [c9, p9] = [read(), read(page)];
  const after = await look(`index.html|${w9}|0`);
  check(g.held.frame === w9 && g.held.cols === 1 && after.cols === 1 && diff(p1, p9).join() === `@media (540px < width <= ${w9}px) { :scope { grid-template-columns: 1fr; } }`,
    `${want}'s border into 1024's range → held at ${g.held.frame}: Cards ${g.held.cols} column(s) · released: ${after.cols} · index.html: ${diff(p1, p9)[0]}`);
  await undo([canvas, page]);
  check(read() === c1 && read(page) === p1 && c9 !== c1, `Ctrl+Z → ${want} again`);
  await loaded("index.html", want);

  // 540 past the new value: one px short; Esc
  const b = await drag("index.html", 540, Math.round(400 * z), { esc: true });
  await painted();
  check(b.held.frame === want - 1 && b.held.label === String(want - 1) && read() === c1 && read(page) === p1 && !(await js('document.querySelector(".canvas__width")')),
    `540's border 400 plane px right → held at ${b.held.frame} (neighbour ${want}), Esc → the files ${read() === c1 && read(page) === p1 ? "as they were" : "CHANGED"}`);

  await undo([canvas, page]);
  check(read() === c0 && read(page) === p0, `Ctrl+Z → the canvas ${read() === c0 ? "back" : "NOT BACK"}, index.html ${read(page) === p0 ? "back" : "NOT BACK"}`);
  await loaded("index.html", 768);

  // The frame selected by its bar (the <body>): no side handle of the <body>; a press just inside
  // the border drags 1024 (→ 984), the <body> untouched; Ctrl+Z. Then 2 s held: paints a second.
  const fluid = await smooth("index.html", 768);
  click(await js(`(() => { const r = ${frameOf("index.html", 1024)}.querySelector(".frame__bar").getBoundingClientRect(); return { x: Math.round(r.left + 6), y: Math.round(r.top + r.height / 2) }; })()`));
  await wait(150);
  const body = await selected(), sides = await js('document.querySelectorAll(\'[data-selection] .sel__size[data-size^="1 "], [data-selection] .sel__size[data-size^="-1 "]\').length');
  // the border under the pointer: its line in the accent (none away from it)
  const lineOf = () => js(`(() => { const e = ${frameOf("index.html", 1024)}.querySelector(".frame__edge"), a = getComputedStyle(e, "::after"), b = e.closest(".frame").getBoundingClientRect(), r = e.getBoundingClientRect();
    return [a.opacity, Math.round((r.left + r.width / 2 - b.right) * 10) / 10]; })()`);
  const pe = await edgeAt("index.html", 1024, true);
  send({ type: "mouseMove", x: pe.x - 60, y: pe.y });
  await painted();
  const away = await lineOf();
  send({ type: "mouseMove", ...pe });
  await painted();
  const over = await lineOf();
  await png("smoke-edge-hover.png");
  check(away[0] === "0" && over[0] === "1" && Math.abs(over[1]) <= 0.5, `the border hovered → its line ${over[0] === "1" ? "shown" : "NOT SHOWN"} (away ${away[0] === "0" ? "none" : "SHOWN"}), the strip centred on it (${over[1]} px)`);
  const w4 = Math.round(1024 + Math.round(-40 * z) / z);
  await drag("index.html", 1024, Math.round(-40 * z), { inside: true });
  await loaded("index.html", w4);
  await wait(1100);
  const [c4, p4] = [read(), read(page)];
  check(body?.label?.startsWith("body") && sides === 0 && diff(c0, c4).join().includes(`data-widths="1440 ${w4} 768 540 360"`) && p4 === p0,
    `the frame selected (${body?.label}, ${sides} side handles) · pressed inside its border, -40 px → ${diff(c0, c4)[0]} · index.html ${p4 === p0 ? "as it was (no range at 1024, no width on the <body>)" : "CHANGED"} · held 2 s: ${fluid}`);
  await undo([canvas]);
  check(read() === c0, `Ctrl+Z → ${read() === c0 ? "back" : "NOT BACK"}`);
  await loaded("index.html", 1024);

  // sobre.html's 360 → 380, on both canvases; the source 1440 → 1500, the selection in it kept
  const s = await drag("sobre.html", 360, Math.round(20 * z));
  await loaded("sobre.html", s.held.frame);
  await wait(1100);
  const [c2, f2] = [read(), read(fluxo)];
  const ranged = (read(sobre).match(new RegExp(`width <= ${s.held.frame}px`, "g")) ?? []).length;
  check(diff(c0, c2).join() === `<section class="frame" data-src="sobre.html" data-widths="1440 1024 768 540 ${s.held.frame}" data-source="1440" data-range="max" data-x="0" data-y="1100"></section>`
    && diff(f0, f2).join() === `<section class="frame" data-src="sobre.html" data-widths="1440 ${s.held.frame}" data-source="1440" data-range="max" data-x="0" data-y="0"></section>`,
    `sobre.html's 360 → ${s.held.frame}: main ${diff(c0, c2)[0]} · fluxo ${diff(f0, f2)[0]} · sobre.html: ${ranged} range(s) to ${s.held.frame}`);

  click(target, 1, ["control"]);
  await wait(100);
  const picked = await selected();
  const inFrame = () => js('document.querySelector("[data-selection]")?.closest(".frame")?.querySelector("iframe")?.dataset.width ?? null');
  const w0 = await inFrame();
  const src0 = await js('document.querySelector("[data-selection]")?.closest(".frame")?.querySelector("iframe")?.dataset.src ?? null');
  const d = await drag(src0, +w0, Math.round(60 * z));
  const to = d.held.frame;
  await loaded(src0, to);
  for (const t1 = Date.now(); (await inFrame()) !== String(to) && Date.now() - t1 < 3000; ) await wait(20);
  await wait(1100);
  const c3 = read(), still = await selected();
  check(w0 === "1440" && diff(c2, c3).join().includes(`data-widths="${to} 1024 768 540`) && diff(c2, c3).join().includes(`data-source="${to}"`) && (await inFrame()) === String(to) && still?.selector === picked?.selector,
    `the source's border (${src0} ${w0}) 60 plane px right → ${diff(c2, c3)[0]} · selection ${still?.label ?? "LOST"} in the ${await inFrame()} frame`);
  await png("smoke-edge-source.png");

  await undo([canvas]);
  await undo([canvas, fluxo]);
  check(read() === c0 && read(fluxo) === f0 && read(page) === p0 && read(sobre) === s0,
    `Ctrl+Z × 2 → main ${read() === c0 ? "back" : "NOT BACK"}, fluxo ${read(fluxo) === f0 ? "back" : "NOT BACK"}, sobre.html ${read(sobre) === s0 ? "back" : "NOT BACK"}`);
  const problems = lint(root);
  check(!problems.length, `end → lint ${problems.length ? JSON.stringify(problems).slice(0, 200) : "empty"}`);
  console.log(`edge:\n${log.join("\n")}\n  ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
}
