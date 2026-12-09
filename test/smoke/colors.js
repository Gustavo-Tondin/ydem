// model · --colors
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait, wrote } from "./helpers.js";

export default async function colors(t) {
  const { click, frames, js, original, out, painted, png, root, selected, send, settled, until, win } = t;
  // Selection colors on index.html (site-formato): what the selection and its visible children
  // declare in their own CSS, at the frame's width; a color from a class (.card's border) or
  // inherited (the body's text) is not listed. The 1st .card at 768 lists none; "color-accent"
  // typed in its Color there = its <style>@scope, new, with the 768 range @media; #cards at 1440 = the
  // 2nd card's own color-accent (1 use: the 1st card's is not at 1440), at 768 = 2 uses; color-
  // primary picked from the list there = one batch, each use at the width that gives it (the 1st
  // card's @media, the 2nd card's base, its style="" into a <style>), one Ctrl+Z; the Hero lists
  // its gradient's colors and its a.btn's; Ctrl+Z ×2 = the original.
  const page = "index.html";
  if (!readFileSync(join(root, page), "utf8").includes('<article class="card" style="--card-border: var(--color-accent)">')) throw new Error("--colors needs site-formato");
  await settled();
  const read = () => readFileSync(join(root, page), "utf8");
  const [html0, start] = [read(), join(out, "colors-start.html")];
  writeFileSync(start, html0);
  const lines = (a, b) => b.split("\n").filter((l) => !a.split("\n").includes(l)).map((l) => l.trim());
  const all = `fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(page)})`;
  const F = (w) => `${all}.findLast(({ f }) => f.dataset.width === "${w}")`;
  const versions = `${all}.map(({ f }) => f.dataset.version).join()`;
  const settle = async (v) => (await until(`${versions} !== ${JSON.stringify(v)}`, 8000), await settled(), await wait(1100));
  const at = (q) => js(`(() => { const e = ${q}; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} ${good ? "ok" : "WRONG"}`), (ok &&= good));
  // Ctrl + click 16 page px into the element, then Esc up to `label`; the panel and its colors read.
  const choose = async (w, q, label) => {
    await js("document.activeElement?.blur()");
    for (let i = 0; i < 12 && (await selected()); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(30);
    const p = await frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(q)}).getBoundingClientRect();
      return { x: Math.round(r.left + (b.left + 16) * z), y: Math.round(r.top + (b.top + 16) * z) }; })(${F(w)})`);
    click(p, 1, ["control"]);
    await wait(150);
    for (let i = 0; i < 8 && !(await selected())?.label.startsWith(label); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(50);
    const sel = await selected();
    if (!sel?.label.startsWith(label) || `${sel.width}` !== w) throw new Error(`--colors: ${label} at ${w} not selected (${sel?.label} at ${sel?.width})`);
    await until(`document.querySelector(".style")?.dataset.for === ${JSON.stringify(`${page}|${w}|${sel.selector}`)}`);
    await wait(600); // the Selection colors read the file after the panel
  };
  const shown = () => js(`[...document.querySelectorAll(".style [data-colors] [data-color]")].map((e) => e.querySelector("input").value + " (" + e.querySelector(".style__field").title.split(" · ").at(-1) + ")").join(" | ")`);
  const color = (w, q, i, prop) => frames(`getComputedStyle(${F(w)}.d.querySelectorAll(${JSON.stringify(q)})[${i}]).${prop}`);
  const [text, accent, primary] = ["rgb(27, 26, 28)", "rgb(247, 75, 42)", "rgb(48, 91, 73)"];
  const widths = await frames(`${all}.map(({ f }) => f.dataset.width)`);
  const each = (q, i, prop) => Promise.all(widths.map((w) => color(w, q, i, prop))).then((x) => x.join(" "));

  await choose("768", "#cards > .card", "article.card");
  const none = await js(`!!document.querySelector(".style [data-colors]")`);
  check(!none, `1st .card at 768 (border from .card, text from the body): Selection colors ${none ? `LISTED ${await shown()}` : "none"}`);
  // The 1st card's own color at 768, typed in Color.
  // Typography is folded on a container: opened first.
  click(await at(`document.querySelector('.style [data-typography] .style__fold')`));
  await until(`document.querySelector('.style [data-prop="color"]')`);
  let v = await frames(versions);
  click(await at(`document.querySelector('.style [data-prop="color"]')`));
  await wait(50);
  await js("document.activeElement.select()");
  await win.webContents.insertText("color-accent");
  await painted();
  send({ type: "keyDown", keyCode: "Return" });
  await settle(v);
  const html1 = read();
  const w1 = wrote(join(root, page), { from: start, lines: "3 0", has: `<article class="card">\n                <style>@scope {\n                    @media (540px < width <= 768px) { :scope { color: var(--color-accent); } }\n                }</style>\n                <h2 class="h4">Tokens</h2>` });
  const c1 = await each("#cards > .card", 0, "color");
  check(w1.ok && c1 === [text, text, accent, text, text].join(" "), `"color-accent" in Color at 768 → ${w1.lines}: ${lines(html0, html1).join(" | ")} · 1st card's color 1440…360: ${c1}`);
  const mine = await shown();
  check(mine === "color-accent (1 use)", `1st .card at 768: Selection colors ${mine}`);
  await choose("1440", "#cards", "section.section");
  const wide = await shown();
  check(wide === "color-accent (1 use)", `#cards at 1440 (the 2nd card's style="") → ${wide}`);
  await choose("768", "#cards", "section.section");
  const narrow = await shown();
  check(narrow === "color-accent (2 uses)", `#cards at 768 (the 1st card's 768 too) → ${narrow}`);
  // A click on the color's field, then on color-primary in the list it opens.
  v = await frames(versions);
  click(await at(`document.querySelector('.style [data-colors] [data-color="var(--color-accent)"] input')`));
  await until(`document.querySelector(".style__suggest--tokens .style__option")`);
  const list = await js(`[...document.querySelectorAll(".style__suggest--tokens .style__option-name")].map((e) => e.textContent).join(" ")`);
  await png("smoke-colors.png");
  click(await at(`[...document.querySelectorAll(".style__suggest--tokens .style__option")].find((o) => o.querySelector(".style__option-name").textContent === "color-primary")`));
  await settle(v);
  const html2 = read();
  const added = lines(html1, html2), gone = lines(html2, html1);
  writeFileSync(join(out, "colors-1.html"), html1);
  // One line of the 1st card's @media; the 2nd card's style="" into a <style> of its own (+4 −1).
  const w2 = wrote(join(root, page), { from: join(out, "colors-1.html"), lines: "5 2", lacks: 'style="--card-border',
    has: [`                    @media (540px < width <= 768px) { :scope { color: var(--color-primary); } }`, `<article class="card">\n                <style>@scope {\n                    :scope { --card-border: var(--color-primary); }\n                }</style>\n                <h2 class="h4">Componentes</h2>`] });
  const [c2, b2] = [await each("#cards > .card", 0, "color"), await each("#cards > .card", 1, "borderTopColor")];
  check(list.startsWith("color-bg color-surface color-text color-accent color-primary") && w2.ok && c2 === [text, text, primary, text, text].join(" ") && b2 === Array(5).fill(primary).join(" "),
    `color-accent → color-primary: list "${list}" · ${w2.lines}: ${added.join(" | ")} ← ${gone.join(" | ")} · 1st card's color ${c2} · 2nd card's border ${b2}`);
  await choose("1440", 'section[data-name="Hero"]', "section.section");
  const hero = await shown();
  const heroOk = hero === "color-bg (1 use) | color-surface (1 use) | color-accent (1 use)";
  check(heroOk, `Hero at 1440 (its gradient's stops, its a.btn's --btn-bg; the h1's and p's from classes) → ${hero}`);
  await js("document.activeElement?.blur()");
  const steps = [];
  for (let i = 0; i < 2; i++) {
    const [v, before] = [await frames(versions), read()];
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    for (const t0 = Date.now(); read() === before && Date.now() - t0 < 5000; ) await wait(20);
    await settle(v);
    steps.push(read());
  }
  const back = steps[0] === html1 && steps[1] === html0 && read() === readFileSync(join(original, page), "utf8");
  const problems = lint(root);
  check(back && !problems.length, `Ctrl+Z → the batch ${steps[0] === html1 ? "undone in one step" : "NOT ONE STEP"} · Ctrl+Z → ${page} ${back ? "as the original" : "DIFFERENT"} · lint ${problems.length ? JSON.stringify(problems).slice(0, 200) : "empty"}`);
  console.log(`colors: ${page}\n${log.join("\n")}\ncolors: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await t.pick();
}
