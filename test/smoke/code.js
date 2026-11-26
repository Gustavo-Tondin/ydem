// model · --code
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { clipboard } from "electron";
import { wait } from "./helpers.js";

export default async function code(t) {
  const { click, frames, js, png, root, settled, until } = t;
  // The Code tab (design/ydem-ui/formato-exportar.html, step 1), real input, on sobre.html of
  // site-formato at 1440: the Cards section as outside the app (its class from the layer's name,
  // no <style>), its CSS (the component, the Style, its own class with the 768 as an @media), Copy
  // CSS and, on the right button of its layer, Copy HTML, read from the clipboard. The h1.title
  // (no style of its own): the Style's CSS; its size tag says the size comes from .title's `font:`.
  // Then the live section loses its class (as if a script had): the tab says this part no longer
  // matches the file, one text (refusal.js).
  const page = "sobre.html";
  const SRC = `fs.find(({ f }) => f.dataset.src === ${JSON.stringify(page)} && f.dataset.width === "1440" && !f.nextElementSibling?.matches("iframe"))`;
  if (!readFileSync(join(root, page), "utf8").includes('<section class="section" data-name="Cards">')) throw new Error("--code needs site-formato (a Cards section in sobre.html)");
  const at = (q) => js(`(() => { const e = document.querySelector(${JSON.stringify(q)}); e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  // 8 px inside the element, near its top: on its own padding, not on a child.
  const point = (q, dy = 8) => frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(q)}).getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + 8) * z), y: Math.round(r.top + (b.top + ${dy}) * z) }; })(${SRC})`);
  // The tab as the plain code: each line's depth, its parts as [kind, text] (t element, c class, a attribute).
  const shownCode = (what) => js(`[...document.querySelectorAll('[data-code="${what}"] .code__line')].map((l) => ({ d: +l.style.getPropertyValue("--d"), text: l.textContent,
    tags: [...l.querySelectorAll(".code__tag")].map((b) => b.textContent), classes: [...l.querySelectorAll(".code__class")].map((b) => b.textContent) }))`);
  let ok = true;
  const check = (good, msg) => (console.log(`  ${msg} · ${good ? "ok" : "WRONG"}`), (ok &&= !!good));
  await settled();
  click(await at(".panel--right .panel__tab:nth-child(2)"));
  click(await point('[data-name="Cards"]'), 1, ["control"]);
  await until(`document.querySelector('[data-code="html"] .code__line')?.textContent.startsWith("<section")`);
  const [html, css] = [await shownCode("html"), await shownCode("css")];
  await png("smoke-codigo.png");
  console.log(`code: section[Cards] → ${html.length} HTML lines, ${css.length} CSS lines`);
  // The section as outside the app: its class from the layer's name, no <style>, no data-name;
  // the cards one level in; elements and classes marked.
  check(html[0]?.text === '<section class="section cards">' && html[0].tags[0] === "section" && JSON.stringify(html[0].classes) === '["section cards"]' &&
    html[1]?.text === '<article class="card">' && html[1].d === 1 && !html.some((l) => /<style|data-name|@scope/.test(l.text)), `html ${JSON.stringify(html.slice(0, 2))}`);
  // Its CSS: the component and the Style it uses, then its own class with the 768 as an @media.
  const all = css.map((l) => l.text).join("\n");
  check(/^\.card \{/m.test(all) && /^\.section \{/m.test(all) && all.includes(".cards {\ndisplay: grid;") && all.includes("@media (540px < width <= 768px) {\n.cards {\ngrid-template-columns: 1fr;") &&
    css.find((l) => l.text === "display: grid;")?.d === 1 && css.some((l) => l.classes.includes(".cards")), `css ${JSON.stringify(all).slice(0, 240)}`);
  // Copy CSS, then Copy HTML on the right button of the selected layer: the clipboard.
  await clipboard.writeText("");
  click(await at('[data-copy="css"]'));
  for (const t0 = Date.now(); !(await clipboard.readText()) && Date.now() - t0 < 3000; ) await wait(20);
  const copied = await clipboard.readText();
  check(copied.includes(".cards {\n    display: grid;") && copied.includes("@media (540px < width <= 768px) {\n    .cards {"), `Copy CSS → ${JSON.stringify(copied.slice(0, 80))}…`);
  const row = await js(`(() => { const r = document.querySelector('.layers__row[aria-selected="true"]'); r.scrollIntoView({ block: "nearest" }); const b = r.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) }; })()`);
  t.send({ type: "mouseDown", ...row, button: "right", clickCount: 1 });
  t.send({ type: "mouseUp", ...row, button: "right", clickCount: 1 });
  await until('[...document.querySelectorAll(".ctx [role=menuitem]")].some((b) => b.textContent.trim() === "Copy HTML")');
  const items = await js('[...document.querySelectorAll(".ctx [role=menuitem]")].map((b) => b.textContent.trim())');
  await clipboard.writeText("");
  click(await js(`(() => { const b = [...document.querySelectorAll(".ctx [role=menuitem]")].find((b) => b.textContent.trim() === "Copy HTML").getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) }; })()`));
  for (const t0 = Date.now(); !(await clipboard.readText()) && Date.now() - t0 < 3000; ) await wait(20);
  const copiedHtml = await clipboard.readText();
  check(JSON.stringify(items) === '["Copy HTML","Copy CSS"]' && copiedHtml.startsWith('<section class="section cards">\n    <article class="card">') && copiedHtml.endsWith("</section>"), `right button ${JSON.stringify(items)} → Copy HTML ${JSON.stringify(copiedHtml.slice(0, 60))}…`);
  // The h1 (no style of its own): only its Style's CSS.
  click(await point(".section > h1", 20), 1, ["control"]);
  await until(`document.querySelector('[data-code="html"] .code__line')?.textContent.startsWith("<h1")`);
  const h1 = [await shownCode("html"), await shownCode("css")];
  check(h1[0][0].text.startsWith('<h1 class="title">') && h1[1].some((l) => l.text === ".title {") && !h1[1].some((l) => /^\.title-\d/.test(l.text)), `h1.title → ${JSON.stringify(h1[0][0].text)}, CSS ${h1[1].length} lines`);
  click(await at(".panel--right .panel__tab:nth-child(1)"));
  await until(`document.querySelector('.style__group:has([data-prop="font-size"]) .style__tag')`);
  const sizeTag = JSON.parse(await js(`JSON.stringify((({ className, title }) => ({ className, title }))(document.querySelector('.style__group:has([data-prop="font-size"]) .style__tag')))`));
  check(sizeTag.className.includes("style__tag--class") && sizeTag.title === "from .title (font)", `size tag "${sizeTag.title}" (${sizeTag.className})`);
  click(await at(".panel--right .panel__tab:nth-child(2)"));
  // The live section without its class: the file has no such element there.
  await frames(`${SRC}.d.querySelector('[data-name="Cards"]').classList.remove("section")`);
  await wait(300); // the boxes measured again
  // In the gap between its first two cards: without its padding the cards reach its corner.
  click(await frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, c = d.querySelector('[data-name="Cards"] > .card').getBoundingClientRect();
    return { x: Math.round(r.left + (c.right + 12) * z), y: Math.round(r.top + (c.top + 20) * z) }; })(${SRC})`), 1, ["control"]);
  await until('document.querySelector(".code__note")?.textContent !== "reading…" && document.querySelector(".code__note")');
  const note = await js('document.querySelector(".code__note").textContent');
  check(note === "This part no longer matches the file", `class taken off the live section → "${note}"`);
  // Leave the window as the next steps expect it: the class back, the Design tab open.
  await frames(`${SRC}.d.querySelector('[data-name="Cards"]').classList.add("section")`);
  click(await at(".panel--right .panel__tab:nth-child(1)"));
  await until('document.querySelector(".panel--right .panel__tab:nth-child(1)").ariaSelected === "true"');
  console.log(`code: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await t.pick();
}
