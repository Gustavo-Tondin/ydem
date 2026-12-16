// model · --breakpoints
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait, watch, wrote } from "./helpers.js";

export default async function breakpoints(t) {
  const { click, frames, js, out, png, root, selected, send, settled, until } = t;
  // Several breakpoints at once (C4), real input on site-formato's index.html (source 1440, ≤): #cards
  // at 768, Shift + click on the 360 bar picks it too: both bars black, its outline in both frames, the
  // panel's title its name; gap "2rem" typed → one write, in the 768 and 360 @media of its <style>,
  // the other widths as they were; Shift + click on the 540 bar → its gap the source's: the field
  // Mixed, its hover each one's value; Shift + click on 540 again → gone; Ctrl + click on a card at 360 → the card in both;
  // a click off the pages → none. Ctrl+Z → the fixture's
  // file. The chip at 768, alone: Apply to… lists the other breakpoints and All; ≤ 360 → its range
  // gets 768's values, one write; Ctrl+Z. The lint empty at the end.
  let ok = true;
  const check = (good, line) => (console.log(`  ${line} · ${good ? "ok" : "WRONG"}`), (ok &&= !!good), good);
  const index = "index.html";
  const file = join(root, index);
  const read = () => readFileSync(file, "utf8");
  const orig = read();
  const of = `fs.filter(({ f }) => f.dataset.src === "${index}" && !f.nextElementSibling?.matches("iframe"))`;
  const F = (w) => `${of}.find(({ f }) => f.dataset.width === "${w}")`;
  const versions = `${of}.map(({ f }) => f.dataset.version).join()`;
  const cs = (q, prop) => frames(`${of}.map(({ f, d }) => f.dataset.width + " " + getComputedStyle(d.querySelector(${JSON.stringify(q)})).getPropertyValue(${JSON.stringify(prop)})).join(" · ")`);
  const at = (q) => js(`(() => { const e = ${q}; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const frameOf = (w) => `[...document.querySelectorAll(".frame")].find((f) => f.querySelector('iframe[data-src="${index}"][data-width="${w}"]'))`;
  // The bar's left end (its kind icon), not its Breakpoint + button; a bar under a floating panel
  // (the 360 under the right one) is panned into view first, as one would.
  const bar = (w) => js(`new Promise((done) => {
    const b = ${frameOf(w)}.querySelector(".frame__bar"), at = () => { const r = b.getBoundingClientRect(); return { x: Math.round(r.left + 8), y: Math.round(r.top + r.height / 2) }; };
    const step = (n) => { const p = at(), over = document.elementFromPoint(p.x, p.y)?.closest(".panel");
      if (!over || !n) return done(p);
      document.querySelector(".canvas").dispatchEvent(new WheelEvent("wheel", { deltaX: p.x - over.getBoundingClientRect().left + 120, clientX: innerWidth / 2, clientY: innerHeight / 2, cancelable: true }));
      requestAnimationFrame(() => requestAnimationFrame(() => step(n - 1))); };
    step(5); })`);
  const inside = (w, q) => frames(`(({ f, d }) => { const e = d.querySelector(${JSON.stringify(q)}); e.scrollIntoView({ block: "nearest" });
    const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = e.getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + 8) * z), y: Math.round(r.top + (b.top + Math.min(b.height / 2, 40)) * z) }; })(${F(w)})`);
  // What shows: the black bars, the outlines in the frames picked with it, the panel's title.
  const look = () => js(`(() => ({ bars: [...document.querySelectorAll(".frame")].filter((f) => f.querySelector(".frame__bar.is-active") && f.querySelector('iframe[data-src="${index}"]')).map((f) => f.querySelector("iframe").dataset.width).join(" · "),
    picked: [...document.querySelectorAll(".frame")].filter((f) => f.querySelector(".sel[data-picked]")).map((f) => f.querySelector("iframe").dataset.width).join(" · "),
    title: (() => { const t = document.querySelector(".style .style__title"); return t ? (t.querySelector(".style__name") ?? t.childNodes[0]).textContent.trim() : ""; })() }))()`);
  const expect = async (what, want) => {
    const good = (s) => Object.entries(want).every(([k, v]) => s[k] === v);
    let s = await look();
    for (const t0 = Date.now(); !good(s) && Date.now() - t0 < 3000; s = await look()) await wait(30);
    return check(good(s), `${what} → bars ${s.bars} · outlined also in ${s.picked || "none"} · title "${s.title}"`);
  };
  const field = `document.querySelector('.style [data-prop="gap"]')`;
  const gapField = () => js(`(() => { const i = ${field}; return { value: i.value, hint: i.placeholder, title: i.title }; })()`);
  const saved = async (before, v) => {
    for (const t0 = Date.now(); read() === before; await wait(20)) if (Date.now() - t0 > 6000) return false;
    await until(`${versions} !== ${JSON.stringify(v)}`, 8000);
    await settled();
    await wait(1100); // the panel reads again; the next write is a step of its own
    return true;
  };
  const choose = async (w, q, label) => {
    await settled();
    click(await inside(w, q), 1, ["control"]);
    await wait(150);
    for (let i = 0; i < 8 && !(await selected())?.label.startsWith(label); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(60);
    const sel = await selected();
    if (!sel?.label.startsWith(label) || sel.width !== w) throw new Error(`--breakpoints: ${label} at ${w} not selected (${sel?.label} at ${sel?.width})`);
    await until(`document.querySelector(".style")?.dataset.for === ${JSON.stringify(`${index}|${w}|${sel.selector}`)}`, 6000);
    await wait(300);
  };
  const shift = async (w) => (click(await bar(w), 1, ["shift"]), wait(400));
  const type = async (text) => {
    const [before, v, writes] = [read(), await frames(versions), watch(file)];
    click(await at(field));
    await wait(80);
    await js("document.activeElement.select?.()");
    await t.win.webContents.insertText(text);
    send({ type: "keyDown", keyCode: "Return" });
    const done = await saved(before, v);
    return done && writes();
  };
  const press = async (q) => {
    const [before, v, writes] = [read(), await frames(versions), watch(file)];
    click(await at(q));
    const done = await saved(before, v);
    return done && writes();
  };
  const undo = async () => {
    const [before, v] = [read(), await frames(versions)];
    await js("document.activeElement?.blur()");
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    return saved(before, v);
  };
  const cards = "#cards > .card";
  const r768 = (gap) => `@media (540px < width <= 768px) { :scope { grid-template-columns: 1fr;${gap} } }`;
  const r360 = (gap) => `@media (width <= 360px) { :scope { grid-template-columns: 1fr;${gap} } }`;
  const snap = (n) => {
    const p = join(out, `breakpoints-from-${n}-${index}`);
    writeFileSync(p, read());
    return p;
  };

  // #cards at 768, then Shift + click on the 360 bar: the same element there too.
  await choose(768, cards, "section");
  await shift(360);
  await expect("#cards at 768, Shift + click on the 360 bar", { bars: "768 · 360", picked: "360", title: "section.section" });
  await wait(300);
  // gap typed once: both ranges, one write.
  let from = snap(1);
  const n1 = await type("2rem");
  const w1 = wrote(file, { from, lines: "2 2", has: [r768(" gap: 2rem;"), r360(" gap: 2rem;")] });
  const g1 = await cs("#cards", "gap");
  writeFileSync(join(out, `breakpoints-batch-${index}`), read()); // to see as a user (MCP) after the run
  const l1 = lint(root);
  check(!l1.length, `lint after the batch: ${l1.length ? JSON.stringify(l1.slice(0, 3)) : "empty"}`);
  check(n1 === 1 && w1.ok && g1 === "1440 24px · 1024 24px · 768 32px · 540 24px · 360 32px", `gap "2rem" → ${n1} write, ${index} ${w1.lines} (768 and 360 @media) · gap ${g1}`);
  // 540 picked too: its gap is the source's, so the field is Mixed, its hover each one's.
  await shift(540);
  await expect("Shift + click on the 540 bar", { bars: "768 · 540 · 360", picked: "540 · 360", title: "section.section" });
  let gf = await gapField();
  for (const t0 = Date.now(); gf.hint !== "Mixed" && Date.now() - t0 < 3000; gf = await gapField()) await wait(30);
  await png("smoke-breakpoints-mixed.png");
  const mixedOnes = await js('[...document.querySelectorAll(".style input")].filter((i) => i.placeholder === "Mixed").map((i) => i.dataset.prop).join(" ")');
  check(mixedOnes === "gap", `Mixed only where the values differ: ${mixedOnes || "none"} (not width, height nor padding, whose computed values follow the width)`);
  check(gf.value === "" && gf.hint === "Mixed" && gf.title === "≤ 768 · 2rem\n≤ 540 · 1.5rem\n≤ 360 · 2rem", `gap field "${gf.value}" · hint ${gf.hint} · hover ${JSON.stringify(gf.title)}`);
  await shift(540);
  await expect("Shift + click on the 540 bar again", { bars: "768 · 360", picked: "360" });
  gf = await gapField();
  check(gf.hint !== "Mixed" && gf.value === "2rem", `gap field without 540 → "${gf.value}"`);
  // Picked, they stay so while the selection changes in them: Ctrl + click on a card in the 360 frame
  // selects it in both; a click off the pages ends them.
  await choose(360, cards, "article");
  await expect("Ctrl + click on a card at 360", { bars: "768 · 360", picked: "768", title: "article.card" });
  // Bare canvas: left of the 1440 frame, or, panned so it is under the left panel, the first bare
  // point along that row.
  const off = await js(`(() => { const r = ${frameOf(1440)}.getBoundingClientRect(), y = Math.round(r.top + 40);
    const bare = (x) => { const e = document.elementFromPoint(x, y); return e?.closest(".app__canvas") && !e.closest(".frame, button, p, h1, h2, h3, span"); };
    for (let x = Math.round(r.left - 40); x < innerWidth; x += 10) if (bare(x)) return { x, y }; })()`);
  click(off);
  await wait(300);
  await expect("a click off the pages", { picked: "", title: "" });
  check(!(await selected()), "nothing selected");
  check((await undo()) && read() === orig, "Ctrl+Z → the fixture's file (one step)");

  // The chip at 768 alone: Apply to… → ≤ 360.
  await choose(768, cards, "section");
  await expect("Ctrl + click at 768", { bars: "768", picked: "" });
  from = snap(2);
  await type("2rem");
  const A2 = read();
  send({ type: "mouseMove", ...(await at('document.querySelector(".style__chip-count")')) });
  await wait(200);
  click(await at('document.querySelector(".style__chip [data-apply]")'));
  await until('!!document.querySelector(".apply-list [data-apply-to]")', 3000);
  const list = await js('[...document.querySelectorAll(".apply-list [data-apply-to]")].map((b) => b.textContent.trim()).join(" · ")');
  await png("smoke-breakpoints-apply.png");
  from = snap(3);
  const n2 = await press('document.querySelector(\'.apply-list [data-apply-to="360"]\')');
  const w2 = wrote(file, { from, lines: "1 1", has: [r768(" gap: 2rem;"), r360(" gap: 2rem;")] });
  const g2 = await cs("#cards", "gap");
  const gone = !(await js('!!document.querySelector(".apply-list")'));
  check(list === "1440 · ≤ 1024 · ≤ 540 · ≤ 360 · All" && n2 === 1 && w2.ok && g2 === "1440 24px · 1024 24px · 768 32px · 540 24px · 360 32px" && gone,
    `Apply to… [${list}] → ≤ 360: ${n2} write, ${w2.lines} (360's @media gets 768's) · gap ${g2} · list ${gone ? "closed" : "STILL OPEN"}`);
  const z1 = (await undo()) && read() === A2;
  const z2 = (await undo()) && read() === orig;
  check(z1 && z2, `Ctrl+Z → 768's write ${z1 ? "back" : "NOT back"} · Ctrl+Z → ${z2 ? "the fixture's file" : "DIFFERENT"}`);

  const l = lint(root);
  check(read() === orig && !l.length, `end: ${index} as the fixture · lint ${l.length ? JSON.stringify(l.slice(0, 3)) : "empty"}`);
  console.log(`breakpoints: ${ok ? "ok" : "WRONG"}`);
  if (!ok) return 1;
}
