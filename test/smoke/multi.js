// gesture · --multi
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait, watch, wrote } from "./helpers.js";

export default async function multi(t) {
  const { click, frames, js, out, painted, pick, png, root, selected, selectorOf, send, settled, tool, until, win } = t;
  // Several elements selected (2026-11-17), real input on index.html of site-formato (source 1440):
  // Shift + click on the canvas adds the element a click would select, or takes it out; Ctrl +
  // Shift + click the one under the pointer; each shows its outline alone, its row marked, and
  // the panel says how many; the socket's `selection` lists the others; Shift + click in
  // another frame selects there alone; in the Layers Ctrl adds or takes out a row and Shift
  // takes the range from the row clicked last; Esc goes back to the one clicked last. Delete takes
  // them all out of the file (one inside another with it) or, at 768, hides each with `display:
  // none` in the @media of its <style>@scope; a drag of their rows or of one of them on the canvas,
  // and an arrow, move them all, side by side in the file's order (at 768 by `order` in the @media
  // of each one's <style>); into a <p> or into one of them: refused. Each one write, one Ctrl+Z. A
  // value typed in the panel goes to each one's <style> in one batch (at 768 in its @media; one
  // inside the other: the inner one's path follows the <style> its parent gains), and a field whose
  // values differ shows "Mixed". A drag from the empty part of the selection's parent draws a marquee
  // that selects what it crosses (P1a 8). No sheet touched, the lint empty at the end.
  const page = "index.html";
  if (!readFileSync(join(root, page), "utf8").includes('id="cards" data-name="Cards"')) throw new Error("--multi needs site-formato");
  const readOf = (name) => () => readFileSync(join(root, name), "utf8");
  // The three sheets as one text: the format writes none of them here.
  const [readCss, readHtml] = [() => ["tokens.css", "components.css", "styles.css"].map((f) => readOf(f)()).join("\0"), readOf(page)];
  const [origCss, origHtml] = [readCss(), readHtml()];
  // Measured against the page as this module finds it.
  const start = (name) => join(out, `multi-start-${name}`);
  writeFileSync(start(page), origHtml);
  const numstat = (name) => wrote(join(root, name), { from: start(name) }).lines;
  const all = `fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(page)})`;
  const F = (w) => `${all}.findLast(({ f }) => f.dataset.width === "${w}")`;
  const point = (w, q, fx, fy) => frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(q)}).getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + b.width * ${fx}) * z), y: Math.round(r.top + (b.top + b.height * ${fy}) * z) }; })(${F(w)})`);
  // The row of path `p` in the Layers of the frame `w`, brought into view: the middle of its tag.
  const row = (w, p) => js(`(() => { const e = document.querySelector('.layers[data-key^="${page}|${w}|"] .layers__row[data-path="${p}"]'); if (!e) return null;
    e.scrollIntoView({ block: "nearest" }); const t = e.querySelector(".layers__name").getBoundingClientRect(); return { x: Math.round(t.left + t.width / 2), y: Math.round(t.top + t.height / 2) }; })()`);
  const choose = async (w, q, label) => {
    click(await point(w, q, 0.5, 0.5), 1, ["control"]);
    await wait(100);
    for (let i = 0; i < 8 && !(await selected())?.label.startsWith(label); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(50);
    const sel = await selected();
    if (!sel?.label.startsWith(label) || sel.width !== w) throw new Error(`--multi: ${label} at ${w} not selected (${sel?.label} at ${sel?.width})`);
  };
  // What shows: the outlines on the canvas (handles and label only with one), the rows marked, the
  // panel's header and the one clicked last, by its path.
  const look = () => js(`(() => { const q = (s) => [...document.querySelectorAll(s)], p = JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null");
    return { n: q(".sel").length, grips: q(".sel__size").length, labels: q(".sel__label").length, rows: q('.layers__row[aria-selected="true"]').map((e) => e.dataset.path).join(" · "),
      where: (() => { const t = document.querySelector(".style .style__title"); return t ? (t.querySelector(".style__name") ?? t.childNodes[0]).textContent.trim() : ""; })(), width: p?.width ?? 0, last: p ? p.selector.split(" > ").slice(1).map((t) => parseInt(t.match(/\\d+/)[0]) - 1).join(" ") : "none" }; })()`);
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} ${good ? "ok" : "WRONG"}`), (ok &&= good));
  // Waits (3 s) for what shows to be `want` (a look's fields), then says what it is.
  const expect = async (what, want) => {
    const good = (s) => Object.entries(want).every(([k, v]) => (v instanceof RegExp ? v.test(s[k]) : s[k] === v));
    let s = await look();
    for (const t0 = Date.now(); !good(s) && Date.now() - t0 < 3000; s = await look()) await wait(30);
    check(good(s), `${what} → ${s.n} outline${s.n === 1 ? "" : "s"}, ${s.grips} size handles, ${s.labels} label${s.labels === 1 ? "" : "s"} · rows [${s.rows}] · "${s.where}" · last [${s.last}] at ${s.width}`);
  };
  // The Cards' first child is their <style>: the cards are its children 1 to 3.
  const [C1, C2, C3, H1, P1, SEC, HERO] = ["1 1 1 1", "1 1 1 2", "1 1 1 3", "1 1 0 0", "1 1 0 1", "1 1 1", "1 1 0"];
  const card = (n) => `#cards > .card:nth-of-type(${n})`;
  const [h1, lead, hero] = ['[data-name="Hero"] > h1', '[data-name="Hero"] > p', '[data-name="Hero"]'];
  // The Layers as this module finds them alone: all closed but the rows of the selection it
  // starts from (a module before may have left a card open, and a range is of the rows shown).
  // Nothing selected first: Collapse all keeps the selection's rows open.
  for (let i = 0; i < 8 && (await selected()); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(50);
  await js('document.querySelector(\'.panel__action[aria-label="Collapse all"]\').click()');
  await pick();
  send({ type: "keyDown", keyCode: "F" });
  await wait(200);

  // The canvas: Shift + click, Ctrl + Shift + click, Shift + click on a selected one.
  await choose(1440, `${card(1)} > p`, "article.card");
  await expect("card 1", { n: 1, grips: 8, labels: 1, rows: C1, where: "article.card", last: C1 });
  click(await point(1440, card(2), 0.5, 0.5), 1, ["shift"]);
  await expect("Shift + click on card 2", { n: 2, grips: 0, labels: 0, rows: `${C1} · ${C2}`, where: "2 selected", last: C2 });
  await png("smoke-multi.png");
  click(await point(1440, h1, 0.5, 0.5), 1, ["control", "shift"]);
  await expect("Ctrl + Shift + click on the h1", { n: 3, grips: 0, labels: 0, rows: `${H1} · ${C1} · ${C2}`, where: "3 selected", last: H1 });
  click(await point(1440, card(2), 0.5, 0.5), 1, ["shift"]);
  await expect("Shift + click on card 2 again", { n: 2, rows: `${H1} · ${C1}`, where: "2 selected", last: H1 });
  const mcp = (await tool("selection")).result;
  check(mcp?.label === "h1.title" && mcp.rules.groups.length > 0 && mcp.also?.length === 1 && mcp.also[0].label === "article.card" && mcp.also[0].selector === selectorOf(C1),
    `selection over the socket → ${mcp?.label}, ${mcp?.rules?.groups.length} rules, also [${(mcp?.also ?? []).map((o) => `${o.label} ${o.selector === selectorOf(C1) ? "card 1" : o.selector}`).join(", ")}]`);
  // Another frame: the selection starts over there.
  click(await point(768, card(2), 0.5, 0.5), 1, ["shift"]);
  await expect("Shift + click in the 768 frame", { n: 1, labels: 1, width: 768, where: /^(?!.*selected)/ });

  // The Layers: Ctrl one more, Shift the range from the row clicked last, Ctrl one less.
  await choose(1440, `${card(1)} > p`, "article.card");
  await expect("card 1 again", { n: 1, rows: C1, width: 1440 });
  click(await row(1440, C3), 1, ["control"]);
  await expect("Ctrl + click on the row of card 3", { n: 2, grips: 0, rows: `${C1} · ${C3}`, where: "2 selected", last: C3 });
  click(await row(1440, C2), 1, ["shift"]);
  await expect("Shift + click on the row of card 2", { n: 2, rows: `${C2} · ${C3}`, where: "2 selected", last: C2 });
  click(await row(1440, C1));
  await expect("a click on the row of card 1", { n: 1, grips: 8, rows: C1, last: C1 });
  click(await row(1440, C3), 1, ["shift"]);
  // The range is of the rows shown: card 1 is open (its <p> was clicked), so its two children are in it.
  await expect("Shift + click on the row of card 3", { n: 5, grips: 0, labels: 0, rows: `${C1} · ${C1} 0 · ${C1} 1 · ${C2} · ${C3}`, where: "5 selected", last: C3 });
  click(await row(1440, C2), 1, ["control"]);
  await expect("Ctrl + click on the row of card 2", { n: 4, rows: `${C1} · ${C1} 0 · ${C1} 1 · ${C3}`, where: "4 selected", last: C3 });
  send({ type: "keyDown", keyCode: "Escape" });
  await expect("Esc", { n: 1, grips: 8, labels: 1, rows: C3, where: "article.card.card--destaque", last: C3 });
  click(await point(1440, card(1), 0.5, 0.5), 1, ["shift"]);
  await expect("Shift + click on card 1", { n: 2, rows: `${C1} · ${C3}`, where: "2 selected", last: C1 });
  click(await point(1440, card(2), 0.5, 0.5));
  await expect("a click on card 2", { n: 1, grips: 8, labels: 1, rows: C2, last: C2 });

  // The marquee (P1a 8): card 2 selected, a drag from the Cards' padding below the gap between cards 1
  // and 2 (the empty part of its parent, away from the handles) over cards 2 and 3 selects them as it goes; Esc on the way ends it with the press's
  // (the Cards, as a click there); a press with no drag selects the Cards; Shift + drag adds card 1.
  const gap = () => frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, [a, b] = [d.querySelector(${JSON.stringify(card(1))}), d.querySelector(${JSON.stringify(card(2))})].map((e) => e.getBoundingClientRect());
    const s = d.querySelector("#cards").getBoundingClientRect();
    return { x: Math.round(r.left + ((a.right + b.left) / 2) * z), y: Math.round(r.top + ((a.bottom + s.bottom) / 2) * z) }; })(${F(1440)})`);
  const sweep = async (to, mods = [], esc = false, shot = null) => {
    const [a, b] = [await gap(), await to];
    send({ type: "mouseDown", x: a.x, y: a.y, button: "left", clickCount: 1, modifiers: mods });
    for (let i = 1; i <= 6; i++) send({ type: "mouseMove", x: Math.round(a.x + ((b.x - a.x) * i) / 6), y: Math.round(a.y + ((b.y - a.y) * i) / 6), button: "left", modifiers: mods }), await wait(30);
    const band = await js('!!document.querySelector(".marquee")');
    if (shot) await png(shot);
    if (esc) send({ type: "keyDown", keyCode: "Escape" }), await wait(50);
    send({ type: "mouseUp", x: b.x, y: b.y, button: "left", clickCount: 1, modifiers: mods });
    await wait(100);
    return band;
  };
  check(await sweep(point(1440, card(3), 0.5, 0.8), [], false, "smoke-multi-marquee.png"), "marquee drawn while dragging");
  await expect("a drag from the gap over cards 2 and 3", { n: 2, grips: 0, rows: `${C2} · ${C3}`, where: "2 selected", last: C3 });
  check(!(await js('!!document.querySelector(".marquee")')), "marquee gone on release");
  await sweep(point(1440, card(3), 0.5, 0.8), [], true);
  await expect("the same drag with Esc on the way", { n: 1, rows: SEC, last: SEC });
  await choose(1440, `${card(2)} > p`, "article.card"); // a click in the Cards selected keeps them
  click(await gap());
  await expect("a click on the gap", { n: 1, rows: SEC, last: SEC });
  await choose(1440, `${card(2)} > p`, "article.card");
  await sweep(point(1440, card(3), 0.5, 0.8));
  await sweep(point(1440, card(1), 0.5, 0.8), ["shift"]);
  await expect("Shift + drag from the gap over card 1", { n: 3, rows: `${C1} · ${C2} · ${C3}`, where: "3 selected", last: C1 });
  click(await point(1440, card(2), 0.5, 0.5));
  await expect("a click on card 2 once more", { n: 1, grips: 8, rows: C2, last: C2 });
  check(readCss() === origCss && readHtml() === origHtml, `files ${readCss() === origCss && readHtml() === origHtml ? "untouched" : "CHANGED"}`);

  // Delete and the moves take them all, each one write and one Ctrl+Z step.
  const versions = `${all}.map(({ f }) => f.dataset.version).join()`;
  // Waits for a write (3 s; none: false), its reloads and the end of its undo step.
  const written = async (html, css, ms = 3000) => {
    for (const t0 = Date.now(); readHtml() === html && readCss() === css && Date.now() - t0 < ms; ) await wait(20);
    if (readHtml() === html && readCss() === css) return false;
    await wait(300), await settled(), await wait(1100);
    return true;
  };
  const undo = async () => {
    const [html, css] = [readHtml(), readCss()];
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    await written(html, css);
  };
  const same = () => (readCss() === origCss && readHtml() === origHtml ? "as the original" : "DIFFERENT");
  const shown = () => frames(`${all}.map(({ f, d }) => f.dataset.width + " " + [...d.querySelectorAll("#cards > .card")].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left).map((e) => e.querySelector("h2").textContent[0]).join("")).join(" · ")`);
  const order = () => ["Tokens", "Componentes", "Breakpoints"].sort((a, b) => readHtml().indexOf(a) - readHtml().indexOf(b)).map((t) => t[0]).join("");
  const lines = (t) => t.split("\n").sort().join("\n");
  const added = (now, orig) => now.split("\n").filter((l) => !orig.split("\n").includes(l)).map((l) => l.trim()).filter(Boolean).join(" | ");
  const tap = (keyCode) => (send({ type: "keyDown", keyCode }), send({ type: "keyUp", keyCode }));
  // A card's block in the page, by its heading.
  const blockOf = (html, title) => html.match(new RegExp(`<article[^>]*>(?:(?!</article>)[\\s\\S])*?<h2 class="h4">${title}</h2>[\\s\\S]*?</article>`))?.[0] ?? "";
  // Every `order` of the page in a @media (540px < width <= 768px) of an element's <style>, alone there; the cards that have one.
  const orders768 = (html) => { const all = (html.match(/order: \d+;/g) ?? []).length, inMedia = (html.match(/@media \(540px < width <= 768px\) \{ :scope \{ order: \d+; \} \}/g) ?? []).length;
    return all === inMedia ? ["Tokens", "Componentes", "Breakpoints"].filter((t) => blockOf(html, t).includes("order:")).map((t) => t[0]).join("") : `${all - inMedia} OUTSIDE A @media`; };
  // Cards 1 and 2 of the frame `w` selected, card 2 clicked last.
  const pair = async (w) => {
    await choose(w, `${card(1)} > p`, "article.card");
    click(await point(w, card(2), 0.5, 0.5), 1, ["shift"]);
    await expect(`cards 1 and 2 at ${w}`, { n: 2, rows: `${C1} · ${C2}`, where: "2 selected", width: w });
    await wait(400); // the panel's read of card 2 in: a Delete under it would leave the main reading an element the file no longer has
  };
  // Press at `from`, 10 steps to `to`, `look` while held, release.
  const drag = async (from, to, look = async () => "") => {
    send({ type: "mouseDown", ...from, button: "left", clickCount: 1 });
    for (let k = 1; k <= 10; k++) send({ type: "mouseMove", x: Math.round(from.x + ((to.x - from.x) * k) / 10), y: Math.round(from.y + ((to.y - from.y) * k) / 10), button: "left" }), await wait(15);
    await painted();
    const seen = await look();
    send({ type: "mouseUp", ...to, button: "left", clickCount: 1 });
    return seen;
  };
  const shown0 = await shown();

  // Delete on the source: both leave the file; one Ctrl+Z brings both back.
  await pair(1440);
  tap("Delete");
  let changed = await written(origHtml, origCss);
  check(changed && numstat(page) === "0 8" && !lint(root).length && !readHtml().includes("Tokens") && !readHtml().includes("Componentes") && readHtml().includes("Breakpoints") && readCss() === origCss && (await shown()) === shown0.replace(/TCB/g, "B"),
    `Delete with cards 1 and 2 at 1440 → ${page} ${numstat(page)} · shown ${await shown()}`);
  await undo();
  check(same() === "as the original" && (await shown()) === shown0, `Ctrl+Z → ${same()} · shown ${await shown()}`);
  // One inside another: the section's removal takes its card.
  await choose(1440, `${card(1)} > p`, "article.card");
  click(await row(1440, SEC), 1, ["control"]);
  await expect("card 1 and its section", { n: 2, rows: `${SEC} · ${C1}`, where: "2 selected" });
  tap("Delete");
  changed = await written(origHtml, origCss);
  const gone = !readHtml().includes('id="cards"') && !readHtml().includes("Breakpoints") && readHtml().includes("Bloco alto") && readHtml().includes('<h1 class="title">');
  check(changed && gone && !lint(root).length, `Delete with the Cards section and card 1 → ${page} ${numstat(page)}, ${gone ? "the section and its cards gone" : "NOT as expected"}`);
  await undo();
  check(same() === "as the original", `Ctrl+Z → ${same()}`);

  // Delete at 768: each hidden in the @media (540px < width <= 768px) of its own <style> (each gains one,
  // on its line: their text starts there), nothing else in the page.
  await choose(768, lead, "p.lead");
  click(await row(768, H1), 1, ["control"]);
  await expect("the h1 and p.lead at 768", { n: 2, rows: `${H1} · ${P1}`, where: "2 selected", width: 768 });
  tap("Delete");
  changed = await written(origHtml, origCss);
  const html1 = readHtml();
  const none = "<style>@scope { @media (540px < width <= 768px) { :scope { display: none; } } }</style>";
  const hid = wrote(join(root, page), { from: start(page), lines: "2 2", has: [`<h1 class="title">${none}Uma página`, `<p class="lead">${none}Pequena`] }).ok;
  const vis = await frames(`${all}.map(({ f, d }) => f.dataset.width + " " + [${JSON.stringify(h1)}, ${JSON.stringify(lead)}].map((q) => (getComputedStyle(d.querySelector(q)).display === "none" ? "-" : "o")).join("")).join(" · ")`);
  check(changed && hid && readCss() === origCss && !lint(root).length && vis === "1440 oo · 1024 oo · 768 -- · 540 oo · 360 oo" && (await look()).n === 0,
    `Delete with them at 768 → ${page} ${numstat(page)} +(${added(html1, origHtml)}) ${hid ? "each in the @media of its <style>" : "NOT as expected"} · sheets ${readCss() === origCss ? "kept" : "CHANGED"} · shown ${vis}`);
  await undo();
  check(same() === "as the original", `Ctrl+Z → ${same()}`);

  // The Layers: the rows of cards 1 and 2 dragged below card 3.
  await pair(1440);
  const [r1, r3] = [await row(1440, C1), await row(1440, C3)];
  const rowH = await js(`document.querySelector('.layers__row[data-path="${C3}"]').offsetHeight`);
  let seen = await drag(r1, { x: r3.x, y: Math.round(r3.y + rowH / 2 - 2) }, () => js('document.querySelectorAll(".layers__row.is-dragged").length + " rows dragged, line " + !!document.querySelector(".layers__line")'));
  changed = await written(origHtml, origCss);
  check(changed && seen === "2 rows dragged, line true" && order() === "BTC" && lines(readHtml()) === lines(origHtml) && (await shown()) === shown0.replace(/TCB/g, "BTC"),
    `rows of cards 1 and 2 → below card 3 → ${seen} · file order ${order()} · shown ${await shown()}`);
  await expect("after the drop", { n: 2, rows: `${C2} · ${C3}`, where: "2 selected" });
  await undo();
  check(same() === "as the original" && (await shown()) === shown0, `Ctrl+Z → ${same()} · shown ${await shown()}`);
  // Into a <p>: refused for all, the file kept.
  await pair(1440);
  const rp = await row(1440, P1);
  seen = await drag(await row(1440, C1), rp);
  changed = await written(origHtml, origCss, 1000);
  const why = await js(`document.querySelector('.layers__row[data-path="${C1}"]')?.title ?? ""`);
  check(!changed && why === "the browser does not allow <article> inside <p>", `rows of cards 1 and 2 → into p.lead → "${why}" · files ${same()}`);

  // The canvas: pressed on card 1 and dropped on the right of card 3.
  await pair(1440);
  seen = await drag(await point(1440, card(1), 0.5, 0.7), await point(1440, card(3), 0.9, 0.5), () => js('[!!document.querySelector(".ghost"), !!document.querySelector(".slot"), document.querySelector(".canvas").classList.contains("is-refused")].join()'));
  changed = await written(origHtml, origCss);
  check(changed && seen === "true,true,false" && order() === "BTC" && lines(readHtml()) === lines(origHtml) && readCss() === origCss && (await shown()) === shown0.replace(/TCB/g, "BTC"),
    `cards 1 and 2, card 1 dragged → right of card 3 at 1440 → held ${seen} · file order ${order()} · shown ${await shown()}`);
  await expect("after the drop", { n: 2, rows: `${C2} · ${C3}`, where: "2 selected" });
  await undo();
  check(same() === "as the original" && (await shown()) === shown0, `Ctrl+Z → ${same()} · shown ${await shown()}`);
  // A click on one of them, no drag: that one alone.
  await pair(1440);
  click(await point(1440, card(1), 0.5, 0.7));
  await expect("a click on card 1 of the two", { n: 1, grips: 8, rows: C1, last: C1 });
  // Into one of them: refused, nothing written.
  await choose(1440, h1, "section.section");
  click(await row(1440, C1), 1, ["control"]);
  await expect("the Hero and card 1", { n: 2, rows: `${HERO} · ${C1}`, where: "2 selected" });
  seen = await drag(await point(1440, card(1), 0.5, 0.7), await point(1440, hero, 0.5, 0.5), () => js('[document.querySelector(".canvas").classList.contains("is-refused"), getComputedStyle(document.querySelector(".canvas")).cursor].join()'));
  changed = await written(origHtml, origCss, 1000);
  check(!changed && seen === "true,not-allowed", `card 1 dragged → into the Hero, selected too → held ${seen} · files ${same()}`);

  // Arrows: both cards past card 3, one write; at the end nothing more.
  await pair(1440);
  tap("Right");
  changed = await written(origHtml, origCss);
  const html2 = readHtml();
  check(changed && order() === "BTC" && lines(html2) === lines(origHtml) && (await shown()) === shown0.replace(/TCB/g, "BTC"), `→ with cards 1 and 2 at 1440 → file order ${order()} · shown ${await shown()}`);
  await expect("after the arrow", { n: 2, rows: `${C2} · ${C3}`, where: "2 selected" });
  tap("Right");
  changed = await written(html2, origCss, 1000);
  check(!changed, `→ again, at the end → ${changed ? "WROTE" : "nothing written"}`);
  await undo();
  check(same() === "as the original" && (await shown()) === shown0, `Ctrl+Z → ${same()} · shown ${await shown()}`);

  // 768 (off the source): the arrow and the drag give cards 1 and 2 each its `order` in the
  // @media (540px < width <= 768px) of its <style> (card 2's style="" moved in), the file's order and
  // the sheets as they were.
  const at768 = shown0.replace("768 TCB · 540 TCB · 360 TCB", "768 BTC · 540 TCB · 360 TCB");
  await pair(768);
  tap("Down");
  changed = await written(origHtml, origCss);
  const html3 = readHtml();
  const tc = (html) => /^TC/.test(orders768(html)) && !blockOf(html, "Componentes").includes("style=");
  check(changed && tc(html3) && readCss() === origCss && order() === "TCB" && !lint(root).length && (await shown()) === at768,
    `↓ with cards 1 and 2 at 768 → ${page} ${numstat(page)} +(${added(html3, origHtml)}) · order in the @media of ${orders768(html3)} · shown ${await shown()}`);
  await undo();
  check(same() === "as the original" && (await shown()) === shown0, `Ctrl+Z → ${same()} · shown ${await shown()}`);
  await pair(768);
  // At 768 the cards stack and the page scrolls inside its frame, card 3 past its edge: scrolled so
  // cards 1 and 3 both show, as one would before the drag (the drag holds that scroll), and back after.
  const scroll = (y) => frames(`(({ d }) => { const s = d.scrollingElement; s.scrollTop = ${y} ?? d.querySelector(${JSON.stringify(card(1))}).getBoundingClientRect().top + s.scrollTop - 40; })(${F(768)})`);
  await scroll(null), await painted();
  seen = await drag(await point(768, card(1), 0.5, 0.7), await point(768, card(3), 0.5, 0.9));
  changed = await written(origHtml, origCss);
  check(changed && tc(readHtml()) && readCss() === origCss && order() === "TCB" && !lint(root).length && (await shown()) === at768,
    `cards 1 and 2, card 1 dragged → below card 3 at 768 → ${page} ${numstat(page)} · order in the @media of ${orders768(readHtml())} · shown ${await shown()}`);
  await undo();
  await scroll(0);
  check(same() === "as the original" && (await shown()) === shown0, `Ctrl+Z → ${same()} · shown ${await shown()}`);

  // The panel: a value typed goes to each one's <style>, one batch, one Ctrl+Z step.
  const input = (prop) => `document.querySelector('.style [data-prop="${prop}"]')`;
  // A field as "value|hint", waited for (4 s) to be `want`.
  // value|hint; an empty field's hint is its grey placeholder (Mixed, the computed value).
  const field = async (prop, want) => {
    const read = () => js(`(() => { const i = ${input(prop)}; return i ? i.value + "|" + (i.closest(".style__field").querySelector(".style__hint")?.textContent || (i.value ? "" : i.placeholder)) : "none"; })()`);
    let f = await read();
    for (const t0 = Date.now(); !(want instanceof RegExp ? want.test(f) : f === want) && Date.now() - t0 < 4000; f = await read()) await wait(50);
    return f;
  };
  const type = async (prop, text) => {
    click(await js(`(() => { const i = ${input(prop)}; i.scrollIntoView({ block: "center" }); const r = i.getBoundingClientRect(); return { x: Math.round(r.left + 12), y: Math.round(r.top + r.height / 2) }; })()`));
    await wait(50);
    await js("document.activeElement.select()");
    await win.webContents.insertText(text);
    await painted();
    send({ type: "keyDown", keyCode: "Return" });
  };
  const pads = (w) => frames(`[...${F(w)}.d.querySelectorAll(".card")].map((e) => getComputedStyle(e).paddingTop).join(" ")`);
  // The <style>@scope a card gains: on lines of its own, one step in (its content starts on the next line).
  const gained = (cls, css, title) => new RegExp(`<article class="${cls}">\\n(\\s+)<style>@scope \\{\\n\\1\\s+${css.replace(/[().{}]/g, "\\$&")}\\n\\1\\}</style>\\n\\1<h2 class="h4">${title}`);
  // Two .card: each one's <style> (card 2's style="" moved into it), one write; card 3 as it was.
  await pair(1440);
  let shows = await field("padding", "card-pad|");
  await type("padding", "1rem");
  changed = await written(origHtml, origCss);
  const html4 = readHtml();
  const two = wrote(join(root, page), { from: start(page), has: [gained("card", ":scope { padding: 1rem; }", "Tokens"), gained("card", ":scope { --card-border: var(--color-accent); padding: 1rem; }", "Componentes")] });
  check(changed && shows === "card-pad|" && two.ok && two.lines === "7 1" && readCss() === origCss && !lint(root).length && (await pads(1440)) === "16px 16px 40px",
    `padding "1rem" with cards 1 and 2 (field "${shows}") → ${page} ${two.lines}: +(${added(html4, origHtml)}) · sheets ${readCss() === origCss ? "kept" : "CHANGED"} · paddings ${await pads(1440)}`);
  await undo();
  check(same() === "as the original", `Ctrl+Z → ${same()}`);
  // A .card and the h1: the size differs (Mixed); typed, it goes into the <style> of each.
  await choose(1440, `${card(1)} > p`, "article.card");
  click(await point(1440, h1, 0.5, 0.5), 1, ["control", "shift"]);
  await expect("card 1 and the h1", { n: 2, rows: `${H1} · ${C1}`, where: "2 selected", last: H1 });
  shows = await field("font-size", "|Mixed");
  await png("smoke-multi-mixed.png");
  await type("font-size", "2rem");
  changed = await written(origHtml, origCss);
  const html5 = readHtml();
  const sizes = await frames(`[${JSON.stringify(card(1))}, ${JSON.stringify(h1)}].map((q) => getComputedStyle(${F(1440)}.d.querySelector(q)).fontSize).join(" ")`);
  const after = await field("font-size", /^2rem\|/);
  const both = wrote(join(root, page), { from: start(page), lines: "4 1", has: [gained("card", ":scope { font-size: 2rem; }", "Tokens"), '<h1 class="title" data-name="Text 1"><style>@scope { :scope { font-size: 2rem; } }</style>Uma página'] });
  check(changed && shows === "|Mixed" && both.ok && readCss() === origCss && !lint(root).length && sizes === "32px 32px" && after.startsWith("2rem|"),
    `font-size "2rem" with card 1 and the h1 (field "${shows}") → ${page} ${both.lines}: +(${added(html5, origHtml)}) · sizes ${sizes} · field now "${after}"`);
  await undo();
  check(same() === "as the original", `Ctrl+Z → ${same()}`);
  // 768: a .card and the .card--destaque, each in the @media (540px < width <= 768px) of its <style>.
  await choose(768, `${card(1)} > p`, "article.card");
  click(await row(768, C3), 1, ["control"]);
  await expect("cards 1 and 3 at 768", { n: 2, rows: `${C1} · ${C3}`, where: "2 selected", width: 768 });
  shows = await field("padding", "|Mixed");
  await type("padding", "1rem");
  changed = await written(origHtml, origCss);
  const html6 = readHtml();
  const pad768 = "@media (540px < width <= 768px) { :scope { padding: 1rem; } }";
  const at = wrote(join(root, page), { from: start(page), lines: "6 0", has: [gained("card", pad768, "Tokens"), gained("card card--destaque", pad768, "Breakpoints")] });
  check(changed && shows === "|Mixed" && at.ok && readCss() === origCss && !lint(root).length && (await pads(768)) === "16px 32px 16px" && (await pads(1440)) === "32px 32px 40px",
    `padding "1rem" with cards 1 and 3 at 768 (field "${shows}") → ${page} ${at.lines} +(${added(html6, origHtml)}) ${at.ok ? "each in the @media of its <style>" : "NOT as expected"} · paddings at 768 ${await pads(768)}, at 1440 ${await pads(1440)}`);
  await undo();
  check(same() === "as the original", `Ctrl+Z → ${same()}`);
  // 768: a .card and its <p>, one inside the other: the card gains its <style> (its children one
  // further: the p's path follows), the p gains one too, each with the value in its @media.
  await choose(768, `${card(1)} > p`, "article.card");
  click(await row(768, `${C1} 1`), 1, ["control"]);
  await expect("card 1 and its p at 768", { n: 2, rows: `${C1} · ${C1} 1`, where: "2 selected", last: `${C1} 1`, width: 768 });
  shows = await field("color", "color-text|"); // the same in both: the token the body gives
  await type("color", "red");
  changed = await written(origHtml, origCss);
  const html7 = readHtml();
  const red768 = "@media (540px < width <= 768px) { :scope { color: red; } }";
  const nested = wrote(join(root, page), { from: start(page), lines: "4 1", has: [gained("card", red768, "Tokens"), `<p class="card__text"><style>@scope { ${red768} }</style>Cor, fonte`] });
  const colors = await frames(`[768, 1440].map((w) => [${JSON.stringify(card(1))}, ${JSON.stringify(`${card(1)} > p`)}].map((q) => getComputedStyle(${all}.findLast(({ f }) => f.dataset.width === String(w)).d.querySelector(q)).color).join(" ")).join(" · ")`);
  let kept = await look();
  for (const t0 = Date.now(); !(kept.n === 2 && kept.rows === `${C1} · ${C1} 2` && kept.last === `${C1} 2`) && Date.now() - t0 < 3000; kept = await look()) await wait(30);
  const keptLine = `after the write → ${kept.n} outlines · rows [${kept.rows}] · "${kept.where}" · last [${kept.last}] at ${kept.width} (want rows [${C1} · ${C1} 2], last [${C1} 2])`;
  check(kept.n === 2 && kept.rows === `${C1} · ${C1} 2` && kept.last === `${C1} 2` && kept.where === "2 selected", keptLine);
  check(changed && shows === "color-text|" && nested.ok && readCss() === origCss && !lint(root).length && /^rgb\(255, 0, 0\) rgb\(255, 0, 0\) · (?!rgb\(255, 0, 0\))/.test(colors),
    `color "red" with card 1 and its p at 768 (field "${shows}") → ${page} ${nested.lines} +(${added(html7, origHtml)}) · colors at 768 · 1440 ${colors}`);
  await undo();
  const problems = lint(root);
  check(same() === "as the original" && !problems.length, `Ctrl+Z → ${same()} · lint ${problems.length ? JSON.stringify(problems).slice(0, 300) : "empty"}`);
  // The "AI" adds to the Hero a Box with only its <style> and a div with text of its own. In the
  // Layers: the h1 onto the middle of the text div's row = no drop there, nothing written (the main
  // refuses "<div> holds text"); the h1 and p.lead onto the Box's row = div[style, h1, p], both
  // selected, one write, one Ctrl+Z. Then the "AI" puts the page back.
  const span = '<span data-name="Marca" style="position: absolute; width: 1rem; height: 1rem"></span>';
  const ai = async (html) => {
    const v = await frames(versions);
    writeFileSync(join(root, page), html);
    await until(`${versions} !== ${JSON.stringify(v)}`);
    await settled(), await wait(1100);
  };
  const BOX = '<div data-name="Box"><style>@scope { :scope { padding: 1rem; } }</style></div>';
  await ai(origHtml.replace(span, `${span}\n            ${BOX}\n            <div data-name="Nota">Texto solto</div>`));
  const withBox = readHtml();
  check(!lint(root).length && !(await js('!!document.querySelector("[data-view-only]")')), `the "AI"'s Box and Nota → lint empty, editable`);
  const [BOXP, NOTE] = ["1 1 0 4", "1 1 0 5"];
  await choose(1440, h1, "h1.title");
  seen = await drag(await row(1440, H1), await row(1440, NOTE), () => js('[!!document.querySelector(".layers.is-dragging"), !!document.querySelector(".layers__row.is-drop"), !!document.querySelector(".layers__line")].join()'));
  changed = await written(withBox, origCss, 1000);
  check(!changed && seen === "true,false,false", `the h1's row → onto the div Nota (text of its own) → held ${seen} (dragging, inside, line) · file ${changed ? "WRITTEN" : "kept"}`);
  await choose(1440, h1, "h1.title");
  click(await row(1440, P1), 1, ["control"]);
  await expect("the h1 and p.lead", { n: 2, rows: `${H1} · ${P1}`, where: "2 selected" });
  const [from, onto] = [await row(1440, H1), await row(1440, BOXP)];
  let writes; // watched from the moment before the release
  seen = await drag(from, onto, async () => ((writes = watch(join(root, page))), js('!!document.querySelector(".layers__row.is-drop")')));
  await written(withBox, origCss);
  const count = writes();
  const boxed = /<div data-name="Box"><style>@scope \{ :scope \{ padding: 1rem; \} \}<\/style>\s*<h1 class="title">[^<]*<\/h1>\s*<p class="lead">[^<]*<\/p>\s*<\/div>/.test(readHtml());
  check(seen === true && count === 1 && boxed && !lint(root).length, `the h1 and p.lead → into the Box (only its <style>) → held ${seen ? "inside" : "NOT INSIDE"} · ${count} write(s) · "${await js('document.querySelector(".notice")?.textContent ?? ""')}" · ${boxed ? "div[style, h1, p]" : "NOT div[style, h1, p]"}`);
  await expect("after the drop", { n: 2, rows: "1 1 0 2 1 · 1 1 0 2 2", where: "2 selected" });
  await undo();
  check(readHtml() === withBox, `Ctrl+Z → ${readHtml() === withBox ? "the page with the Box again" : "DIFFERENT"}`);
  await ai(origHtml);
  check(same() === "as the original" && !lint(root).length, `the "AI" puts the page back → ${same()}`);
  console.log(`multi: ${page}, source 1440\n${log.join("\n")}\nmulti: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
}
