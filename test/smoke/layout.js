// model · --layout
// Layout (sessão 5, the panel of the sessão 10 of UX/UI 2), real input on index.html (site-formato), the
// source frame (1440), each write read in the element's own <style>@scope: #cards shows Grid pressed
// (display: grid in its <style>); the h1's and the Hero's W and H (Fill, Hug, Fixed); on the Hero
// (block, style="" with its gradient) Stack right = display: flex in a new <style> that takes in the
// style="" (the attribute goes), Stack down its column, Position relative (the <select> of the Position
// section, set by script: its popup is native) and W "40rem" (Fixed) each the same :scope line; Hug
// contents from the W menu takes it away; Add min height… from the H menu adds the row; Ctrl+Z puts them back, Ctrl+Z ×4 more
// = the original page. Then the align pad, Gap's spread, Stretch and Wrap on .header (flex row,
// space-between from its component), #cards (grid) and the 1st .card (flex column).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait, watch, wrote } from "./helpers.js";

export default async function layout(t) {
  const { click, frames, js, original, out, painted, pick, png, root, selected, send, settled, until, win } = t;
  await settled();
  const page = "index.html";
  const file = join(root, page);
  const read = () => readFileSync(file, "utf8");
  if (!read().includes('<section class="section" data-name="Hero"')) throw new Error("--layout needs site-formato");
  const [HERO, H1, CARDS, CARD, HEADER] = ['section[data-name="Hero"]', 'section[data-name="Hero"] > h1', "#cards", "#cards > .card", ".header"];
  const tags = { [HERO]: '<section class="section" data-name="Hero"', [CARDS]: '<section class="section" id="cards"', [CARD]: '<article class="card"', [HEADER]: '<header class="header"' };
  const all = `fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(page)})`;
  const F = `${all}.findLast(({ f }) => f.dataset.width === "1440")`;
  const versions = `${all}.map(({ f }) => f.dataset.version).join()`;
  const cs = (q, prop) => frames(`getComputedStyle(${F}.d.querySelector(${JSON.stringify(q)})).getPropertyValue(${JSON.stringify(prop)})`);
  const at = (q) => js(`(() => { const e = ${q}; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  // A point in the element's padding at the left, halfway down: Ctrl+click selects the element itself.
  const edge = (q, mid) => frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(q)}).getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + Math.max(6, 3 / z)) * z), y: Math.round(r.top + (b.top + ${mid ? "b.height / 2" : "Math.max(6, 3 / z)"}) * z) }; })(${F})`); // ≥ 3 screen px in: at a small zoom 6 page px fall on the edge
  const selectorOf = (q) => frames(`(() => { const out = []; for (let e = ${F}.d.querySelector(${JSON.stringify(q)}); e.parentElement; e = e.parentElement) out.unshift([...e.parentElement.children].indexOf(e) + 1);
    return ":root" + out.map((i) => " > :nth-child(" + i + ")").join(""); })()`);
  // The element's own <style> in the file, whitespace folded ("" without one), and its start tag.
  const tagOf = (q) => read().slice(read().indexOf(tags[q])).match(/^[^>]*>/)[0];
  const own = (q) => read().slice(read().indexOf(tags[q])).match(/^[^>]*>(?:\s*<style>([\s\S]*?)<\/style>)?/)[1]?.replace(/\s+/g, " ").trim() ?? "";
  const orig = read();
  let n = 0;
  const snap = () => { const p = join(out, `layout-${n++}.html`); writeFileSync(p, read()); return p; };
  const panel = (q) => `document.querySelector('.style ${q}')`;
  // A menu field's caret shows on its hover (as Figma's): the pointer over the field, then the click.
  const caret = async (input) => {
    send({ type: "mouseMove", ...(await at(input)) });
    await until(`getComputedStyle(${input}.closest(".style__field").querySelector(".style__var")).display !== "none"`);
    click(await at(`${input}.closest(".style__field").querySelector(".style__var")`));
  };
  const pressed = (prop) => js(`[...document.querySelectorAll('.style [data-prop="${prop}"] [aria-pressed="true"]')].map((b) => b.dataset.value).join() || "none"`);
  // One step: what `fn` does, waited for (the frames reload, 1.1 s: its own undo step) → `wrote` against the text before it.
  let [from, count] = [null, 0]; // count: the file's writes in the last act
  const act = async (fn) => {
    const v = await frames(versions);
    from = snap();
    const writes = watch(file);
    await fn();
    await until(`${versions} !== ${JSON.stringify(v)}`);
    await wait(1100);
    count = writes();
  };
  const step = (lines) => wrote(file, { from, lines });
  const select = async (q, mid = false) => {
    send({ type: "keyDown", keyCode: "F" });
    await wait(200);
    const want = await selectorOf(q);
    click(await edge(q, mid), 1, ["control"]);
    await wait(100);
    for (let i = 0; i < 8 && (await selected())?.selector !== want; i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(50);
    if ((await selected())?.selector !== want) throw new Error(`--layout: ${q} not selected (${(await selected())?.label})`);
    await until(`document.querySelector(".style")?.dataset.for === ${JSON.stringify(`${page}|1440|${want}`)} && document.querySelector('.style [data-prop="display"]')`);
    await wait(300);
  };
  const undo = async () => {
    const v = await frames(versions);
    await js("document.activeElement?.blur()");
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    await until(`${versions} !== ${JSON.stringify(v)}`);
    await wait(400);
  };
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} ${good ? "ok" : "WRONG"}`), (ok &&= good));

  await select(CARDS, true);
  check((await pressed("display")) === "grid" && (await js(`${panel('[data-prop="display"]')}.title`)) === "set here",
    `#cards: Display pressed "${await pressed("display")}" (display ${await cs(CARDS, "display")}, its own)`);

  // W and H: the prefix, the value (or the grey computed one) and the mode; then the min/max rows.
  const dimensions = () => js(`[...["width", "height"].map((n) => { const f = document.querySelector(\`.style input[data-prop="\${n}"]\`).closest(".style__field"); return f.querySelector(".style__prefix").textContent + " " + (f.querySelector("input").value || f.querySelector("input").placeholder) + " " + (f.querySelector(".style__hint")?.textContent ?? ""); }),
    [...document.querySelectorAll(".style [data-limit]")].map((r) => r.dataset.limit + " " + r.querySelector("input").value).join(" ") || "no limits"].join(" · ")`);
  await select(H1, true);
  const h1 = [Math.round(await frames(`${F}.d.querySelector(${JSON.stringify(H1)}).getBoundingClientRect().width`)), Math.round(await frames(`${F}.d.querySelector(${JSON.stringify(H1)}).getBoundingClientRect().height`))];
  check((await dimensions()) === `W ${h1[0]} Fill · H ${h1[1]} Hug · no limits`, `h1.title: W/H "${await dimensions()}"`);
  await select(HERO);
  const dims = await dimensions();
  check(/^W 1200 Hug · H \d+ Hug · max-width max-width$/.test(dims) && !(await js(`!!${panel('[data-prop="flex-wrap"]')}`)), `Hero: W/H "${dims}" · Wrap hidden while block`);
  const grad = "background-image: linear-gradient(135deg, var(--color-bg), var(--color-surface));";
  await act(async () => click(await at(panel('[data-prop="display"] [data-value="row"]'))));
  const s1 = step("4 1");
  check(s1.ok && own(HERO) === `@scope { :scope { ${grad} display: flex; } }` && !tagOf(HERO).includes("style=") && (await cs(HERO, "display")) === "flex",
    `Stack right → ${s1.lines}: "${own(HERO)}", tag ${tagOf(HERO)}`);
  await until(`!!document.querySelector('.style [data-prop="flex-wrap"]')`);
  await act(async () => click(await at(panel('[data-prop="display"] [data-value="column"]'))));
  const s2 = step("1 1");
  check(s2.ok && own(HERO) === `@scope { :scope { ${grad} display: flex; flex-direction: column; } }` && (await cs(HERO, "flex-direction")) === "column" && (await pressed("display")) === "column",
    `Stack down → ${s2.lines}: "${own(HERO)}" · pressed ${await pressed("display")}`);
  await act(() => js(`(() => { const e = ${panel('[data-prop="position"]')}; e.value = "relative"; e.dispatchEvent(new Event("change", { bubbles: true })); })()`));
  const lit = await js(`${panel('[data-prop="position"]')}.value`);
  const s3 = step("1 1");
  check(s3.ok && own(HERO).endsWith("flex-direction: column; position: relative; } }") && (await cs(HERO, "position")) === "relative" && lit === "relative", `position relative → ${s3.lines} · select "${lit}"`);
  await act(async () => {
    click(await at(panel('[data-prop="width"]')));
    await wait(50);
    await js("document.activeElement.select()");
    await win.webContents.insertText("40rem");
    await painted();
    send({ type: "keyDown", keyCode: "Return" });
  });
  const wHint = await js(`${panel('[data-prop="width"]')}.closest(".style__field").querySelector(".style__hint")?.textContent`);
  const s4 = step("1 1");
  check(s4.ok && own(HERO) === `@scope { :scope { ${grad} display: flex; flex-direction: column; position: relative; width: 40rem; } }` && (await cs(HERO, "width")) === "640px" && wHint === "Fixed",
    `W "40rem" → ${s4.lines}: "${own(HERO)}" · width ${await cs(HERO, "width")} · hint "${wHint}"`);
  await png("smoke-layout.png");
  await act(async () => {
    await caret(panel('[data-prop="width"]'));
    await until('[...document.querySelectorAll(".style__suggest--tokens .style__option-name")].some((o) => o.textContent === "Hug contents")');
    click(await at('[...document.querySelectorAll(".style__suggest--tokens .style__option-name")].find((o) => o.textContent === "Hug contents").closest("li")'));
  });
  const s5 = step("1 1");
  check(s5.ok && !own(HERO).includes("width:") && (await cs(HERO, "width")) === "1200px", `Hug contents from the W menu → ${s5.lines} · width ${await cs(HERO, "width")}`);
  await act(async () => {
    await caret(panel('[data-prop="height"]'));
    await until('[...document.querySelectorAll(".style__suggest--tokens .style__option-name")].some((o) => o.textContent === "Add min height…")');
    click(await at('[...document.querySelectorAll(".style__suggest--tokens .style__option-name")].find((o) => o.textContent === "Add min height…").closest("li")'));
  });
  const s5b = step("1 1");
  const hRem = `${Math.round(parseFloat(await cs(HERO, "height")))}px`; // the height it shows, whole px
  await until(`!!document.querySelector('.style [data-limit="min-height"]')`);
  check(s5b.ok && own(HERO).endsWith(`min-height: ${hRem}; } }`) && (await dimensions()).endsWith(`min-height ${hRem}`), `Add min height… from the H menu → ${s5b.lines}: "${own(HERO)}" · ${await dimensions()}`);
  await undo();
  await undo();
  check(own(HERO).includes("width: 40rem;"), `Ctrl+Z ×2 → width ${own(HERO).includes("width: 40rem;") ? "back" : "NOT back"}`);
  for (let i = 0; i < 4; i++) await undo();
  check(read() === orig, `Ctrl+Z ×4 → file ${read() === orig ? "as the original" : "DIFFERENT"}`);

  // The align pad, Gap's spread, Stretch and Wrap (fase 3, D3). .header (flex row, space-between,
  // center, from components.css): Gap "Auto", the pad's middle line lit; Around from the Gap list =
  // a new <style> (3 lines); the top cell = only align-items (the spread stays); "1rem" typed = the
  // spread away and gap, one step.
  const cells = () => js(`[...document.querySelectorAll('.style [data-prop="align"] [aria-pressed="true"]')].map((b) => b.dataset.value).join(" ") || "none"`);
  const gapValue = () => js(`${panel('input[data-prop="gap"]')}.value`);
  const cell = (v) => act(async () => click(await at(panel(`[data-prop="align"] [data-value="${v}"]`))));
  const type = (q, text) => act(async () => {
    click(await at(panel(q)));
    await wait(50);
    await js("document.activeElement.select()");
    await win.webContents.insertText(text);
    await painted();
    send({ type: "keyDown", keyCode: "Return" });
  });
  await select(HEADER, true);
  await png("smoke-layout-header.png");
  check((await gapValue()) === "Auto" && (await cells()) === "0,1 1,1 2,1" && (await pressed("display")) === "row",
    `.header: Gap "${await gapValue()}" · pad "${await cells()}" · Layout ${await pressed("display")}`);
  await act(async () => {
    await caret(panel('input[data-prop="gap"]'));
    await until('[...document.querySelectorAll(".style__suggest--tokens .style__option-name")].some((o) => o.textContent === "Around")');
    click(await at('[...document.querySelectorAll(".style__suggest--tokens .style__option-name")].find((o) => o.textContent === "Around").closest("li")'));
  });
  const s6 = step("3 0");
  check(s6.ok && own(HEADER) === "@scope { :scope { justify-content: space-around; } }" && (await gapValue()) === "Around", `Gap Around → ${s6.lines}: "${own(HEADER)}" · field "${await gapValue()}"`);
  await cell("1,0");
  const s7 = step("1 1");
  check(s7.ok && own(HEADER) === "@scope { :scope { justify-content: space-around; align-items: flex-start; } }" && (await cells()) === "0,0 1,0 2,0",
    `pad top → ${s7.lines}: "${own(HEADER)}" · pad "${await cells()}"`);
  await type('input[data-prop="gap"]', "1rem");
  // The spread is the component's too (space-between): taking the own one away is not enough, the
  // number must leave no spread at all.
  const s8 = step("1 1");
  const jc = await cs(HEADER, "justify-content");
  const field = await gapValue();
  const unspread = (jc === "normal" || jc === "flex-start") && field === "1rem";
  const gapOk = s8.ok && own(HEADER).includes("align-items: flex-start;") && own(HEADER).includes("gap: 1rem;") && (await cs(HEADER, "gap")) === "16px";
  check(gapOk && unspread, `Gap "1rem" → ${s8.lines}: "${own(HEADER)}" · justify-content ${jc} · gap ${await cs(HEADER, "gap")} · field "${field}"`);
  await undo();
  check(own(HEADER) === "@scope { :scope { justify-content: space-around; align-items: flex-start; } }", `Ctrl+Z → "${own(HEADER)}" (spread and gap in one step)`);
  for (let i = 0; i < 2; i++) await undo();
  check(read() === orig, `Ctrl+Z ×2 → file ${read() === orig ? "as the original" : "DIFFERENT"}`);

  // #cards (grid): no Direction, Gap without the list; nothing declared = the whole pad lit
  // (stretch both ways); the center cell = justify-items and align-items on its :scope line, one step.
  await select(CARDS, true);
  const bare = !(await js(`!!${panel('[data-prop="flex-wrap"]')} || !!${panel('input[data-prop="gap"]')}.closest(".style__field").querySelector(".style__var.is-menu")`));
  check(bare && (await cells()).split(" ").length === 9, `#cards: no Wrap nor Gap list ${bare ? "ok" : "WRONG"} · pad ${(await cells()).split(" ").length} cells lit`);
  await cell("1,1");
  const s9 = step("1 1");
  check(s9.ok && count === 1 && own(CARDS).startsWith("@scope { :scope { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.5rem; justify-items: center; align-items: center; } @media") && (await cs(CARDS, "align-items")) === "center" && (await cells()) === "1,1",
    `grid center → ${s9.lines}, ${count} write(s): "${own(CARDS)}" · pad "${await cells()}"`);
  await undo();
  check(read() === orig, `Ctrl+Z → file ${read() === orig ? "as the original" : "DIFFERENT"}`);

  // The 1st .card (flex column from its component, align-items not declared): Stretch lit as
  // computed; off = flex-start (a new <style>, 3 lines), on = stretch (1 line); Wrap = flex-wrap
  // + row; Column = the wrap away and column, one step each; Ctrl+Z ×4.
  await select(CARD, true);
  await png("smoke-layout-card.png");
  const stretch = () => js(`(() => { const b = ${panel('button[data-prop="align-items"]')}; return b.getAttribute("aria-pressed") + (b.classList.contains("is-computed") ? " computed" : ""); })()`);
  check((await stretch()) === "true computed" && (await cells()) === "0,0 1,0 2,0", `.card: Stretch "${await stretch()}" · pad "${await cells()}"`);
  const stretchClick = () => act(async () => click(await at(panel('button[data-prop="align-items"]'))));
  await stretchClick();
  const c1 = step("3 0");
  check(c1.ok && own(CARD) === "@scope { :scope { align-items: flex-start; } }" && (await stretch()) === "false", `Stretch off → ${c1.lines}: "${own(CARD)}"`);
  await stretchClick();
  const c2 = step("1 1");
  check(c2.ok && own(CARD) === "@scope { :scope { align-items: stretch; } }" && (await stretch()) === "true", `Stretch on → ${c2.lines}: "${own(CARD)}" · "${await stretch()}"`);
  const wrapOn = () => js(`${panel('button[data-prop="flex-wrap"]')}.getAttribute("aria-pressed")`);
  await act(async () => click(await at(panel('button[data-prop="flex-wrap"]'))));
  const c3 = step("1 1");
  check(c3.ok && count === 1 && own(CARD) === "@scope { :scope { align-items: stretch; flex-wrap: wrap; flex-direction: row; } }" && (await cs(CARD, "flex-wrap")) === "wrap" && (await cs(CARD, "flex-direction")) === "row" && (await wrapOn()) === "true" && (await pressed("display")) === "row",
    `Wrap → ${c3.lines}, ${count} write(s): "${own(CARD)}" · Wrap ${await wrapOn()} · pressed ${await pressed("display")}`);
  await act(async () => click(await at(panel('[data-prop="display"] [data-value="column"]'))));
  const c4 = step("1 1");
  check(c4.ok && count === 1 && !own(CARD).includes("flex-wrap") && (await cs(CARD, "flex-wrap")) === "nowrap" && (await cs(CARD, "flex-direction")) === "column" && (await pressed("display")) === "column",
    `Stack down → ${c4.lines}, ${count} write(s): "${own(CARD)}" · pressed ${await pressed("display")}`);
  for (let i = 0; i < 4; i++) await undo();
  const back = read() === orig && read() === readFileSync(join(original, page), "utf8");
  const problems = lint(root);
  check(back && !problems.length, `Ctrl+Z ×4 → file ${back ? "as the original" : "DIFFERENT"} · lint ${problems.length ? JSON.stringify(problems).slice(0, 300) : "empty"}`);
  send({ type: "keyDown", keyCode: "F" });
  console.log(`layout: ${page}\n${log.join("\n")}\nlayout: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await pick();
}
