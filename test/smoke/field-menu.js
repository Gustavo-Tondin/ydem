// gesture · --field-menu
// A field with a value and its own choices (W, H, Gap), as Figma's, real input on index.html
// (site-formato), the Hero's h1 (Fill, nothing declared) at 1440: W shows the computed width as grey
// text (`data-computed`), a first press selects all of it, a second places the caret; the caret
// opens the dark menu: Fixed width (N), Hug contents, Fill container (checked), a line, Add min
// width…, Add max width…; Fixed width = width in rem; "900" typed over the selection = 56.25rem; a
// drag on W, 40 px right, from the computed width = + 1.25rem. Ctrl+Z each, to the original file.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait } from "./helpers.js";

export default async function fieldMenu(t) {
  const { click, frames, js, png, root, selected, send, settled, until, win } = t;
  await settled();
  const page = "index.html";
  const file = join(root, page);
  const read = () => readFileSync(file, "utf8");
  if (!read().includes('<h1 class="title">Uma página para o canvas.</h1>')) throw new Error("--field-menu needs site-formato");
  const H1 = 'section[data-name="Hero"] > h1';
  const all = `fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(page)})`;
  const F = `${all}.findLast(({ f }) => f.dataset.width === "1440")`;
  const versions = `${all}.map(({ f }) => f.dataset.version).join()`;
  const at = (q) => js(`(() => { const e = ${q}; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const own = () => read().match(/<h1 class="title"[^>]*>(?:\s*<style>([\s\S]*?)<\/style>)?/)[1]?.replace(/\s+/g, " ").trim() ?? "";
  const W = `document.querySelector('.style input[data-prop="width"]')`;
  const orig = read();
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} ${good ? "ok" : "WRONG"}`), (ok &&= good));
  const act = async (fn) => {
    const v = await frames(versions);
    await fn();
    await until(`${versions} !== ${JSON.stringify(v)}`);
    await wait(1100);
  };
  const undo = async () => {
    const v = await frames(versions);
    await js("document.activeElement?.blur()");
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    await until(`${versions} !== ${JSON.stringify(v)}`);
    // Every step here undone leaves the h1 with no width: the panel reads W again as the computed
    // one (under load well after the frames), what the next step starts from.
    await until(`(({ i }) => "computed" in i.dataset && i.value === "${px}")({ i: ${W} })`);
    await wait(400);
  };

  // The h1, selected from its padding with Ctrl+click.
  send({ type: "keyDown", keyCode: "F" });
  await wait(200);
  const p = await frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(H1)}).getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + 6) * z), y: Math.round(r.top + (b.top + b.height / 2) * z) }; })(${F})`);
  click(p, 1, ["control"]);
  await wait(100);
  for (let i = 0; i < 8 && !(await selected())?.selector?.endsWith("> :nth-child(1)"); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(50);
  await until(`${W} && document.querySelector(".style")?.dataset.for?.startsWith("${page}|1440|")`);
  await wait(300);
  const px = Math.round(await frames(`${F}.d.querySelector(${JSON.stringify(H1)}).getBoundingClientRect().width`));
  const field = await js(`(() => { const i = ${W}; return [i.value, "computed" in i.dataset, getComputedStyle(i).color, i.closest(".style__field").querySelector(".style__hint")?.textContent].join(" | "); })()`);
  check(field.startsWith(`${px} | true | `) && field.endsWith(" | Fill"), `W of the h1: "${field}" (computed as text, grey)`);

  // A first press selects all of it; a second places the caret.
  const sel = () => js(`(() => { const i = ${W}; return [document.activeElement === i, i.selectionStart, i.selectionEnd, i.value.length].join(" "); })()`);
  click(await at(W));
  await wait(80);
  const first = await sel();
  click(await at(W));
  await wait(80);
  const second = await sel();
  const len = String(px).length;
  check(first === `true 0 ${len} ${len}` && second.startsWith("true ") && second.split(" ")[1] === second.split(" ")[2], `press → selection "${first}" · press again → "${second}" (a caret)`);
  send({ type: "keyDown", keyCode: "Escape" });
  await wait(80);

  // The caret: the dark menu, Fill checked, a line before the Add rows.
  send({ type: "mouseMove", ...(await at(W)) });
  await until(`getComputedStyle(${W}.closest(".style__field").querySelector(".style__var")).display !== "none"`);
  click(await at(`${W}.closest(".style__field").querySelector(".style__var")`));
  await until('!!document.querySelector(".style__suggest--menu .style__option")');
  const menu = await js(`(() => { const m = document.querySelector(".style__suggest--menu"), rows = [...m.querySelectorAll(".style__option")];
    return { rows: rows.slice(0, 5).map((r) => (r.querySelector(".style__check .icon") ? "✓" : "") + r.querySelector(".style__option-name").textContent + (r.classList.contains("is-split") ? "|split" : "")).join(", "),
      bg: getComputedStyle(m).backgroundColor, active: m.querySelector(".is-active .style__option-name")?.textContent }; })()`);
  await png("smoke-field-menu.png");
  const want = `Fixed width (${px}), Hug contents, ✓Fill container, Add min width…|split, Add max width…`;
  check(menu.rows === want && menu.bg === "rgb(30, 30, 30)" && menu.active === "Fill container", `menu: ${menu.rows} · background ${menu.bg} · active ${menu.active}`);
  await act(async () => click(await at('[...document.querySelectorAll(".style__suggest--menu .style__option")][0]')));
  const rem = `${+(px / 16).toFixed(4)}rem`;
  check(own() === `@scope { :scope { width: ${rem}; } }` && (await js(`${W}.value`)) === rem, `Fixed width → "${own()}" · field ${await js(`${W}.value`)}`);
  await undo();

  // A bare number over the selection is px, written in rem.
  await act(async () => {
    click(await at(W));
    await wait(80);
    await win.webContents.insertText("900");
    send({ type: "keyDown", keyCode: "Return" });
  });
  check(own() === "@scope { :scope { width: 56.25rem; } }", `"900" typed → "${own()}"`);
  await undo();

  // A drag on W from the computed width (shown as text): 40 px = 20 steps of 0.0625rem.
  const w = await at(`${W}.closest(".style__field").querySelector(".style__prefix")`);
  await act(async () => {
    send({ type: "mouseDown", ...w, button: "left", clickCount: 1 });
    for (let dx = 10; dx <= 40; dx += 10) send({ type: "mouseMove", x: w.x + dx, y: w.y, button: "left" }), await wait(20);
    send({ type: "mouseUp", x: w.x + 40, y: w.y, button: "left", clickCount: 1 });
  });
  const dragged = `${+(px / 16 + 1.25).toFixed(4)}rem`;
  check(own() === `@scope { :scope { width: ${dragged}; } }`, `W dragged 40 px → "${own()}" (want ${dragged})`);
  await undo();
  check(read() === orig && !lint(root).length, `Ctrl+Z → file ${read() === orig ? "as the original" : "DIFFERENT"}`);

  for (const l of log) console.log(l);
  console.log(`field-menu: ${ok ? "ok" : "WRONG"}`);
  if (!ok) return 1;
}
