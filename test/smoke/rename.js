// gesture · --rename
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/format.js";
import { wait } from "./helpers.js";

export default async function rename(t) {
  const { click, frames, js, png, root, selected, send, settled, until, win } = t;
  // Layers with names (F1, F2, D5), real input on index.html of site-formato at 1440: no row shows a
  // tag or a class (an instance its component's name); h1.title (no data-name) shows its text in grey; a double click on its row and
  // "Título" + Enter = only data-name="Título" more in its start tag, the row in black; Enter on the
  // row opens the name again, Esc and an empty name write nothing; Ctrl+Z = the file as it was.
  // The panel's first edit on p.lead (no name) writes data-name="Text <n>" with the value, one
  // undo step; a second edit keeps that name. The lint stays empty.
  await settled();
  const page = "index.html";
  const file = join(root, page);
  const read = () => readFileSync(file, "utf8");
  const orig = read();
  const F = `fs.find(({ f }) => f.dataset.src === "${page}" && f.dataset.width === "1440" && !f.nextElementSibling?.matches("iframe"))`;
  const point = (q) => frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(q)}).getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + 24) * z), y: Math.round(r.top + (b.top + Math.min(b.height / 2, 20)) * z) }; })(${F})`);
  const at = (q) => js(`(() => { const e = ${q}; if (!e) return null; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + Math.min(r.width / 2, 60)), y: Math.round(r.top + r.height / 2) }; })()`);
  const row = (p) => `document.querySelector('.panel__frame[data-key^="${page}|1440|"] + .layers .layers__row[data-path="${p}"]')`;
  const changed = async (before, ms = 4000) => {
    for (const t0 = Date.now(); read() === before && Date.now() - t0 < ms; ) await wait(20);
    await wait(400);
    return read();
  };
  const pickOn = async (q) => {
    click(await point(q), 1, ["control"]);
    await until(`document.querySelector("[data-selection]") && JSON.parse(document.querySelector("[data-selection]").dataset.selection).label.startsWith(${JSON.stringify(q)})`, 3000);
    await wait(200);
    return (await selected()).selector.split(" > ").slice(1).map((s) => +s.match(/\d+/)[0] - 1).join(" ");
  };

  // A: names, never a tag or a class; the heading's text in grey.
  const h1 = await pickOn("h1.title");
  await until(row(h1), 2000);
  const names = await js(`[...document.querySelectorAll('.panel__frame[data-key^="${page}|1440|"] + .layers .layers__row:not(.layers__row--instance) .layers__name')].map((e) => e.textContent)`); // an instance shows its component's name
  const tags = new Set("html body header main section footer nav div p h1 h2 h3 a span ul li img button form input".split(" "));
  const clean = names.length > 3 && names.every((n) => !tags.has(n) && !/^[.#]|\.\w/.test(n.replace(/[.!?…]$/, "")));
  const grey = await js(`${row(h1)}.classList.contains("layers__row--unnamed") && ${row(h1)}.textContent.trim() === "Uma página para o canvas."`);
  console.log(`  rows: ${names.slice(0, 12).join(" · ")}… · h1 grey with its text ${grey} · ${clean ? "ok" : "FAIL"}`);

  // B: double click, type, Enter.
  click(await at(`${row(h1)}.querySelector(".layers__name")`), 2);
  await until('document.querySelector(".layers__field")', 2000);
  await js('document.querySelector(".layers__field").select()');
  await win.webContents.insertText("Título");
  send({ type: "keyDown", keyCode: "Return" });
  const named = await changed(orig);
  const one = named === orig.replace('<h1 class="title">', '<h1 class="title" data-name="Título">');
  await until(`${row(h1)}?.textContent.trim() === "Título" && !${row(h1)}.classList.contains("layers__row--unnamed")`, 4000).catch(() => {});
  const shown = await js(`${row(h1)}?.textContent.trim() + (${row(h1)}?.classList.contains("layers__row--unnamed") ? " (grey)" : "")`);
  console.log(`  double click + "Título" + Enter: ${one ? "only data-name in its start tag" : "WRONG DIFF"} · row "${shown}" · ${one && shown === "Título" ? "ok" : "FAIL"}`);

  // C: Enter on the row opens the name; Esc writes nothing; an empty name neither.
  await js(`${row(h1)}.focus()`);
  send({ type: "keyDown", keyCode: "Return" });
  const opened = await until('document.querySelector(".layers__field")', 2000).then(() => true, () => false);
  send({ type: "keyDown", keyCode: "Escape" });
  await wait(600);
  const esc = read() === named && !(await js('!!document.querySelector(".layers__field")'));
  await js(`${row(h1)}.focus()`);
  send({ type: "keyDown", keyCode: "Return" });
  await until('document.querySelector(".layers__field")', 2000).catch(() => {});
  await js('document.querySelector(".layers__field").select()');
  send({ type: "keyDown", keyCode: "Back" });
  send({ type: "keyDown", keyCode: "Return" });
  await wait(600);
  const empty = read() === named;
  console.log(`  Enter opens the name ${opened} · Esc writes nothing ${esc} · empty writes nothing ${empty} · ${opened && esc && empty ? "ok" : "FAIL"}`);

  // D: Ctrl+Z.
  await js("document.activeElement?.blur()");
  send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
  const undone = (await changed(named)) === orig;
  console.log(`  Ctrl+Z: ${undone ? "the file as it was" : "NOT BACK"}`);
  await png("smoke-rename.png");

  // E: the panel's first edit on an unnamed layer names it (D5); the second keeps the name.
  await settled();
  await pickOn("p.lead");
  await until(`document.querySelector(".style [data-prop='opacity']")`, 4000);
  const type = async (text) => {
    const before = read();
    click(await at(`document.querySelector(".style [data-prop='opacity']")`));
    await wait(80);
    await js("document.activeElement.select?.()");
    await win.webContents.insertText(text);
    send({ type: "keyDown", keyCode: "Return" });
    return changed(before);
  };
  const first = await type("50");
  const leadTag = first.match(/<p class="lead"[^>]*>/)?.[0];
  const touched = /^<p class="lead" data-name="Text \d+">$/.test(leadTag ?? "");
  await wait(800);
  const second = await type("60");
  const kept = second.match(/<p class="lead"[^>]*>/)?.[0] === leadTag && /opacity: 60\b/.test(second);
  const problems = lint(root);
  console.log(`  D5: first edit on p.lead → ${leadTag} · second keeps it ${kept} · lint ${problems.length ? JSON.stringify(problems).slice(0, 200) : "empty"} · ${touched && kept ? "ok" : "FAIL"}`);

  const ok = clean && grey && one && shown === "Título" && opened && esc && empty && undone && touched && kept && !problems.length;
  console.log(`rename: names without tag or class, double click and Enter rename, Esc and empty write nothing, Ctrl+Z, the panel names an unnamed layer · ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
}
