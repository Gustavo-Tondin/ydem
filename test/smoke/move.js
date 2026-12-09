// gesture · --move
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "parse5";
import { lint } from "../../src/core/check/index.js";
import { wait, wrote } from "./helpers.js";

export default async function move(t) {
  const { click, frames, js, original, png, root, rowAt, selected, selectorOf, send, settled, until } = t;
  // Real input: Ctrl + click inside the first element followed by a sibling of the same tag
  // (the <li> of most lines, if any) opens its row; a click on the row selects it; dragged onto the bottom
  // quarter of the sibling's row, it goes after it. Ctrl+Z, a drop with Ctrl+Z at once, Esc in the
  // middle, a block into a <p> (refused). Then a drop as the first child of a parent that has its
  // <style>@scope (decision 3): it goes in right after the <style>. The lint stays empty.
  await settled();
  const m = await frames(`(({ f, d }) => {
    const all = [...d.body.querySelectorAll("*")].filter((e) => e.nextElementSibling?.tagName === e.tagName && e.getBoundingClientRect().height);
    const lis = all.filter((e) => e.tagName === "LI").sort((x, y) => y.outerHTML.split("\\n").length - x.outerHTML.split("\\n").length), el = lis[0] ?? all[0], r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = el.getBoundingClientRect();
    const path = [];
    for (let p = el; p.parentElement; p = p.parentElement) path.unshift([...p.parentElement.children].indexOf(p));
    return { x: Math.round(r.left + (b.left + b.width / 2) * z), y: Math.round(r.top + (b.top + b.height / 2) * z), page: f.dataset.src, path: path.join(" "),
      label: el.tagName.toLowerCase() + [...el.classList].map((c) => "." + c).join(""), text: el.textContent, outer: el.outerHTML };
  })(fs.find(({ f }) => f.dataset.scrolls !== "true"))`);
  const P = JSON.stringify(m.page);
  const pageFile = join(root, m.page);
  const html0 = readFileSync(pageFile, "utf8");
  const shown = `fs.filter(({ f }) => f.dataset.src === ${P} && !f.nextElementSibling?.matches("iframe")).map(({ f }) => f.dataset.version).join()`;
  const changes = async (v) => until(`${shown} !== ${JSON.stringify(v)}`);
  const next = m.path.replace(/\d+$/, (i) => +i + 1);
  click(m, 1, ["control"]);
  await until(`document.querySelector('.layers__row[data-path="${m.path}"]')`, 2000).catch(() => {});
  if (!(await rowAt(`.layers__row[data-path="${m.path}"]`))) return console.log(`move: Ctrl+click on ${m.label} [${m.path}] selected ${(await selected())?.selector}, its row is NOT shown · FAIL`), 1;
  click((await rowAt(`.layers__row[data-path="${m.path}"]`)).tag); // deep rows: the row's middle is on the caret
  await wait(100);
  const before = await selected();
  const expanded = (p) => js(`document.querySelector('.layers__row[data-path="${p}"]')?.getAttribute("aria-expanded")`);
  const open0 = [await expanded(m.path), await expanded(next)]; // the moved row's and its sibling's
  const [a, b] = [(await rowAt(`.layers__row[data-path="${m.path}"]`)).tag, await rowAt(`.layers__row[data-path="${next}"]`)];
  const rowH = await js(`document.querySelector('.layers__row[data-path="${next}"]').offsetHeight`);
  const drop = { x: b.x, y: Math.round(b.y + rowH / 2 - 2) };
  let v = await frames(shown);
  send({ type: "mouseDown", x: a.x, y: a.y, button: "left", clickCount: 1 });
  for (let k = 1; k <= 10; k++) send({ type: "mouseMove", x: a.x, y: Math.round(a.y + ((drop.y - a.y) * k) / 10), button: "left" }), await wait(15);
  const line = await until('document.querySelector(".layers__line")', 2000).then(() => true, () => false);
  await png("smoke-arrastar.png");
  // Timing of the drop: file written, selection on the new path (the frames move at once), and
  // the reload from disk swapped in behind; long tasks of the editor's thread in between.
  await js("window.__long = []; new PerformanceObserver((l) => window.__long.push(...l.getEntries().map((e) => Math.round(e.duration)))).observe({ type: 'longtask' })");
  const front = `fs.filter(({ f }) => f.dataset.src === ${P} && !f.nextElementSibling?.matches("iframe"))`;
  const t0 = performance.now();
  send({ type: "mouseUp", ...drop, button: "left", clickCount: 1 });
  while (readFileSync(pageFile, "utf8") === html0 && performance.now() - t0 < 5000) await wait(2);
  const tWritten = performance.now() - t0;
  await until(`document.querySelector("[data-selection]")?.dataset.selection.includes(${JSON.stringify(selectorOf(next))})`);
  const tSel = performance.now() - t0;
  const how = await frames(`${front}.map(({ f }) => f.dataset.how).join()`);
  await until(`${front}.every(({ f }) => f.dataset.how === "reload")`);
  const tReload = performance.now() - t0;
  const long = await js("window.__long");
  console.log(`  timing: written ${Math.round(tWritten)} ms · selection ${Math.round(tSel)} ms (frames: ${how}) · reload from disk swapped ${Math.round(tReload)} ms · long tasks [${long.join(", ")}] ms`);
  const html1 = readFileSync(pageFile, "utf8");
  // The rows swapped places: each keeps its own open or closed state.
  const open1 = [await expanded(next), await expanded(m.path)];
  const openOk = open1.join() === open0.join();
  console.log(`  open state: moved row ${open0[0] ?? "leaf"} → ${open1[0] ?? "leaf"} · sibling ${open0[1] ?? "leaf"} → ${open1[1] ?? "leaf"} · ${openOk ? "ok" : "WRONG"}`);
  const waved = await frames('fs.some(({ f }) => "busy" in f.dataset)');
  const after = await selected();
  const moved = await frames(`(({ d }) => d.querySelector(${JSON.stringify(selectorOf(next))})?.textContent)(fs.find(({ f }) => f.dataset.src === ${P} && !f.nextElementSibling?.matches("iframe")))`);
  const [added, removed] = wrote(pageFile, { from: join(original, m.page) }).lines.split(" ").map(Number);
  // The file must be the original with the lines of the two siblings swapped (git diff lines up
  // the lines both blocks share, so its count is smaller than the block).
  const kids = (n) => n.childNodes.filter((c) => c.tagName);
  const el0 = m.path.split(" ").reduce((n, i) => kids(n)[i], kids(parse(html0, { sourceCodeLocationInfo: true }))[0]); // a path starts at <html>
  const sib = kids(el0.parentNode)[+next.split(" ").at(-1)];
  const [A, B] = [el0, sib].map((e) => [e.sourceCodeLocation.startLine - 1, e.sourceCodeLocation.endLine]);
  const L = html0.split("\n");
  const swapped = B[0] === A[1] && html1 === [...L.slice(0, A[0]), ...L.slice(...B), ...L.slice(...A), ...L.slice(B[1])].join("\n");
  const moveOk = line && openOk && !waved && swapped && moved === m.text && after?.label === before?.label && after.selector === selectorOf(next);
  console.log(`move: ${m.label} dragged below its sibling · guide line ${line ? "shown" : "NOT shown"} · ${m.page} +${added} -${removed}, ${swapped ? `= lines ${A[0] + 1}-${A[1]} and ${B[0] + 1}-${B[1]} swapped` : "NOT the two blocks swapped"} · frame ${moved === m.text ? "shows it at" : "does NOT show it at"} [${next}] · selection ${before?.label} → ${after?.label} at ${after?.selector === selectorOf(next) ? "the new path" : `WRONG ${after?.selector}`} · wave ${waved ? "SHOWN" : "none"} · ${moveOk ? "ok" : "FAIL"}`);
  // Ctrl+Z puts the order back.
  v = await frames(shown);
  send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
  await changes(v);
  const undone = readFileSync(pageFile, "utf8") === html0;
  console.log(`  Ctrl+Z → "${await js('document.querySelector(".notice")?.textContent')}" · file ${undone ? "back to the original" : "NOT back"}`);
  // The same drop with Ctrl+Z at once, before the watcher (50 ms) sees the write: the step is
  // already in the undo, and the frames end with the original order.
  await until(`${front}.every(({ f }) => f.dataset.how === "reload")`);
  // Ctrl+Z moves the element back through the file, not the layers: its row's open state
  // stays where it went. Back as before the first drag, so the same drop point holds.
  const reopen = async () => {
    for (const [p, want] of [[m.path, open0[0]], [next, open0[1]]])
      if (want && (await expanded(p)) !== want) click((await rowAt(`.layers__row[data-path="${p}"]`)).caret), await wait(100);
  };
  await reopen();
  const sameRows = [(await rowAt(`.layers__row[data-path="${m.path}"]`)).tag, await rowAt(`.layers__row[data-path="${next}"]`)];
  send({ type: "mouseDown", ...sameRows[0], button: "left", clickCount: 1 });
  for (let k = 1; k <= 10; k++) send({ type: "mouseMove", x: sameRows[0].x, y: Math.round(sameRows[0].y + ((drop.y - sameRows[0].y) * k) / 10), button: "left" }), await wait(15);
  send({ type: "mouseUp", ...drop, button: "left", clickCount: 1 });
  await until(`document.querySelector("[data-selection]")?.dataset.selection.includes(${JSON.stringify(selectorOf(next))})`);
  const quick = readFileSync(pageFile, "utf8") !== html0;
  send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
  await until('document.querySelector(".notice")?.textContent.startsWith("Undone")');
  await wait(300);
  await until(`${front}.every(({ f }) => f.dataset.how === "reload")`);
  const order = await frames(`${front}.every(({ d }) => d.querySelector(${JSON.stringify(selectorOf(m.path))})?.textContent === ${JSON.stringify(m.text)})`);
  const quickOk = quick && readFileSync(pageFile, "utf8") === html0 && order;
  console.log(`  drop + Ctrl+Z at once → file ${quickOk ? "back" : "NOT back"}, frames ${order ? "in the original order" : "NOT in the original order"} · ${quickOk ? "ok" : "FAIL"}`);
  // The same drag, Esc before the release: nothing moves, the selection stays (the canvas' Esc
  // would select the parent), the release selects nothing.
  await reopen();
  const sel0 = (await selected())?.selector;
  const escRows = [(await rowAt(`.layers__row[data-path="${m.path}"]`)).tag, await rowAt(`.layers__row[data-path="${next}"]`)];
  send({ type: "mouseDown", ...escRows[0], button: "left", clickCount: 1 });
  for (let k = 1; k <= 10; k++) send({ type: "mouseMove", x: escRows[0].x, y: Math.round(escRows[0].y + ((drop.y - escRows[0].y) * k) / 10), button: "left" }), await wait(15);
  const lineBefore = await until('document.querySelector(".layers__line")', 2000).then(() => true, () => false);
  send({ type: "keyDown", keyCode: "Escape" });
  await wait(50);
  const lineAfter = await js('!!document.querySelector(".layers__line") || !!document.querySelector(".layers.is-dragging")');
  send({ type: "mouseUp", ...drop, button: "left", clickCount: 1 });
  await wait(400);
  const escOk = lineBefore && !lineAfter && readFileSync(pageFile, "utf8") === html0 && (await selected())?.selector === sel0;
  console.log(`  drag + Esc → guide line ${lineBefore ? "shown" : "NOT shown"}, then ${lineAfter ? "STILL DRAGGING" : "gone"} · file ${readFileSync(pageFile, "utf8") === html0 ? "kept" : "WRITTEN"} · selection ${(await selected())?.selector === sel0 ? "kept" : `CHANGED to ${(await selected())?.selector}`} · ${escOk ? "ok" : "FAIL"}`);
  // A block sibling of a <p> dropped into the middle of the <p>'s row: refused, file kept.
  const q = await frames(`(({ f, d }) => {
    const p = [...d.body.querySelectorAll("p")].find((e) => [...e.parentElement.children].some((s) => s !== e && /^(DIV|UL|OL|SECTION|P|H[1-6])$/.test(s.tagName)) && e.getBoundingClientRect().height);
    if (!p) return null;
    const s = [...p.parentElement.children].find((s) => s !== p && /^(DIV|UL|OL|SECTION|P|H[1-6])$/.test(s.tagName));
    const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = p.getBoundingClientRect();
    const pathOf = (el) => { const path = []; for (let e = el; e.parentElement; e = e.parentElement) path.unshift([...e.parentElement.children].indexOf(e)); return path.join(" "); };
    return { x: Math.round(r.left + (b.left + b.width / 2) * z), y: Math.round(r.top + (b.top + b.height / 2) * z), p: pathOf(p), s: pathOf(s), tag: s.tagName.toLowerCase() };
  })(fs.find(({ f }) => f.dataset.src === ${P} && !f.nextElementSibling?.matches("iframe") && f.dataset.scrolls !== "true"))`);
  let refuseOk = true;
  if (q) {
    click(q, 1, ["control"]);
    await wait(150);
    const [rs, rp] = [(await rowAt(`.layers__row[data-path="${q.s}"]`)).tag, await rowAt(`.layers__row[data-path="${q.p}"]`)];
    const html2 = readFileSync(pageFile, "utf8");
    send({ type: "mouseDown", x: rs.x, y: rs.y, button: "left", clickCount: 1 });
    for (let k = 1; k <= 10; k++) send({ type: "mouseMove", x: rs.x, y: Math.round(rs.y + ((rp.y - rs.y) * k) / 10), button: "left" }), await wait(15);
    const into = await js('!!document.querySelector(".layers__row.is-drop")');
    send({ type: "mouseUp", x: rp.x, y: rp.y, button: "left", clickCount: 1 });
    await until('document.querySelector(".notice")?.textContent.includes("<p>")');
    await wait(200);
    const notice = await js('document.querySelector(".notice").textContent');
    const title = await js(`document.querySelector('.layers__row[data-path="${q.s}"]')?.title`);
    const keptFile = readFileSync(pageFile, "utf8") === html2;
    refuseOk = into && keptFile && title === notice;
    console.log(`  <${q.tag}> into <p>: row ${into ? "outlined" : "NOT outlined"} · "${notice}" · row title ${title === notice ? "same" : `"${title}"`} · file ${keptFile ? "kept" : "CHANGED"} · ${refuseOk ? "ok" : "FAIL"}`);
  } else console.log("  <p> with a block sibling: none on this page, not tried");
  // The 2nd .card of sobre.html's Cards (the section's first child is its <style>) dropped on the
  // top tenth of the 1st card's row: index 0 of the cards, after the <style>; the two blocks
  // swapped and the rest of the file the same; the selection on the 1st card's path; Ctrl+Z.
  await wait(1100);
  const S = JSON.stringify("sobre.html"), sobreFile = join(root, "sobre.html");
  const sobre0 = readFileSync(sobreFile, "utf8");
  const c = await frames(`(({ f, d }) => { const cards = d.querySelectorAll('[data-name="Cards"] > .card'), r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = cards[1].querySelector("p").getBoundingClientRect();
    const pathOf = (el) => { const path = []; for (let e = el; e.parentElement; e = e.parentElement) path.unshift([...e.parentElement.children].indexOf(e)); return path.join(" "); };
    return { x: Math.round(r.left + (b.left + b.width / 2) * z), y: Math.round(r.top + (b.top + b.height / 2) * z), first: pathOf(cards[0]), second: pathOf(cards[1]), text: cards[1].textContent,
      style: cards[0].parentElement.firstElementChild.localName }; })(fs.find(({ f }) => f.dataset.src === ${S} && f.dataset.width === "1440" && !f.nextElementSibling?.matches("iframe")))`);
  for (let i = 0; i < 8 && (await selected()); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(50); // no handle of a selection over the card
  // Ctrl + click on its <p>, then Esc up to the card (a press at this zoom near its edge can land on the section).
  click(c, 1, ["control"]);
  await wait(100);
  for (let i = 0; i < 4 && (await selected())?.selector !== selectorOf(c.second); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(80);
  await until(`document.querySelector('.layers__row[data-path="${c.second}"]')`, 2000).catch(() => {});
  const [from, onto] = [(await rowAt(`.layers__row[data-path="${c.second}"]`))?.tag, await rowAt(`.layers__row[data-path="${c.first}"]`)];
  let firstOk = false;
  if (from && onto) {
    const h = await js(`document.querySelector('.layers__row[data-path="${c.first}"]').offsetHeight`);
    const top = { x: onto.x, y: Math.round(onto.y - h * 0.4) }; // the top tenth: "before"
    send({ type: "mouseDown", ...from, button: "left", clickCount: 1 });
    for (let k = 1; k <= 10; k++) send({ type: "mouseMove", x: from.x, y: Math.round(from.y + ((top.y - from.y) * k) / 10), button: "left" }), await wait(15);
    const guide = await until('document.querySelector(".layers__line")', 2000).then(() => true, () => false);
    send({ type: "mouseUp", ...top, button: "left", clickCount: 1 });
    for (const t0 = Date.now(); readFileSync(sobreFile, "utf8") === sobre0 && Date.now() - t0 < 5000; ) await wait(10);
    await until(`document.querySelector("[data-selection]")?.dataset.selection.includes(${JSON.stringify(selectorOf(c.first))})`).catch(() => {});
    const sobre1 = readFileSync(sobreFile, "utf8");
    const kidsOf = (n) => n.childNodes.filter((x) => x.tagName);
    const card1 = c.first.split(" ").reduce((n, i) => kidsOf(n)[i], kidsOf(parse(sobre0, { sourceCodeLocationInfo: true }))[0]);
    const card2 = kidsOf(card1.parentNode)[+c.second.split(" ").at(-1)];
    const [A1, B1] = [card1, card2].map((e) => [e.sourceCodeLocation.startLine - 1, e.sourceCodeLocation.endLine]);
    const L1 = sobre0.split("\n");
    const swap = B1[0] === A1[1] && sobre1 === [...L1.slice(0, A1[0]), ...L1.slice(...B1), ...L1.slice(...A1), ...L1.slice(B1[1])].join("\n");
    const styled = /data-name="Cards">\n\s*<style>@scope \{[\s\S]*?<\/style>\n\s*<article class="card">\n\s*<h2 class="h4">HTML<\/h2>/.test(sobre1);
    const now = await selected();
    await until(`fs.filter(({ f }) => f.dataset.src === ${S}).every(({ f }) => f.dataset.how === "reload")`).catch(() => {});
    const shownFirst = await frames(`fs.filter(({ f }) => f.dataset.src === ${S} && !f.nextElementSibling?.matches("iframe")).every(({ d }) => d.querySelector(${JSON.stringify(selectorOf(c.first))})?.textContent === ${JSON.stringify(c.text)})`);
    const problems = lint(root);
    await wait(1100);
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    for (const t0 = Date.now(); readFileSync(sobreFile, "utf8") !== sobre0 && Date.now() - t0 < 5000; ) await wait(10);
    const back = readFileSync(sobreFile, "utf8") === sobre0;
    firstOk = c.style === "style" && guide && swap && styled && now?.selector === selectorOf(c.first) && shownFirst && !problems.length && back;
    console.log(`  2nd .card onto the top of the 1st's row (the section's 1st child its <style>) → guide line ${guide ? "shown" : "NOT shown"} · sobre.html ${swap ? `lines ${A1[0] + 1}-${A1[1]} and ${B1[0] + 1}-${B1[1]} swapped` : "NOT the two blocks swapped"}, ${styled ? "right after the <style>" : "NOT AFTER THE <style>"} · selection ${now?.selector === selectorOf(c.first) ? "on the new path" : `WRONG ${now?.selector}`} · frames ${shownFirst ? "show it 1st" : "DO NOT show it 1st"} · lint ${problems.length ? JSON.stringify(problems).slice(0, 200) : "empty"} · Ctrl+Z ${back ? "back" : "NOT BACK"} · ${firstOk ? "ok" : "FAIL"}`);
  } else console.log(`  2nd .card of sobre.html: Ctrl+click selected ${(await selected())?.selector}, rows ${JSON.stringify([from, onto])} · FAIL`);
  const problems = lint(root);
  console.log(`  end → lint ${problems.length ? JSON.stringify(problems).slice(0, 300) : "empty"}`);
  if (!(moveOk && undone && quickOk && escOk && refuseOk && firstOk) || problems.length) return 1;
}
