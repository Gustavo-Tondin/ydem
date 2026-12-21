// gesture · --picker
// The colour picker (P1a 11), real input on index.html (site-formato), the source frame (1440), the
// Hero's p.lead: Fill's swatch opens it (Solid lit, the area focused, the 5 colour tokens, "Changes
// color-bg"); a token clicked = var(--color-surface); 2e8fd9 typed = that token's declaration, the page
// as it was, Ctrl+Z brings the picker's colour back too. Border's swatch: the one picker open, no tabs;
// a hex typed; the area dragged shows in the frame, the file untouched until the release (1 write);
// Esc in a drag puts it back; Opacity 50 = 8 digits; RGB and → on the hue bar = rgb(… / 50%), written
// on key up; a Page colour clicked = its value; the dropper over the page's paper = its colour; Selection
// colors' swatch recolours that border and stays open. Fill's
// Gradient tab = a linear gradient of the color to transparent, its first stop dragged; the second
// stop's swatch opens on it; Esc closes and the selection stays; Ctrl+Z back to the original.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait, watch } from "./helpers.js";

export default async function picker(t) {
  const { click, frames, js, original, painted, pick, png, root, selected, send, settled, until, win } = t;
  const page = "index.html";
  const read = (f = page) => readFileSync(join(root, f), "utf8");
  if (!read().includes('<section class="section" data-name="Hero"')) throw new Error("--picker needs site-formato");
  await settled();
  const Q = 'section[data-name="Hero"] > p.lead';
  const F = `fs.filter(({ f }) => f.dataset.src === "${page}").findLast(({ f }) => f.dataset.width === "1440")`;
  const versions = `fs.map(({ f }) => f.dataset.version).join()`;
  const cs = (prop, q = Q) => frames(`getComputedStyle(${F}.d.querySelector(${JSON.stringify(q)})).getPropertyValue("${prop}")`);
  const own = () => read().slice(read().indexOf('<p class="lead"')).match(/^[^>]*>(?:\s*<style>([\s\S]*?)<\/style>)?/)[1]?.replace(/\s+/g, " ").trim() ?? "";
  const scoped = (decls) => `@scope { :scope { ${decls} } }`;
  const [orig, tokens0] = [read(), read("tokens.css")];
  const log = [];
  let ok = true, steps = 0, writes = 0;
  const check = (good, line) => (log.push(`  ${line} ${good ? "ok" : "WRONG"}`), (ok &&= !!good));
  const at = (q, fx = 0.5, fy = 0.5) => js(`(() => { const e = document.querySelector(${JSON.stringify(q)}); e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width * ${fx}), y: Math.round(r.top + r.height * ${fy}) }; })()`);
  const act = async (fn, file = page) => {
    const v = await frames(versions), n = watch(join(root, file));
    await fn();
    await until(`${versions} !== ${JSON.stringify(v)}`);
    await settled();
    await wait(900);
    writes = n();
    steps++;
  };
  const undo = async () => {
    const v = await frames(versions);
    await js("document.activeElement?.blur()");
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    await until(`${versions} !== ${JSON.stringify(v)}`);
    await settled();
    await wait(500);
    steps--;
  };
  const P = ".color-picker";
  const state = () => js(`(() => { const p = document.querySelectorAll("${P}"), q = (s) => p[0]?.querySelector(s); return { n: p.length, tab: q("[data-tab][aria-selected=true]")?.dataset.tab ?? "", color: q("[data-color]")?.dataset.color,
    note: q("[data-changes]")?.textContent ?? "", tokens: [...(p[0]?.querySelectorAll("[data-token]") ?? [])].map((e) => e.dataset.token).join(" "), focus: document.activeElement?.dataset.part ?? "" }; })()`);
  const swatch = async (section, i = 0) => {
    const q = section === "Selection colors" ? ".style [data-colors] " : `.style [data-section="${section}"] `;
    await js(`document.querySelectorAll(${JSON.stringify(`${q}button.style__swatch`)})[${i}].setAttribute("data-smoke", "")`);
    click(await at("[data-smoke]"));
    await js('document.querySelector("[data-smoke]").removeAttribute("data-smoke")');
    await until(`document.querySelector("${P} [data-token]")`);
    await painted();
  };
  const type = (part, text) => act(async () => {
    click(await at(`${P} [data-part="${part}"]`));
    await until(`document.activeElement?.dataset.part === "${part}"`);
    await js("document.activeElement.select()");
    await win.webContents.insertText(text);
    send({ type: "keyDown", keyCode: "Return" });
  }, part === "value" && steps === 2 ? "tokens.css" : page);
  // Pressed in the middle of the area and dragged past its edge; `held()` runs before the release.
  const drag = async (to, held, end = () => {}) => {
    const [a, b] = [await at(`${P} [data-part="area"]`), await at(`${P} [data-part="area"]`, ...to)];
    send({ type: "mouseDown", ...a, button: "left", clickCount: 1 });
    for (let k = 1; k <= 4; k++) send({ type: "mouseMove", x: Math.round(a.x + ((b.x - a.x) * k) / 4), y: Math.round(a.y + ((b.y - a.y) * k) / 4), button: "left", modifiers: ["leftButtonDown"] }), await wait(15);
    await painted();
    await held();
    await end();
    send({ type: "mouseUp", ...b, button: "left", clickCount: 1 });
  };

  // The <p> selected.
  send({ type: "keyDown", keyCode: "F" });
  await wait(200);
  click(await frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(Q)}).getBoundingClientRect(); return { x: Math.round(r.left + (b.left + 16) * z), y: Math.round(r.top + (b.top + b.height / 2) * z) }; })(${F})`), 1, ["control"]);
  await until(`document.querySelector('.style [data-section="Fill"]')`);
  await wait(400);
  if (!(await selected())?.label.startsWith("p.lead")) throw new Error(`--picker: p.lead not selected (${(await selected())?.label})`);

  await act(async () => click(await at('.style [data-section="Fill"] [data-add="Fill"]')));
  await swatch("Fill");
  let s = await state();
  check(s.n === 1 && s.tab === "solid" && s.focus === "area" && s.note.includes("Changes color-bg") && s.tokens === "color-bg color-surface color-text color-accent color-primary" && s.color === "#f1ede9", `Fill's swatch → ${JSON.stringify(s)}`);
  const box = await js(`(() => { const r = document.querySelector("${P}").getBoundingClientRect(), p = document.querySelector(".panel--right").getBoundingClientRect(); return { inside: r.top >= 0 && r.bottom <= innerHeight, left: r.right <= p.left, w: r.width, h: Math.round(r.height), out: [...document.querySelectorAll("${P} *")].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.left < r.left || b.right > r.right) }).length }; })()`);
  check(box.inside && box.left && box.w === 280 && !box.out, `beside the panel, in the window: ${JSON.stringify(box)}`);
  const edges = await js(`(() => { const x = (s, k) => Math.round(document.querySelector("${P} " + s).getBoundingClientRect()[k] * 10) / 10, all = (k, ...q) => q.map((s) => x(s, k));
    return { left: all("left", ".color-picker__tabs", ".color-picker__area", ".color-picker__drop", ".color-picker__fields", ".style__segments"), right: all("right", ".color-picker__area", ".color-picker__bar--hue", ".color-picker__opacity", ".style__segments"), pill: all("left", "[data-tab=solid]", "[data-list=tokens]") }; })()`);
  check(Object.values(edges).every((l) => new Set(l).size === 1), `edges: ${JSON.stringify(edges)}`);
  await png("smoke-picker-solid.png");
  await act(async () => click(await at(`${P} [data-token="color-surface"]`)));
  s = await state();
  check(own() === scoped("background-color: var(--color-surface);") && s.color === "#d4cfc9" && s.n === 1, `token clicked → "${own()}" · picker ${s.color}`);
  await type("value", "2e8fd9");
  s = await state();
  check(read("tokens.css").includes("--color-surface: #2e8fd9;") && own() === scoped("background-color: var(--color-surface);") && (await cs("background-color")) === "rgb(46, 143, 217)" && writes === 1, `2e8fd9 typed → the token, ${writes} write · picker ${s.color}`);
  await undo();
  s = await state();
  check(read("tokens.css") === tokens0 && s.color === "#d4cfc9" && (await cs("background-color")) === "rgb(212, 207, 201)", `Ctrl+Z → the token as it was · picker ${s.color}`);

  await act(async () => {
    click(await at('.style [data-section="Border"] input[data-side="color"]'));
    await wait(50);
    await win.webContents.insertText("currentColor");
    send({ type: "keyDown", keyCode: "Return" });
  });
  await swatch("Border");
  s = await state();
  check(s.n === 1 && !s.tab && !s.note, `Border's swatch → ${s.n} picker, tabs "${s.tab}"`);
  const before = own().replace(/border:[^;]*;/, "").replace(/ \} \}$/, "");
  const border = () => own().match(/border: ([^;]*);/)?.[1];
  await type("value", "#2e8fd9");
  check(border() === "1px solid #2e8fd9", `#2e8fd9 typed → border: ${border()}`);
  let file = read(), live = "", same = false;
  const look = async () => ((live = await cs("border-top-color")), (same = read() === file));
  await act(() => drag([1.1, -0.1], look));
  check(/^rgb\(0, 1[34]\d, 255\)$/.test(live) && same && writes === 1 && border().startsWith("1px solid #00"), `area dragged to the corner → ${live} while held, file ${same ? "untouched" : "WRITTEN"} · ${writes} write: ${border()}`);
  file = read();
  await drag([-0.1, 1.1], look, async () => (send({ type: "keyDown", keyCode: "Escape" }), await wait(100)));
  await wait(600);
  s = await state();
  check(live === "rgb(0, 0, 0)" && read() === file && s.n === 1 && border().endsWith(s.color) && (await cs("border-top-color")) !== "rgb(0, 0, 0)", `Esc in a drag → ${live} while held, then ${await cs("border-top-color")}, nothing written, picker open`);
  await type("opacity", "50");
  check(/^1px solid #[\da-f]{6}80$/.test(border()), `Opacity 50 → ${border()}`);
  await js(`(() => { const e = document.querySelector('${P} [data-part="mode"]'); e.value = "rgb"; e.dispatchEvent(new Event("change", { bubbles: true })); document.querySelector('${P} [data-part="hue"]').focus(); })()`);
  await act(async () => {
    for (let i = 0; i < 3; i++) send({ type: "keyDown", keyCode: "Right", modifiers: ["shift"] }), await wait(30);
    send({ type: "keyUp", keyCode: "Right", modifiers: ["shift"] });
  });
  check(/^1px solid rgb\(0 \d+ 255 \/ 50%\)$/.test(border()) && writes === 1, `RGB, Shift+→ ×3 on the hue → ${writes} write: ${border()}`);
  click(await at(`${P} [data-list="page"]`));
  await until(`document.querySelectorAll("${P} [data-page-color]").length > 3`);
  const used = await js(`[...document.querySelectorAll("${P} [data-page-color]")].map((e) => e.dataset.pageColor).join(" ")`);
  await png("smoke-picker-page.png");
  await act(async () => click(await at(`${P} [data-page-color="#f74b2a"]`)));
  check(used.split(" ")[0].length === 9 && border() === "1px solid rgb(247 75 42)", `Page: ${used} · #f74b2a clicked → ${border()}`);
  // The dropper, on the page's paper beside the text: what the frame computes there.
  const paper = await frames(`(({ f, d, w }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width; for (let x = 4; x < 60; x += 4) { const e = d.elementFromPoint(x, 400); if (e && e === d.body || e?.localName === "main") return { x: Math.round(r.left + x * z), y: Math.round(r.top + 400 * z), c: w.getComputedStyle(d.body).backgroundColor }; } const c = d.querySelector("#cards"), b = c.getBoundingClientRect(); return { x: Math.round(r.left + (b.left + 8) * z), y: Math.round(r.top + (b.top + 8) * z), c: w.getComputedStyle(d.body).backgroundColor }; })(${F})`);
  click(await at(`${P} [data-dropper]`));
  await until('document.querySelector("[data-shot]")');
  send({ type: "mouseMove", x: paper.x, y: paper.y });
  await png("smoke-picker-dropper.png");
  await act(async () => click(paper));
  check(border() === `1px solid ${paper.c.replaceAll(",", "")}` && !(await js('!!document.querySelector("[data-shot]")')), `dropper at ${paper.x},${paper.y} (${paper.c}) → ${border()}`);
  check(own().startsWith(before), "the Fill as it was");
  await swatch("Selection colors", 1);
  await type("value", "#0da85b");
  await wait(600); // the Selection colors read the file after the panel
  s = await state();
  check(border() === "1px solid rgb(13 168 91)" && s.n === 1 && s.color === "#0da85b", `Selection colors' swatch, #0da85b typed → ${border()} · still open, ${s.color}`);

  await swatch("Fill");
  await act(async () => click(await at(`${P} [data-tab="gradient"]`)));
  await until(`document.querySelector("${P} [data-grad]")`);
  s = await state();
  const g = () => own().match(/background-image: ([^;]*);/)?.[1];
  check(s.n === 1 && s.tab === "gradient" && g() === "linear-gradient(to bottom, var(--color-surface), transparent)" && s.color === "#d4cfc9", `Gradient → ${g()} · stop 1 ${s.color}`);
  await png("smoke-picker-gradient.png");
  file = read();
  await act(() => drag([1.1, 1.1], async () => ((live = await cs("background-image")), (same = read() === file))));
  check(live.includes("rgb(0, 0, 0),") && same && writes === 1 && g() === "linear-gradient(to bottom, #000000, transparent)", `stop 1 dragged → ${live} while held · ${writes} write: ${g()}`);
  await swatch("Fill", 1);
  await type("value", "#0da85b");
  s = await state();
  check(g() === "linear-gradient(to bottom, #000000, #0da85b)" && s.tab === "gradient" && s.color === "#0da85b", `stop 2's swatch, #0da85b typed → ${g()}`);
  await undo();
  await until(`document.querySelector("${P} [data-color]")?.dataset.color === "#00000000"`); // the panel reads the file again
  s = await state();
  check(g() === "linear-gradient(to bottom, #000000, transparent)" && s.color === "#00000000", `Ctrl+Z → ${g()} · picker ${s.color}`);
  await js(`document.querySelector('${P} [data-part="area"]').focus()`);
  send({ type: "keyDown", keyCode: "Escape" });
  await wait(200);
  check((await state()).n === 0 && (await selected())?.label.startsWith("p.lead"), `Esc → closed, ${(await selected())?.label} still selected`);
  while (steps) await undo();
  const back = read() === orig && read() === readFileSync(join(original, page), "utf8") && read("tokens.css") === tokens0;
  const problems = lint(root);
  check(back && !problems.length, `Ctrl+Z to the start → ${back ? "as the original" : "DIFFERENT"} · lint ${problems.length ? JSON.stringify(problems).slice(0, 300) : "empty"}`);
  console.log(`picker: ${page}\n${log.join("\n")}\npicker: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await pick();
}
