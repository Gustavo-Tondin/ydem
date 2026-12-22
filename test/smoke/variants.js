// gesture · --variants
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait, watch } from "./helpers.js";

export default async function variants(t) {
  const { click, frames, js, png, root, selected, send, settled, until, win } = t;
  // Components 2 (D16) on site-formato: the "Bloco alto" <section> made component "alto" (h2 and
  // p its parts) and a 2nd instance after "Contato"; Go to component; + of Variants = New variant:
  // the main and both instances get alto--default, the copy alto--variant-2 is selected with its
  // name open, typed "alerta" (renamed in the sheet and the group); its Size alone = .alto--alerta,
  // .alto--default keeps nothing of it; Multi-edit lit = both variations selected, Line height once
  // = .alto (one write of components.css); the 1st instance's Variant = alerta (1 line of
  // index.html, its Size 24px); the dock's Text after alerta's h2 = a part of alerta only
  // (alto__text-2, its rule), at once in the instance that is alerta already; the 2nd instance's
  // Variant = alerta brings that part with it;
  // Ctrl+Z back to the files as before.
  const page = "index.html";
  const GROUP = ".ydem/components/blocos.html";
  if (!readFileSync(join(root, page), "utf8").includes('data-name="Bloco alto"')) throw new Error("--variants needs site-formato");
  const read = (f = page) => (existsSync(join(root, f)) ? readFileSync(join(root, f), "utf8") : null);
  const files = () => [page, "components.css", GROUP, ".ydem/canvas/components.html", ".ydem/canvas/main.html"].map(read);
  const at = (q) => js(`(() => { const e = ${q}; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} · ${good ? "ok" : "WRONG"}`), (ok &&= good));
  const step = async (act) => {
    const before = files().join("\0");
    await act();
    for (const t0 = Date.now(); files().join("\0") === before; await wait(20))
      if (Date.now() - t0 > 8000) {
        await png("smoke-variants-stuck.png");
        throw new Error(`--variants: nothing written; the panel says: ${await js(`[...document.querySelectorAll(".style__note--failed")].map((e) => e.textContent).join(" | ")`)}`);
      }
    await settled();
    await wait(1100);
  };
  const deselect = async () => {
    await js("document.activeElement?.blur()");
    for (let i = 0; i < 12 && (await selected()); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(30);
  };
  const F1440 = `fs.find(({ f }) => f.dataset.src === "${page}" && f.dataset.width === "1440")`;
  const choose = async (q, label, up = 0, F = F1440) => {
    await deselect();
    const p = await frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, e = d.querySelector(${JSON.stringify(q)}); (${up < 0} ? e.querySelector("h2") : e).scrollIntoView({ block: "center" });
      const b = e.getBoundingClientRect(); return { x: Math.round(r.left + (b.left + 8) * z), y: Math.round(r.top + (${up < 0 ? "e.querySelector(\"h2\").getBoundingClientRect().bottom + 6" : "b.top + b.height / 2"}) * z) }; })(${F})`);
    up > 0 ? click(p, up) : click(p, 1, ["control"]); // `up` plain clicks go in from the top (main, then its section); -1: Ctrl + click in the margin under its h2, on itself
    await wait(150);
    const sel = await selected();
    if (!sel?.label.startsWith(label)) throw new Error(`--variants: ${label} not selected (${sel?.label}) at ${JSON.stringify(p)}, the frame ${JSON.stringify(await frames(`(({ f }) => { const r = f.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); })(${F})`))}`);
  };
  const tab = async (name) => {
    click(await at(`[...document.querySelectorAll(".panel__tab")].find((b) => b.textContent === "${name}")`));
    await wait(150);
  };
  const type = async (q, text) => {
    click(await at(`document.querySelector(${JSON.stringify(q)})`));
    await wait(50);
    await js("document.activeElement.select()");
    await win.webContents.insertText(text);
    send({ type: "keyDown", keyCode: "Return" });
  };
  const typography = async () => {
    await until(`document.querySelector(".style [data-typography]")`);
    if (await js(`document.querySelector(".style [data-typography]").dataset.typography === "closed"`)) click(await at(`document.querySelector('.style [data-typography] .style__fold')`)), await wait(100);
  };
  const html0 = read(), css0 = read("components.css"), canvas0 = read(".ydem/canvas/main.html");

  // Setup: the component and a 2nd instance (Esc goes from the h2 up to its section).
  await choose("main > section:nth-of-type(3) h2", "section", 2);
  await tab("Components");
  click(await at(`document.querySelector("[data-create]")`));
  await until(`document.querySelector("[data-name-field]")`);
  for (const [q, v] of [["[data-name-field]", "alto"], ["[data-group-field]", "Blocos"]]) {
    await js(`(() => { const e = document.querySelector("${q}"); e.focus(); e.value = ""; e.dispatchEvent(new Event("input")); })()`);
    await win.webContents.insertText(v);
  }
  await step(async () => click(await at(`document.querySelector("[data-create-go]")`)));
  await until(`document.querySelector('[data-component="alto"]')`);
  await choose("main > section:nth-of-type(4) h2", "section", 2);
  // the + of the tile inserts (a double-click on the picture is Go to component, P1a 1)
  send({ type: "mouseMove", ...(await at(`document.querySelector('[data-component="alto"] .components__thumb')`)) });
  await wait(150);
  await step(async () => click(await at(`document.querySelector('[data-component="alto"] [data-insert]')`)));
  const uses = (c) => read().split(c).length - 1;
  check(uses('class="section alto"') === 2, "setup: alto with 2 instances");

  // Go to component, then + in Variants.
  send({ type: "mouseMove", ...(await at(`document.querySelector('[data-component="alto"] .components__thumb')`)) });
  await wait(150);
  click(await at(`document.querySelector('[data-component="alto"] [data-go]')`), 2);
  await until(`document.querySelector('[data-variants="alto"]')`, 10000);
  await step(async () => click(await at(`document.querySelector("[data-new-variant]")`)));
  await until(`(() => { const s = JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null"); return s?.label.includes("alto--variant-2"); })()`, 10000);
  const made = uses('class="section alto alto--default"') === 2 && /\.alto--default \{\n    \}\n\n    \.alto--variant-2 \{\n    \}/.test(read("components.css")) && read(GROUP).includes('<section class="section alto alto--variant-2"');
  const rows = await js(`[...document.querySelectorAll("[data-variant]")].map((e) => e.dataset.variant).join(" ")`);
  check(made && rows === "default variant-2" && !lint(root).length, `New variant → both instances alto--default, .alto--variant-2 copied, the copy selected; Variants: ${rows}`);

  // Its name typed in place.
  await settled();
  await wait(600); // the panel settles on the new selection
  await until(`document.querySelector(".variants__name-field")`);
  await js(`(() => { const e = document.querySelector(".variants__name-field"); e.focus(); e.select(); })()`);
  await win.webContents.insertText("alerta");
  send({ type: "keyDown", keyCode: "Return" });
  for (const t0 = Date.now(); !read("components.css").includes(".alto--alerta {") && Date.now() - t0 < 8000; ) await wait(20);
  await settled();
  await wait(1100);
  check(read("components.css").includes(".alto--alerta {") && read(GROUP).includes("alto--alerta") && !read("components.css").includes("variant-2"), "renamed alerta in the sheet and the group");

  // Its Size alone.
  await until(`document.querySelector('[data-variant="alerta"]')`).catch(async (e) => {
    await png("smoke-variants-rename.png");
    console.log(log.join("\n"), read("components.css").match(/\.alto[^{]*/g), await js(`[...document.querySelectorAll("[data-variant]")].map((e) => e.dataset.variant).join(" ")`), await selected());
    throw e;
  });
  click(await at(`document.querySelector('[data-variant="alerta"] .variants__name')`));
  await until(`(() => { const s = JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null"); return s?.label.includes("alto--alerta"); })()`, 10000);
  await typography();
  await step(() => type('.style [data-prop="font-size"]', "1.5rem"));
  const rule = (s) => read("components.css").match(new RegExp(`\\n    ${s.replace(/[.-]/g, "\\$&")} \\{[^}]*\\}`))?.[0].replace(/\s+/g, " ").trim();
  check(rule(".alto--alerta") === ".alto--alerta { font-size: 1.5rem; }" && !rule(".alto--default").includes("font-size"), `Size on alerta → ${rule(".alto--alerta")}, ${rule(".alto--default")}`);

  // Multi-edit: both selected; Line height once, in the base.
  await until(`document.querySelector("[data-multi]")`);
  click(await at(`document.querySelector("[data-multi]")`));
  await until(`document.querySelectorAll(".sel").length >= 2 || document.querySelectorAll("[data-selection]").length >= 2`, 5000).catch(() => {});
  const count = await js(`document.querySelector(".style__title")?.textContent.trim().split(" ")[0]`);
  await png("smoke-variants-multi.png");
  await typography();
  const stop = watch(join(root, "components.css"));
  await step(() => type('.style [data-prop="line-height"]', "1.6"));
  const writes = stop();
  check(count === "2" && writes === 1 && rule(".alto").includes("line-height: 1.6") && !rule(".alto--alerta").includes("line-height"), `Multi-edit → ${count} selected, ${writes} write: ${rule(".alto")}`);
  click(await at(`document.querySelector("[data-multi]")`)); // off again, as found
  await deselect();

  // The 1st instance's Variant on the main canvas: one line.
  const mainCanvas = async () => {
    await deselect();
    await tab("Layers");
    click(await at(`document.querySelector('.panel__row--canvas[data-file=".ydem/canvas/main.html"]')`));
    await until(`${F1440}?.d?.querySelectorAll(".alto").length === 2`, 10000);
    await settled();
  };
  const setVariant = async (q) => {
    await choose(q, "section", -1);
    await until(`!!document.querySelector("[data-variant-set]")`);
    await step(() => js(`(() => { const e = document.querySelector("[data-variant-set]"); e.value = "alerta"; e.dispatchEvent(new Event("change", { bubbles: true })); })()`));
  };
  await mainCanvas();
  let before = read();
  await setVariant("main > section:nth-of-type(3)");
  const changed = read().split("\n").filter((l, i) => l !== before.split("\n")[i]).length;
  const size = await frames(`getComputedStyle(${F1440}.d.querySelector(".alto--alerta")).fontSize`);
  const note = await js('document.querySelector("[data-variant-set]")?.closest(".style__section").querySelector("[data-variant-note]")?.textContent.trim() ?? "none"'); // P11
  check(changed === 1 && uses('class="section alto alto--alerta"') === 1 && size === "24px" && note === "Applies at every breakpoint", `Variant alerta on an instance → ${changed} line, its Size ${size} · note "${note}"`);
  await png("smoke-variants-instance.png");

  // A part of alerta only: the dock's Text after its h2, on the Components canvas.
  await tab("Components");
  send({ type: "mouseMove", ...(await at(`document.querySelector('[data-component="alto"] .components__thumb')`)) });
  await wait(150);
  click(await at(`document.querySelector('[data-component="alto"] [data-go]')`), 2);
  await until(`!!document.querySelector('[data-variants="alto"]')`, 10000);
  const FG = `fs.find(({ f }) => f.dataset.src === "${GROUP}")`;
  await choose(".alto--alerta h2", "h2", 0, FG);
  // Text takes no children: the box goes right after the h2 clicked.
  await step(async () => t.typeText(await frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(".alto--alerta h2").getBoundingClientRect(); return { x: Math.round(r.left + (b.left + 8) * z), y: Math.round(r.top + (b.top + b.height / 2) * z) }; })(${FG})`)));
  const g = read(GROUP);
  // the Text comes named by its type (F2): the part's class without the number
  const TEXT = '<p (?:data-name="Text \\d+" )?class="alto__text-2"(?: data-name="Text \\d+")?>Texto</p>';
  const texts = () => (read().match(new RegExp(TEXT, "g")) ?? []).length;
  const part = new RegExp(`alto--alerta"[^]*?${TEXT}`).test(g) && !/alto--default"[^]*?alto__text-2[^]*?alto--alerta/.test(g) && rule(".alto__text-2") === ".alto__text-2 { }";
  // The instance that is alerta already gets it too (syncPages, 0.93.0); the default one does not.
  check(part && texts() === 1 && !lint(root).length, `Text after alerta's h2 → a part of alerta only: ${rule(".alto__text-2")}, the alerta instance has it`);
  await png("smoke-variants-structure.png");

  // The 2nd instance made alerta: the part comes with it.
  await mainCanvas();
  before = read();
  await setVariant(".alto--default");
  check(uses('class="section alto alto--alerta"') === 2 && texts() === 2 && !lint(root).length, `the 2nd instance's Variant alerta → its section gains alto__text-2 (${read().split("\n").length - before.split("\n").length} line)`);

  // States (D23): Hover added by the + of States (edited at once, held on the canvas); alerta's
  // Opacity in it = .alto--alerta:hover; the page answers the pointer in Use; State = Hover on an
  // instance changes only the canvas file.
  const goTo = async () => {
    await tab("Components");
    send({ type: "mouseMove", ...(await at(`document.querySelector('[data-component="alto"] .components__thumb')`)) });
    await wait(150);
    click(await at(`document.querySelector('[data-component="alto"] [data-go]')`), 2);
    await until(`!!document.querySelector('[data-variants="alto"]')`, 10000);
  };
  await goTo();
  click(await at(`document.querySelector('[data-variant="alerta"] .variants__name')`));
  await until(`(() => { const s = JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null"); return s?.label.includes("alto--alerta"); })()`, 10000);
  await until(`!!document.querySelector("[data-add-state]")`);
  await step(() => js(`(() => { const e = document.querySelector("[data-add-state]"); e.value = ":hover"; e.dispatchEvent(new Event("change", { bubbles: true })); })()`));
  await until(`!!document.querySelector('[data-state=":hover"].is-current')`, 5000);
  await settled();
  await wait(400);
  await step(() => type('.style [data-prop="opacity"]', "0.8"));
  const FG1 = `fs.find(({ f }) => f.dataset.src === "${GROUP}")`;
  const forced = await frames(`getComputedStyle(${FG1}.d.querySelector(".alto--alerta")).opacity`);
  check(/\.alto:hover \{\n    \}/.test(read("components.css")) && rule(".alto--alerta:hover") === ".alto--alerta:hover { opacity: 0.8; }" && forced === "0.8",
    `+ Hover → .alto:hover, edited at once; Opacity 0.8 in it → ${rule(".alto--alerta:hover")}, the main held in it shows ${forced}`);
  await png("smoke-variants-state.png");
  click(await at(`document.querySelector('[data-state=":hover"] .variants__name')`)); // back to Default
  await wait(200);
  await mainCanvas();
  // Use (P): the pointer over an instance.
  send({ type: "keyDown", keyCode: "P" });
  await wait(150);
  const over = await frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, e = d.querySelector(".alto--alerta h2"); e.scrollIntoView({ block: "center" }); const b = e.getBoundingClientRect(); return { x: Math.round(r.left + (b.left + 8) * z), y: Math.round(r.top + (b.bottom + 6) * z) }; })(${F1440})`);
  send({ type: "mouseMove", ...over });
  await wait(300);
  const hover = await frames(`getComputedStyle(${F1440}.d.querySelector(".alto--alerta")).opacity`);
  send({ type: "mouseMove", x: 5, y: 5 });
  send({ type: "keyDown", keyCode: "V" });
  await wait(150);
  check(hover === "0.8", `Use: the pointer over an alerta instance → opacity ${hover}`);
  // State = Hover on the 1st instance: the canvas file only.
  const [p0, c0] = [read(), read(".ydem/canvas/main.html")];
  await choose("main > section:nth-of-type(3)", "section", -1);
  await until(`!!document.querySelector("[data-state-hold]")`);
  await step(() => js(`(() => { const e = document.querySelector("[data-state-hold]"); e.value = ":hover"; e.dispatchEvent(new Event("change", { bubbles: true })); })()`));
  await wait(300);
  const heldOp = await frames(`getComputedStyle(${F1440}.d.querySelector("main > section:nth-of-type(3)")).opacity`);
  check(read() === p0 && read(".ydem/canvas/main.html") !== c0 && /data-states="1\.1\.2:hover"/.test(read(".ydem/canvas/main.html")) && heldOp === "0.8",
    `State Hover on an instance → index.html untouched, the canvas file data-states="1.1.2:hover", it shows ${heldOp}`);
  await deselect();

  // Device (D30): the property on alto, its Size at the 768 frame of the Components canvas; the
  // instance follows by itself in the page's 768 frame.
  await goTo();
  click(await at(`document.querySelector("[data-add-device]")`));
  await until(`!!document.querySelector(".variants__name-field")`);
  send({ type: "keyDown", keyCode: "Return" });
  for (const t0 = Date.now(); !read(".ydem/canvas/components.html")?.includes('data-widths="1440 768 320"') && Date.now() - t0 < 8000; ) await wait(20);
  await settled();
  await wait(1100);
  const G768 = `fs.find(({ f }) => f.dataset.src === "${GROUP}" && f.dataset.width === "768")`;
  await until(`!!${G768}?.d?.querySelector(".alto--alerta h2")`, 10000);
  check(read(GROUP).includes('data-device="Device: Desktop, Mobile 768"'), "Device property → the row's data-device, the plate's frames 1440 768 320");
  await deselect();
  send({ type: "keyDown", keyCode: "F" }); // the plate is wider now: all of it in view
  await wait(400);
  await png("smoke-variants-plate.png");
  await choose(".alto--alerta", "section", -1, G768);
  await typography();
  await step(() => type('.style [data-prop="font-size"]', "1rem"));
  const media = /@media \(width <= 768px\) \{\n        \.alto--alerta \{\n            font-size: 1rem;\n        \}\n    \}/.test(read("components.css"));
  await mainCanvas();
  const F768 = `fs.find(({ f }) => f.dataset.src === "${page}" && f.dataset.width === "768")`;
  const sizes = await frames(`[${F1440}, ${F768}].map(({ d }) => getComputedStyle(d.querySelector(".alto--alerta")).fontSize).join(" ")`);
  check(media && sizes === "24px 16px" && !lint(root).length, `Size 1rem at the 768 frame → its @media in components.css; the instance at 1440 and 768: ${sizes}`);
  // P9: the instance's panel says the component's breakpoints.
  await choose(".alto--alerta", "section", -1, F1440);
  await until('!!document.querySelector("[data-instance-device]")').catch(() => {});
  const bps = await js('[...document.querySelectorAll("[data-instance-device] span")].map((e) => e.textContent).join(" · ")');
  check(bps === "Desktop · Mobile ≤ 768", `the instance's panel: Breakpoints ${bps || "NOT SHOWN"}`);
  await png("smoke-variants-device.png");

  // Ctrl+Z, step by step, to the files as before.
  let n = 0;
  for (; n < 20 && (read() !== html0 || read("components.css") !== css0 || read(GROUP) !== null || read(".ydem/canvas/main.html") !== canvas0); n++) {
    const was = files().join("\0");
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    for (const t0 = Date.now(); files().join("\0") === was && Date.now() - t0 < 3000; ) await wait(20);
    if (files().join("\0") === was) break;
    await settled();
    await wait(1100);
  }
  const back = read() === html0 && read("components.css") === css0 && read(GROUP) === null && read(".ydem/canvas/main.html") === canvas0;
  check(back && !lint(root).length, `Ctrl+Z × ${n} → ${back ? "the files as before" : "DIFFERENT"}`);
  console.log(`variants: ${page}\n${log.join("\n")}\nvariants: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await t.fresh();
}
