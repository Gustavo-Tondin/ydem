// gesture · --drag
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait, wrote } from "./helpers.js";

export default async function drag(t) {
  const { click, frames, js, out, painted, png, root, selected, send, until } = t;
  // A drag on the canvas (D6, D10, D11), real input on index.html of site-formato (source 1440):
  // a .card pressed (selected) and moved past 3 px follows the pointer, live only in its frame;
  // card 1 onto the right quarter of card 2 at 1440 = the two blocks swapped in the file (as
  // --move); card 2 onto the left quarter of card 1 = first of the Cards, right after their
  // <style>@scope (decision 3); into the middle of the Hero = the block moved into it; Esc in the
  // middle = the file as it was; at 768 the same drag = `order` in the @media (540px < width <= 768px)
  // of the <style>@scope of each card whose place changes (as --order); the Hero's h1 at 768 (a
  // block parent) = refused, cursor not-allowed, nothing written; a reversed flex the "AI" writes
  // in the Cards' <style>. Alt + drag leaves a copy where it was; Ctrl+D copies the card (at 768 shown
  // there only). Ctrl+Z after each; no sheet touched, the lint empty.
  const page = "index.html";
  if (!readFileSync(join(root, page), "utf8").includes('id="cards" data-name="Cards"')) throw new Error("--drag needs site-formato");
  const readOf = (name) => () => readFileSync(join(root, name), "utf8");
  // The three sheets as one text: the format writes none of them here.
  const [readCss, readHtml] = [() => ["tokens.css", "components.css", "styles.css"].map((f) => readOf(f)()).join("\0"), readOf(page)];
  const [origCss, origHtml] = [readCss(), readHtml()];
  const start = join(out, "drag-start.html");
  writeFileSync(start, origHtml);
  const all = `fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(page)})`;
  const F = (w) => `${all}.findLast(({ f }) => f.dataset.width === "${w}")`;
  const versions = `${all}.map(({ f }) => f.dataset.version).join()`;
  const point = (w, q, fx, fy) => frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(q)}).getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + b.width * ${fx}) * z), y: Math.round(r.top + (b.top + b.height * ${fy}) * z) }; })(${F(w)})`);
  // The cards of each frame by their heading, as the page shows them: "1440 TCB · 768 CTB…".
  const shown = () => frames(`${all}.map(({ f, d }) => f.dataset.width + " " + [...d.querySelectorAll("#cards > .card")].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left).map((e) => e.querySelector("h2").textContent[0]).join("")).join(" · ")`);
  const where = (w) => frames(`[...${F(w)}.d.querySelectorAll(".card")].map((e) => e.parentElement.dataset.name + ":" + e.querySelector("h2").textContent[0]).join(" ")`);
  const added = (now, orig) => now.split("\n").filter((l) => !orig.split("\n").includes(l)).map((l) => l.trim()).filter(Boolean).join(" | ");
  const choose = async (w, q, label) => {
    click(await point(w, q, 0.5, 0.5), 1, ["control"]);
    await wait(100);
    for (let i = 0; i < 8 && !(await selected())?.label.startsWith(label); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(50);
    const sel = await selected();
    if (!sel?.label.startsWith(label) || sel.width !== w) throw new Error(`--drag: ${label} at ${w} not selected (${sel?.label} at ${sel?.width})`);
  };
  // Each card order the frame `w` shows from the release on, painted frame by painted frame (by
  // requestAnimationFrame), until the write and its reload are in: "CTB" (no jump), "CTB>TCB>CTB" (one).
  const trail = (w) => js(`(() => {
    const seen = (window.__trail = []);
    const order = () => [...[...document.querySelectorAll("iframe")].findLast((f) => f.dataset.src === ${JSON.stringify(page)} && f.dataset.width === "${w}").contentDocument.querySelectorAll("#cards > .card")]
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left).map((e) => e.querySelector("h2").textContent[0]).join("");
    const tick = () => (seen.at(-1) !== order() && seen.push(order()), window.__trail === seen && requestAnimationFrame(tick));
    tick();
  })()`);
  // Press inside `from` (the selection stays), move in 10 steps to `to`, `look` while held, then
  // release (or Esc first); waits for the write and its reload. `trail`: the orders shown from the release on in frame `w`.
  const drag = async (from, to, look, esc = false, w = 1440, modifiers = []) => {
    const [v, html, css] = [await frames(versions), readHtml(), readCss()];
    send({ type: "mouseDown", ...from, button: "left", clickCount: 1, modifiers });
    for (let k = 1; k <= 10; k++) send({ type: "mouseMove", x: Math.round(from.x + ((to.x - from.x) * k) / 10), y: Math.round(from.y + ((to.y - from.y) * k) / 10), button: "left", modifiers }), await wait(15);
    await painted();
    const seen = await look();
    if (esc) send({ type: "keyDown", keyCode: "Escape" }), await painted();
    const after = esc && (await look());
    await trail(w);
    send({ type: "mouseUp", ...to, button: "left", clickCount: 1, modifiers });
    for (let t = 0; readHtml() === html && readCss() === css && t < (esc ? 30 : 150); t++) await wait(20);
    if (readHtml() !== html || readCss() !== css) await until(`${versions} !== ${JSON.stringify(v)}`), await wait(1100);
    return { seen, after, trail: await js("(() => { const t = window.__trail.join('>'); window.__trail = null; return t; })()") };
  };
  const undo = async () => {
    const v = await frames(versions);
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    await until(`${versions} !== ${JSON.stringify(v)}`);
    await wait(1100);
  };
  const held = () => js(`[!!document.querySelector(".ghost"), !!document.querySelector(".slot"), document.querySelector(".canvas").classList.contains("is-refused"), getComputedStyle(document.querySelector(".canvas")).cursor].join()`);
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} ${good ? "ok" : "WRONG"}`), (ok &&= good));
  send({ type: "keyDown", keyCode: "F" });
  await wait(200);
  const [shown0, where0] = [await shown(), await where(1440)];

  const [c1, c2, c3] = [1, 2, 3].map((n) => `#cards > .card:nth-of-type(${n})`);
  // 1440: card 1 onto card 2's right quarter = after it; the others frames as they were.
  await choose(1440, `${c1} > p`, "article.card");
  let r = await drag(await point(1440, c1, 0.5, 0.7), await point(1440, c2, 0.9, 0.5), async () => (await png("smoke-drag-held.png"), [await held(), await where(1440), await shown()].join(" / ")));
  const html1 = readHtml();
  const swapped = html1 !== origHtml && html1.split("\n").sort().join() === origHtml.split("\n").sort().join() && html1.indexOf("Componentes") < html1.indexOf("Tokens");
  const sel1 = await selected();
  await png("smoke-drag.png");
  check(r.seen.startsWith("true,true,false,") && r.seen.includes("Cards:C Cards:T Cards:B") && r.seen.endsWith("1440 CTB · 1024 TCB · 768 TCB · 540 TCB · 360 TCB") && r.trail === "CTB" && swapped && readCss() === origCss && sel1?.label === "article.card" && (await shown()) === "1440 CTB · 1024 CTB · 768 CTB · 540 CTB · 360 CTB",
    `card 1 → right of card 2 at 1440 → held ${r.seen} · from the release ${r.trail} · HTML ${swapped ? "the two blocks swapped" : `NOT as expected (+${added(html1, origHtml)})`} · CSS ${readCss() === origCss ? "kept" : "CHANGED"} · selected ${sel1?.label} · shown ${await shown()}`);
  await undo();
  check(readHtml() === origHtml && (await shown()) === shown0, `Ctrl+Z → HTML ${readHtml() === origHtml ? "as the original" : "DIFFERENT"} · shown ${await shown()}`);

  // 1440: card 2 onto card 1's left quarter = the first of the Cards, right after their <style>
  // Each card pressed above its bottom edge: the size handle is there.
  await choose(1440, `${c2} > p`, "article.card");
  r = await drag(await point(1440, c2, 0.25, 0.7), await point(1440, c1, 0.1, 0.5), async () => [await held(), await where(1440)].join(" / "));
  const htmlF = readHtml();
  const first = htmlF.split("\n").sort().join() === origHtml.split("\n").sort().join() && wrote(join(root, page), { from: start, has: /data-name="Cards">\n\s*<style>@scope \{[\s\S]*?<\/style>\n\s*<article class="card" style="--card-border: var\(--color-accent\)">\n\s*<h2 class="h4">Componentes/ }).ok;
  const selF = await selected();
  check(r.seen.startsWith("true,true,false,") && r.seen.includes("Cards:C Cards:T Cards:B") && r.trail === "CTB" && first && readCss() === origCss && selF?.label === "article.card" && selF.selector.endsWith(":nth-child(2)") && !lint(root).length,
    `card 2 → left of card 1 at 1440 → held ${r.seen} · from the release ${r.trail} · HTML ${first ? "the block first of the Cards, after their <style>" : `NOT as expected (+${added(htmlF, origHtml)})`} · selected ${selF?.label} ${selF?.selector.split(" > ").at(-1)} · shown ${await shown()}`);
  await undo();
  check(readHtml() === origHtml && (await shown()) === shown0, `Ctrl+Z → HTML ${readHtml() === origHtml ? "as the original" : "DIFFERENT"} · shown ${await shown()}`);

  // 1440: card 1 into the middle of the Hero.
  await choose(1440, `${c1} > p`, "article.card");
  r = await drag(await point(1440, c1, 0.5, 0.7), await point(1440, '[data-name="Hero"]', 0.5, 0.5), async () => [await held(), await where(1440), await frames('document.querySelectorAll(".hov").length')].join(" / "));
  const html2 = readHtml();
  const into = /<section class="section" data-name="Hero"[^>]*>(?:(?!<\/section>)[\s\S])*<article class="card">[\s\S]*?<\/section>\s*<section class="section" id="cards"/.test(html2) && html2.split("\n").length === origHtml.split("\n").length;
  check(r.seen.startsWith("true,true,false,") && r.seen.includes("Hero:T Cards:C Cards:B") && r.trail === "CB" && into && readCss() === origCss && !lint(root).length,
    `card 1 → middle of the Hero at 1440 → held ${r.seen} · from the release ${r.trail} · HTML ${into ? "the block inside the Hero" : `NOT as expected (+${added(html2, origHtml)})`} · now ${await where(1440)}`);
  await undo();
  check(readHtml() === origHtml && (await where(1440)) === where0, `Ctrl+Z → HTML ${readHtml() === origHtml ? "as the original" : "DIFFERENT"} · ${await where(1440)}`);

  // Esc in the middle: the page back at once, nothing written.
  await choose(1440, `${c1} > p`, "article.card");
  r = await drag(await point(1440, c1, 0.5, 0.7), await point(1440, c2, 0.9, 0.5), async () => [await held(), await where(1440)].join(" / "), true);
  check(r.seen.includes("Cards:C Cards:T") && r.after.startsWith("false,false,false,") && r.after.includes("Cards:T Cards:C") && readHtml() === origHtml && (await selected())?.label === "article.card",
    `drag + Esc → held ${r.seen} · after Esc ${r.after} · file ${readHtml() === origHtml ? "kept" : "CHANGED"} · selection ${(await selected())?.label}`);

  // Alt + drag (P1a 7): card 1 onto card 2's right quarter at 1440 leaves a copy where it was; it
  // goes after card 2, selected; one Ctrl+Z. The cards each frame shows (hidden ones left out): `seen`.
  const seen = () => frames(`${all}.map(({ f, d }) => f.dataset.width + " " + [...d.querySelectorAll("#cards > .card")].filter((e) => e.checkVisibility()).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left).map((e) => e.querySelector("h2").textContent[0]).join("")).join(" · ")`);
  await choose(1440, `${c1} > p`, "article.card");
  r = await drag(await point(1440, c1, 0.5, 0.7), await point(1440, c2, 0.9, 0.5), async () => [await held(), await where(1440)].join(" / "), false, 1440, ["alt"]);
  const htmlA = readHtml(), selA = await selected();
  const copiedA = (htmlA.match(/<h2 class="h4">Tokens/g) ?? []).length === 2 && (htmlA.match(/<article /g) ?? []).length === (origHtml.match(/<article /g) ?? []).length + 1;
  check(r.seen.includes("Cards:C Cards:T Cards:B") && copiedA && selA?.label === "article.card" && selA.selector.endsWith(":nth-child(4)") && (await seen()).split(" · ").every((x) => x.endsWith(" TCTB")) && !lint(root).length,
    `Alt + card 1 → right of card 2 at 1440 → held ${r.seen} · HTML ${copiedA ? "a copy stays, card 1 after card 2" : `NOT as expected (+${added(htmlA, origHtml)})`} · selected ${selA?.label} ${selA?.selector.split(" > ").at(-1)} · shown ${await seen()}`);
  await undo();
  check(readHtml() === origHtml && (await shown()) === shown0, `Ctrl+Z → HTML ${readHtml() === origHtml ? "as the original" : "DIFFERENT"} · shown ${await shown()}`);

  // Ctrl+D on card 1 at 1440: its copy right after it in every frame, selected; at 768 (off the
  // source, D5) the copy shows only there. One Ctrl+Z each.
  for (const w of [1440, 768]) {
    await choose(w, `${c1} > p`, "article.card");
    const v = await frames(versions);
    send({ type: "keyDown", keyCode: "D", modifiers: ["control"] });
    await until(`${versions} !== ${JSON.stringify(v)}`).catch(() => {});
    for (let t = 0; readHtml() === origHtml && t < 150; t++) await wait(20);
    await wait(1100);
    const [htmlD, selD, now] = [readHtml(), await selected(), await seen()];
    const want = (x) => x.endsWith(w === 1440 || x.startsWith(`${w} `) ? " TTCB" : " TCB");
    check((htmlD.match(/<h2 class="h4">Tokens/g) ?? []).length === 2 && selD?.label === "article.card" && selD.width === w && selD.selector.endsWith(":nth-child(3)") && now.split(" · ").every(want) && !lint(root).length,
      `Ctrl+D on card 1 at ${w} → ${added(htmlD, origHtml) || "nothing added"} · selected ${selD?.label} ${selD?.selector.split(" > ").at(-1)} at ${selD?.width} · shown ${now}`);
    await undo();
    check(readHtml() === origHtml, `Ctrl+Z → HTML ${readHtml() === origHtml ? "as the original" : "DIFFERENT"}`);
  }

  // 768 (off the source): the same drag = `order` in the @media (540px < width <= 768px) of the
  // <style>@scope of the 1st and the 3rd card (each gains one as 1st child, on lines of its own),
  // the 2nd keeps its place (order 0); nothing else in the file.
  await choose(768, `${c1} > p`, "article.card");
  r = await drag(await point(768, c1, 0.5, 0.7), await point(768, c2, 0.6, 0.9), async () => [await held(), await where(768), await shown()].join(" / "), false, 768);
  const html3 = readHtml();
  const block = (cls, n) => new RegExp(`<article class="${cls}">\\n(\\s+)<style>@scope \\{\\n\\1\\s+@media \\(540px < width <= 768px\\) \\{ :scope \\{ order: ${n}; \\} \\}\\n\\1\\}</style>\\n\\1<h2`);
  const o768 = wrote(join(root, page), { from: start, lines: "6 0", has: [block("card", 1), block("card card--destaque", 2)] });
  const rest = html3.replace(/\n\s*<style>@scope \{\n\s*@media \(540px < width <= 768px\) \{ :scope \{ order: \d; \} \}\n\s*\}<\/style>/g, "") === origHtml;
  check(r.seen.startsWith("true,true,false,") && r.seen.includes("Cards:T Cards:C Cards:B") && r.seen.endsWith("1440 TCB · 1024 TCB · 768 CTB · 540 TCB · 360 TCB") && r.trail === "CTB" && o768.ok && rest && readCss() === origCss && !lint(root).length
    && (await shown()) === "1440 TCB · 1024 TCB · 768 CTB · 540 TCB · 360 TCB",
    `card 1 → below card 2 at 768 → held ${r.seen} · from the release ${r.trail} · ${page} ${o768.lines} (${added(html3, origHtml)}) ${o768.ok ? "order in each <style>'s @media" : "NOT as expected"}, the rest ${rest ? "the same" : "CHANGED"} · sheets ${readCss() === origCss ? "kept" : "CHANGED"} · shown ${await shown()}`);
  await undo();
  check(readCss() === origCss && readHtml() === origHtml && (await shown()) === shown0, `Ctrl+Z → CSS and HTML ${readCss() === origCss && readHtml() === origHtml ? "as the original" : "DIFFERENT"} · shown ${await shown()}`);

  // 768: the Hero's h1 (its parent a block) is refused.
  await choose(768, '[data-name="Hero"] > h1', "h1.title");
  r = await drag(await point(768, '[data-name="Hero"] > h1', 0.5, 0.5), await point(768, '[data-name="Hero"] > p', 0.5, 0.9), held);
  check(r.seen.startsWith("true,true,true,not-allowed") && readCss() === origCss && readHtml() === origHtml && (await held()).startsWith("false,false,false,"),
    `the Hero's h1 → below its p at 768 (block) → held ${r.seen} · files ${readCss() === origCss && readHtml() === origHtml ? "untouched" : "CHANGED"} · after ${await held()}`);
  const chars = await js("getSelection().toString().length");
  check(chars === 0, `text selected on the way: ${chars} chars`);

  // A reversed flex (the "AI" writes the Cards' <style>): the cards show right to left, and card 1
  // (the rightmost) dropped on the left quarter of card 3 (the leftmost) is the last one in the file.
  const rewrite = async (text) => {
    const v = await frames(versions);
    writeFileSync(join(root, page), text);
    await until(`${versions} !== ${JSON.stringify(v)}`);
    await wait(1100);
  };
  // Alt + drag on the Marca, absolute with its sides (the "AI" writes them, as --nudge): the copy keeps
  // the old sides, the Marca goes by its own; one Ctrl+Z.
  const marca = '<span data-name="Marca"><style>@scope { :scope { position: absolute; width: 20rem; height: 20rem; top: 1rem; left: 18rem; } }</style></span>'; // big enough to press off its handles
  const sided = origHtml.replace('<span data-name="Marca" style="position: absolute; width: 1rem; height: 1rem"></span>', marca);
  await rewrite(sided);
  await choose(1440, '[data-name="Marca"]', "span");
  await until(`document.querySelector(".style")?.dataset.for === ${JSON.stringify(`${page}|1440|${(await selected()).selector}`)}`).then(() => wait(300)); // the move grip is the panel's
  const m0 = await point(1440, '[data-name="Marca"]', 0.5, 0.5);
  r = await drag(m0, { x: m0.x + 60, y: m0.y + 30 }, held, false, 1440, ["alt"]);
  const htmlM = readHtml();
  const twoM = (htmlM.match(/data-name="Marca"/g) ?? []).length === 2 && htmlM.split(marca).length === 2 && htmlM.indexOf(marca) > htmlM.indexOf('data-name="Marca"');
  check(sided !== origHtml && r.seen.startsWith("false,false,false,") && twoM && !lint(root).length, `Alt + the Marca (absolute) +60,+30 screen px → held ${r.seen} · ${twoM ? "a copy after it with the old sides, the Marca by its own" : `NOT as expected (+${added(htmlM, sided)})`}`);
  await undo();
  check(readHtml() === sided, `Ctrl+Z → HTML ${readHtml() === sided ? "as before the drag (one step)" : `DIFFERENT (+${added(readHtml(), sided)})`}`);
  await rewrite(origHtml);
  const grid = ":scope { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.5rem; }";
  const reversed = origHtml.replace(grid, ":scope { display: flex; flex-direction: row-reverse; gap: 1.5rem; }");
  await rewrite(reversed);
  const shownR = await shown();
  await choose(1440, `${c1} > p`, "article.card");
  r = await drag(await point(1440, c1, 0.5, 0.7), await point(1440, c3, 0.1, 0.5), async () => [await held(), await where(1440), await shown()].join(" / "));
  const html4 = readHtml();
  const last = reversed !== origHtml && html4.split("\n").sort().join() === reversed.split("\n").sort().join() && html4.indexOf("Componentes") < html4.indexOf("Breakpoints") && html4.indexOf("Breakpoints") < html4.indexOf("Tokens");
  check(shownR.startsWith("1440 BCT") && r.seen.includes("Cards:C Cards:B Cards:T") && r.seen.includes("1440 TBC") && last && (await shown()).startsWith("1440 TBC") && !lint(root).length,
    `row-reverse (shown ${shownR.slice(0, 8)}): card 1 → left of card 3 at 1440 → held ${r.seen} · HTML ${last ? "the block last in the file" : `NOT as expected (+${added(html4, reversed)})`} · shown ${await shown()}`);
  if (html4 !== reversed) await undo();
  check(readHtml() === reversed, `Ctrl+Z → HTML ${readHtml() === reversed ? "as the AI wrote it" : "DIFFERENT"}`);
  await rewrite(origHtml);
  const problems = lint(root);
  check(readHtml() === origHtml && readCss() === origCss && !problems.length, `end → ${page} and the sheets ${readHtml() === origHtml && readCss() === origCss ? "as at the start" : "DIFFERENT"} · lint ${problems.length ? JSON.stringify(problems).slice(0, 300) : "empty"}`);
  console.log(`drag: ${page}, source 1440, 768\n${log.join("\n")}\ndrag: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
}
