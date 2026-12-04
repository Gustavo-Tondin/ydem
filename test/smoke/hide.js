// model · --hide
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/format.js";
import { wait, wrote } from "./helpers.js";

export default async function hide(t) {
  const { click, frames, js, original, out, png, root, selected, send, settled, until } = t;
  // Delete and the widths (D4, D5, D15), real input on index.html of site-formato (source 1440,
  // widths 1440 1024 768 540 360, isolated ranges), at 768: Delete on p.lead = `display: none` in
  // the @media (540px < width <= 768px) of the <style>@scope it gains as 1st child (the <p>
  // stays; its layer muted at 768 only: 540 and 360 inherit from the source, not from 768);
  // "Show at this width" on the layer = the file as before; hidden at 768 and at 540 too, shown
  // at 768 = only 540 stays hidden; the same in Single with the source not drawn on #cards (a
  // grid); Delete at 768 on a <p style=""> = the attribute moved into the <style> with the
  // branch, one Ctrl+Z; Delete on the source = the line out; the dock's Text at 768 shown there
  // only; right button: every width.
  await settled();
  const [page, src, V, next] = ["index.html", 1440, 768, 540];
  const widths = [1440, 1024, 768, 540, 360];
  const beyond = [V]; // where a value at 768 holds: its own range only (isolated)
  const F = (w) => `fs.find(({ f }) => f.dataset.src === ${JSON.stringify(page)} && f.dataset.width === "${w}" && !f.nextElementSibling?.matches("iframe"))`;
  const at = (q) => js(`(() => { const e = ${q}; if (!e) return null; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + Math.min(r.width / 2, 40)), y: Math.round(r.top + r.height / 2) }; })()`);
  const point = (w, q) => frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(q)}).getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + 24) * z), y: Math.round(r.top + (b.top + Math.min(b.height / 2, 30)) * z) }; })(${F(w)})`);
  const read = () => readFileSync(join(root, page), "utf8");
  const orig = read();
  const start = join(out, "hide-start.html");
  writeFileSync(start, orig);
  const numstat = () => wrote(join(root, page), { from: start }).lines;
  const sheets = ["tokens.css", "components.css", "styles.css"];
  const sheetsSame = () => sheets.every((s) => readFileSync(join(root, s), "utf8") === readFileSync(join(original, s), "utf8"));
  const versions = `fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(page)}).map(({ f }) => f.dataset.version).join()`;
  // A step: its reload in, and its own undo step (1.1 s); false when nothing reached the frames.
  const act = async (how) => {
    const [v, html] = [await frames(versions), read()];
    await how();
    const came = await until(`${versions} !== ${JSON.stringify(v)}`, 6000).then(() => true, () => false);
    await wait(1100);
    return came && read() !== html;
  };
  const undo = () => act(async () => (await js("document.activeElement?.blur()"), send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] })));
  const pathOf = (q) => frames(`(({ d }) => { const path = []; for (let p = d.querySelector(${JSON.stringify(q)}); p.parentElement; p = p.parentElement) path.unshift([...p.parentElement.children].indexOf(p)); return path.join(" "); })(${F(src)})`);
  const pick = async (w, q, label) => {
    click(await point(w, q), 1, ["control"]);
    await wait(100);
    for (let i = 0; i < 8 && !(await selected())?.label.startsWith(label); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(50);
    const s = await selected();
    if (!s?.label.startsWith(label) || s.width !== w) throw new Error(`--hide: ${label} not selected at ${w} (${s?.label} ${s?.width})`);
    return s.selector.match(/\d+/g).map((n) => n - 1).join(" "); // the layer's data-path
  };
  const expand = async () => (click(await at('document.querySelector(\'.panel__action[aria-label="Expand all"]\')')), await wait(300));
  const row = (w, path) => `[...document.querySelectorAll(".panel__frame")].find((b) => b.dataset.key.startsWith("${page}|${w}|"))?.nextElementSibling?.querySelector('.layers__row[data-path="${path}"]')`;
  // By its row in the frame's tree (an element below the frame's fold): selected at that width.
  const pickRow = async (w, path, label) => {
    await expand();
    click(await at(row(w, path)));
    await until(`(() => { const s = JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null"); return s?.width === ${w} && s.label.startsWith(${JSON.stringify(label)}); })()`);
    await wait(300);
  };
  const del = () => act(async () => (await js("document.activeElement?.blur()"), send({ type: "keyDown", keyCode: "Delete" })));
  // The widths whose row of `path` is muted, and those whose frame computes display none.
  const muted = async (path) => (await expand(), js(`[...document.querySelectorAll(".panel__frame")].filter((b) => b.dataset.key.startsWith("${page}|") && b.nextElementSibling?.querySelector('.layers__row[data-path="${path}"].is-hidden')).map((b) => b.dataset.key.split("|")[1]).join(" ")`));
  const none = (q) => frames(`fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(page)} && !f.nextElementSibling?.matches("iframe")).filter(({ d }) => { const e = d.querySelector(${JSON.stringify(q)}); return e && getComputedStyle(e).display === "none"; }).map(({ f }) => f.dataset.width).join(" ")`);
  const sorted = (list) => [...list].map(Number).sort((a, b) => b - a).join(" ");
  const right = async (q) => {
    const p = await at(q);
    if (!p) throw new Error(`nothing to right-click: ${q}`);
    send({ type: "mouseDown", ...p, button: "right", clickCount: 1 });
    send({ type: "mouseUp", ...p, button: "right", clickCount: 1 });
    await until('document.querySelector(".ctx:popover-open")');
  };
  const item = async (text) => click(await at(`[...document.querySelectorAll(".ctx:popover-open .dock__item")].find((b) => b.textContent.trim() === ${JSON.stringify(text)})`));
  const show = (w, path, shot) => act(async () => (shot && (await at(row(w, path)), await png(shot)), await right(row(w, path)), await item("Show at this width")));
  const added = () => read().split("\n").filter((l) => !orig.split("\n").includes(l)).map((l) => l.trim()).filter(Boolean).join(" | ");
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} ${good ? "ok" : "WRONG"}`), (ok &&= good));
  const back = (what) => check(read() === orig, `${what} → ${page} ${read() === orig ? "as the original" : `DIFFERENT (${numstat()})`}`);

  // Delete at 768: hidden there and beyond, nowhere else; the <p> stays.
  const lead = await pick(V, "p.lead", "p.lead");
  await del();
  const [m1, n1] = [await muted(lead), await none("p.lead")];
  const hid = read().includes('<p class="lead"><style>@scope { @media (540px < width <= 768px) { :scope { display: none; } } }</style>Pequena');
  check(numstat() === "1 1" && hid && sheetsSame() && sorted(m1.split(" ")) === sorted(beyond) && sorted(n1.split(" ")) === sorted(beyond),
    `Delete p.lead at ${V} → ${page} ${numstat()} (${added()}), sheets ${sheetsSame() ? "same" : "CHANGED"} · muted at ${m1 || "none"}, display none at ${n1 || "none"} (want ${sorted(beyond)})`);
  await png("smoke-hide.png");
  await show(V, lead, "smoke-hide-layer.png");
  check(read() === orig && !(await none("p.lead")), `Show at this width (${V}) → ${read() === orig ? "the file as the original" : `DIFFERENT (${added()})`}, hidden at "${await none("p.lead")}"`);

  // Hidden at 768 again and at 540 (its own range, apart from 768's), then shown at 768: only 540 stays.
  await pick(V, "p.lead", "p.lead");
  await del();
  await pick(next, "p.lead", "p.lead");
  await del();
  const [m2, n2] = [await muted(lead), await none("p.lead")];
  const both = read().includes("@media (540px < width <= 768px) { :scope { display: none; } } @media (360px < width <= 540px) { :scope { display: none; } }");
  check(both && numstat() === "1 1" && sorted(m2.split(" ")) === sorted([V, next]) && sorted(n2.split(" ")) === sorted([V, next]), `hidden at ${V} and ${next} → ${numstat()} (${added()}) · muted at ${m2}, display none at ${n2} (want ${sorted([V, next])})`);
  await show(V, lead);
  const [m3, k3] = [await muted(lead), await none("p.lead")];
  check(read().includes("@media (360px < width <= 540px) { :scope { display: none; } }") && !read().includes("540px < width <= 768px) { :scope { display: none") && m3 === `${next}` && k3 === `${next}`, `shown at ${V} → ${numstat()} (${added()}) · muted at ${m3}, display none at ${k3} (want ${next})`);
  await undo();
  await undo();
  await undo();
  back("Ctrl+Z ×3");

  // Single, the source not drawn: #cards (its own `display: grid` in :scope) hidden at 768 shows at
  // 540 (each breakpoint its own range; hiding at 540 is proved above).
  const press = (q) => js(`document.querySelector(${JSON.stringify(q)}).click()`);
  const cards = await pick(V, "#cards", "section");
  await del();
  const hidCards = read().includes("@media (540px < width <= 768px) { :scope { display: none; grid-template-columns: 1fr; } }");
  check(hidCards && numstat() === "1 1", `Delete #cards at ${V} → ${numstat()} (${added()}): display none in the @media that exists`);
  const only768 = read();
  await press('.dock__view[aria-label="Single"]');
  await press(`.panel__frame[data-key^="${page}|${next}|"]`);
  await until(`fs.length && fs.every(({ d }) => d?.readyState === "complete") && !!${F(next)} && !${F(src)} && !!document.querySelector('.panel__frame[data-key^="${page}|${next}|"]').nextElementSibling?.querySelector(".layers__row")`);
  await muted(cards);
  await press('.dock__view[aria-label="Side by side"]');
  await until(`!!${F(src)} && fs.every(({ d }) => d?.readyState === "complete" && d.body)`);
  await wait(500);
  const singleOk = read() === only768 && (await none("#cards")) === `${V}`;
  check(singleOk, `Single, source not drawn: #cards hidden at ${V} only, ${next} untouched → display none at ${await none("#cards")} (want ${V})`);
  await undo();
  await undo();
  await undo();
  back("Ctrl+Z ×3");

  // A <p style="">: the attribute goes into the <style> it gains, with the branch, in one write.
  const tall = await pathOf('[data-name="Bloco alto"] > p');
  await pickRow(V, tall, "p");
  await del();
  const moved = read().includes('<p><style>@scope { :scope { margin: 1rem 0; } @media (540px < width <= 768px) { :scope { display: none; } } }</style>Altura');
  check(moved && numstat() === "1 1" && sorted((await muted(tall)).split(" ")) === sorted(beyond),
    `Delete the <p style=""> of "Bloco alto" at ${V} → ${numstat()} (${added()}) · muted at ${await muted(tall)}`);
  await undo();
  back("one Ctrl+Z");

  // Delete on the source: the line leaves the HTML, the sheets stay.
  await pick(src, "p.lead", "p.lead");
  await del();
  check(numstat() === "0 1" && sheetsSame() && !(await frames(`${F(V)}.d.querySelector("p.lead")`)),
    `Delete p.lead at ${src} (source) → ${page} ${numstat()}, sheets ${sheetsSame() ? "same" : "CHANGED"}, gone from the ${V} frame too`);
  await undo();
  back("Ctrl+Z");

  // The dock's Text at 768 (D22): shown at 768 only (none in the base, its display in 768's range:
  // the other widths inherit the base), and a notice says so; right button on
  // the tool: at every width.
  await pick(V, "p.lead", "p.lead");
  const TEXT = 'document.querySelector(".dock__tool[data-tool=text]")';
  const NEW = "p.lead + p";
  // Every width that shows the new element on some painted frame from the click on, the reload
  // included: only 768, no flash in the others while the write is on its way.
  await js(`(() => {
    const seen = (window.__flash = new Set());
    const tick = () => {
      for (const f of document.querySelectorAll("iframe")) { const e = f.dataset.src === ${JSON.stringify(page)} && f.contentDocument?.readyState === "complete" && f.contentDocument.querySelector(${JSON.stringify(NEW)}); if (e && getComputedStyle(e).display !== "none") seen.add(f.dataset.width); }
      window.__flash === seen && requestAnimationFrame(tick);
    };
    tick();
  })()`);
  await act(async () => click(await at(TEXT)));
  const note = await js('document.querySelector(".notice")?.textContent.trim() ?? ""');
  const flashed = await js("(() => { const s = [...window.__flash]; window.__flash = null; return s.join(' '); })()");
  const newLine = added();
  const n3 = await none(NEW);
  const hiddenAt = sorted(widths.filter((w) => w !== V));
  const sel = await selected();
  check(note === `At ${V} only; right-click the tool for every width` && numstat() === "1 0" && /^<p data-name="Text \d+"><style>@scope \{ :scope \{ display: none; \} @media \(540px < width <= 768px\) \{ :scope \{ display: block; \} \} \}<\/style>[^<]+<\/p>$/.test(newLine)
    && sorted(n3.split(" ")) === hiddenAt && flashed === `${V}` && sel?.label.startsWith("p") && sel.width === V && lint(root).length === 0,
    `Text at ${V} ("${note}") → ${page} ${numstat()} (${newLine}) · display none at ${n3} (want ${hiddenAt}) · shown on the way at ${flashed || "none"} (want ${V}) · selected ${sel?.label} at ${sel?.width}`);
  await undo();
  back("one Ctrl+Z");
  await pick(V, "p.lead", "p.lead");
  await act(async () => (await right(TEXT), await item("Insert at every width")));
  const every = added();
  check(numstat() === "1 0" && /^<p data-name="Text \d+">[^<]+<\/p>$/.test(every) && !(await none(NEW)) && sheetsSame(), `right button, Insert at every width → ${page} ${numstat()} (${every}), display none at "${await none(NEW)}", sheets ${sheetsSame() ? "same" : "CHANGED"}`);
  await undo();
  back("Ctrl+Z");
  const files = [page, ...sheets].every((f) => readFileSync(join(root, f), "utf8") === readFileSync(join(original, f), "utf8"));
  const problems = lint(root);
  check(files && !problems.length, `end → ${page} and the sheets ${files ? "as the fixture" : "DIFFERENT"} · lint ${problems.length ? JSON.stringify(problems).slice(0, 300) : "empty"}`);
  console.log(`hide: ${page}, source ${src}, at ${V}\n${log.join("\n")}\nhide: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await t.pick();
}
