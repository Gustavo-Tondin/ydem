// gesture · --modes
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait } from "./helpers.js";

export default async function modes(t) {
  const { click, frames, js, original, png, root, selected, send, settled, until, win } = t;
  // Variables in collections and a container in a mode (D20) on index.html (site-formato). The
  // table (Styles tab): Escuro's --color-bg = 1 line of tokens.css; + = the mode "sepia" (3
  // modes); + of Collections = "app", New variable --acento, the mode "jott" and its --acento,
  // each one step. Then on the 1440: #cards in Escuro by Appearance › Modes (+, mode, Escuro) = 1
  // line of the page, its 1st card follows (its border Escuro's surface), the page's Bloco alto
  // stays Claro's; the 1st card set back to Claro (its border Claro's, the variables measured on
  // the body, #cards and the card); #cards in jott of app too: --acento jott inside, tonda
  // outside; Layers: "Escuro · Jott" on #cards, "Claro" on the card; − on the card = Auto (Escuro
  // again). The inherited text colour (a card's title, which declares none) follows the mode: each
  // mode's rule declares `color: var(--color-text)` (D8; an inherited colour arrives computed,
  // docs/platform-gotchas.md), and + copies it into the new mode. Ctrl+Z × 10 = the files as at the start, lint empty.
  const [page, file] = ["index.html", "tokens.css"];
  if (!readFileSync(join(root, file), "utf8").includes(':root, [data-mode="claro"]')) throw new Error("--modes needs site-formato");
  await settled();
  const read = (f) => readFileSync(join(root, f), "utf8");
  const both = () => read(file) + read(page);
  const start = { css: read(file), html: read(page) };
  const changed = (a, b) => b.split("\n").filter((l) => !a.split("\n").includes(l)).map((l) => l.trim());
  const F = `fs.findLast(({ f }) => f.dataset.src === "${page}" && f.dataset.width === "1440")`;
  const at = (q) => js(`(() => { const e = ${q}; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const q = (s) => `document.querySelector(${JSON.stringify(s)})`;
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} · ${good ? "ok" : "WRONG"}`), (ok &&= good));
  // A step: `act`, then the files changed and the frames settled (a second apart: one undo step each).
  const step = async (act) => {
    const before = both();
    await act();
    for (const t0 = Date.now(); both() === before; await wait(20))
      if (Date.now() - t0 > 8000) throw new Error(`--modes: nothing written; the panel says: ${await js(`[...document.querySelectorAll(".vars__failed, .style__note--failed, .is-failed")].map((e) => e.textContent || e.title).join(" | ")`)}`);
    await settled();
    await wait(1100);
    return before;
  };
  // Text into the field `sel` (focused by a click, its text selected), then Enter.
  const type = async (sel, text, enter = true) => {
    click(await at(q(sel)));
    await wait(60);
    await js("document.activeElement.select()");
    await win.webContents.insertText(text);
    await wait(30);
    // keyDown, char and keyUp, as a real key: the char is what submits a form.
    if (enter) for (const type of ["keyDown", "char", "keyUp"]) send({ type, keyCode: type === "char" ? "\r" : "Return" });
  };
  const deselect = async () => {
    await js("document.activeElement?.blur()");
    for (let i = 0; i < 12 && (await selected()); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(30);
  };
  // The element of `css` at 1440 by Ctrl + click 8 px inside its corner, then Escape × `up` to its parents.
  const choose = async (css, label, up = 0) => {
    await deselect();
    const p = await frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(css)}).getBoundingClientRect();
      return { x: Math.round(r.left + (b.left + 6) * z), y: Math.round(r.top + (b.top + 6) * z) }; })(${F})`);
    click(p, 1, ["control"]);
    await wait(150);
    for (let i = 0; i < up; i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(80);
    const sel = await selected();
    if (!sel?.label.startsWith(label)) throw new Error(`--modes: ${label} not selected (${sel?.label})`);
    await until(`document.querySelector(".style")?.dataset.for === ${JSON.stringify(`${page}|1440|${sel.selector}`)} && ${q(".style [data-mode-add]")}`);
    await wait(300);
  };
  // Appearance › Modes: + then the collection then the mode, or the row's field then the mode.
  const setMode = async (collection, mode, row = false) =>
    step(async () => {
      click(await at(q(row ? `.style [data-mode-row="${collection}"] .style__mode-pick` : ".style [data-mode-add]")));
      await until(q(".modes-list"));
      if (!row) click(await at(q(`.modes-list [data-pick-collection="${collection}"]`))), await until(q(`.modes-list [data-pick="${mode}"]`));
      click(await at(q(`.modes-list [data-pick="${mode}"]`)));
    });
  const prop = (sel, name) => frames(`getComputedStyle(${F}.d.querySelector(${JSON.stringify(sel)})).getPropertyValue(${JSON.stringify(name)}).trim()`);
  const bg = (sel) => frames(`getComputedStyle(${F}.d.querySelector(${JSON.stringify(sel)})).backgroundColor`);
  const color = (sel) => frames(`getComputedStyle(${F}.d.querySelector(${JSON.stringify(sel)})).color`);
  const border = (sel) => frames(`getComputedStyle(${F}.d.querySelector(${JSON.stringify(sel)})).borderTopColor`);

  // The table.
  await deselect();
  click(await at(`[...document.querySelectorAll(".panel__tab")].find((b) => b.textContent === "Assets")`));
  await until(q("nav.panel [data-table]"));
  click(await at(q("nav.panel [data-table]")));
  await until(q(".vars [data-cell]"));
  const head = await js(`[...document.querySelectorAll(".vars__th")].map((e) => e.textContent.trim()).filter(Boolean).join(" | ")`);
  check(head === "Name | ClaroDefault | Escuro", `table → collection ${await js(`${q(".vars__title")}.textContent`)} · columns ${head}`);
  let before = await step(() => type('.vars [data-cell="--color-bg|escuro"]', "#000000"));
  check(changed(before, both()).join() === "--color-bg: #000000;", `Escuro's color-bg #000000 → ${changed(before, both()).join(" | ")}`);
  before = await step(async () => (click(await at(q(".vars [data-new-mode]"))), await until(q('.vars [aria-label="Mode name"]')), await type('.vars [aria-label="Mode name"]', "sepia")));
  const sub = await js(`${q(".vars__sub")}.textContent`);
  const sepia = read(file).match(/\[data-mode="sepia"\] \{[^}]*\}/)?.[0].replace(/\s+/g, " ");
  check(changed(before, both()).join() === '[data-mode="sepia"] {' && sepia === '[data-mode="sepia"] { color: var(--color-text); }' && sub === "3 modes", `+ mode "sepia" → ${sepia} · ${sub}`);
  await step(async () => (click(await at(q(".vars [data-new-collection]"))), await until(q('.vars [aria-label="Collection name"]')), await type('.vars [aria-label="Collection name"]', "app")));
  await until(`${q(".vars__title")}.textContent.startsWith("app")`);
  await step(async () => {
    click(await at(q(".vars [data-new-variable]")));
    await until(q('.vars [aria-label="Variable name"]'));
    await type('.vars [aria-label="Variable name"]', "acento", false);
    await type('.vars [name="value"]', "#e8542f");
  });
  await step(async () => (click(await at(q(".vars [data-new-mode]"))), await until(q('.vars [aria-label="Mode name"]')), await type('.vars [aria-label="Mode name"]', "jott")));
  await until(q('.vars [data-cell="--acento|jott"]'));
  await step(() => type('.vars [data-cell="--acento|jott"]', "#2e61d9"));
  const app = read(file).match(/\n {4}:root, \[data-app="mode-1"\] \{[^}]*\}\n\n {4}\[data-app="jott"\] \{[^}]*\}/)?.[0].replace(/\s+/g, " ").trim();
  check(app === ':root, [data-app="mode-1"] { --acento: #e8542f; } [data-app="jott"] { --acento: #2e61d9; }', `collection app, --acento, mode jott → ${app}`);
  await png("smoke-modes-table.png");
  click(await at(q('.vars [aria-label="Close"]')));
  await until(`!${q(".vars")}`);
  click(await at(`[...document.querySelectorAll(".panel__tab")].find((b) => b.textContent === "Layers")`));
  await wait(200);

  // A container in a mode; its children follow until one picks its own.
  await choose("#cards > .card", "section.section", 1);
  const html1 = read(page);
  await setMode("mode", "escuro");
  const line = changed(html1, read(page));
  // Colours each element resolves itself: the page's "Bloco alto" (background var(--color-surface))
  // and the 1st card's border (.card's --card-border: var(--color-surface)).
  // And the colour the cards' titles inherit (D8): Escuro's text inside, Claro's outside.
  const [page0, card0] = [await bg('[data-name="Bloco alto"]'), await border("#cards > .card")];
  const text0 = [await color("#cards > .card h2"), await color('[data-name="Bloco alto"]')];
  check(line.length === 1 && line[0].includes('id="cards" data-name="Cards" data-mode="escuro"') && card0 === "rgb(44, 42, 46)" && page0 === "rgb(212, 207, 201)" && text0.join(" ") === "rgb(241, 237, 233) rgb(27, 26, 28)",
    `#cards in Escuro → ${line.join(" | ")} · its 1st card's border ${card0}, title's text ${text0[0]} · the page's Bloco alto ${page0}, its text ${text0[1]}`);
  await choose("#cards > .card", "article.card");
  await setMode("mode", "claro");
  const three = [await prop("body", "--color-text"), await prop("#cards", "--color-text"), await prop("#cards > .card", "--color-text"), await border("#cards > .card"), await color("#cards > .card h2"), await color("#cards > .card:nth-of-type(3) h2")];
  check(three.join(" ") === "#1b1a1c #f1ede9 #1b1a1c rgb(212, 207, 201) rgb(27, 26, 28) rgb(241, 237, 233)", `the 1st card back to Claro → color-text: page ${three[0]} · #cards ${three[1]} · the card ${three[2]} · its border ${three[3]} · its title's text ${three[4]}, the 3rd card's ${three[5]}`);
  await choose("#cards > .card", "section.section", 1);
  await setMode("app", "jott");
  const acc = [await prop("#cards > .card", "--acento"), await prop("body", "--acento")];
  const own = await js(`[...document.querySelectorAll('.style [data-mode-row]')].map((r) => r.dataset.modeRow + " " + r.querySelector(".style__mode-name").textContent).join(", ")`);
  check(acc.join(" ") === "#2e61d9 #e8542f" && own === "mode Escuro, app Jott" && read(page).includes('data-mode="escuro" data-app="jott"'),
    `#cards in jott of app too → --acento inside ${acc[0]}, outside ${acc[1]} · Modes: ${own}`);
  const layers = await js(`[...document.querySelectorAll(".layers__mode")].map((e) => e.textContent.trim()).join(" | ")`);
  check(layers.includes("Escuro · Jott") && layers.includes("Claro"), `Layers → ${layers}`);
  await png("smoke-modes.png");
  await choose("#cards > .card", "article.card");
  await step(async () => click(await at(q('.style [data-mode-auto="mode"]'))));
  check(!read(page).includes('data-mode="claro"') && (await border("#cards > .card")) === "rgb(44, 42, 46)", `− on the card (Auto) → it follows #cards: border ${await border("#cards > .card")}`);

  // Every step undone.
  await deselect();
  for (let i = 0; i < 10; i++) {
    const was = both();
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    for (const t0 = Date.now(); both() === was && Date.now() - t0 < 5000; ) await wait(20);
    await settled();
    await wait(150);
  }
  const back = read(file) === start.css && read(page) === start.html && read(file) === readFileSync(join(original, file), "utf8");
  const problems = lint(root);
  check(back && !problems.length, `Ctrl+Z × 10 → ${file} and ${page} ${back ? "as at the start" : "DIFFERENT"} · lint ${problems.length ? JSON.stringify(problems).slice(0, 200) : "empty"}`);
  console.log(`modes: ${page}\n${log.join("\n")}\nmodes: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await t.pick();
}
