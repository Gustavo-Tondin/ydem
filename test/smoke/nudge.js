// gesture · --nudge
// --nudge (D8, D13), real input on index.html of site-formato: the Marca span (absolute, no side
// declared, its style="" the "AI" gave it) dragged with zoom ~1 and Ctrl = `left` and `top` in
// 0.25rem steps in its <style>@scope (the attribute moved in, one line of the page), one Ctrl+Z;
// Esc in the middle = the file as it was; without Ctrl, to 2 px of the h1's left = the guide and
// `left` exact. With `top` and `right` written by the "AI" in its <style>: the drag changes
// `right` alone; → = 1 px less of `right`, Shift + → 1rem; three ↓ in a row = `top` 3 px further
// and one Ctrl+Z; with `inset`, its word; at 768, `left` in the @media (540px < width <= 768px) of its
// <style>; an arrow with the focus in a field of the panel writes nothing. A .card: ← on the first
// = nothing; ↓ at 1440 = the two blocks swapped in the file (as --move), at 768 = `order` in the
// @media of each card's <style> (as --order). No sheet touched, the lint empty at the end.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { ownStyle } from "../../src/core/document/index.js";
import { wait } from "./helpers.js";

export default async function nudge(t) {
  const { click, frames, js, painted, png, root, selected, send, until, view } = t;
  const page = "index.html", MARK = '[data-name="Marca"]', H1 = '[data-name="Hero"] > h1';
  if (!readFileSync(join(root, page), "utf8").includes('<span data-name="Marca" style="position: absolute; width: 1rem; height: 1rem"></span>')) throw new Error("--nudge needs site-formato");
  const readOf = (name) => () => readFileSync(join(root, name), "utf8");
  // The three sheets as one text: the format writes none of them here.
  const [readCss, readHtml] = [() => ["tokens.css", "components.css", "styles.css"].map((f) => readOf(f)()).join("\0"), readOf(page)];
  const [origCss, origHtml] = [readCss(), readHtml()];
  const all = `fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(page)})`;
  const F = (w) => `${all}.findLast(({ f }) => f.dataset.width === "${w}")`;
  const versions = `${all}.map(({ f }) => f.dataset.version).join()`;
  const box = (q, w = 1440) => frames(`(({ d }) => { const b = d.querySelector(${JSON.stringify(q)}).getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom }; })(${F(w)})`);
  const point = (w, q) => frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(q)}).getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + b.width / 2) * z), y: Math.round(r.top + (b.top + b.height / 2) * z) }; })(${F(w)})`);
  const shown = () => frames(`${all}.map(({ f, d }) => f.dataset.width + " " + [...d.querySelectorAll("#cards > .card")].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left).map((e) => e.querySelector("h2").textContent[0]).join("")).join(" · ")`);
  const added = (now, orig) => now.split("\n").filter((l) => !orig.split("\n").includes(l)).map((l) => l.trim()).filter(Boolean).join(" | ") || "nothing";
  const lines = (now, orig) => now.split("\n").length - orig.split("\n").length;
  const rem = (px) => `${+(px / 16).toFixed(4)}rem`;
  // The mark's own CSS as the file has it: its form and "name: value" by name (values with no
  // width of their own: --nudge writes only on the source but at 768).
  const path = await frames(`(({ d }) => { const out = []; for (let e = d.querySelector(${JSON.stringify(MARK)}); e.parentElement; e = e.parentElement) out.unshift([...e.parentElement.children].indexOf(e)); return out; })(${F(1440)})`);
  const own = (html = readHtml()) => { const o = ownStyle(html, path); return { form: o.form, ...Object.fromEntries(o.decls.map((d) => [d.name, d.value])) }; };
  const ownText = (o) => Object.entries(o).map(([k, v]) => (k === "form" ? v : `${k}: ${v}`)).join("; ");
  const span = (html = readHtml()) => html.match(/<span data-name="Marca"[^>]*>.*<\/span>/)?.[0] ?? "";
  const scoped = (decls) => origHtml.replace(span(origHtml), `<span data-name="Marca"><style>@scope { :scope { ${decls} } }</style></span>`);
  const same = (o, want) => JSON.stringify(o) === JSON.stringify({ form: "scope", ...want });
  const base = { position: "absolute", width: "1rem", height: "1rem" };
  const choose = async (w, q, label) => {
    click(await point(w, q), 1, ["control"]);
    await wait(100);
    for (let i = 0; i < 8 && !(await selected())?.label.startsWith(label); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(50);
    const sel = await selected();
    if (!sel?.label.startsWith(label) || sel.width !== w) throw new Error(`--nudge: ${label} at ${w} not selected (${sel?.label} at ${sel?.width})`);
    await until(`document.querySelector(".style")?.dataset.for === ${JSON.stringify(`${page}|${w}|${sel.selector}`)}`);
  };
  // The write and its change in the frames, then past the history's 1 s: the next one is a step of its own.
  const settle = async (v) => (await until(`${versions} !== ${JSON.stringify(v)}`), await wait(1300));
  const quiet = async () => { const [c, h] = [readCss(), readHtml()]; await wait(500); return readCss() === c && readHtml() === h; };
  const undo = async () => { const v = await frames(versions); send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] }); await settle(v); };
  const ai = async (html) => { const v = await frames(versions); writeFileSync(join(root, page), html); await settle(v); };
  const tap = (keyCode, modifiers = []) => (send({ type: "keyDown", keyCode, modifiers }), send({ type: "keyUp", keyCode, modifiers }));
  const guides = () => frames(`[...${F(1440)}.f.closest(".frame").querySelectorAll(".frame__hit > .line")].map((l) => +parseFloat(l.style.left).toFixed(2))`);
  // Press on the mark, move `dx`, `dy` page px in 8 steps, `look` while held, release; → the page px moved.
  const drag = async (dx, dy, modifiers = [], esc = false) => {
    const [z, from, v, html] = [+(await view()).split(" ")[2], await point(1440, MARK), await frames(versions), readHtml()];
    const [x, y] = [Math.round(dx * z), Math.round(dy * z)];
    send({ type: "mouseDown", ...from, button: "left", clickCount: 1, modifiers });
    for (let s = 1; s <= 8; s++) send({ type: "mouseMove", x: from.x + Math.round((x * s) / 8), y: from.y + Math.round((y * s) / 8), button: "left", modifiers }), await wait(15);
    await painted();
    const held = { guides: await guides(), box: await box(MARK), cursor: await js('getComputedStyle(document.querySelector(".canvas")).cursor') };
    if (esc) send({ type: "keyDown", keyCode: "Escape" }), await painted();
    send({ type: "mouseUp", x: from.x + x, y: from.y + y, button: "left", clickCount: 1, modifiers });
    for (let t = 0; readHtml() === html && t < (esc ? 30 : 100); t++) await wait(20);
    if (readHtml() !== html) await settle(v);
    return { ...held, x: x / z, y: y / z };
  };
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} ${good ? "ok" : "WRONG"}`), (ok &&= good));

  send({ type: "keyDown", keyCode: "F" });
  await wait(200);
  await choose(1440, MARK, "span");
  for (let i = 0; i < 12 && +(await view()).split(" ")[2] < 0.9; i++) {
    send({ type: "mouseWheel", ...(await point(1440, MARK)), deltaX: 0, deltaY: 120, modifiers: ["control"], canScroll: true });
    await wait(60);
  }
  await wait(400);
  const z = +(await view()).split(" ")[2];
  const [m0, h1] = [await box(MARK), await box(H1)];

  // No side declared, Ctrl (no magnet): `left` and `top`, each to its 0.25rem step, in the span's
  // <style> (its style="" moved in): the span's line, nothing else.
  let r = await drag(40, 24, ["control"]);
  const [left1, top1] = [rem(Math.round((m0.left + r.x) / 4) * 4), rem(Math.round((m0.top + r.y) / 4) * 4)];
  let [o, m] = [own(), await box(MARK)];
  await png("smoke-nudge.png");
  check(same(o, { ...base, left: left1, top: top1 }) && !span().includes("style=\"") && lines(readHtml(), origHtml) === 0 && added(readHtml(), origHtml) === span() && readCss() === origCss
    && r.guides.length === 0 && Math.abs(r.box.left - m.left) < 0.01 && Math.abs(m.left - parseFloat(left1) * 16) < 0.01 && Math.abs(m.top - parseFloat(top1) * 16) < 0.01,
    `zoom ${z.toFixed(2)} · the mark (no side declared) dragged +${r.x.toFixed(1)} +${r.y.toFixed(1)} px with Ctrl → ${span()} (want left ${left1}, top ${top1}) · held at ${r.box.left.toFixed(1)}, now ${m.left.toFixed(1)} ${m.top.toFixed(1)}`);
  await undo();
  check(readHtml() === origHtml, `Ctrl+Z → file ${readHtml() === origHtml ? "as the original" : `DIFFERENT (${added(readHtml(), origHtml)})`}`);

  // Esc in the middle: the box back where it was, nothing written, the selection kept.
  r = await drag(40, 24, ["control"], true);
  m = await box(MARK);
  check(Math.abs(r.box.left - m0.left) > 30 && Math.abs(m.left - m0.left) < 0.01 && Math.abs(m.top - m0.top) < 0.01 && readHtml() === origHtml && (await selected())?.label.startsWith("span"),
    `drag + Esc → held at ${r.box.left.toFixed(1)}, after ${m.left.toFixed(1)} ${m.top.toFixed(1)} (was ${m0.left.toFixed(1)} ${m0.top.toFixed(1)}) · file ${readHtml() === origHtml ? "kept" : "CHANGED"} · selection ${(await selected())?.label}`);

  // The magnet: 2 px short of the h1's left = the guide there and `left` exact.
  r = await drag(h1.left - m0.left + 2, 0);
  o = own();
  check(r.guides.some((g) => Math.abs(g - h1.left) < 0.01) && Math.abs(parseFloat(o.left) * 16 - h1.left) < 0.01 && same(o, { ...base, left: o.left, top: o.top }) && (await guides()).length === 0,
    `dragged ${r.x.toFixed(1)} px, 2 px short of the h1's left (${h1.left.toFixed(1)}) → guide at ${r.guides.join(", ") || "none"} while held, ${ownText(o)} (exact ${rem(h1.left)})`);
  await undo();
  check(readHtml() === origHtml, `Ctrl+Z → file ${readHtml() === origHtml ? "as the original" : `DIFFERENT (${added(readHtml(), origHtml)})`}`);

  // `top` and `right` declared (the "AI" writes the span's <style>): a drag to the left changes
  // `right` alone (where it is, to the nearest rem: it stays in view).
  const [top0, right0] = [Math.round(m0.top / 16), Math.round((1440 - m0.right) / 16)];
  const sidedOwn = { ...base, top: `${top0}rem`, right: `${right0}rem` };
  const sided = scoped(`position: absolute; width: 1rem; height: 1rem; top: ${top0}rem; right: ${right0}rem;`);
  await ai(sided);
  r = await drag(-32, 0, ["control"]);
  const right1 = rem(Math.round((right0 * 16 - r.x) / 4) * 4);
  let html = readHtml();
  check(same(own(html), { ...sidedOwn, right: right1 }) && lines(html, sided) === 0 && added(html, sided) === span(html), `top and right declared, dragged ${r.x.toFixed(1)} px → ${ownText(own(html))} (want right ${right1})`);

  // Arrows: → 1 px, Shift + → 1rem, each a step; three ↓ in a row one step.
  const arrow = async (keyCode, modifiers, n = 1) => { const v = await frames(versions); for (let i = 0; i < n; i++) tap(keyCode, modifiers), await wait(40); await settle(v); };
  await arrow("Right");
  const right2 = rem(parseFloat(right1) * 16 - 1);
  const one = readHtml();
  await arrow("Right", ["shift"]);
  const right3 = rem(parseFloat(right2) * 16 - 16);
  const two = readHtml();
  check(same(own(one), { ...sidedOwn, right: right2 }) && same(own(two), { ...sidedOwn, right: right3 }) && lines(two, sided) === 0, `→ → right ${own(one).right} (want ${right2}) · Shift + → → right ${own(two).right} (want ${right3})`);
  await arrow("Down", [], 3);
  const three = readHtml();
  m = await box(MARK);
  check(same(own(three), { ...sidedOwn, top: `${top0 + 0.1875}rem`, right: right3 }) && lines(three, sided) === 0 && Math.abs(m.top - top0 * 16 - 3) < 0.01, `↓ ↓ ↓ → top ${own(three).top} (want ${top0 + 0.1875}rem), the box at ${m.top.toFixed(1)}`);
  await undo();
  check(readHtml() === two, `one Ctrl+Z → ${readHtml() === two ? "as before the three" : `DIFFERENT (${added(readHtml(), two)})`}`);
  // The focus in a field of the panel: the arrow is the field's.
  await js('document.querySelector(".style input").focus()');
  tap("Down");
  const fieldQuiet = await quiet();
  await js("document.activeElement.blur()");
  check(fieldQuiet && readHtml() === two, `↓ with the focus in a field → ${fieldQuiet ? "nothing written" : `WROTE (${added(readHtml(), two)})`}`);
  // `inset` declared: its word changes, the declaration one line.
  const inset = scoped(`position: absolute; width: 1rem; height: 1rem; inset: ${top0}rem auto auto 18rem;`);
  await ai(inset);
  await arrow("Left", ["shift"]);
  check(same(own(), { ...base, inset: `${top0}rem auto auto 17rem` }) && lines(readHtml(), inset) === 0, `inset declared, Shift + ← → ${ownText(own())} (want inset: ${top0}rem auto auto 17rem)`);
  await ai(origHtml);

  // 768 (off the source): the arrow writes `left` into the @media (540px < width <= 768px) of the
  // span's <style> (its style="" moved into the base), from the 0.25rem step nearest to where it
  // measures (no side declared there: no fraction written), the 1440 frame as it was.
  send({ type: "keyDown", keyCode: "F" });
  await wait(400);
  await choose(768, MARK, "span");
  const [n0, w0] = [await box(MARK, 768), await box(MARK)];
  await arrow("Right", ["shift"]);
  const [n1, w1] = [await box(MARK, 768), await box(MARK)];
  const leftN = rem(Math.round(n0.left / 4) * 4 + 16);
  html = readHtml();
  const media = span(html) === `<span data-name="Marca"><style>@scope { :scope { position: absolute; width: 1rem; height: 1rem; } @media (540px < width <= 768px) { :scope { left: ${leftN}; } } }</style></span>`;
  const line768 = `the mark at 768: Shift + → → ${span(html)} (want left: ${leftN} in its @media) · 768 at ${n0.left.toFixed(1)} → ${n1.left.toFixed(1)}, 1440 at ${w0.left.toFixed(1)} → ${w1.left.toFixed(1)}`;
  check(media && lines(html, origHtml) === 0 && added(html, origHtml) === span(html) && Math.abs(n1.left - parseFloat(leftN) * 16) < 0.05 && w1.left === w0.left, line768);
  await undo();
  check(readHtml() === origHtml, `Ctrl+Z → file ${readHtml() === origHtml ? "as the original" : `DIFFERENT (${added(readHtml(), origHtml)})`}`);

  // In the flow: ← on the first card = nothing; ↓ = places changed with the next, in the file.
  const card1 = "#cards > .card:nth-of-type(1) > p";
  const shown0 = await shown();
  await choose(1440, card1, "article.card");
  tap("Left");
  const endQuiet = await quiet();
  let v = await frames(versions);
  tap("Down");
  for (let t = 0; readHtml() === origHtml && t < 100; t++) await wait(20);
  if (readHtml() !== origHtml) await settle(v);
  const html1 = readHtml();
  const swapped = html1 !== origHtml && html1.split("\n").sort().join() === origHtml.split("\n").sort().join() && html1.indexOf("Componentes") < html1.indexOf("Tokens");
  check(endQuiet && swapped && readCss() === origCss && (await selected())?.label === "article.card" && (await shown()) === "1440 CTB · 1024 CTB · 768 CTB · 540 CTB · 360 CTB",
    `card 1 at 1440: ← ${endQuiet ? "nothing" : "WROTE"} · ↓ → HTML ${swapped ? "the two blocks swapped" : `NOT as expected (+${added(html1, origHtml)})`} · sheets ${readCss() === origCss ? "kept" : "CHANGED"} · selected ${(await selected())?.label} · shown ${await shown()}`);
  await undo();
  check(readHtml() === origHtml && (await shown()) === shown0, `Ctrl+Z → HTML ${readHtml() === origHtml ? "as the original" : "DIFFERENT"} · shown ${await shown()}`);

  // 768 (off the source): ↓ = `order` in the @media (540px < width <= 768px) of the <style> of the 1st
  // and the 3rd card (each gains one, on lines of its own), nothing else.
  await choose(768, card1, "article.card");
  v = await frames(versions);
  tap("Down");
  for (let t = 0; readHtml() === origHtml && t < 100; t++) await wait(20);
  if (readHtml() !== origHtml) await settle(v);
  const html3 = readHtml();
  const block = (cls, n) => new RegExp(`<article class="${cls}">\\n(\\s+)<style>@scope \\{\\n\\1\\s+@media \\(540px < width <= 768px\\) \\{ :scope \\{ order: ${n}; \\} \\}\\n\\1\\}</style>\\n\\1<h2`);
  const order = block("card", 1).test(html3) && block("card card--destaque", 2).test(html3) && lines(html3, origHtml) === 6
    && html3.replace(/\n\s*<style>@scope \{\n\s*@media \(540px < width <= 768px\) \{ :scope \{ order: \d; \} \}\n\s*\}<\/style>/g, "") === origHtml;
  check(order && readCss() === origCss && (await shown()) === "1440 TCB · 1024 TCB · 768 CTB · 540 TCB · 360 TCB",
    `card 1 at 768: ↓ → +(${added(html3, origHtml)}) ${order ? "order in each <style>'s @media" : "NOT as expected"} · sheets ${readCss() === origCss ? "kept" : "CHANGED"} · shown ${await shown()}`);
  await undo();
  const problems = lint(root);
  check(readCss() === origCss && readHtml() === origHtml && (await shown()) === shown0 && !problems.length,
    `Ctrl+Z → sheets and HTML ${readCss() === origCss && readHtml() === origHtml ? "as the original" : "DIFFERENT"} · shown ${await shown()} · lint ${problems.length ? JSON.stringify(problems).slice(0, 300) : "empty"}`);
  console.log(`nudge: ${page}\n${log.join("\n")}\nnudge: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
}
