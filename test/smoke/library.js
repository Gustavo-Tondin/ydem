// model · --library
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait, wrote } from "./helpers.js";

export default async function library(t) {
  const { click, frames, js, original, out, painted, png, root, selected, send, settled, until, win } = t;
  // Variables and modes on site-formato (D20): with nothing selected the right panel is gone (D6 of
  // uxui-2) and the Assets tab lists the variables by collection (mode: 12 of its 13, "Show all"); --color-accent typed there = 1 line
  // of its default rule, every frame computes it; the collection's picker on Escuro = data-mode on the <html> of the 10 frames, the body's background dark in
  // all, the disk as it was, the list showing the mode's values; --color-surface typed then = 1
  // line of [data-mode="escuro"]; the mode holds over a reload; Claro (the default) takes it off; the Styles
  // tab shows the same list; the 2nd .card's Selection colors = its own color-accent (the 1st,
  // whose colors come from .card and the body, lists none); Ctrl+Z ×4 (the reload's writes too)
  // = the original files.
  const [page, file] = ["index.html", "tokens.css"];
  if (!readFileSync(join(root, file), "utf8").includes('[data-mode="escuro"]')) throw new Error("--library needs site-formato");
  await settled();
  const read = (f = file) => readFileSync(join(root, f), "utf8");
  const [orig, html, start] = [read(), read(page), join(out, "library-start.css")];
  writeFileSync(start, orig);
  const numstat = () => wrote(join(root, file), { from: start }).lines;
  // What a step left in the file, against its text at the start: `lines` its numstat, `has` what it holds now.
  const inFile = (lines, has) => wrote(join(root, file), { from: start, lines, has }).ok;
  const changed = () => read().split("\n").filter((l) => !orig.split("\n").includes(l)).map((l) => l.trim()).join(" | ");
  const versions = "fs.map(({ f }) => f.dataset.version).join()";
  const settle = async (v) => (await until(`${versions} !== ${JSON.stringify(v)}`, 8000), await settled(), await wait(1100));
  const at = (q) => js(`(() => { const e = ${q}; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} ${good ? "ok" : "WRONG"}`), (ok &&= good));
  const rows = (panel) => js(`[...document.querySelectorAll("${panel} .tokens [data-collection]")].map((g) => g.dataset.collection + " " + g.querySelectorAll("[data-token]").length).join(", ")`);
  const type = async (panel, token, text) => {
    const v = await frames(versions);
    click(await at(`document.querySelector('${panel} .tokens [data-token="${token}"]')`));
    await wait(50);
    await js("document.activeElement.select()");
    await win.webContents.insertText(text);
    await painted();
    send({ type: "keyDown", keyCode: "Return" });
    await settle(v);
  };
  const all = (expr) => frames(`fs.map(({ d, w }) => ${expr}).join()`);
  const n = await frames("fs.length");
  const every = (v) => Array(n).fill(v).join();
  const mode = async (value) => {
    const v = await frames(versions);
    await js(`(() => { const s = document.querySelector('[data-mode-pick="mode"]'); s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    await until(`${versions} !== ${JSON.stringify(v)}`);
    await wait(400);
  };
  const bgs = () => frames(`[...new Set(fs.map(({ w, d }) => w.getComputedStyle(d.body).backgroundColor))].join(" / ")`);
  const choose = async (q, i) => {
    await js("document.activeElement?.blur()");
    for (let k = 0; k < 12 && (await selected()); k++) send({ type: "keyDown", keyCode: "Escape" }), await wait(30);
    const p = await frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelectorAll(${JSON.stringify(q)})[${i}].getBoundingClientRect();
      return { x: Math.round(r.left + (b.left + 16) * z), y: Math.round(r.top + (b.top + 16) * z) }; })(fs.findLast(({ f }) => f.dataset.src === "${page}" && f.dataset.width === "1440"))`);
    click(p, 1, ["control"]);
    await until(`JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null")?.label.startsWith("article.card")`);
    const sel = await selected();
    await until(`document.querySelector(".style")?.dataset.for === ${JSON.stringify(`${page}|1440|${sel.selector}`)}`);
    await wait(600); // the Selection colors read the file after the panel
  };
  const colors = () => js(`[...document.querySelectorAll(".style [data-colors] [data-color]")].map((e) => e.querySelector("input").value).join(" | ")`);

  await js("document.activeElement?.blur()");
  for (let i = 0; i < 12 && (await selected()); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(30);
  const right = "nav.panel"; // the variables' list, in the Assets tab
  click(await at(`[...document.querySelectorAll(".panel__tab")].find((b) => b.textContent === "Assets")`));
  await until(`document.querySelector("${right} .tokens [data-collection]")`);
  const list = await rows(right);
  const gone = await js('document.querySelector(".panel--right").hidden');
  check(!(await selected()) && gone && list === "mode 12", `nothing selected → right panel ${gone ? "gone" : "SHOWN"} · Assets: ${list}`);
  await type(right, "--color-accent", "#3b5bdb");
  const accent = await all(`w.getComputedStyle(d.documentElement).getPropertyValue("--color-accent")`);
  check(inFile("1 1", [':root, [data-mode="claro"] {\n        color: var(--color-text);\n        --color-bg: #f1ede9;', "        --color-accent: #3b5bdb;\n"]) && accent === every("#3b5bdb"),
    `--color-accent #3b5bdb → ${numstat()} (${changed()}) · frames ${accent.split(",").filter((x) => x === "#3b5bdb").length}/${n}`);
  const disk = [read(), read(page), read("sobre.html")].join();
  await mode("escuro");
  const [on, dark, bgShown] = [await all(`d.documentElement.getAttribute("data-mode")`), await bgs(), await js(`document.querySelector('${right} [data-token="--color-bg"]').value`)];
  const same = [read(), read(page), read("sobre.html")].join() === disk;
  check(on === every("escuro") && dark === "rgb(27, 26, 28)" && same && bgShown === "#1b1a1c",
    `mode escuro → data-mode ${on.split(",").filter((x) => x === "escuro").length}/${n} · body ${dark} · disk ${same ? "as it was" : "CHANGED"} · --color-bg shows ${bgShown}`);
  await png("smoke-library.png");
  await type(right, "--color-surface", "#333333");
  check(inFile("2 2", ['[data-mode="escuro"] {\n        color: var(--color-text);\n        --color-bg: #1b1a1c;\n        --color-surface: #333333;', "        --color-surface: #d4cfc9;"]),
    `the mode's --color-surface #333333 → ${numstat()} (${changed()})`);
  const v1 = await frames(versions);
  writeFileSync(join(root, page), `${html}\n<!-- library -->\n`);
  await settle(v1);
  const kept = await all(`d.documentElement.getAttribute("data-mode") ?? "-"`);
  writeFileSync(join(root, page), html);
  await settle(await frames(versions));
  check(kept === every("escuro"), `reload of ${page} → data-mode ${kept.split(",").filter((x) => x === "escuro").length}/${n}`);
  await mode("claro");
  const [off, light] = [await all(`d.documentElement.getAttribute("data-mode") ?? "-"`), await bgs()];
  check(!off.includes("escuro") && light === "rgb(241, 237, 233)", `Claro → data-mode ${off.split(",").filter((x) => x === "escuro").length}/${n} · body ${light}`);
  click(await at(`[...document.querySelectorAll(".panel__tab")].find((b) => b.textContent === "Assets")`));
  await wait(200);
  const left = await rows("nav.panel");
  check(left === list, `Styles tab → ${left}`);
  click(await at(`[...document.querySelectorAll(".panel__tab")].find((b) => b.textContent === "Layers")`));
  await wait(200);

  await choose("#cards > .card", 1);
  const second = await colors();
  const marks = await js(`document.querySelectorAll(".style [data-colors] [data-color] .style__var.is-on").length`);
  await choose("#cards > .card", 0);
  const first = await js(`!!document.querySelector(".style [data-colors]")`);
  check(second === "color-accent" && marks === 1 && !first, `2nd .card Selection colors: ${second} · ${marks} variable mark · 1st .card (.card's border, the body's text) ${first ? "LISTS COLORS" : "none"}`);
  await js("document.activeElement?.blur()");
  // The reload's two outside writes of the page are steps too: 4 in all.
  for (let i = 0; i < 4; i++) {
    const [v, before] = [await frames(versions), [read(), read(page)].join()];
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    for (const t0 = Date.now(); [read(), read(page)].join() === before && Date.now() - t0 < 5000; ) await wait(20);
    await settle(v);
  }
  const back = [file, page].every((f) => read(f) === readFileSync(join(original, f), "utf8"));
  const problems = lint(root);
  check(back && !problems.length, `Ctrl+Z ×4 → ${file} and ${page} ${back ? "as the original" : "DIFFERENT"} (${numstat()}) · lint ${problems.length ? JSON.stringify(problems).slice(0, 200) : "empty"}`);
  console.log(`library: ${file}\n${log.join("\n")}\nlibrary: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await t.pick();
}
