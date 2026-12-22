// gesture · --instances
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { insert } from "../../src/core/document/index.js";
import { createComponent, readComponents } from "../../src/core/components/index.js";
import { wait } from "./helpers.js";

export default async function instances(t) {
  // Components 3 (D6, D13) on site-formato: "Bloco alto" made component alto (Blocos) by the core
  // before the editor opens, a 2nd instance at the top of sobre.html's <main> ("Na sobre"). On
  // index.html 1440: the instance's h2 selected, the dock's Text = refused (the file as it was, the
  // notice says why); Delete = hidden (display: none on it, at the source), Reset = the page as
  // prepared; the p's Size 2rem = its own value, its ↺ = gone; Size 3rem and Make component
  // variable = --alto-text-font-size on .alto (initial) and on the instance (3rem), the p at 48px
  // here and its size of before on sobre.html; on the Components canvas, the dock's Text after the
  // main's h2 = a part that reaches both pages, their texts kept, one Ctrl+Z; New variant on the
  // instance = the page dimmed around it, a click outside selects nothing, the h2's Size 2.5rem,
  // named "lugar", Done = .alto--lugar's rule, the last row of the group, the instance clean in
  // it; one Ctrl+Z = the files as before New variant.
  const { click, frames, js, png, root, selected, send, settled, until, win } = t;
  const page = "index.html", GROUP = ".ydem/components/blocos.html";
  const read = (f = page) => (existsSync(join(root, f)) ? readFileSync(join(root, f), "utf8") : null);
  const files = () => [page, "sobre.html", "components.css", GROUP, ".ydem/canvas/components.html"].map(read);
  await t.fresh((dir) => {
    if (!readFileSync(join(dir, page), "utf8").includes('data-name="Bloco alto"')) throw new Error("--instances needs site-formato");
    const put = (r) => r.writes.forEach((w) => (mkdirSync(dirname(join(dir, w.file)), { recursive: true }), writeFileSync(join(dir, w.file), w.text)));
    put(createComponent(dir, { page, path: [1, 1, 2], el: { tag: "section", classes: ["section"] }, name: "alto", group: "Blocos", source: 1440 }));
    const text = readComponents(dir).groups[0].components[0].text.replace(">Bloco alto<", ">Na sobre<");
    writeFileSync(join(dir, "sobre.html"), insert(readFileSync(join(dir, "sobre.html"), "utf8"), [1, 1], 0, text).text);
  });
  const at = (q) => js(`(() => { const e = ${q}; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} · ${good ? "ok" : "WRONG"}`), (ok &&= good));
  const failed = () => js(`[...document.querySelectorAll(".style__note--failed, [role=status]")].map((e) => e.textContent).join(" | ")`);
  const step = async (act) => {
    const before = files().join("\0");
    await act();
    for (const t0 = Date.now(); files().join("\0") === before; await wait(20))
      if (Date.now() - t0 > 8000) {
        await png("smoke-instances-stuck.png");
        throw new Error(`--instances: nothing written; the app says: ${await failed()}`);
      }
    await settled();
    await wait(1100);
  };
  const deselect = async () => {
    await js("document.activeElement?.blur()");
    for (let i = 0; i < 12 && (await selected()); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(30);
  };
  const frame = (src, w) => `fs.find(({ f }) => f.dataset.src === "${src}" && f.dataset.width === "${w}")`;
  const F = frame(page, 1440);
  const inside = (q, f = F) => frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(q)}).getBoundingClientRect(); return { x: Math.round(r.left + (b.left + 8) * z), y: Math.round(r.top + (b.top + b.height / 2) * z) }; })(${f})`);
  // An element of a frame by a selector of its document: Ctrl + click on its left part.
  const choose = async (q, label, { f = F, keep = false } = {}) => {
    if (!keep) await deselect();
    const p = await frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, e = d.querySelector(${JSON.stringify(q)}); e.scrollIntoView({ block: "center" });
      const b = e.getBoundingClientRect(), [x, y] = [b.left + 8, b.top + b.height / 2];
      return { x: Math.round(r.left + x * z), y: Math.round(r.top + y * z) }; })(${f})`);
    click(p, 1, ["control"]);
    await wait(150);
    const sel = await selected();
    if (label && !sel?.label.startsWith(label)) {
      await png("smoke-instances-choose.png");
      console.log(log.join("\n"));
      throw new Error(`--instances: ${label} not selected (${sel?.label}) at ${JSON.stringify(p)}`);
    }
    return sel;
  };
  // The instance's root: its p, then Esc (the parent).
  const root0 = async () => {
    await choose(P, "p");
    send({ type: "keyDown", keyCode: "Escape" });
    await wait(150);
    const sel = await selected();
    if (!sel?.label.startsWith("section")) throw new Error(`--instances: Esc from the p gave ${sel?.label}`);
  };
  const tab = async (name) => {
    click(await at(`[...document.querySelectorAll(".panel__tab")].find((b) => b.textContent === "${name}")`));
    await wait(150);
  };
  const size = async (v) => {
    await until(`document.querySelector('.style [data-prop="font-size"]') || document.querySelector(".style [data-typography]")`);
    if (await js(`document.querySelector(".style [data-typography]")?.dataset.typography === "closed"`)) click(await at(`document.querySelector('.style [data-typography] .style__fold')`)), await wait(100);
    await step(async () => {
      click(await at(`document.querySelector('.style [data-prop="font-size"]')`));
      await wait(50);
      await js("document.activeElement.select()");
      await win.webContents.insertText(v);
      send({ type: "keyDown", keyCode: "Return" });
    });
  };
  const canvas = async (file) => {
    await deselect();
    await tab("Layers");
    click(await at(`document.querySelector('.panel__row--canvas[data-file="${file}"]')`));
    await wait(300);
    await settled();
  };
  await canvas(".ydem/canvas/main.html");
  const SEC = "main > section.alto", H2 = `${SEC} h2`, P = `${SEC} p`;
  const html0 = read(), sobre0 = read("sobre.html");
  const block = (t) => t.slice(t.indexOf('class="section alto'), t.indexOf("</section>", t.indexOf('class="section alto')));

  // Locked: nothing comes in beside a part.
  await choose(H2, "h2");
  await t.typeText(await inside(H2));
  await wait(1200);
  const said = await failed();
  check(read() === html0 && /Inside an instance of alto/.test(said), `the dock's Text beside the instance's h2 → the file as it was, "${said}"`);

  // Delete hides it (at the source too); Reset takes it back.
  await step(async () => (await js("document.activeElement?.blur()"), send({ type: "keyDown", keyCode: "Delete" })));
  const hid = block(read());
  check(/<h2 class="h4 alto__title">\s*<style>@scope \{ :scope \{ display: none; \} \}<\/style>/.test(hid) || (/display: none/.test(hid) && hid.includes("Bloco alto</h2>")), `Delete on the h2 → hidden, still in the file`);
  await choose(P, "p");
  await until(`document.querySelector("[data-reset-instance]")`);
  await step(async () => click(await at(`document.querySelector("[data-reset-instance]")`)));
  check(read() === html0, `Reset → the page as prepared`);

  // An override and its ↺.
  await choose(P, "p");
  await size("2rem");
  const own = /<p class="alto__text">\s*<style>@scope \{\s*:scope \{ font-size: 2rem; \}\s*\}<\/style>/.test(block(read()));
  send({ type: "mouseMove", ...(await at(`document.querySelector('.style [data-prop="font-size"]')`)) });
  await wait(150);
  await step(async () => click(await at(`document.querySelector('.style [data-reset="font-size"]')`)));
  check(own && read() === html0, `the p's Size 2rem → its own value; its ↺ → the page as prepared`);

  // Make component variable, 2 instances.
  const before = await frames(`getComputedStyle(${frame("sobre.html", 1440)}.d.querySelector("${P}")).fontSize`);
  await choose(P, "p");
  await size("3rem");
  await until(`document.querySelector("[data-make-variable]")`);
  await step(async () => click(await at(`document.querySelector("[data-make-variable]")`)));
  const css = read("components.css").replace(/\s+/g, " ");
  const made = css.includes("--alto-text-font-size: initial;") && css.includes(".alto__text { margin: 1rem 0; font-size: var(--alto-text-font-size); }") && /:scope \{ --alto-text-font-size: 3rem; \}/.test(block(read())) && !/<p class="alto__text">\s*<style>/.test(block(read()));
  await until(`getComputedStyle(${F}.d.querySelector("${P}")).fontSize === "48px"`, 5000).catch(() => {});
  const sizes = await frames(`[getComputedStyle(${F}.d.querySelector("${P}")).fontSize, getComputedStyle(${frame("sobre.html", 1440)}.d.querySelector("${P}")).fontSize].join(" ")`);
  await root0();
  await until(`document.querySelector('.style__section--vars [data-prop="--alto-text-font-size"]') || document.querySelector(".style__section--vars")`, 3000).catch(() => {});
  const field = await js(`document.querySelector(".style__section--vars")?.textContent.includes("--alto-text-font-size")`);
  check(made && sizes === `48px ${before}` && field && !lint(root).length, `Make component variable → .alto declares it, the instance 3rem; p at ${sizes} (sobre's was ${before}); the instance's Component shows it: ${field}`);

  // A new part in the main reaches both pages, their texts kept; one Ctrl+Z.
  const [i1, s1, c1, g1] = files();
  await canvas(".ydem/canvas/components.html");
  await choose(`.alto h2`, "h2", { f: frame(GROUP, 320) });
  await step(async () => t.typeText(await inside(".alto h2", frame(GROUP, 320))));
  const parts = (t) => new Set(t.match(/alto__[\w-]+/g));
  const part = [...parts(read(GROUP))].find((c) => !parts(g1).has(c));
  const reached = part && block(read()).includes(part) && block(read("sobre.html")).includes(part)
    && block(read()).includes(">Bloco alto</h2>") && block(read("sobre.html")).includes(">Na sobre</h2>");
  await png("smoke-instances-part.png");
  await deselect();
  send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
  for (const t0 = Date.now(); read() !== i1 && Date.now() - t0 < 3000; ) await wait(20);
  await settled();
  const [i2, s2, c2, g2] = files();
  check(reached && i2 === i1 && s2 === s1 && c2 === c1 && g2 === g1, `the dock's Text in the main → a part (${part}) on both pages, texts kept; one Ctrl+Z → all as before`);

  // A variation made in place.
  await canvas(".ydem/canvas/main.html");
  await wait(1100); // the undo's step apart from what follows
  await root0();
  await until(`document.querySelector("[data-new-variant-here]")`);
  await step(async () => click(await at(`document.querySelector("[data-new-variant-here]")`)));
  await until(`document.querySelector("[data-place]")`);
  const dim = await frames(`!!${F}.f.parentElement.querySelector(".placing__box")`);
  await choose("#contato h2", "", { keep: true });
  const outside = await selected();
  // The h2 by its layer, the part's name "Title" (alto__title; the frame scrolls under the pointer while the page reloads).
  click(await at(`[...document.querySelectorAll(".layers__row")].find((r) => r.querySelector(".layers__name")?.textContent === "Title")`));
  await until(`JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null")?.label.startsWith("h2")`);
  await size("2.5rem");
  await js(`(() => { const e = document.querySelector("[data-place-name]"); e.focus(); e.select(); })()`);
  await win.webContents.insertText("lugar");
  await png("smoke-instances-place.png");
  await step(async () => click(await at(`document.querySelector("[data-place-done]")`)));
  await until(`!document.querySelector("[data-place]")`);
  const cssP = read("components.css").replace(/\s+/g, " ");
  const g = read(GROUP);
  const rows = [...g.matchAll(/<section class="section alto (alto--[\w-]+)"/g)].map((m) => m[1]);
  const inst = block(read());
  const done = cssP.includes(".alto--lugar .alto__title { font-size: 2.5rem; }") && rows.at(-1) === "alto--lugar" && inst.startsWith('class="section alto alto--lugar"') && !/<h2[^>]*>\s*<style>/.test(inst);
  await canvas(".ydem/canvas/components.html");
  const shown = await frames(`!!${frame(GROUP, 320)}.d.querySelector(".alto--lugar")`);
  check(dim && (!outside || outside.page !== page || !outside.label.startsWith("h2.title")) && done && shown && !lint(root).length,
    `New variant on the instance → dimmed ${dim}, a click outside left ${outside?.label ?? "nothing"}; Size 2.5rem, "lugar", Done → .alto--lugar .alto__title, rows ${rows.join(" ")}, the instance clean in it; on the Components canvas: ${shown}`);
  await deselect();
  send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
  for (const t0 = Date.now(); files()[2] !== c1 && Date.now() - t0 < 3000; ) await wait(20);
  await settled();
  await wait(300);
  const back = files();
  check(back[0] === i1 && back[1] === s1 && back[2] === c1 && back[3] === g1, `one Ctrl+Z → the files as before New variant`);
  console.log(`instances: ${page}\n${log.join("\n")}\ninstances: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await t.fresh();
}
