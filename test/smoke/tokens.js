// model · --tokens
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait } from "./helpers.js";

export default async function tokens(t) {
  const { click, frames, js, original, painted, png, root, selected, send, settled, until, win } = t;
  // Lists of the fields (D8), real input on the p.lead of index.html (site-formato), widest frame;
  // each value goes into the <style>@scope of the <p>, made by the 1st write on its line: the
  // color mark lists the 5 --color-* with swatches and no --radius-*; "acc" + Enter = color:
  // var(--color-accent); "auto" stays auto, "pad-section" is var(--pad-section); the size list has
  // lengths, no --radius-*; the family list has Tokens, Google Fonts and On this computer;
  // "titles" clicked = font-family: var(--font-titles); "Lobster" + Enter copies its woff2 into
  // fonts/, its @font-face on top of tokens.css (inside its @layer, D24) and "Lobster", sans-serif into --font-titles, the
  // token the field shows now (D1; one undo step); a family of the computer is compressed into
  // fonts/ the same way; Ctrl+Z ×6 = the original files.
  const [page, file, Q] = ["index.html", "tokens.css", "p.lead"];
  if (!readFileSync(join(root, page), "utf8").includes('<p class="lead">')) throw new Error("--tokens needs site-formato");
  await settled();
  const all = `fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(page)})`;
  const widest = await frames(`Math.max(...${all}.map(({ f }) => +f.dataset.width))`);
  const F = `${all}.findLast(({ f }) => f.dataset.width === "${widest}")`;
  const cs = (prop) => frames(`getComputedStyle(${F}.d.querySelector(${JSON.stringify(Q)})).getPropertyValue(${JSON.stringify(prop)})`);
  const at = (q) => js(`(() => { const e = ${q}; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const point = (q) => frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(q)}).getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + b.width / 2) * z), y: Math.round(r.top + (b.top + b.height / 2) * z) }; })(${F})`);
  const read = (f = file) => readFileSync(join(root, f), "utf8");
  const both = () => read() + read(page);
  const [css0, html0] = [read(), read(page)];
  const versions = "fs.map(({ f }) => f.dataset.version).join()";
  const field = (prop) => `document.querySelector('.style [data-prop="${prop}"]')`;
  const names = () => js('JSON.stringify([...document.querySelectorAll(".style__suggest--tokens .style__option-name")].map((o) => o.textContent))').then(JSON.parse);
  const groups = () => js('[...document.querySelectorAll(".style__suggest--tokens .style__suggest-group")].map((g) => g.textContent).join(" · ")');
  // The variable's mark at the end of a field: the list is there when it answers.
  const caret = async (prop) => {
    click(await at(`${field(prop)}.closest(".style__field").querySelector(".style__var")`));
    const t0 = performance.now();
    await until('document.querySelector(".style__suggest--tokens .style__option")', 40000);
    return Math.round(performance.now() - t0);
  };
  const changed = (before, f = file) => read(f).split("\n").filter((l) => !before.split("\n").includes(l)).map((l) => l.trim());
  // The <p>'s own CSS as its <style> holds it.
  const own = () => read(page).match(/<p class="lead"[^>]*><style>@scope \{ :scope \{ (.*?) \} \}<\/style>Pequena/)?.[1] ?? null;
  // Waits for the files the choice writes (a woff2 written into fonts/ reloads the frames
  // before them), the frames showing it, and its own undo step.
  const written = async (text, v, ms = 5000) => {
    for (const t0 = Date.now(); both() === text; await wait(20)) if (Date.now() - t0 > ms) throw new Error(`nothing written in ${ms} ms`);
    await until(`${versions} !== ${JSON.stringify(v)}`, 8000);
    await settled();
    await wait(1100);
  };
  const undo = async () => {
    const [v, text] = [await frames(versions), both()];
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    for (const t0 = Date.now(); both() === text && Date.now() - t0 < 5000; ) await wait(20);
    await until(`${versions} !== ${JSON.stringify(v)}`, 8000);
    await settled();
    await wait(400);
  };
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} ${good ? "ok" : "WRONG"}`), (ok &&= good));

  await js("document.activeElement?.blur()");
  click(await point(Q), 1, ["control"]);
  await until(`JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null")?.label === "p.lead"`);
  const sel = await selected();
  await until(`document.querySelector(".style")?.dataset.for === ${JSON.stringify(`${page}|${widest}|${sel.selector}`)} && ${field("font-family")}`);
  await wait(300);
  // Color: the list, then "acc" filters it to one and Enter writes it.
  const colorMs = await caret("color");
  const colors = await names();
  const swatches = await js('document.querySelectorAll(".style__suggest--tokens .style__swatch").length');
  await png("smoke-tokens-cor.png");
  check(JSON.stringify(colors) === JSON.stringify(["color-bg", "color-surface", "color-text", "color-accent", "color-primary"]) && swatches === 5,
    `color mark → list in ${colorMs} ms: ${colors.join(" ")} · ${swatches} swatches · no --radius-*`);
  let [before, v] = [both(), await frames(versions)];
  await win.webContents.insertText("acc");
  await painted();
  const filtered = await names();
  send({ type: "keyDown", keyCode: "Return" });
  await written(before, v);
  const marked = await js(`${field("color")}.closest(".style__field").querySelector(".style__var.is-on") !== null && ${field("color")}.value === "color-accent"`);
  const line1 = changed(html0, page);
  check(JSON.stringify(filtered) === '["color-accent"]' && own() === "color: var(--color-accent);" && line1.length === 1 && read(page).split("\n").length === html0.split("\n").length && read() === css0 && (await cs("color")) === "rgb(247, 75, 42)" && marked,
    `"acc" → ${JSON.stringify(filtered)} · Enter → ${JSON.stringify(line1)} · ${file} ${read() === css0 ? "as it was" : "CHANGED"} · color ${await cs("color")} · field "color-accent" with the violet mark ${marked ? "yes" : "NO"}`);
  // D7: a name typed without -- is a variable only when it is one ("auto" stays auto).
  const typeIn = async (prop, text) => {
    const [css, v] = [both(), await frames(versions)];
    click(await at(field(prop)));
    await wait(50);
    await js("document.activeElement.select()");
    await win.webContents.insertText(text);
    await painted();
    send({ type: "keyDown", keyCode: "Return" });
    await written(css, v);
    return own();
  };
  const auto = await typeIn("width", "auto");
  const pad = await typeIn("width", "pad-section");
  check(auto === "color: var(--color-accent); width: auto;" && pad === "color: var(--color-accent); width: var(--pad-section);" && read() === css0, `width "auto" → "${auto}" · "pad-section" → "${pad}"`);
  // Size: lengths only.
  await caret("font-size");
  const sizes = await names();
  send({ type: "keyDown", keyCode: "Escape" });
  check(sizes.includes("max-width") && sizes.includes("pad-section") && !sizes.some((n) => /^(--|radius-|color-|font-)/.test(n)), `size mark → ${sizes.join(" ")}`);
  // Family: tokens, then Google's and the computer's.
  // The list draws only the rows in view (2000+ families): its size is the options' aria-setsize;
  // scrolled to the end, past every group, with no long task (> 50 ms) on the way.
  await js(`window.__lt = []; new PerformanceObserver((l) => window.__lt.push(...l.getEntries().map((e) => Math.round(e.duration)))).observe({ type: "longtask" })`);
  const familyMs = await caret("font-family");
  const fams = await names();
  const size = await js('+document.querySelector(".style__suggest--tokens .style__option")?.getAttribute("aria-setsize")');
  const drawn = await js('document.querySelectorAll(".style__suggest--tokens .style__option").length');
  const seen = new Set((await groups()).split(" · "));
  let local = "";
  const s0 = performance.now();
  for (let end = false; !end; ) {
    end = await js('(() => { const u = document.querySelector(".style__suggest--tokens"); const end = u.scrollTop + u.clientHeight >= u.scrollHeight - 1; u.scrollTop += u.clientHeight; return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(end)))); })()');
    for (const g of (await groups()).split(" · ")) seen.add(g);
    local ||= await js('[...document.querySelectorAll(".style__suggest--tokens .style__option")].find((o) => o.previousElementSibling?.textContent === "On this computer")?.querySelector(".style__option-name").textContent ?? ""');
  }
  const scrollMs = Math.round(performance.now() - s0);
  const long = await js("JSON.stringify(window.__lt)");
  const grouped = [...seen].filter(Boolean).join(" · ");
  await js('document.querySelector(".style__suggest--tokens").scrollTop = 0');
  // At rest, the Google rows in view load their letters (none while scrolling).
  const css2 = () => js('[...document.head.querySelectorAll("link")].filter((l) => l.href.startsWith("https://fonts.googleapis.com/css2")).length');
  const links = await css2();
  await until('[...document.querySelectorAll(".style__suggest--tokens .style__option-name")].some((o) => o.textContent === "Roboto")');
  await wait(400);
  const rest = await css2();
  const drawnIn = await js('document.fonts.check(\'16px "Roboto"\', "Roboto") || [...document.fonts].some((f) => f.family.replace(/"/g, "") === "Roboto")');
  await painted();
  await png("smoke-tokens-fontes.png");
  check(fams[0] === "font-text" && fams[1] === "font-titles" && /^Tokens · Google Fonts · On this computer/.test(grouped) && size > 1000 && drawn > 12 && drawn < 40 && local && Math.max(0, ...JSON.parse(long)) < 100 && rest > links && drawnIn,
    `family mark → ${size} entries in ${familyMs} ms, ${drawn} drawn · scrolled to the end in ${scrollMs} ms, long tasks ${long} · Google previews ${links} while scrolling, ${rest} at rest, Roboto ${drawnIn ? "loaded" : "NOT loaded"} · groups ${grouped} · 1st of On this computer "${local}"`);
  [before, v] = [both(), await frames(versions)];
  await win.webContents.insertText("titles");
  await painted();
  click(await at('[...document.querySelectorAll(".style__suggest--tokens .style__option")].find((o) => o.querySelector(".style__option-name").textContent === "font-titles")'));
  await written(before, v);
  check(own() === "color: var(--color-accent); width: var(--pad-section); font-family: var(--font-titles);" && read() === css0 && (await cs("font-family")) === "Georgia, serif", `"titles" clicked → "${own()}" · font ${await cs("font-family")}`);
  // A Google family: woff2 into fonts/, @font-face above, then the value; one undo step.
  await caret("font-family");
  [before, v] = [read(), await frames(versions)];
  const html1 = read(page);
  await win.webContents.insertText("Lobster");
  await painted();
  const first = (await names())[0];
  const t0 = performance.now();
  send({ type: "keyDown", keyCode: "Return" });
  await written(before + html1, v, 40000);
  const fonts = () => (existsSync(join(root, "fonts")) ? readdirSync(join(root, "fonts")) : []);
  const lob = fonts().filter((f) => f.startsWith("lobster-"));
  const loaded = await frames(`${F}.d.fonts.ready.then((s) => s.check("16px Lobster") && [...s].some((f) => f.family === "Lobster" && f.status === "loaded"))`);
  check(first === "Lobster" && lob.length >= 1 && read().startsWith('@layer tokens {\n    /* fonts */\n\n    @font-face {\n        font-family: "Lobster";') && changed(before).includes('--font-titles: "Lobster", sans-serif;') && read(page) === html1 && loaded,
    `"Lobster" + Enter → ${Math.round(performance.now() - t0)} ms · fonts/ ${lob.join(" ")} · @font-face ×${(read().match(/@font-face/g) ?? []).length} on top · ${(await cs("font-family"))} loaded ${loaded}`);
  await png("smoke-tokens-lobster.png");
  // A family of the computer, compressed into fonts/.
  await caret("font-family");
  [before, v] = [read(), await frames(versions)];
  await win.webContents.insertText(local);
  await painted();
  const t1 = performance.now();
  send({ type: "keyDown", keyCode: "Return" });
  await written(before + html1, v, 120000);
  const added = fonts().length - lob.length;
  check(!!local && added >= 1 && read().includes(`font-family: "${local}";`) && changed(before).includes(`--font-titles: "${local}", sans-serif;`) && read(page) === html1,
    `1st of On this computer "${local}" → ${Math.round(performance.now() - t1)} ms · ${added} woff2 in fonts/ · its @font-face and --font-titles written`);
  await js("document.activeElement?.blur()");
  for (let i = 0; i < 6; i++) await undo();
  const back = read() === css0 && read(page) === html0 && [file, page].every((f) => read(f) === readFileSync(join(original, f), "utf8"));
  const problems = lint(root);
  check(back && !problems.length, `Ctrl+Z ×6 → ${file} and ${page} ${back ? "as the original" : "DIFFERENT"} · fonts/ keeps ${fonts().length} files · lint ${problems.length ? JSON.stringify(problems).slice(0, 200) : "empty"}`);
  console.log(`tokens: ${page} (${file}), widest ${widest}\n${log.join("\n")}\ntokens: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await t.pick();
}
