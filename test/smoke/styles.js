// gesture · --styles
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/format.js";
import { wait } from "./helpers.js";

export default async function styles(t) {
  const { click, frames, js, original, out, painted, png, root, selected, send, settled, until, win } = t;
  // The Styles (D17, D24) on index.html (site-formato), the 1st .card__text given a size of its own
  // on disk first: + of Typography's Style list = "body-text" (the size and line height out of the
  // element into styles.css, one step); applied to the 2nd and 3rd .card__text from the list;
  // edited in the Styles tab (Size 1.25rem = the three at 20px); the 1st's own 1.5rem at 1440, then
  // emptied at 768 = revert-layer there, the Style's 20px at 768 only (360 keeps the 1.5rem); Detach on the 2nd = its
  // own values, the same size; Fluid 1.5rem at 1440, 1rem at 360 = the 3rd at 24px and 16px;
  // Ctrl+Z × 9 = the files as before the first step.
  const page = "index.html";
  if (!readFileSync(join(root, page), "utf8").includes('<p class="card__text">Cor, fonte, raio e transição moram no :root.</p>')) throw new Error("--styles needs site-formato");
  const read = (f = page) => readFileSync(join(root, f), "utf8");
  const all = `fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(page)})`;
  const F = (w) => `${all}.findLast(({ f }) => f.dataset.width === "${w}")`;
  const at = (q) => js(`(() => { const e = ${q}; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} · ${good ? "ok" : "WRONG"}`), (ok &&= good));
  const size = (w, i) => frames(`getComputedStyle(${F(w)}.d.querySelectorAll(".card__text")[${i}]).fontSize`);
  const sizes = async (i) => (await Promise.all(["1440", "768", "360"].map((w) => size(w, i)))).join(" ");
  // The step's write: run `act`, wait for the page or styles.css to change (a sheet alone moves
  // no frame's version), then for the frames.
  const step = async (act) => {
    const before = read() + read("styles.css");
    await act();
    for (const t0 = Date.now(); read() + read("styles.css") === before; await wait(20))
      if (Date.now() - t0 > 8000) throw new Error(`--styles: nothing written; the panel says: ${await js(`[...document.querySelectorAll(".styles-list__failed, .style__note--failed, .is-failed")].map((e) => e.textContent || e.title).join(" | ")`)}`);
    await settled();
    await wait(1100);
  };
  const deselect = async () => {
    await js("document.activeElement?.blur()");
    for (let i = 0; i < 12 && (await selected()); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(30);
  };
  // The `i`th .card__text at width `w`: Ctrl + click, the panel read.
  const choose = async (w, i) => {
    await deselect();
    const p = await frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelectorAll(".card__text")[${i}].getBoundingClientRect();
      return { x: Math.round(r.left + (b.left + 8) * z), y: Math.round(r.top + (b.top + b.height / 2) * z) }; })(${F(w)})`);
    click(p, 1, ["control"]);
    await wait(150);
    const sel = await selected();
    if (!sel?.label.startsWith("p.card__text") || `${sel.width}` !== w) throw new Error(`--styles: .card__text ${i} at ${w} not selected (${sel?.label} at ${sel?.width})`);
    await until(`document.querySelector(".style")?.dataset.for === ${JSON.stringify(`${page}|${w}|${sel.selector}`)} && document.querySelector('.style [data-styles="Typography"]')`);
    await wait(300);
  };
  const type = async (q, text) => {
    click(await at(`document.querySelector(${JSON.stringify(q)})`));
    await wait(50);
    await js("document.activeElement.select()");
    if (text) await win.webContents.insertText(text);
    else send({ type: "keyDown", keyCode: "Backspace" });
    await painted();
    send({ type: "keyDown", keyCode: "Return" });
  };
  const typography = async () => {
    if (await js(`document.querySelector(".style [data-typography]").dataset.typography === "closed"`)) click(await at(`document.querySelector('.style [data-typography] .style__fold')`)), await wait(100);
  };

  // The 1st .card__text with a size of its own, on disk (as the AI would write it).
  writeFileSync(join(root, page), read().replace('<p class="card__text">Cor, fonte', '<p class="card__text"><style>@scope { :scope { font-size: 1.125rem; line-height: 1.5; } }</style>Cor, fonte'));
  await until(`${all}.every(({ d }) => d.querySelector(".card__text > style"))`, 8000);
  await settled();
  await wait(1100);
  const [html0, css0] = [read(), read("styles.css")];

  // Create from the selection.
  await choose("1440", 0);
  await typography();
  click(await at(`document.querySelector('.style [data-styles="Typography"]')`));
  await until(`document.querySelector(".styles-list")`);
  click(await at(`document.querySelector('.styles-list [aria-label="Create Style"]')`));
  await until(`document.querySelector('.styles-list [aria-label="Style name"]')`);
  const named = await js(`document.querySelector('.styles-list [aria-label="Style name"]').value`);
  await js(`(() => { const i = document.querySelector('.styles-list [aria-label="Style name"]'); i.focus(); i.select(); })()`);
  await win.webContents.insertText("body-text");
  await png("smoke-styles-create.png");
  await step(async () => click(await at(`document.querySelector(".styles-list__create")`)));
  const css1 = read("styles.css");
  const created = css1.includes("    .body-text {\n        font-size: 1.125rem;\n        line-height: 1.5;\n    }\n}\n") && read().includes('<p class="card__text body-text">Cor, fonte') && !read().includes("font-size: 1.125rem");
  check(created && (await sizes(0)) === "18px 18px 18px", `create "body-text" (the name offered: "${named}") → styles.css .body-text, the class on, the <style> gone · ${await sizes(0)}`);

  // Apply to the 2nd and 3rd from the list.
  for (const i of [1, 2]) {
    await choose("1440", i);
    await typography();
    click(await at(`document.querySelector('.style [data-styles="Typography"]')`));
    await until(`document.querySelector('.styles-list [data-style="body-text"]')`);
    await step(async () => click(await at(`document.querySelector('.styles-list [data-style="body-text"]')`)));
  }
  const applied = (read().match(/class="card__text body-text"/g) ?? []).length;
  check(applied === 3 && (await sizes(1)) === "18px 18px 18px" && (await js(`!!document.querySelector('.style [data-applied="body-text"]')`)), `apply to the 2nd and 3rd → ${applied} with the class, the panel names it · 2nd ${await sizes(1)}`);

  // Edit in the Styles tab: the three follow.
  await deselect();
  click(await at(`[...document.querySelectorAll('.panel__tab')].find((b) => b.textContent === "Styles")`));
  await until(`document.querySelector('[data-style-row="body-text"]')`);
  click(await at(`document.querySelector('[data-style-row="body-text"]')`));
  await until(`document.querySelector('[data-style-edit="body-text"] [data-style-prop="font-size"]')`);
  await png("smoke-styles-edit.png");
  await step(() => type('[data-style-edit="body-text"] [data-style-prop="font-size"]', "1.25rem"));
  const three = (await Promise.all([0, 1, 2].map(sizes))).join(" | ");
  check(three === Array(3).fill("20px 20px 20px").join(" | "), `Size 1.25rem in the Style → the three: ${three}`);

  // The 1st's own size at the source, none of its own at 768: the Style's there and below.
  await choose("1440", 0);
  await typography();
  await step(() => type(".style [data-prop=\"font-size\"]", "1.5rem"));
  await choose("768", 0);
  await typography();
  await step(() => type(".style [data-prop=\"font-size\"]", ""));
  const own = read().match(/<p class="card__text body-text"><style>[\s\S]*?<\/style>/)?.[0] ?? "";
  check(own.includes(":scope { font-size: 1.5rem; }") && own.includes("@media (540px < width <= 768px) { :scope { font-size: revert-layer; } }") && (await sizes(0)) === "24px 20px 24px",
    `1st: 1.5rem at 1440, emptied at 768 → ${own.replace(/\s+/g, " ")} · ${await sizes(0)}`);

  // Detach on the 2nd: its own values, the same size, the class off.
  await choose("1440", 1);
  await typography();
  await step(async () => click(await at(`document.querySelector('.style [data-applied="body-text"] [data-detach]')`)));
  const second = [...read().matchAll(/<p class="card__text[^"]*">(<style>[^<]*<\/style>)?A variante/g)][0]?.[0] ?? "";
  check(second.startsWith('<p class="card__text"><style>') && second.includes("font-size: 1.25rem; line-height: 1.5;") && (await sizes(1)) === "20px 20px 20px", `Detach on the 2nd → ${second.replace(/\s+/g, " ")} · ${await sizes(1)}`);

  // Fluid in the Style: 1.5rem at 1440, 1rem at 360.
  await deselect();
  click(await at(`[...document.querySelectorAll('.panel__tab')].find((b) => b.textContent === "Styles")`));
  click(await at(`document.querySelector('[data-style-row="body-text"]')`));
  await until(`document.querySelector('[data-style-edit="body-text"] [data-fluid]')`);
  click(await at(`document.querySelector('[data-style-edit="body-text"] [data-fluid]')`));
  await until(`document.querySelector('[data-fluid-row="1"] input')`);
  await step(() => type('[data-fluid-row="0"] input', "1.5rem"));
  await step(() => type('[data-fluid-row="1"] input', "1rem"));
  await png("smoke-styles-fluid.png");
  const rule = read("styles.css").match(/\.body-text \{[^}]*\}/)?.[0] ?? "";
  const third = await sizes(2);
  const near = (px, want) => Math.abs(parseFloat(px) - want) < 0.05; // the clamp()'s 4 decimals: under 0.01 px off
  check(/font-size: clamp\(1rem, [\d.]+rem \+ [\d.]+vw, 1\.5rem\)/.test(rule) && near(third.split(" ")[0], 24) && near(third.split(" ")[2], 16), `Fluid 1.5rem at 1440, 1rem at 360 → ${rule.replace(/\s+/g, " ")} · 3rd ${third}`);

  // Ctrl+Z, step by step, back to the files before the first step.
  await deselect();
  let n = 0;
  for (; n < 14 && (read() !== html0 || read("styles.css") !== css0); n++) {
    const before = read() + read("styles.css");
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    for (const t0 = Date.now(); read() + read("styles.css") === before && Date.now() - t0 < 3000; ) await wait(20);
    if (read() + read("styles.css") === before) break;
    await settled();
    await wait(1100);
  }
  const back = read() === html0 && read("styles.css") === css0;
  const problems = lint(root);
  check(back && n === 9 && !problems.length, `Ctrl+Z × ${n} → ${back ? "the files as before" : "DIFFERENT"} · lint ${problems.length ? JSON.stringify(problems).slice(0, 200) : "empty"}`);
  check(read("styles.css") === readFileSync(join(original, "styles.css"), "utf8"), "styles.css as the fixture's");
  console.log(`styles: ${page}\n${log.join("\n")}\nstyles: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await t.pick();
}
