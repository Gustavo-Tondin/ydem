// model · --token-field
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait } from "./helpers.js";

export default async function tokenField(t) {
  const { click, frames, js, original, painted, png, root, selected, send, settled, until, win } = t;
  // A field that shows a token (D1/D15), on the <p style="margin: 1rem 0"> of the "Bloco alto" of
  // index.html (site-formato), widest frame: "font-text" typed in Family = font-family:
  // var(--font-text) in the <style>@scope that takes the style="" in (the field shows the token
  // now); a family typed then = the violet ring and "Changes font-text", Enter = 1 line of :root in
  // tokens.css, the body of the 10 frames in it, the field still font-text; Detach, the list's 1st
  // row = 1 line of the page with the family; "color-surface" in Color, then with the mode escuro a
  // color typed = "Changes color-surface · Escuro" and 1 line of [data-mode="escuro"], :root's as it
  // was; Ctrl+Z ×5, one each, to the original files.
  const [page, file, Q] = ["index.html", "tokens.css", 'section[data-name="Bloco alto"] > p'];
  if (!readFileSync(join(root, page), "utf8").includes('<p style="margin: 1rem 0">')) throw new Error("--token-field needs site-formato");
  await settled();
  const read = (f = file) => readFileSync(join(root, f), "utf8");
  const [css0, html0] = [read(), read(page)];
  const delta = (before, f = file) => [read(f).split("\n").filter((l) => !before.split("\n").includes(l)), before.split("\n").filter((l) => !read(f).split("\n").includes(l))].map((x) => x.map((l) => l.trim()).join(" | ")).join(" ← ");
  const versions = "fs.map(({ f }) => f.dataset.version).join()";
  const settle = async (v) => (await until(`${versions} !== ${JSON.stringify(v)}`, 8000), await settled(), await wait(1100));
  const at = (q) => js(`(() => { const e = ${q}; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const W = await frames(`Math.max(...fs.filter(({ f }) => f.dataset.src === "${page}").map(({ f }) => +f.dataset.width))`);
  const F = `fs.findLast(({ f }) => f.dataset.src === "${page}" && f.dataset.width === "${W}")`;
  // The frame is the window's height and scrolls inside: the <p> brought into it first.
  const point = await frames(`(({ f, d, w }) => { const e = d.querySelector(${JSON.stringify(Q)}); w.scrollTo(0, e.getBoundingClientRect().top + w.scrollY - 200);
    const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = e.getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + b.width / 2) * z), y: Math.round(r.top + (b.top + b.height / 2) * z) }; })(${F})`);
  const field = (prop) => `document.querySelector('.style [data-prop="${prop}"]')`;
  const shows = (prop) => js(`[${field(prop)}.value, !!${field(prop)}.closest(".style__field").querySelector(".style__var.is-on")].join(" ")`);
  const ring = (prop) => js(`[${field(prop)}.closest(".style__field").classList.contains("is-token"), document.querySelector(".style .style__token-line")?.textContent.trim() ?? "no line"].join(" · ")`);
  const all = (expr) => frames(`[...new Set(fs.map(({ d, w }) => ${expr}))].join(" / ")`);
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} ${good ? "ok" : "WRONG"}`), (ok &&= good));
  const type = async (prop, text) => {
    click(await at(field(prop)));
    await wait(50);
    await js("document.activeElement.select()");
    await win.webContents.insertText(text);
    await painted();
  };
  const enter = async () => {
    const [v, css, html] = [await frames(versions), read(), read(page)];
    send({ type: "keyDown", keyCode: "Return" });
    await settle(v);
    return [delta(css), delta(html, page)];
  };
  const theme = async (value) => {
    const v = await frames(versions);
    await js(`(() => { const s = document.querySelector('nav.panel [data-mode-pick="mode"]'); s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    await until(`${versions} !== ${JSON.stringify(v)}`);
    await wait(400);
  };

  await js("document.activeElement?.blur()");
  click(point, 1, ["control"]);
  await wait(150);
  for (let i = 0; i < 8 && (await selected())?.label !== "p"; i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(50);
  const sel = await selected();
  if (sel?.label !== "p") throw new Error(`--token-field: the <p> not selected (${sel?.label})`);
  await until(`document.querySelector(".style")?.dataset.for === ${JSON.stringify(`${page}|${W}|${sel.selector}`)} && ${field("font-family")}`);
  await wait(300);
  await type("font-family", "font-text");
  const [c1, h1] = await enter();
  // The <p> named on its first touch (D5).
  const moved = read(page).includes(`<p data-name="Text 1"><style>@scope { :scope { margin: 1rem 0; font-family: var(--font-text); } }</style>Altura`) && !read(page).includes("<p style=");
  check(c1 === " ← " && moved && h1.split(" ← ").every((x) => !x.includes(" | ")) && (await shows("font-family")) === "font-text true",
    `"font-text" in Family → ${page} ${h1} · ${file} ${c1 === " ← " ? "as it was" : c1} · field "${await shows("font-family")}"`);
  const html1 = read(page);
  await type("font-family", "Verdana, sans-serif");
  const typing = await ring("font-family");
  await js(`${field("font-family")}.scrollIntoView({ block: "center" })`);
  await png("smoke-token-field.png");
  const [d1, p1] = await enter();
  const bodies = await all(`w.getComputedStyle(d.body).fontFamily`);
  const n = await frames(`fs.filter(({ d, w }) => w.getComputedStyle(d.body).fontFamily === "Verdana, sans-serif").length`);
  check(typing === "true · Changes font-text" && d1 === "--font-text: Verdana, sans-serif; ← --font-text: system-ui, sans-serif;" && p1 === " ← " && n === 10 && (await shows("font-family")) === "font-text true" && (await ring("font-family")) === "false · no line",
    `"Verdana, sans-serif" typed → ${typing} · Enter → ${d1} · ${page} ${p1 === " ← " ? "as it was" : p1} · body ${bodies} in ${n}/10 · field "${await shows("font-family")}"`);
  const css1 = read();
  click(await at(`${field("font-family")}.closest(".style__field").querySelector(".style__var")`));
  await until('document.querySelector(".style__suggest--tokens .style__option")', 40000);
  const first = await js('(() => { const o = document.querySelector(".style__suggest--tokens .style__option"); return [o.classList.contains("is-detach"), o.querySelector(".style__option-name").textContent, o.querySelector(".style__hint")?.textContent].join(" · "); })()');
  await png("smoke-token-detach.png");
  const v2 = await frames(versions);
  click(await at('document.querySelector(".style__suggest--tokens .style__option.is-detach")'));
  await settle(v2);
  const d2 = delta(html1, page);
  check(first === "true · Detach · Verdana, sans-serif" && d2 === `<p data-name="Text 1"><style>@scope { :scope { margin: 1rem 0; font-family: Verdana, sans-serif; } }</style>Altura de sobra para testar a rolagem antes e depois de gravar.</p> ← <p data-name="Text 1"><style>@scope { :scope { margin: 1rem 0; font-family: var(--font-text); } }</style>Altura de sobra para testar a rolagem antes e depois de gravar.</p>`
    && read() === css1 && (await shows("font-family")) === "Verdana, sans-serif false",
    `the list's 1st row "${first}" → ${d2} · ${file} ${read() === css1 ? "as it was" : "CHANGED"} · field "${await shows("font-family")}"`);
  const html2 = read(page);
  // color-surface: one the mode redefines (color-text is the body's already: typed, nothing to write).
  await type("color", "color-surface");
  const [, h3] = await enter();
  check(h3.includes("font-family: Verdana, sans-serif; color: var(--color-surface); }") && (await shows("color")) === "color-surface true", `"color-surface" in Color → ${h3.split(" ← ")[0]} · field "${await shows("color")}"`);
  const html3 = read(page);
  // The mode from the Assets tab (the right panel is the selection's).
  click(await at(`[...document.querySelectorAll(".panel__tab")].find((b) => b.textContent === "Assets")`));
  await wait(200);
  await theme("escuro");
  await type("color", "#eeeeee");
  const typing3 = await ring("color");
  const [d3, p3] = await enter();
  const colors = await frames(`getComputedStyle(${F}.d.querySelector(${JSON.stringify(Q)})).color`);
  check(typing3 === "true · Changes color-surface · Escuro" && d3 === "--color-surface: #eeeeee; ← --color-surface: #2c2a2e;" && p3 === " ← " && read().includes(":root, [data-mode=\"claro\"] {\n        color: var(--color-text);\n        --color-bg: #f1ede9;\n        --color-surface: #d4cfc9;\n        --color-text: #1b1a1c;") && colors === "rgb(238, 238, 238)",
    `mode escuro, "#eeeeee" in Color → ${typing3} · Enter → ${d3} · ${page} ${p3 === " ← " ? "as it was" : p3} · the <p> ${colors}`);
  await theme("claro");
  click(await at(`[...document.querySelectorAll(".panel__tab")].find((b) => b.textContent === "Layers")`));
  await js("document.activeElement?.blur()");
  const steps = [];
  for (let i = 0; i < 5; i++) {
    const [v, before] = [await frames(versions), read() + read(page)];
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    for (const t0 = Date.now(); read() + read(page) === before && Date.now() - t0 < 5000; ) await wait(20);
    await settle(v);
    steps.push([read(), read(page)]);
  }
  const want = [[css1, html3], [css1, html2], [css1, html1], [css0, html1], [css0, html0]];
  const each = steps.map((s, i) => s[0] === want[i][0] && s[1] === want[i][1]);
  const back = [file, page].every((f) => read(f) === readFileSync(join(original, f), "utf8"));
  const problems = lint(root);
  check(each.every(Boolean) && back && !problems.length, `Ctrl+Z ×5 → ${each.map((x) => (x ? "back" : "WRONG")).join(" ")} · ${back ? "the original" : "DIFFERENT"} · lint ${problems.length ? JSON.stringify(problems).slice(0, 200) : "empty"}`);
  await frames(`${F}.w.scrollTo(0, 0)`);
  console.log(`token-field: ${file}\n${log.join("\n")}\ntoken-field: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await t.pick();
}
