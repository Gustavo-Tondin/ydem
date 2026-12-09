// model · --bp
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait, wrote } from "./helpers.js";

export default async function bp(t) {
  const { click, frames, js, original, out, painted, png, root, selected, send, settled, until, win } = t;
  // The frame is the width (D18), real input on site-formato (source 1440, isolated ranges): what
  // is typed in the 768 frame goes to the @media (540px < width <= 768px) of the element's
  // <style>@scope and stays there: 540 and 360 keep the source's value (C3b), each breakpoint
  // inherits only from the source. On index.html's #cards (its <style> has a branch per width):
  // gap typed at 768 (the @media that exists), the chip "≤ 768 · N", the field here at 768 and
  // "from the source" at 540, a 540 value (in 540's own @media), the field's ↺, the chip's Apply
  // to all and ↺; on sobre.html's h1.title (no <style>): letter-spacing at 768 (a new <style> with only
  // the range @media) and its font-size scrubbed by the label (one write on release). Each undone
  // with Ctrl+Z.
  let ok = true;
  const check = (good, line) => (console.log(`  ${line} · ${good ? "ok" : "WRONG"}`), (ok &&= !!good), good);
  const read = (page) => readFileSync(join(root, page), "utf8");
  const of = (page) => `fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(page)} && !f.nextElementSibling?.matches("iframe"))`;
  const F = (page, w) => `${of(page)}.find(({ f }) => f.dataset.width === "${w}")`;
  const versions = (page) => `${of(page)}.map(({ f }) => f.dataset.version).join()`;
  // The property in each frame of the page, as "1440 24px · 1024 24px · …".
  const cs = (page, q, prop) => frames(`${of(page)}.map(({ f, d }) => f.dataset.width + " " + getComputedStyle(d.querySelector(${JSON.stringify(q)})).getPropertyValue(${JSON.stringify(prop)})).join(" · ")`);
  const at = (q) => js(`(() => { const e = ${q}; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  // Inside the element, scrolled into its frame's view first (index.html's frames scroll inside).
  const inside = (page, w, q, dx) => frames(`(({ f, d }) => { const e = d.querySelector(${JSON.stringify(q)}); e.scrollIntoView({ block: "nearest" });
    const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = e.getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + ${dx}) * z), y: Math.round(r.top + (b.top + Math.min(b.height / 2, 40)) * z) }; })(${F(page, w)})`);
  let snaps = 0;
  const snap = (page) => {
    const p = join(out, `bp-from-${++snaps}-${page}`);
    writeFileSync(p, read(page));
    return p;
  };
  const field = (prop) => `document.querySelector('.style [data-prop="${prop}"]')`;
  const origin = (prop) => js(`(() => { const l = ${field(prop)}?.closest(".style__field"); return l ? l.dataset.origin + " · " + l.title : "none"; })()`);
  const chip = () => js('document.querySelector(".style__chip-count")?.textContent ?? "none"');
  const saved = async (page, before, v) => {
    for (const t0 = Date.now(); read(page) === before; await wait(20)) if (Date.now() - t0 > 6000) return false;
    await until(`${versions(page)} !== ${JSON.stringify(v)}`, 8000);
    await settled();
    await wait(1100); // the panel reads again; the next write is a step of its own
    return true;
  };
  const choose = async (page, w, q, label, dx = 8) => {
    await settled();
    click(await inside(page, w, q, dx), 1, ["control"]);
    await wait(150);
    for (let i = 0; i < 8 && !(await selected())?.label.startsWith(label); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(60);
    const sel = await selected();
    if (!sel?.label.startsWith(label) || sel.width !== w) throw new Error(`--bp: ${label} at ${w} not selected (${sel?.label} at ${sel?.width})`);
    await until(`document.querySelector(".style")?.dataset.for === ${JSON.stringify(`${page}|${w}|${sel.selector}`)}`, 6000);
    await wait(300);
    return js('`${document.querySelector(".style").dataset.width}/${document.querySelector(".style").dataset.source}`');
  };
  const type = async (page, prop, text) => {
    const [before, v] = [read(page), await frames(versions(page))];
    click(await at(field(prop)));
    await wait(80);
    await js("document.activeElement.select?.()");
    text ? await win.webContents.insertText(text) : send({ type: "keyDown", keyCode: "Delete" });
    await painted();
    send({ type: "keyDown", keyCode: "Return" });
    return saved(page, before, v);
  };
  const press = async (page, q, hover) => {
    const [before, v] = [read(page), await frames(versions(page))];
    if (hover) send({ type: "mouseMove", ...(await at(hover)) }), await wait(150);
    click(await at(q));
    return saved(page, before, v);
  };
  // The chip opens in place under the pointer (its count gives way to the buttons), then one of them.
  const chipDo = async (page, q) => {
    send({ type: "mouseMove", ...(await at('document.querySelector(".style__chip-count")')) });
    await wait(200);
    return press(page, `document.querySelector(".style__chip ${q}")`);
  };
  const undo = async (page) => {
    const [before, v] = [read(page), await frames(versions(page))];
    await js("document.activeElement?.blur()");
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    return saved(page, before, v);
  };
  const index = "index.html", sobre = "sobre.html";
  const orig = { [index]: read(index), [sobre]: read(sobre) };
  const cards = "#cards > .card";

  // The source: no chip.
  const w0 = await choose(index, 1440, cards, "section");
  const chip0 = await chip();
  check(w0 === "1440/1440" && chip0 === "none" && !(await js('!!document.querySelector(".style__reset")')), `#cards at the source (${w0}) → chip ${chip0}, no ↺`);

  // 768: the @media (540px < width <= 768px) that exists gets the gap.
  const w768 = await choose(index, 768, cards, "section");
  const chip1 = await chip();
  let from = snap(index);
  await type(index, "gap", "1rem");
  const A1 = read(index);
  const branch = "@media (540px < width <= 768px) { :scope { grid-template-columns: 1fr; gap: 1rem; } }";
  const w1 = wrote(join(root, index), { from, lines: "1 1", has: branch });
  const g1 = await cs(index, "#cards", "gap");
  const [chip2, o768] = [await chip(), await origin("gap")];
  await png("smoke-breakpoint.png");
  check(w768 === "768/1440" && chip1 === "≤ 768 · 1" && w1.ok && g1 === "1440 24px · 1024 24px · 768 16px · 540 24px · 360 24px" && chip2 === "≤ 768 · 2" && o768 === "here · set at ≤ 768",
    `#cards at 768 (chip ${chip1}) gap "1rem" → index.html ${w1.lines} (${branch}) · gap ${g1} · chip ${chip2} · field ${o768}`);

  // 540 does not follow 768: the field grey from the source, no chip; a value goes to 540's own range.
  await choose(index, 540, cards, "section");
  const [chip3, o540] = [await chip(), await origin("gap")];
  from = snap(index);
  await type(index, "gap", "0.5rem");
  const A2 = read(index);
  const w2 = wrote(join(root, index), { from, lines: "1 1", has: `${branch}\n                @media (360px < width <= 540px) { :scope { grid-template-columns: 1fr; gap: 0.5rem; } }` });
  const g2 = await cs(index, "#cards", "gap");
  check(chip3 === "≤ 540 · 1" && o540 === "source · from the source" && w2.ok && g2 === "1440 24px · 1024 24px · 768 16px · 540 8px · 360 24px" && (await chip()) === "≤ 540 · 2" && (await origin("gap")).startsWith("here"),
    `#cards at 540: chip ${chip3} (the grid column 540 already has), field ${o540} · gap "0.5rem" → ${w2.lines} (540's own @media) · gap ${g2} · chip ${await chip()}`);
  // The field's ↺ (on hover): this width follows again.
  const r1 = await press(index, 'document.querySelector(\'.style__reset[data-reset="gap"]\')', field("gap"));
  const g3 = await cs(index, "#cards", "gap");
  check(r1 && read(index) === A1 && g3 === g1 && (await origin("gap")) === "source · from the source", `field ↺ at 540 → the 768 write's file ${read(index) === A1 ? "again" : "NOT"} · gap ${g3} · field ${await origin("gap")}`);
  const z1 = (await undo(index)) && read(index) === A2;
  const z2 = (await undo(index)) && read(index) === A1;
  check(z1 && z2, `Ctrl+Z → the 540 value ${z1 ? "back" : "NOT back"} · Ctrl+Z → ${z2 ? "the 768 write's file" : "DIFFERENT"}`);

  // The chip at 768: Apply to… All makes its values every width's; ↺ takes them away.
  await choose(index, 768, cards, "section");
  from = snap(index);
  send({ type: "mouseMove", ...(await at('document.querySelector(".style__chip-count")')) });
  await wait(200);
  click(await at('document.querySelector(".style__chip [data-apply]")'));
  await wait(150);
  await press(index, 'document.querySelector(\'.apply-list [data-apply-to="all"]\')');
  const w3 = wrote(join(root, index), { from, lines: "1 4", has: "                :scope { display: grid; grid-template-columns: 1fr; gap: 1rem; }\n            }</style>", lacks: ["@media (540px", "@media (360px", "@media (width <= 360px)"] });
  const g4 = await cs(index, "#cards", "gap");
  const cols = await cs(index, "#cards", "grid-template-columns");
  check(w3.ok && g4 === "1440 16px · 1024 16px · 768 16px · 540 16px · 360 16px" && cols.split(" · ").every((c) => c.split(" ").length === 2) && (await chip()) === "none",
    `chip Apply to… All → ${w3.lines} (plain values, the three branches gone) · gap ${g4} · one column everywhere ${cols.split(" · ").every((c) => c.split(" ").length === 2) ? "yes" : `NO ${cols}`} · chip ${await chip()}`);
  check((await undo(index)) && read(index) === A1, "Ctrl+Z → the 768 write's file");
  from = snap(index);
  await chipDo(index, "[data-reset-width]");
  const w4 = wrote(join(root, index), { from, lines: "0 1", lacks: "@media (540px < width <= 768px)" });
  const g5 = await cs(index, "#cards", "gap");
  check(w4.ok && g5 === "1440 24px · 1024 24px · 768 24px · 540 24px · 360 24px" && (await chip()) === "none", `chip ↺ → ${w4.lines} (the 768 branch gone) · gap ${g5}`);
  const z3 = (await undo(index)) && read(index) === A1;
  const z4 = (await undo(index)) && read(index) === orig[index];
  check(z3 && z4, `Ctrl+Z → the 768 write's file ${z3 ? "back" : "NOT"} · Ctrl+Z → index.html ${z4 ? "the original" : "DIFFERENT"}`);

  // sobre.html's h1.title at 768, no <style>: a new one with only the 768 branch.
  await choose(sobre, 768, ".section > h1", "h1");
  from = snap(sobre);
  await type(sobre, "letter-spacing", "0.125rem");
  const [B1, fromB1] = [read(sobre), snap(sobre)];
  const w5 = wrote(join(root, sobre), { from, lines: "1 1", has: '<h1 class="title" data-name="Text 1"><style>@scope { @media (540px < width <= 768px) { :scope { letter-spacing: 0.125rem; } } }</style>Sobre.</h1>' }); // named on its first touch (D5)
  const m1 = await cs(sobre, ".section > h1", "letter-spacing");
  check(w5.ok && m1 === "1440 normal · 1024 normal · 768 2px · 540 normal · 360 normal" && (await chip()) === "≤ 768 · 1", `h1 at 768 letter-spacing "0.125rem" → sobre.html ${w5.lines} · letter-spacing ${m1} · chip ${await chip()}`);
  // Its font-size scrubbed by the prefix 8 px: 4 steps of 0.0625rem from the computed px, live at 768
  // only (540 and 360 keep the source's), the file untouched until the release.
  const size0 = await cs(sobre, ".section > h1", "font-size");
  const h = await at(`${field("font-size")}.closest(".style__field").querySelector(".style__prefix")`);
  const v = await frames(versions(sobre));
  send({ type: "mouseDown", ...h, button: "left", clickCount: 1 });
  for (let x = 2; x <= 8; x += 2) send({ type: "mouseMove", x: h.x + x, y: h.y, button: "left" }), await wait(10);
  await painted();
  const held = await cs(sobre, ".section > h1", "font-size");
  const untouched = read(sobre) === B1;
  send({ type: "mouseUp", x: h.x + 8, y: h.y, button: "left", clickCount: 1 });
  await saved(sobre, B1, v);
  const px = (s, w) => parseFloat(s.split(" · ").find((x) => x.startsWith(`${w} `)).split(" ")[1]);
  const rem = Math.round((px(size0, 768) / 16 + 0.25) / 0.0625) * 0.0625; // the scrub's steps land on 0.0625rem
  const w6 = wrote(join(root, sobre), { from: fromB1, lines: "1 1", has: `@media (540px < width <= 768px) { :scope { letter-spacing: 0.125rem; font-size: ${rem}rem; } }` });
  const after = await cs(sobre, ".section > h1", "font-size");
  check(untouched && px(held, 768) === rem * 16 && px(held, 540) === px(size0, 540) && px(held, 1440) === px(size0, 1440) && w6.ok && after === held && (await chip()) === "≤ 768 · 2",
    `h1 font-size ${size0} scrubbed 8 px → while held ${held}, file ${untouched ? "untouched" : "WRITTEN"} · release ${w6.lines} (${rem}rem in the 768 branch) · after ${after}`);
  const z5 = (await undo(sobre)) && read(sobre) === B1;
  const z6 = (await undo(sobre)) && read(sobre) === orig[sobre];
  check(z5 && z6, `Ctrl+Z → the scrub gone ${z5 ? "yes" : "NO"} · Ctrl+Z → sobre.html ${z6 ? "the original" : "DIFFERENT"}`);

  // The frames back at their top, as the next module finds them.
  await frames("fs.forEach(({ d }) => d.scrollingElement && (d.scrollingElement.scrollTop = 0))");
  const back = [index, sobre].every((p) => wrote(join(root, p), { from: join(original, p), lines: "0 0" }).ok);
  const problems = lint(root);
  check(back && !problems.length, `end: pages ${back ? "as the fixture" : "DIFFERENT"} · lint ${problems.length ? JSON.stringify(problems).slice(0, 300) : "empty"}`);
  console.log(`bp: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await t.pick();
}
