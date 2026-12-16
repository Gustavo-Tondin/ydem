// gesture · --panels
// --panels (D4, D5, D16): real drags on the edges. The right one 80 px left = 22.5rem, the left
// one 48 px right = 19rem with the pages kept on screen (the panels float over the canvas), the
// Canvas | Layers line 100 px down (the top pane stays as tall as its rows: the line is its most),
// then 40 px up (the pane shrinks and scrolls);
// only the cursor shows (nothing painted, the grip on top of the canvas); ui.json gets each value
// on release, and the editor opened again has them; a double-click on each gives the default
// back; a broken ui.json opens with the defaults. Then F and the selection as before. Starts
// from the editor opened again (the top pane's height is its content's, which a module before may change).
// Then (D14): the tabs' names show at 28rem and go, all three as wide, at 16rem; the left panel's
// scrollers keep the rows' width (the scrollbar in its padding); the window's buttons as jott's;
// the variables window moved by its head, resized by a corner, maximized and restored, each kept
// in ui.json and back when it opens again.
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
  const drag = async (key, dx, dy, from) => {
    const p = from ?? (await edgeAt(key));
    send({ type: "mouseDown", ...p, button: "left", clickCount: 1 });
    for (let k = 1; k <= 8; k++) send({ type: "mouseMove", x: p.x + Math.round((dx * k) / 8), y: p.y + Math.round((dy * k) / 8), button: "left", modifiers: ["leftButtonDown"] }), await wait(15);
    send({ type: "mouseUp", x: p.x + dx, y: p.y + dy, button: "left", clickCount: 1 });
    await wait(150);
  };
  // Opened again with the target selected: the right panel shows only with a selection (D6 of uxui-2).
  const reopened = async () => (await project.open(root), await until('document.querySelector(".canvas")?.dataset.fitted === "true" && fs.length && fs.every(({ d }) => d?.readyState === "complete")'), await t.pick(), await painted(), sizes());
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
  const down = await sizes();
  await drag("split", 0, -40);
  const s1 = await sizes(), k1 = kept();
  await png("smoke-paineis.png");
  const dragOk = s0.left === 256 && s0.right === 280 && afterRight[0].right === 360 && afterRight[1]?.right === 22.5 && afterLeft.left === 304 && afterLeft.page === s0.page
    && down.top === s0.top && s1.top >= s0.top - 41 && s1.top <= s0.top - 39 && k1?.left === 19 && k1.right === 22.5 && k1.split > 5 && k1.split < 80;
  console.log(`panels: cursor/paint/top ${look} · right 80 px → ${afterRight[0].right} px, ui.json right ${afterRight[1]?.right} · left 48 px → ${afterLeft.left} px, pages ${afterLeft.page === s0.page ? "kept" : `MOVED ${s0.page} → ${afterLeft.page}`} · split 100 px down → top pane ${s0.top} → ${down.top} px (want its rows'), 40 px up → ${s1.top} px, ui.json ${JSON.stringify(k1)} · ${lookOk && dragOk ? "ok" : "FAIL"}`);
  const again = await reopened();
  const againOk = again.left === s1.left && again.right === s1.right && Math.abs(again.top - s1.top) <= 1;
  for (const key of ["right", "left", "split"]) {
    const p = await edgeAt(key);
    click(p, 2);
    await wait(150);
  }
  const s2 = await sizes(), k2 = kept();
  const backOk = s2.left === s0.left && s2.right === s0.right && s2.top === s0.top && JSON.stringify(k2) === '{"left":16,"right":17.5,"split":null,"vars":null}';
  writeFileSync(uiFile, "{oops");
  const broken = await reopened();
  const brokenOk = broken.left === s0.left && broken.right === s0.right && broken.top === s0.top;
  console.log(`  opened again → ${again.left}/${again.right}/${again.top} px ${againOk ? "as left" : "DIFFERENT"} · double-click × 3 → ${s2.left}/${s2.right}/${s2.top} px, ui.json ${JSON.stringify(k2)} · broken ui.json → ${broken.left}/${broken.right}/${broken.top} px ${brokenOk ? "(defaults)" : "WRONG"} · ${againOk && backOk && brokenOk ? "ok" : "FAIL"}`);
  if (!(lookOk && dragOk && againOk && backOk && brokenOk)) return 1;

  // The tabs: name and icon when they fit, the icon alone (its title kept) when not, all as wide.
  const tabs = () => js(`(() => { const t = [...document.querySelectorAll(".panel__tabs--icons .panel__tab")], l = t.map((b) => b.querySelector(".panel__tab-label"));
    const pad = (b) => parseFloat(getComputedStyle(b).paddingLeft) * 2 + parseFloat(getComputedStyle(b).gap);
    const need = l.map((x, k) => x.offsetWidth ? Math.ceil(x.scrollWidth + t[k].querySelector(".icon").offsetWidth + pad(t[k])) : 0);
    return { shown: l.filter((x) => x.offsetWidth).length, widths: [...new Set(t.map((b) => Math.round(b.offsetWidth)))].length, titles: t.map((b) => b.title).join(","), fits: t.every((b) => b.scrollWidth <= b.clientWidth), need: Math.max(...need) }; })()`);
  const narrow = await tabs();
  await drag("left", 192, 0);
  const wide = await tabs();
  await png("smoke-paineis-largo.png");
  click(await edgeAt("left"), 2);
  await wait(150);
  // The scrollers of the left panel as wide as its content box: the scrollbar in its padding.
  const keep = await js(`(() => { const n = document.querySelector("nav.panel"), inner = n.clientWidth - 2 * parseFloat(getComputedStyle(n).paddingLeft);
    return [".panel__top-pane", ".panel__layers"].map((q) => document.querySelector(q).clientWidth - inner).join(" "); })()`);
  const tabsOk = narrow.shown === 0 && narrow.widths === 1 && narrow.titles === "Layers,Components,Assets" && wide.shown === 3 && wide.widths === 1 && wide.fits && keep === "0 0";
  console.log(`  tabs: 16rem ${narrow.shown} names, ${narrow.widths} width, titles ${narrow.titles} · 28rem ${wide.shown} names (the widest needs ${wide.need} px), ${wide.widths} width, ${wide.fits ? "fit" : "CLIPPED"} · scrollers − content box ${keep} px · ${tabsOk ? "ok" : "FAIL"}`);

  // The window's buttons: as the desktop places them, 24 px, the glyph at rest, close red under the pointer.
  const buttons = await js(`[...document.querySelectorAll(".titlebar__button")].map((b) => b.getAttribute("aria-label") + " " + b.offsetWidth + "x" + b.offsetHeight + " " + getComputedStyle(b).color).join(" | ")`);
  const close = await js(`(() => { const r = document.querySelector(".titlebar__button--close").getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  send({ type: "mouseMove", ...close });
  await wait(250);
  const red = await js(`getComputedStyle(document.querySelector(".titlebar__button--close")).backgroundColor`);
  send({ type: "mouseMove", x: close.x - 300, y: close.y + 300 });
  const buttonsOk = /^Minimize 24x24 rgb\(255, 255, 255\) \| Maximize 24x24 rgb\(255, 255, 255\) \| Close 24x24 rgb\(255, 255, 255\)$/.test(buttons) && red === "rgb(211, 57, 68)";
  console.log(`  window buttons: ${buttons} · close under the pointer ${red} · ${buttonsOk ? "ok" : "FAIL"}`);

  // The variables window (D14).
  const rem = await js("parseFloat(getComputedStyle(document.documentElement).fontSize)");
  const tab = (name) => js(`[...document.querySelectorAll(".panel__tab")].find((b) => b.textContent === "${name}").click()`).then(() => wait(200));
  const box = () => js(`(() => { const v = document.querySelector(".vars"), m = document.querySelector(".app__canvas").getBoundingClientRect(), r = v?.getBoundingClientRect();
    return r && { x: Math.round(r.left - m.left), y: Math.round(r.top - m.top), w: Math.round(r.width), h: Math.round(r.height), mw: Math.round(m.width), mh: Math.round(m.height), max: v.classList.contains("is-max") }; })()`);
  const point = (q, fx = 0.5, fy = 0.5) => js(`(() => { const r = document.querySelector('${q}').getBoundingClientRect(); return { x: Math.round(r.left + r.width * ${fx}), y: Math.round(r.top + r.height * ${fy}) }; })()`);
  await tab("Assets");
  await js(`document.querySelector("[data-table]").click()`);
  await until(`document.querySelector(".vars")`);
  await painted();
  const v0 = await box();
  await drag(null, -200, -100, await point('[data-edge="se"]'));
  const v1 = await box(), k3 = kept()?.vars;
  await drag(null, 100, 60, await point("[data-vars-head]", 0.3, 0.5));
  const v2 = await box(), k4 = kept()?.vars;
  await js(`document.querySelector("[data-vars-max]").click()`);
  await painted();
  const v3 = await box(), k5 = kept()?.vars;
  await png("smoke-variaveis-max.png");
  await js(`document.querySelector("[data-vars-max]").click()`);
  await painted();
  const v4 = await box();
  const near = (a, b) => Math.abs(a - b) <= 1;
  const varsOk = v1.x === v0.x && v1.y === v0.y && v1.w === v0.w - 200 && v1.h === v0.h - 100 && near(k3?.w * rem, v1.w) && near(k3?.h * rem, v1.h)
    && v2.x === v1.x + 100 && v2.y === v1.y + 60 && v2.w === v1.w && near(k4?.x * rem, v2.x) && near(k4?.y * rem, v2.y)
    && v3.max && v3.x === 8 && v3.y === 8 && v3.w === v3.mw - 16 && v3.h === v3.mh - 16 && k5?.max === true
    && !v4.max && v4.x === v2.x && v4.y === v2.y && v4.w === v2.w && v4.h === v2.h;
  console.log(`  variables: ${v0.w}x${v0.h} at ${v0.x},${v0.y} · corner −200,−100 → ${v1.w}x${v1.h} · head +100,+60 → ${v2.x},${v2.y} (ui.json ${JSON.stringify(k4)}) · maximize → ${v3.w}x${v3.h} at ${v3.x},${v3.y} of ${v3.mw}x${v3.mh}, max ${k5?.max} · restore → ${v4.w}x${v4.h} at ${v4.x},${v4.y} · ${varsOk ? "ok" : "FAIL"}`);
  await js(`document.querySelector("[data-vars-max]").click()`);
  await wait(100);
  await reopened();
  await tab("Assets");
  await js(`document.querySelector("[data-table]").click()`);
  await until(`document.querySelector(".vars")`);
  const v5 = await box();
  await js(`document.querySelector("[data-vars-max]").click()`);
  await painted();
  const v6 = await box();
  send({ type: "keyDown", keyCode: "Escape" });
  await js(`document.querySelector(".vars [aria-label='Close']")?.click()`);
  await tab("Layers");
  const reOk = v5.max && !v6.max && v6.w === v2.w && v6.h === v2.h;
  console.log(`  opened again → ${v5.max ? "maximized" : "NOT maximized"} · restore → ${v6.w}x${v6.h} at ${v6.x},${v6.y} · ${reOk ? "ok" : "FAIL"}`);
  if (!(tabsOk && buttonsOk && varsOk && reOk)) return 1;
  rmSync(uiFile);
  click(target, 2);
  await wait(150);
}
