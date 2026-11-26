// gesture · --fps
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { wait } from "./helpers.js";

export default async function fps(t) {
  const { at, frames, js, list, png, root, send, show, win } = t;
  let paint;
  if (!show) win.webContents.setFrameRate(240); // offscreen default is 60
  // One synthetic wheel per frame, like a trackpad: 2 s of pan, then 2 s of zoom.
  const fps = (ctrl) => js(`new Promise((done) => {
    const el = document.querySelector(".canvas"); let n = 0, t0 = performance.now();
    const step = (t) => {
      const s = Math.sin((t - t0) / 300) * 8;
      el.dispatchEvent(new WheelEvent("wheel", { deltaX: ${ctrl} ? 0 : s, deltaY: s, ctrlKey: ${ctrl},
        clientX: innerWidth / 2, clientY: innerHeight / 2, cancelable: true }));
      n++; t - t0 < 2000 ? requestAnimationFrame(step) : done(Math.round((n * 1000) / (t - t0)));
    };
    requestAnimationFrame(step);
  })`);
  console.log(`fps: ${list.length} frames · pan ${await fps(false)} · zoom ${await fps(true)}`);
  // Space + drag with real input, one move every 4 ms for 2 s: frames painted per second,
  // and nothing may get selected on the way.
  send({ type: "keyDown", keyCode: "F" });
  let paints = 0;
  const count = () => paints++;
  win.webContents.on("paint", count);
  send({ type: "keyDown", keyCode: "Space" });
  send({ type: "mouseDown", ...at, button: "left", clickCount: 1 });
  const t0 = performance.now();
  for (let i = 0; performance.now() - t0 < 2000; i++) {
    if (i % 8 === 0) send({ type: "keyDown", keyCode: "Space", isAutoRepeat: true }); // a held key repeats
    send({ type: "mouseMove", x: at.x + Math.round(Math.sin(i / 20) * 200), y: at.y + Math.round(Math.cos(i / 20) * 100), button: "left" });
    await wait(4);
  }
  send({ type: "mouseUp", ...at, button: "left", clickCount: 1 });
  send({ type: "keyUp", keyCode: "Space" });
  win.webContents.off("paint", count);
  const selected = await js("getSelection().toString().length");
  console.log(`drag: ${show ? "paints counted offscreen only" : `${Math.round((paints * 1000) / (performance.now() - t0))} paints/s`} · ${selected} chars selected`);
  // A selected element dragged on the canvas (D11) back and forth over its next sibling for 2 s,
  // one move every 4 ms: paints per second while its frame reflows live; Esc = the page as it was.
  // The first selection stop, from the deepest element at a point of the page up, followed by a
  // sibling of the same tag (both over 20 px tall).
  const F0 = 'fs.find(({ f }) => f.dataset.scrolls !== "true")';
  const qualifies = (selector) => frames(`(({ f, d }) => {
    const el = d.querySelector(${JSON.stringify(selector)});
    const b = el?.nextElementSibling;
    if (!el || b?.tagName !== el.tagName || el.getBoundingClientRect().height <= 20 || b.getBoundingClientRect().height <= 20) return null;
    const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, [p, q] = [el, b].map((e) => e.getBoundingClientRect());
    return { x: Math.round(r.left + (p.left + p.width / 2) * z), y: Math.round(r.top + (p.top + p.height / 2) * z), bx: Math.round(r.left + (q.left + q.width * 0.8) * z), by: Math.round(r.top + (q.top + q.height * 0.8) * z),
      selector: ${JSON.stringify(selector)}, page: f.dataset.src, html: d.body.innerHTML.length };
  })(${F0})`);
  const pick = async () => JSON.parse((await js('document.querySelector("[data-selection]")?.dataset.selection ?? "null"')));
  send({ type: "keyDown", keyCode: "F" });
  await wait(200);
  let m = null;
  for (const [fx, fy] of [[0.5, 0.3], [0.5, 0.5], [0.3, 0.7], [0.5, 0.15]]) {
    const p = await frames(`(({ f }) => { const r = f.getBoundingClientRect(); return { x: Math.round(r.left + r.width * ${fx}), y: Math.round(r.top + Math.min(r.height, r.width * 1.2) * ${fy}) }; })(${F0})`);
    send({ type: "mouseDown", ...p, button: "left", clickCount: 1, modifiers: ["control"] }), send({ type: "mouseUp", ...p, button: "left", clickCount: 1, modifiers: ["control"] });
    await wait(100);
    for (let i = 0; i < 10 && !m && (await pick()); i++) (m = await qualifies((await pick()).selector)) || (send({ type: "keyDown", keyCode: "Escape" }), await wait(50));
    if (m) break;
  }
  const picked = m && JSON.stringify(await pick());
  if (!m || JSON.parse(picked)?.selector !== m.selector) console.log(`drag on the canvas: no element with a sibling selected (${m?.selector}) · SKIPPED`);
  else {
    const disk = readFileSync(join(root, m.page), "utf8");
    let [n, moves, reflows, last] = [0, 0, 0, ""];
    win.webContents.on("paint", (paint = () => n++));
    send({ type: "mouseDown", x: m.x, y: m.y, button: "left", clickCount: 1 });
    const t1 = performance.now();
    for (let i = 0; performance.now() - t1 < 2000; i++, moves++) {
      const k = (1 - Math.cos(i / 40)) / 2; // 0 → 1 → 0 between the element and its sibling
      send({ type: "mouseMove", x: Math.round(m.x + (m.bx - m.x) * k), y: Math.round(m.y + (m.by - m.y) * k), button: "left" });
      if (i % 25 === 0) { const now = await js('JSON.stringify(document.querySelector(".slot")?.getBoundingClientRect())'); if (now !== last) reflows++, (last = now); }
      await wait(4);
    }
    const ms = performance.now() - t1;
    win.webContents.off("paint", paint);
    const ghost = await js('!!document.querySelector(".ghost")');
    send({ type: "keyDown", keyCode: "Escape" });
    send({ type: "mouseUp", x: m.x, y: m.y, button: "left", clickCount: 1 });
    await wait(300);
    const same = readFileSync(join(root, m.page), "utf8") === disk && (await frames(`fs.find(({ f }) => f.dataset.scrolls !== "true").d.body.innerHTML.length`)) === m.html;
    console.log(`drag on the canvas (${m.page} ${m.selector}): ${show ? "paints counted offscreen only" : `${Math.round((n * 1000) / ms)} paints/s`} · ${moves} moves · slot moved ${reflows - 1}× of ${Math.ceil(moves / 25)} looks · ghost ${ghost ? "shown" : "NOT shown"} · Esc → page and file ${same ? "as they were" : "CHANGED"}`);
  }
  // Close-up after a zoom: the plane must be sharp again once the gesture ends.
  win.webContents.sendInputEvent({ type: "keyDown", keyCode: "F" });
  for (let i = 0; i < 6; i++) win.webContents.sendInputEvent({ type: "mouseWheel", ...at, deltaX: 0, deltaY: 120, modifiers: ["control"], canScroll: true });
  await wait(400);
  await png("smoke-zoom.png");
}
