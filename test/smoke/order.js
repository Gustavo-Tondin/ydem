// model · --order
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/format.js";
import { wait, wrote } from "./helpers.js";

export default async function order(t) {
  const { click, frames, js, original, out, png, root, selected, send, settled, until } = t;
  // Reorder off the source (D6, D15), real input on index.html of site-formato (source 1440) in
  // the 768 Layers: the first .card dragged below the second = `order` in the @media (540px <
  // width <= 768px) of the <style>@scope of each sibling whose place changes (the first and the third gain
  // one as 1st child), the HTML in the same order, the cards in the new order at 768
  // only, the dragged one selected; Ctrl+Z; a drag among the kids of the Hero (display block) is
  // refused, nothing written.
  await settled();
  const [page, V] = ["index.html", 768];
  const read = () => readFileSync(join(root, page), "utf8");
  const orig = read();
  const start = join(out, "order-start.html");
  writeFileSync(start, orig);
  const numstat = () => wrote(join(root, page), { from: start }).lines;
  const versions = `fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(page)}).map(({ f }) => f.dataset.version).join()`;
  const act = async (how) => {
    const v = await frames(versions);
    await how();
    await until(`${versions} !== ${JSON.stringify(v)}`);
    await wait(1100); // the reload in, and its own undo step
  };
  const undo = () => act(async () => (await js("document.activeElement?.blur()"), send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] })));
  const pos = (q, scroll) => js(`(() => { const e = ${q}; if (!e) return null; ${scroll ? 'e.scrollIntoView({ block: "nearest" });' : ""} const r = e.getBoundingClientRect(); return { x: Math.round(r.left + Math.min(r.width / 2, 40)), y: Math.round(r.top + r.height / 2), h: r.height }; })()`);
  const row = (w, path) => `[...document.querySelectorAll(".panel__frame")].find((b) => b.dataset.key.startsWith("${page}|${w}|"))?.nextElementSibling?.querySelector('.layers__row[data-path="${path}"]')`;
  const rows = (w, parent) => js(`[...(${row(w, parent)})?.parentElement.querySelectorAll(".layers__row")].map((r) => r.dataset.path).filter((p) => p.split(" ").length === ${parent.split(" ").length + 1} && p.startsWith("${parent} ")).join(",")`);
  const F = (w) => `fs.find(({ f }) => f.dataset.src === ${JSON.stringify(page)} && f.dataset.width === "${w}" && !f.nextElementSibling?.matches("iframe"))`;
  const pathOf = (q) => frames(`(({ d }) => { const path = []; for (let p = d.querySelector(${JSON.stringify(q)}); p.parentElement; p = p.parentElement) path.unshift([...p.parentElement.children].indexOf(p)); return path.join(" "); })(${F(V)})`);
  // The tops of `q`'s elements in each frame, as the order they show in: "1440 012 · 768 102…".
  const shownOrder = (q) => frames(`fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(page)} && !f.nextElementSibling?.matches("iframe")).map(({ f, d }) => { const all = [...d.querySelectorAll(${JSON.stringify(q)})];
    const by = [...all].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left);
    return f.dataset.width + " " + by.map((e) => all.indexOf(e)).join(""); }).join(" · ")`);
  // The pointer from row `from` to the bottom quarter of row `to` (after it); `look` runs before the drop.
  const drag = async (from, to, look) => {
    await pos(to, true);
    const a = await pos(from, true);
    const b = await pos(to, false);
    send({ type: "mouseDown", x: a.x, y: a.y, button: "left", clickCount: 1 });
    for (let k = 1; k <= 10; k++) send({ type: "mouseMove", x: a.x, y: Math.round(a.y + (b.y + b.h / 4 - a.y) * k / 10), button: "left" }), await wait(15);
    const seen = await look?.();
    send({ type: "mouseUp", x: b.x, y: Math.round(b.y + b.h / 4), button: "left", clickCount: 1 });
    return seen;
  };
  const added = () => read().split("\n").filter((l) => !orig.split("\n").includes(l)).map((l) => l.trim()).filter(Boolean).join(" | ");
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} ${good ? "ok" : "WRONG"}`), (ok &&= good));
  click(await pos('document.querySelector(\'.panel__action[aria-label="Expand all"]\')', true));
  await wait(300);

  // The cards: a grid of one column at 768; the first dragged below the second.
  const [cards, card1, card2] = [await pathOf("#cards"), await pathOf("#cards > .card:nth-of-type(1)"), await pathOf("#cards > .card:nth-of-type(2)")];
  const order0 = await shownOrder("#cards > .card");
  const rows0 = await rows(V, cards);
  const line = await drag(row(V, card1), row(V, card2), () => js('!!document.querySelector(".layers__line")'));
  for (let i = 0; read() === orig && i < 150; i++) await wait(20);
  await until(`${F(V)}.d.querySelectorAll("#cards > .card > style").length === 2`);
  await wait(1100);
  // Each new <style> as the file's own: on lines of its own, one step in (as the #cards one).
  const block = (cls, n) => new RegExp(`<article class="${cls}">\\n(\\s+)<style>@scope \\{\\n\\1\\s+@media \\(540px < width <= 768px\\) \\{ :scope \\{ order: ${n}; \\} \\}\\n\\1\\}</style>\\n\\1<h2`);
  const html = read();
  const same = html.replace(/\n\s*<style>@scope \{\n\s*@media \(540px < width <= 768px\) \{ :scope \{ order: \d; \} \}\n\s*\}<\/style>/g, "") === orig;
  const written = block("card", 1).test(html) && block("card card--destaque", 2).test(html);
  const order1 = await shownOrder("#cards > .card");
  const rows1 = await rows(V, cards);
  const sel = await selected();
  await png("smoke-order.png");
  check(line && written && same && numstat() === "6 0" && order1 === "1440 012 · 1024 012 · 768 102 · 540 012 · 360 012" && rows1.split(",")[0] === card2 && sel?.label === "article.card" && sel.width === V && lint(root).length === 0,
    `.card 1 below .card 2 at ${V} → guide line ${line ? "shown" : "NOT shown"} · ${page} ${numstat()} (${added()}) ${written ? "order in each <style>" : "NOT as expected"}, the rest ${same ? "the same" : "CHANGED"} · shown ${order0} → ${order1} · layers ${rows0} → ${rows1} · selected ${sel?.label} at ${sel?.width}`);
  await undo();
  check(read() === orig && (await shownOrder("#cards > .card")) === order0, `Ctrl+Z → ${page} ${read() === orig ? "as the original" : `DIFFERENT (${numstat()})`}, shown ${await shownOrder("#cards > .card")}`);

  // The Hero is display block: no line, the cursor says no, nothing written.
  const [title, lead] = [await pathOf('[data-name="Hero"] > h1'), await pathOf('[data-name="Hero"] > p')];
  const refused = await drag(row(V, title), row(V, lead), () => js('[!!document.querySelector(".layers__line"), !!document.querySelector(".layers.is-refused"), getComputedStyle(document.querySelector(".layers.is-refused") ?? document.body).cursor].join()'));
  await wait(800);
  check(refused === "false,true,not-allowed" && read() === orig, `drag the Hero's h1 below its p at ${V} (block) → line, refused, cursor = ${refused} · ${page} ${read() === orig ? "untouched" : "CHANGED"}`);

  const files = [page, "tokens.css", "components.css", "styles.css"].every((f) => readFileSync(join(root, f), "utf8") === readFileSync(join(original, f), "utf8"));
  const problems = lint(root);
  check(files && !problems.length, `end → ${page} and the sheets ${files ? "as the fixture" : "DIFFERENT"} · lint ${problems.length ? JSON.stringify(problems).slice(0, 300) : "empty"}`);
  console.log(`order: ${page}, source 1440, at ${V}\n${log.join("\n")}\norder: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await t.pick();
}
