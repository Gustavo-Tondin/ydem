// model · --source
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/format.js";
import { wait, wrote } from "./helpers.js";

export default async function source(t) {
  const { click, frames, js, original, out, painted, png, root, selected, send, settled, until, win } = t;
  // The source is the base (D9), site-formato-mobile: index.html at 360 ★, ≥ 768, ≥ 1440, each
  // element's <style>@scope mobile first (`:scope` the 360's, then @media (min-width: …)). Its h1
  // Ctrl+clicked in each frame: margin at 360 (the `:scope`, every width gets it); font-size at
  // 768 (the @media (min-width: 768px) that exists, 1440 follows), the field's ↺ (the branch goes);
  // font-size at 1440 (a new @media after the 768's), the chip's Apply to all (one plain value);
  // the bars' ★, ≥ and override counts; each undone with Ctrl+Z. A 2nd plate of the page (768 ★, the
// "AI"'s): the panel writes with its frame's plate's source.
  let ok = true;
  const check = (good, line) => (console.log(`  ${line} · ${good ? "ok" : "WRONG"}`), (ok &&= !!good), good);
  const page = "index.html";
  const read = () => readFileSync(join(root, page), "utf8");
  if (!read().includes('<h1 data-name="hero__title">')) throw new Error("--source needs site-formato-mobile");
  const of = `fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(page)} && !f.nextElementSibling?.matches("iframe"))`;
  const F = (w) => `${of}.find(({ f }) => f.dataset.width === "${w}")`;
  const versions = `${of}.map(({ f }) => f.dataset.version).join()`;
  const cs = (q, prop) => frames(`${of}.map(({ f, d }) => f.dataset.width + " " + getComputedStyle(d.querySelector(${JSON.stringify(q)})).getPropertyValue(${JSON.stringify(prop)})).join(" · ")`);
  const at = (q) => js(`(() => { const e = ${q}; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const inside = (w, q) => frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(q)}).getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + 8) * z), y: Math.round(r.top + (b.top + b.height / 2) * z) }; })(${F(w)})`);
  let snaps = 0;
  const snap = () => {
    const p = join(out, `source-from-${++snaps}.html`);
    writeFileSync(p, read());
    return p;
  };
  const field = (prop) => `document.querySelector('.style [data-prop="${prop}"]')`;
  const chip = () => js('document.querySelector(".style__chip-count")?.textContent ?? "none"');
  // Each frame's bar: what it covers, ★ on the source, its overrides.
  const bars = () => frames(`${of}.map(({ f }) => { const b = f.closest(".frame").querySelector(".frame__bar");
    return b.querySelector("b").textContent + (b.querySelector(".frame__source") ? " ★" : "") + (b.querySelector(".frame__overrides") ? " (" + b.querySelector(".frame__overrides").textContent + ")" : ""); }).join(" · ")`);
  const h1 = 'h1[data-name="hero__title"]';
  const own = () => read().split("\n")[20].trim(); // the h1's line, its <style> in it
  const saved = async (before, v) => {
    for (const t0 = Date.now(); read() === before; await wait(20)) if (Date.now() - t0 > 6000) return false;
    await until(`${versions} !== ${JSON.stringify(v)}`, 8000);
    await settled();
    await wait(1100); // the panel reads again; the next write is a step of its own
    return true;
  };
  const choose = async (w) => {
    await settled();
    click(await inside(w, h1), 1, ["control"]);
    await wait(150);
    for (let i = 0; i < 8 && !(await selected())?.label.startsWith("h1"); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(60);
    const sel = await selected();
    if (!sel?.label.startsWith("h1") || sel.width !== w) throw new Error(`--source: the h1 not selected at ${w} (${sel?.label} at ${sel?.width})`);
    await until(`document.querySelector(".style")?.dataset.for === ${JSON.stringify(`${page}|${w}|${sel.selector}`)}`, 6000);
    await wait(300);
    return js('`${document.querySelector(".style").dataset.width}/${document.querySelector(".style").dataset.source}`');
  };
  const act = async (how) => {
    const [before, v] = [read(), await frames(versions)];
    await how();
    return saved(before, v);
  };
  const type = (prop, text) => act(async () => {
    click(await at(field(prop)));
    await wait(80);
    await js("document.activeElement.select?.()");
    await win.webContents.insertText(text);
    await painted();
    send({ type: "keyDown", keyCode: "Return" });
  });
  const press = (q, hover) => act(async () => {
    if (hover) send({ type: "mouseMove", ...(await at(hover)) }), await wait(200);
    click(await at(q));
  });
  const undo = () => act(async () => {
    await js("document.activeElement?.blur()");
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
  });
  const orig = read();
  const base = ":scope { margin: 0 0 1rem; font-family: var(--font-titles); font-size: 2rem; font-weight: 400; }";

  // The bars: ★ on 360, the others ≥; the 768 one counts the page's 768 branches.
  const bars0 = await bars();
  check(bars0 === "360 ★ · ≥ 768 (3 overrides) · ≥ 1440", `bars ${bars0}`);

  // 360, the source: the `:scope`.
  const w360 = await choose(360);
  const chip0 = await chip();
  let from = snap();
  await type("margin", "0 0 0.5rem");
  const w1 = wrote(join(root, page), { from, lines: "1 1", has: ":scope { margin: 0 0 0.5rem; font-family: var(--font-titles); font-size: 2rem; font-weight: 400; } @media (min-width: 768px) { :scope { font-size: 3rem; } } }" });
  const m1 = await cs(h1, "margin-bottom");
  check(w360 === "360/360" && chip0 === "none" && w1.ok && m1 === "360 8px · 768 8px · 1440 8px", `h1 at 360 (${w360}, chip ${chip0}) margin "0 0 0.5rem" → ${w1.lines} in its :scope · margin-bottom ${m1}`);
  check((await undo()) && read() === orig, "Ctrl+Z → the original");

  // 768: the @media (min-width: 768px) that exists; 1440 follows it.
  const w768 = await choose(768);
  const [chip1, o768] = [await chip(), await js(`${field("font-size")}.closest(".style__field").dataset.origin`)];
  from = snap();
  await type("font-size", "2.5rem");
  const A1 = read();
  const w2 = wrote(join(root, page), { from, lines: "1 1", has: `${base} @media (min-width: 768px) { :scope { font-size: 2.5rem; } } }` });
  const f1 = await cs(h1, "font-size");
  await png("smoke-source.png");
  check(w768 === "768/360" && chip1 === "≥ 768 · 1" && o768 === "here" && w2.ok && f1 === "360 32px · 768 40px · 1440 40px" && (await bars()) === bars0,
    `h1 at 768 (${w768}, chip ${chip1}, font-size ${o768}) "2.5rem" → ${w2.lines} in its 768 branch · font-size ${f1} · bars ${await bars()}`);
  // The field's ↺ on hover: the branch goes, 768 and 1440 follow the source.
  from = snap();
  await press(`document.querySelector('.style__reset[data-reset="font-size"]')`, field("font-size"));
  const w3 = wrote(join(root, page), { from, lines: "1 1", has: `<style>@scope { ${base} }</style>Primeiro` });
  const f2 = await cs(h1, "font-size");
  check(w3.ok && !own().includes("min-width") && f2 === "360 32px · 768 32px · 1440 32px" && (await bars()) === "360 ★ · ≥ 768 (2 overrides) · ≥ 1440" && (await chip()) === "none",
    `↺ on font-size → ${w3.lines}: "${own()}" · font-size ${f2} · bars ${await bars()} · chip ${await chip()}`);
  check((await undo()) && read() === A1, "Ctrl+Z → the 768 value back");
  check((await undo()) && read() === orig, "Ctrl+Z → the original");

  // 1440: a new @media (min-width: 1440px), after the 768's.
  const w1440 = await choose(1440);
  const chip2 = await chip();
  from = snap();
  await type("font-size", "4rem");
  const B1 = read();
  const w4 = wrote(join(root, page), { from, lines: "1 1", has: `${base} @media (min-width: 768px) { :scope { font-size: 3rem; } } @media (min-width: 1440px) { :scope { font-size: 4rem; } } }` });
  const f3 = await cs(h1, "font-size");
  check(w1440 === "1440/360" && chip2 === "none" && w4.ok && f3 === "360 32px · 768 48px · 1440 64px" && (await bars()) === "360 ★ · ≥ 768 (3 overrides) · ≥ 1440 (1 override)" && (await chip()) === "≥ 1440 · 1",
    `h1 at 1440 (${w1440}, chip ${chip2}) "4rem" → ${w4.lines} in a new 1440 branch · font-size ${f3} · bars ${await bars()} · chip ${await chip()}`);
  // The chip's Apply to all: one plain value, the branches of that property gone.
  from = snap();
  send({ type: "mouseMove", ...(await at('document.querySelector(".style__chip-count")')) });
  await wait(200);
  await press('document.querySelector(".style__chip [data-apply]")');
  const w5 = wrote(join(root, page), { from, lines: "1 1", has: "<style>@scope { :scope { margin: 0 0 1rem; font-family: var(--font-titles); font-size: 4rem; font-weight: 400; } }</style>Primeiro", });
  const f4 = await cs(h1, "font-size");
  check(w5.ok && !own().includes("min-width") && f4 === "360 64px · 768 64px · 1440 64px" && (await bars()) === "360 ★ · ≥ 768 (2 overrides) · ≥ 1440", `Apply to all → ${w5.lines}: "${own()}" · font-size ${f4} · bars ${await bars()}`);
  check((await undo()) && read() === B1, "Ctrl+Z → the 1440 value back");
  check((await undo()) && read() === orig, "Ctrl+Z → the original");

  // The "AI" adds a 2nd plate of index.html, 768 ★ and 1440: its 768 frame writes the base (its
  // plate's source), the 1st plate's 768 its 768 branch (source 360). The canvas put back.
  const canvas = join(root, ".ydem/canvas/main.html");
  const canvas0 = readFileSync(canvas, "utf8");
  const plates = async (text, n) => (writeFileSync(canvas, text), await until(`${of}.length === ${n}`, 10000), await settled(), await wait(500));
  await plates(canvas0.replace("</body>", '    <section class="frame" data-src="index.html" data-widths="768 1440" data-source="768" data-x="0" data-y="3000"></section>\n</body>'), 5);
  for (let i = 0; i < 8 && (await selected()); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(50);
  send({ type: "keyDown", keyCode: "F" }); // the whole canvas in view, the new plate too
  await wait(400);
  await settled();
  click(await frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(h1)}).getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + 8) * z), y: Math.round(r.top + (b.top + b.height / 2) * z) }; })(${of}.findLast(({ f }) => f.dataset.width === "768"))`), 1, ["control"]);
  await wait(150);
  for (let i = 0; i < 8 && !(await selected())?.label.startsWith("h1"); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(60);
  await until(`document.querySelector(".style")?.dataset.width === "768"`, 6000);
  await wait(300);
  const w2nd = await js('`${document.querySelector(".style").dataset.width}/${document.querySelector(".style").dataset.source}`');
  from = snap();
  await type("margin", "0 0 0.5rem");
  const w6 = wrote(join(root, page), { from, lines: "1 1", has: ":scope { margin: 0 0 0.5rem; font-family: var(--font-titles); font-size: 2rem; font-weight: 400; } @media (min-width: 768px) { :scope { font-size: 3rem; } } }" });
  const m2 = await cs(h1, "margin-bottom");
  check(w2nd === "768/768" && w6.ok && /^360 8px · 768 8px · 1440 8px/.test(m2), `h1 at 768 of a 2nd plate, 768 ★ (${w2nd}) margin "0 0 0.5rem" → ${w6.lines} in its :scope (the base) · margin-bottom ${m2}`);
  check((await undo()) && read() === orig, "Ctrl+Z → the original");
  check((await choose(768)) === "768/360", "the 1st plate's 768 → 768/360");
  await plates(canvas0, 3);

  const back = wrote(join(root, page), { from: join(original, page), lines: "0 0" }).ok;
  const problems = lint(root);
  check(back && !problems.length, `end: index.html ${back ? "as the fixture" : "DIFFERENT"} · lint ${problems.length ? JSON.stringify(problems).slice(0, 300) : "empty"}`);
  console.log(`source: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await t.pick();
}
