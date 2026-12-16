// gesture · --components
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait } from "./helpers.js";

export default async function components(t) {
  const { click, frames, js, painted, png, root, selected, send, settled, until, win } = t;
  // Components 1 (D16) on index.html (site-formato): the <p> of "Bloco alto" (Ctrl + click, its
  // style="" margin) made a component by the + of the Components tab, "aviso" in "Avisos" (the page,
  // components.css with the margin, the group's page and the Components canvas, one step; the canvas
  // first in the list); its tile clicked with the h2 above it selected = a 2nd instance after it; Go to component = the
  // Components canvas with the main selected, in magenta; its Size 2rem = .aviso in
  // components.css and both instances at 32px; Ctrl+Z × 3 = the files as before, the group's page
  // and the canvas gone.
  const page = "index.html";
  const GROUP = ".ydem/components/avisos.html", CANVAS = ".ydem/canvas/components.html";
  const P = '<p style="margin: 1rem 0">Altura de sobra para testar a rolagem antes e depois de gravar.</p>';
  if (!readFileSync(join(root, page), "utf8").includes(P)) throw new Error("--components needs site-formato");
  const read = (f = page) => (existsSync(join(root, f)) ? readFileSync(join(root, f), "utf8") : null);
  const files = () => [page, "components.css", GROUP, CANVAS].map(read);
  const at = (q) => js(`(() => { const e = ${q}; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} · ${good ? "ok" : "WRONG"}`), (ok &&= good));
  const step = async (act) => {
    const before = files().join("\0");
    await act();
    for (const t0 = Date.now(); files().join("\0") === before; await wait(20))
      if (Date.now() - t0 > 8000) {
        await png("smoke-components-stuck.png");
        throw new Error(`--components: nothing written; the panel says: ${await js(`[...document.querySelectorAll(".style__note--failed, .is-failed, [role=status]")].map((e) => e.title || e.textContent).join(" | ")`)}`);
      }
    await settled();
    await wait(1100);
  };
  const deselect = async () => {
    await js("document.activeElement?.blur()");
    for (let i = 0; i < 12 && (await selected()); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(30);
  };
  const F1440 = `fs.find(({ f }) => f.dataset.src === "${page}" && f.dataset.width === "1440")`;
  // An element of the 1440 frame by a selector of its document: Ctrl + click on its left part.
  const choose = async (q, label) => {
    await deselect();
    const p = await frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, e = d.querySelector(${JSON.stringify(q)}); e.scrollIntoView({ block: "center" });
      const b = e.getBoundingClientRect(); return { x: Math.round(r.left + (b.left + 8) * z), y: Math.round(r.top + (b.top + b.height / 2) * z) }; })(${F1440})`);
    click(p, 1, ["control"]);
    await wait(150);
    const sel = await selected();
    if (!sel?.label.startsWith(label)) throw new Error(`--components: ${label} not selected (${sel?.label})`);
  };
  const tab = async (name) => {
    click(await at(`[...document.querySelectorAll(".panel__tab")].find((b) => b.textContent === "${name}")`));
    await wait(150);
  };
  const [html0, css0] = [read(), read("components.css")];

  // Create component from the selection.
  await choose("main > section:nth-of-type(3) p", "p");
  await tab("Components");
  click(await at(`document.querySelector("[data-create]")`));
  await until(`document.querySelector("[data-name-field]")`);
  const offered = await js(`document.querySelector("[data-name-field]").value`);
  await js(`(() => { const e = document.querySelector("[data-name-field]"); e.focus(); e.value = ""; e.dispatchEvent(new Event("input")); })()`);
  await win.webContents.insertText("aviso");
  click(await at(`document.querySelector("[data-group-field]")`));
  await js(`(() => { const e = document.querySelector("[data-group-field]"); e.focus(); e.value = ""; e.dispatchEvent(new Event("input")); })()`);
  await win.webContents.insertText("Avisos");
  await png("smoke-components-create.png");
  await step(async () => click(await at(`document.querySelector("[data-create-go]")`)));
  await until(`document.querySelector('[data-component="aviso"]')`);
  const html1 = read();
  const I = P.replace(' style="margin: 1rem 0"', ' class="aviso"');
  const made = html1.includes(I) && /\n    \.aviso \{\n        margin: 1rem 0;\n    \}\n/.test(read("components.css")) && read(GROUP)?.includes(`<div data-name="aviso">\n        ${I}\n    </div>`) && read(CANVAS)?.includes(`data-src="${GROUP}" data-widths="320"`);
  await tab("Layers");
  const first = await js(`document.querySelector(".panel__row--canvas")?.dataset.file`);
  await tab("Components");
  check(made && first === CANVAS && !lint(root).length, `Create component (offered "${offered}") "aviso" in Avisos → the class, .aviso { margin }, the row in ${GROUP}, a 320 frame; the canvas list starts with ${first}`);

  // Insert an instance: the tile's + (on hover), with the h2 above the <p> selected.
  await choose("main > section:nth-of-type(3) h2", "h2.h4");
  send({ type: "mouseMove", ...(await at(`document.querySelector('[data-component="aviso"] .components__thumb')`)) });
  await wait(200);
  await png("smoke-components-tile.png");
  await step(async () => click(await at(`document.querySelector('[data-component="aviso"] [data-insert]')`)));
  const html2 = read();
  const two = read().split(I).length - 1;
  const count = await js(`document.querySelector('[data-component="aviso"] .components__count')?.textContent`);
  check(two === 2 && count === "2", `the tile's + → ${two} instances in ${page}, the tile counts ${count}`);

  // Go to component: a click on the tile only marks it (the canvas stays); a double-click goes to the
  // Components canvas, the main selected in magenta.
  const tile = await at(`document.querySelector('[data-component="aviso"] [data-go]')`), file0 = await js(`document.querySelector('.panel__row--canvas[aria-current="true"]')?.dataset.file`);
  click(tile);
  await wait(400);
  const stayed = await js(`document.querySelector('.panel__row--canvas[aria-current="true"]')?.dataset.file`), marked = await js(`document.querySelector('[data-component="aviso"]').classList.contains("is-selected")`);
  check(stayed === file0 && marked, `one click on the tile → canvas ${stayed === file0 ? "kept" : `CHANGED to ${stayed}`}, tile ${marked ? "marked" : "NOT MARKED"}`);
  click(tile, 2);
  await until(`(() => { const s = JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null"); return s?.page === "${GROUP}" && s.label.startsWith("p.aviso"); })()`, 10000)
    .catch(async (e) => { await png("smoke-components-go-failed.png"); console.log(log.join("\n"), await selected(), await js(`[...document.querySelectorAll("iframe")].map((f) => f.dataset.src + " " + f.dataset.width).join(", ")`)); throw e; });
  const magenta = await js(`getComputedStyle(document.querySelector(".sel")).outlineColor`);
  const lit = await js(`document.querySelector('[data-component="aviso"]').classList.contains("is-selected")`);
  await tab("Layers");
  const row = await js(`getComputedStyle(document.querySelector('.layers__row[aria-selected="true"]')).color`);
  await png("smoke-components-go.png");
  check(lit && magenta === row && magenta !== "rgb(46, 97, 217)", `Go to component → ${GROUP} with p.aviso selected, its tile ${lit ? "lit" : "NOT lit"}; outline ${magenta}, its layer ${row}`);

  // The main's Size: its class, both instances follow.
  await until(`document.querySelector('.style [data-prop="font-size"]') || document.querySelector(".style [data-typography]")`);
  if (await js(`document.querySelector(".style [data-typography]")?.dataset.typography === "closed"`)) click(await at(`document.querySelector('.style [data-typography] .style__fold')`)), await wait(100);
  await step(async () => {
    click(await at(`document.querySelector('.style [data-prop="font-size"]')`));
    await wait(50);
    await js("document.activeElement.select()");
    await win.webContents.insertText("2rem");
    await painted();
    send({ type: "keyDown", keyCode: "Return" });
  });
  const rule = read("components.css").match(/\.aviso \{[^}]*\}/)?.[0] ?? "";
  check(rule.replace(/\s+/g, " ") === ".aviso { margin: 1rem 0; font-size: 2rem; }" && read() === html2, `Size 2rem on the main → ${rule.replace(/\s+/g, " ")}, ${page} untouched`);
  await deselect();
  await tab("Layers");
  click(await at(`document.querySelector('.panel__row--canvas[data-file=".ydem/canvas/main.html"]')`));
  await until(`${F1440}?.d?.querySelectorAll(".aviso").length === 2`, 10000);
  await settled();
  const sizes = await frames(`[...${F1440}.d.querySelectorAll(".aviso")].map((e) => getComputedStyle(e).fontSize).join(" ")`);
  check(sizes === "32px 32px", `main canvas again: both instances at ${sizes}`);

  // Ctrl+Z, step by step: the files as before, the app's two files gone.
  let n = 0;
  for (; n < 6 && (read() !== html0 || read("components.css") !== css0 || read(GROUP) !== null); n++) {
    const before = files().join("\0");
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    for (const t0 = Date.now(); files().join("\0") === before && Date.now() - t0 < 3000; ) await wait(20);
    if (files().join("\0") === before) break;
    await settled();
    await wait(1100);
  }
  const back = read() === html0 && read("components.css") === css0 && read(GROUP) === null && read(CANVAS) === null;
  check(back && n === 3 && !lint(root).length, `Ctrl+Z × ${n} → ${back ? "the files as before, the group's page and the canvas gone" : "DIFFERENT"}`);
  console.log(`components: ${page}\n${log.join("\n")}\ncomponents: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await t.fresh(); // the canvas switches left another view: back to the editor as it opens, the selection the next steps start from
}
