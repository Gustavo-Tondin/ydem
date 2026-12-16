// model · --fill
// Fill, Border, Effects (sessão 6; painel novo 1), real input on index.html (site-formato), the
// source frame (1440), each write read in the element's own <style>@scope: the Hero's p.lead
// declares none of them → Fill and Effects closed, only the title and "+", Border open (its fields
// grey, "None"); Fill's "+" = background-color: var(--color-bg) in a new one-line <style> (its text
// starts on the tag's line: 1 line), the field focused; --color-surface typed = the same line; Border's
// color "currentColor" typed = border: 1px solid currentColor; Radius (in Appearance) --radius-s;
// Effects' "+" opens its list under it (sessão 11): Drop shadow = box-shadow: the default shadow (no
// shadow token here), Inner shadow = a second, inset item, Layer blur = filter: blur(0.25rem), a row
// each; their rows' − take them away one by one (closed again); Opacity's drop (Appearance) dragged 6 px
// left = 0.85 shown while held, the file untouched until the release; the 1st .card opens Border
// with its component's 1px / solid / card-border and shows radius-l in Appearance; Ctrl+Z ×11 = the
// original page. Then the Hero's gradient (D2, its style=""): Linear lit, 135°, two stops; the dial
// dragged 20 px right = 145deg while held, the file untouched until the release (a new <style> that
// takes in the style="", the attribute gone); stop 2 picked from the list as color-accent, 90 typed
// in Angle = `to right`, a click in the middle of the bar = a 3rd stop at 50% with the 1st color,
// its − = two again, each the same line; stop 2 dragged to 3/4 of the bar = its position written on
// release; its layer's − = the declaration gone with its <style> and Fill closed (nothing declared left);
// its "+" = background-color, no layer; Linear = its color to transparent; the open Fill's "+" = a
// second layer on top (sessão 11: layers), two rows; the 2nd row picked and 90 typed in Angle = only
// that layer turns; the 1st row's − = the 2nd alone; the color row's − = both gone in one write, one
// Ctrl+Z brings both; Ctrl+Z ×12 = the original.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait, watch, wrote } from "./helpers.js";

