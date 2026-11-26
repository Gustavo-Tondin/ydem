// gesture · --panels
// --panels (D4, D5, D16): real drags on the edges. The right one 80 px left = 22.5rem, the left
// one 48 px right = 19rem with the pages kept on screen, the Canvases | Layers line 100 px down
// (past its 20 % floor: site-formato's top pane is short);
// only the cursor shows (nothing painted, the grip on top of the canvas); ui.json gets each value
// on release, and the editor opened again has them; a double-click on each gives the default
// back; a broken ui.json opens with the defaults. Then F and the selection as before. Starts
// from the editor opened again (the top pane's height is its content's, which a module before may change).
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { wait } from "./helpers.js";

export default async function panels(t) {
  const { click, js, painted, png, project, root, send, target, until, userData } = t;
  const uiFile = join(userData, "ui.json");
  const kept = () => (existsSync(uiFile) ? JSON.parse(readFileSync(uiFile, "utf8")) : null);
  const sizes = () => js(`(() => { const [l, r] = document.querySelectorAll(".panel"), f = document.querySelector("iframe").getBoundingClientRect();
    return { left: l.offsetWidth, right: r.offsetWidth, top: document.querySelector(".panel__top-pane").offsetHeight, page: Math.round(f.left) + "," + Math.round(f.top) }; })()`);
  const edgeAt = (key) => js(`(() => { const r = document.querySelector(".panel__edge--${key}").getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const drag = async (key, dx, dy) => {
    const p = await edgeAt(key);
    send({ type: "mouseDown", ...p, button: "left", clickCount: 1 });
    for (let k = 1; k <= 8; k++) send({ type: "mouseMove", x: p.x + Math.round((dx * k) / 8), y: p.y + Math.round((dy * k) / 8), button: "left", modifiers: ["leftButtonDown"] }), await wait(15);
    send({ type: "mouseUp", x: p.x + dx, y: p.y + dy, button: "left", clickCount: 1 });
    await wait(150);
  };
  const reopened = async () => (await project.open(root), await until('document.querySelector(".canvas")?.dataset.fitted === "true" && fs.length && fs.every(({ d }) => d?.readyState === "complete")'), await painted(), sizes());
  // From the editor as it opens: a module before may have left rows open in the top pane (its height is its content's).
  await reopened(), await t.settled(), await wait(500);
  const look = await js(`(() => { const st = (q) => getComputedStyle(document.querySelector(q)), at = (q) => document.querySelector(q).getBoundingClientRect();
    const l = at(".panel__edge--left"), r = at(".panel__edge--right");
    return [st(".panel__edge--left").cursor, st(".panel__edge--right").cursor, st(".panel__edge--split").cursor, st(".panel__edge--left").backgroundColor, st(".panel__edge--right").backgroundColor,
      document.elementFromPoint(l.right - 1, l.top + l.height / 2).matches(".panel__edge--left"), document.elementFromPoint(r.left + 1, r.top + r.height / 2).matches(".panel__edge--right")].join(" "); })()`);
  const lookOk = look === "col-resize col-resize row-resize rgba(0, 0, 0, 0) rgba(0, 0, 0, 0) true true";
  const s0 = await sizes();
  await drag("right", -80, 0);
  const afterRight = [await sizes(), kept()];
  await drag("left", 48, 0);
  const afterLeft = await sizes();
  await drag("split", 0, 100);
  const s1 = await sizes(), k1 = kept();
  await png("smoke-paineis.png");
  const dragOk = s0.left === 256 && s0.right === 280 && afterRight[0].right === 360 && afterRight[1]?.right === 22.5 && afterLeft.left === 304 && afterLeft.page === s0.page
    && s1.top >= s0.top + 99 && s1.top <= s0.top + 101 && k1?.left === 19 && k1.right === 22.5 && k1.split > 20 && k1.split < 80;
  console.log(`panels: cursor/paint/top ${look} · right 80 px → ${afterRight[0].right} px, ui.json right ${afterRight[1]?.right} · left 48 px → ${afterLeft.left} px, pages ${afterLeft.page === s0.page ? "kept" : `MOVED ${s0.page} → ${afterLeft.page}`} · split 100 px → top pane ${s0.top} → ${s1.top} px, ui.json ${JSON.stringify(k1)} · ${lookOk && dragOk ? "ok" : "FAIL"}`);
  const again = await reopened();
  const againOk = again.left === s1.left && again.right === s1.right && Math.abs(again.top - s1.top) <= 1;
  for (const key of ["right", "left", "split"]) {
    const p = await edgeAt(key);
    click(p, 2);
    await wait(150);
  }
  const s2 = await sizes(), k2 = kept();
  const backOk = s2.left === s0.left && s2.right === s0.right && s2.top === s0.top && JSON.stringify(k2) === '{"left":16,"right":17.5,"split":null}';
  writeFileSync(uiFile, "{oops");
  const broken = await reopened();
  const brokenOk = broken.left === s0.left && broken.right === s0.right && broken.top === s0.top;
  console.log(`  opened again → ${again.left}/${again.right}/${again.top} px ${againOk ? "as left" : "DIFFERENT"} · double-click × 3 → ${s2.left}/${s2.right}/${s2.top} px, ui.json ${JSON.stringify(k2)} · broken ui.json → ${broken.left}/${broken.right}/${broken.top} px ${brokenOk ? "(defaults)" : "WRONG"} · ${againOk && backOk && brokenOk ? "ok" : "FAIL"}`);
  if (!(lookOk && dragOk && againOk && backOk && brokenOk)) return 1;
  rmSync(uiFile);
  click(target, 2);
  await wait(150);
}