export default async function fill(t) {
  const { click, frames, js, original, out, painted, pick, png, root, selected, send, settled, until, win } = t;
  await settled();
  const page = "index.html";
  const file = join(root, page);
  const read = () => readFileSync(file, "utf8");
  if (!read().includes('<section class="section" data-name="Hero"')) throw new Error("--fill needs site-formato");
  const [HERO, LEAD, CARD] = ['section[data-name="Hero"]', 'section[data-name="Hero"] > p.lead', "#cards > .card"];
  const tags = { [HERO]: '<section class="section" data-name="Hero"', [LEAD]: '<p class="lead"', [CARD]: '<article class="card"' };
  const all = `fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(page)})`;
  const F = `${all}.findLast(({ f }) => f.dataset.width === "1440")`;
  const versions = `${all}.map(({ f }) => f.dataset.version).join()`;
  const cs = (q, prop) => frames(`getComputedStyle(${F}.d.querySelector(${JSON.stringify(q)})).getPropertyValue(${JSON.stringify(prop)})`);
  const at = (q) => js(`(() => { const e = ${q}; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  // Inside the padding, past a rounded corner (the .card's 1.5rem).
  const corner = (q) => frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(q)}).getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + 16) * z), y: Math.round(r.top + (b.top + 16) * z) }; })(${F})`);
  const selectorOf = (q) => frames(`(() => { const out = []; for (let e = ${F}.d.querySelector(${JSON.stringify(q)}); e.parentElement; e = e.parentElement) out.unshift([...e.parentElement.children].indexOf(e) + 1);
    return ":root" + out.map((i) => " > :nth-child(" + i + ")").join(""); })()`);
  // The element's own <style> in the file, whitespace folded ("" without one), and its start tag.
  const tagOf = (q) => read().slice(read().indexOf(tags[q])).match(/^[^>]*>/)[0];
  const own = (q) => read().slice(read().indexOf(tags[q])).match(/^[^>]*>(?:\s*<style>([\s\S]*?)<\/style>)?/)[1]?.replace(/\s+/g, " ").trim() ?? "";
  const orig = read();
  let n = 0;
  const snap = () => { const p = join(out, `fill-${n++}.html`); writeFileSync(p, read()); return p; };
  let [from, count] = [null, 0]; // count: the file's writes in the last act
  const step = (lines) => wrote(file, { from, lines });
  const panel = (q) => `document.querySelector('.style ${q}')`;
  const act = async (fn) => {
    const v = await frames(versions);
    from = snap();
    const writes = watch(file);
    await fn();
    await until(`${versions} !== ${JSON.stringify(v)}`);
    await wait(1100);
    count = writes();
  };
  const select = async (q) => {
    send({ type: "keyDown", keyCode: "F" });
    await wait(200);
    const want = await selectorOf(q);
    click(await corner(q), 1, ["control"]);
    await wait(100);
    for (let i = 0; i < 8 && (await selected())?.selector !== want; i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(50);
    if ((await selected())?.selector !== want) throw new Error(`--fill: ${q} not selected (${(await selected())?.label})`);
    await until(`document.querySelector(".style")?.dataset.for === ${JSON.stringify(`${page}|1440|${want}`)} && document.querySelector('.style [data-section="Effects"]')`);
    await wait(300);
  };
  const opened = () => js(`[...document.querySelectorAll('.style :is([data-section="Fill"], [data-section="Border"], [data-section="Effects"])')].map((e) => e.dataset.section + (e.dataset.open === "true" ? " open" : " closed")).join(", ")`);
  const plus = (title) => act(async () => click(await at(panel(`[data-section="${title}"] .style__add:not(.style__styles)`))));
  const focused = () => js(`document.activeElement?.dataset.prop ?? ""`);
  const type = (prop, text) => act(async () => {
    click(await at(panel(`[data-prop="${prop}"]`)));
    await wait(50);
    await js("document.activeElement.select()");
    await win.webContents.insertText(text);
    await painted();
    send({ type: "keyDown", keyCode: "Return" });
  });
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
  const lead = (decls) => `@scope { :scope { ${decls} } }`;

  await select(LEAD);
  check((await opened()) === "Fill closed, Border open, Effects closed", `p.lead: ${await opened()}`);
  await plus("Fill");
  const f1 = await focused();
  let s = step("1 1");
  check(s.ok && /<p class="lead"[^>]*><style>@scope \{ :scope \{ background-color: var\(--color-bg\); \} \}<\/style>Pequena/.test(read()) && f1 === "background-color" && (await cs(LEAD, "background-color")) === "rgb(241, 237, 233)",
    `Fill + → ${s.lines}: "${own(LEAD)}" · focused ${f1} · open: ${await opened()}`);
  await type("background-color", "--color-surface");
  s = step("1 1");
  check(s.ok && own(LEAD) === lead("background-color: var(--color-surface);") && (await cs(LEAD, "background-color")) === "rgb(212, 207, 201)", `--color-surface → ${s.lines}: "${own(LEAD)}"`);
  const parts = () => js(`[...document.querySelectorAll('.style [data-section="Border"] [data-prop="border"]')].map((e) => e.value || e.placeholder).join(" / ")`);
  const none = await parts();
  await act(async () => {
    click(await at(panel('[data-section="Border"] input[data-side="color"]')));
    await wait(50);
    await win.webContents.insertText("currentColor");
    await painted();
    send({ type: "keyDown", keyCode: "Return" });
  });
  s = step("1 1");
  check(s.ok && none === "None / 0 / none" && own(LEAD) === lead("background-color: var(--color-surface); border: 1px solid currentColor;") && (await parts()) === "currentColor / 1px / solid",
    `Border "${none}", color "currentColor" typed → ${s.lines}: "${own(LEAD)}" · parts "${await parts()}"`);
  await type("border-radius", "--radius-s");
  s = step("1 1");
  check(s.ok && own(LEAD).endsWith("border-radius: var(--radius-s); } }") && (await cs(LEAD, "border-radius")) === "8px", `Radius --radius-s → ${s.lines}: "${own(LEAD)}"`);
  // Per corner: the fields in the order they are seen, row by row (P1a 1); opening them writes nothing.
  const corners = () => js(`[...document.querySelectorAll('.panel--right [data-section="Appearance"] .style__field[title^="border-"]')].map((f) => f.querySelector(".style__prefix").textContent + f.title.split(" · ")[0].replace(/border-|-radius/g, "")).join(" ")`);
  for (let k = 0; k < 2 && !(await corners()); k++) click(await at(panel('[data-section="Appearance"] [data-sides="radius"]'))), await painted();
  const order = await corners();
  check(order === "↖top-left ↗top-right ↙bottom-left ↘bottom-right", `Radius per corner → ${order}`);
  const effect = async (k) => {
    click(await at(panel('[data-section="Effects"] [data-add="Effects"]'))); // opens the list: no write
    await until('document.querySelector(".effect-list [data-add-effect]")');
    const list = await js('[...document.querySelectorAll(".effect-list [data-add-effect]")].map((b) => b.textContent.trim()).join(", ")');
    await act(async () => click(await at(`document.querySelector('.effect-list [data-add-effect="${k}"]')`)));
    return list;
  };
  const rows = () => js(`[...document.querySelectorAll('.style [data-section="Effects"] [data-effect]')].map((e) => e.dataset.effect).join(" ")`);
  const effects = await effect("drop");
  s = step("1 1");
  check(s.ok && effects === "Drop shadow, Inner shadow, Layer blur, Background blur" && own(LEAD).endsWith("box-shadow: 0 0.25rem 1rem rgb(0 0 0 / 15%); } }") && (await rows()) === "drop",
    `Effects + → list "${effects}" · Drop shadow → ${s.lines}: "${own(LEAD)}" · rows ${await rows()}`);
  await effect("inner");
  s = step("1 1");
  check(s.ok && own(LEAD).endsWith("box-shadow: 0 0.25rem 1rem rgb(0 0 0 / 15%), inset 0 0.125rem 0.25rem rgb(0 0 0 / 15%); } }") && (await rows()) === "drop inner", `Inner shadow → ${s.lines}: rows ${await rows()}`);
  await effect("filter");
  s = step("1 1");
  check(s.ok && own(LEAD).endsWith("filter: blur(0.25rem); } }") && (await rows()) === "drop inner filter" && !(await js("!!document.querySelector('.style [data-other=filter]')")), `Layer blur → ${s.lines}: "${own(LEAD).slice(-40)}" · rows ${await rows()}, not in Other`);
  for (const left of ["inner filter", "filter", ""]) {
    await act(async () => click(await at(panel('[data-section="Effects"] [data-remove="Remove effect"]'))));
    s = step("1 1");
    check(s.ok && (await rows()) === left, `Effects − → ${s.lines} · rows "${await rows()}"`);
  }
  check(!/box-shadow|filter/.test(own(LEAD)) && (await opened()) === "Fill open, Border open, Effects closed", `Effects all gone · ${await opened()}`);
  const handle = await at(`${panel('input[data-prop="opacity"]')}.closest(".style__field").querySelector(".style__prefix")`);
  const [before, v0] = [read(), await frames(versions)];
  from = snap();
  send({ type: "mouseDown", ...handle, button: "left", clickCount: 1 });
  for (let dx = 2; dx <= 6; dx += 2) send({ type: "mouseMove", x: handle.x - dx, y: handle.y, button: "left" }), await wait(10);
  await painted();
  const [held, untouched] = [await cs(LEAD, "opacity"), read() === before];
  send({ type: "mouseUp", x: handle.x - 6, y: handle.y, button: "left", clickCount: 1 });
  await until(`${versions} !== ${JSON.stringify(v0)}`);
  await wait(1100);
  s = step("1 1");
  check(held === "0.85" && untouched && s.ok && own(LEAD).endsWith("opacity: 0.85; } }"), `Opacity dragged 6 px left → ${held} while held, file ${untouched ? "untouched" : "WRITTEN"} · release ${s.lines}: "${own(LEAD)}"`);
  await png("smoke-fill.png");

  await select(CARD);
  const card = await js(`[...document.querySelectorAll('.style [data-section="Border"] input, .style [data-section="Border"] select')].map((e) => e.value).join(" / ")`);
  const radius = await js(`${panel('[data-prop="border-radius"]')}.value`);
  check((await opened()) === "Fill closed, Border open, Effects closed" && card === "card-border / 1px / solid" && radius === "radius-l", `.card: ${await opened()} · Border "${card}" · Radius "${radius}"`);
  for (let i = 0; i < 11; i++) await undo();
  check(read() === orig, `Ctrl+Z ×11 → file ${read() === orig ? "as the original" : "DIFFERENT"}`);

  await select(HERO);
  const fillQ = (q) => panel(`[data-section="Fill"] ${q}`);
  const grad = () => js(`(() => { const f = ${fillQ("[data-fill]")}; return [f?.dataset.fill, ${fillQ('[data-prop="angle"]')}?.value, [...document.querySelectorAll('.style [data-section="Fill"] .style__stop-row input[data-prop="background-image"]')].map((e) => e.value).join(" ")].join(" · "); })()`);
  const line = (g) => own(HERO) === `@scope { :scope { background-image: ${g}; } }`;
  const g0 = await grad();
  check(g0 === "linear · 135° · color-bg color-surface", `Hero: ${g0}`);
  const dial = await at(fillQ(".style__dial"));
  const [before2, v1] = [read(), await frames(versions)];
  from = snap();
  send({ type: "mouseDown", ...dial, button: "left", clickCount: 1 });
  for (let dx = 4; dx <= 20; dx += 4) send({ type: "mouseMove", x: dial.x + dx, y: dial.y, button: "left" }), await wait(10);
  await painted();
  const [held2, untouched2] = [await cs(HERO, "background-image"), read() === before2];
  send({ type: "mouseUp", x: dial.x + 20, y: dial.y, button: "left", clickCount: 1 });
  await until(`${versions} !== ${JSON.stringify(v1)}`);
  await wait(1100);
  s = step("4 1");
  check(held2.startsWith("linear-gradient(145deg") && untouched2 && s.ok && line("linear-gradient(145deg, var(--color-bg), var(--color-surface))") && !tagOf(HERO).includes("style="),
    `dial dragged 20 px → ${held2.slice(0, 22)}… while held, file ${untouched2 ? "untouched" : "WRITTEN"} · release ${s.lines}: "${own(HERO)}", tag ${tagOf(HERO)}`);
  await act(async () => {
    click(await at(fillQ('[data-stop="1"] input[data-prop="background-image"]')));
    await wait(50);
    await js("document.activeElement.select()");
    await win.webContents.insertText("--color-acc");
    await until(`document.querySelector(".style__suggest--tokens .style__option.is-active")?.textContent.includes("color-accent")`);
    send({ type: "keyDown", keyCode: "Return" });
  });
  const hue = await cs(HERO, "background-image");
  s = step("1 1");
  check(s.ok && line("linear-gradient(145deg, var(--color-bg), var(--color-accent))") && hue.includes("rgb(247, 75, 42)"), `stop 2 → color-accent from the list: ${s.lines}: "${own(HERO)}"`);
  await type("angle", "90");
  s = step("1 1");
  check(s.ok && line("linear-gradient(to right, var(--color-bg), var(--color-accent))") && (await grad()) === "linear · 90° · color-bg color-accent", `Angle 90 → ${s.lines}: "${own(HERO)}"`);
  const bar = await js(`(() => { const r = ${fillQ("[data-grad]")}.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  await act(async () => click(bar));
  s = step("1 1");
  check(s.ok && line("linear-gradient(to right, var(--color-bg), var(--color-bg) 50%, var(--color-accent))") && (await grad()) === "linear · 90° · color-bg color-bg color-accent", `bar clicked in the middle → ${s.lines}: "${own(HERO)}"`);
  await act(async () => click(await at(fillQ('[data-stop="1"] .style__remove'))));
  s = step("1 1");
  check(s.ok && line("linear-gradient(to right, var(--color-bg), var(--color-accent))"), `its − → ${s.lines}: "${own(HERO)}"`);
  const knob = await at(fillQ('.style__stop[data-stop="1"]'));
  const to = await js(`(() => { const r = ${fillQ("[data-grad]")}.getBoundingClientRect(), x = Math.round(r.left + r.width * 0.75); return { x, p: Math.round(((x - r.left) / r.width) * 100) }; })()`);
  const [before3, v2] = [read(), await frames(versions)];
  from = snap();
  send({ type: "mouseDown", ...knob, button: "left", clickCount: 1 });
  for (let k = 1; k <= 4; k++) send({ type: "mouseMove", x: Math.round(knob.x + ((to.x - knob.x) * k) / 4), y: knob.y, button: "left" }), await wait(10);
  await painted();
  const untouched3 = read() === before3;
  send({ type: "mouseUp", x: to.x, y: knob.y, button: "left", clickCount: 1 });
  await until(`${versions} !== ${JSON.stringify(v2)}`);
  await wait(1100);
  s = step("1 1");
  check(untouched3 && s.ok && line(`linear-gradient(to right, var(--color-bg), var(--color-accent) ${to.p}%)`), `stop 2 dragged to ${to.p}% → file ${untouched3 ? "untouched" : "WRITTEN"} while held · ${s.lines}: "${own(HERO)}"`);
  await png("smoke-fill-gradient.png");
  const seg = (label) => act(async () => click(await at(`[...document.querySelectorAll('.style [data-fill] button')].find((b) => b.textContent === "${label}")`)));
  await act(async () => click(await at(fillQ('[data-remove-layer="0"]'))));
  const bgi = await cs(HERO, "background-image");
  s = step("0 3");
  check(s.ok && own(HERO) === "" && (await opened()).startsWith("Fill closed") && bgi === "none", `layer − → ${s.lines}, the <style> gone · ${await opened()} · background-image ${bgi}`);
  await plus("Fill");
  const mode = await js(`${fillQ("[data-fill]")}.dataset.fill`);
  s = step("3 0");
  check(s.ok && own(HERO) === "@scope { :scope { background-color: var(--color-bg); } }" && mode === "solid", `Fill + → ${s.lines}: "${own(HERO)}" · ${mode}`);
  await seg("Linear");
  s = step("1 1");
  check(s.ok && own(HERO) === "@scope { :scope { background-color: var(--color-bg); background-image: linear-gradient(to bottom, var(--color-bg), transparent); } }" && (await grad()) === "linear · 180° · color-bg transparent",
    `Linear → ${s.lines}: "${own(HERO)}"`);
  const layerRows = () => js(`[...document.querySelectorAll('.style [data-section="Fill"] [data-layer]')].map((e) => e.textContent.trim()).join(", ")`);
  await plus("Fill");
  s = step("1 1");
  const two = "linear-gradient(to bottom, var(--color-bg), transparent)";
  check(s.ok && own(HERO) === `@scope { :scope { background-color: var(--color-bg); background-image: ${two}, ${two}; } }` && (await layerRows()) === "Linear, Linear", `open Fill + → ${s.lines}: a layer on top · rows "${await layerRows()}"`);
  click(await at(fillQ('[data-layer="1"] button'))); // picks it: no write
  await wait(200);
  await type("angle", "90");
  s = step("1 1");
  check(s.ok && own(HERO) === `@scope { :scope { background-color: var(--color-bg); background-image: ${two}, linear-gradient(to right, var(--color-bg), transparent); } }`, `2nd row picked, Angle 90 → ${s.lines}: only it turns`);
  await png("smoke-fill-layers.png");
  await act(async () => click(await at(fillQ('[data-remove-layer="0"]'))));
  s = step("1 1");
  check(s.ok && own(HERO) === "@scope { :scope { background-color: var(--color-bg); background-image: linear-gradient(to right, var(--color-bg), transparent); } }" && (await layerRows()) === "Linear", `1st row − → ${s.lines}: the 2nd alone · rows "${await layerRows()}"`);
  // Fill's − with two declarations: both gone in one write (the <style> with them), one step.
  await act(async () => click(await at(fillQ('[data-remove="Remove fill"]'))));
  s = step("0 3");
  check(s.ok && count === 1 && own(HERO) === "" && (await opened()).startsWith("Fill closed"), `Fill − (color and image) → ${s.lines}, ${count} write(s) · ${await opened()}`);
  await undo();
  check(own(HERO).includes("background-color") && own(HERO).includes("background-image"), `Ctrl+Z → both back in one step: "${own(HERO)}"`);
  for (let i = 0; i < 12; i++) await undo();
  const back = read() === orig && read() === readFileSync(join(original, page), "utf8");
  const problems = lint(root);
  check(back && !problems.length, `Ctrl+Z ×12 → file ${back ? "as the original" : "DIFFERENT"} · lint ${problems.length ? JSON.stringify(problems).slice(0, 300) : "empty"}`);
  send({ type: "keyDown", keyCode: "F" });
  console.log(`fill: ${page}\n${log.join("\n")}\nfill: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await pick();
}
