// gesture · --panel
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait, wrote } from "./helpers.js";

export default async function panel(t) {
  const { click, frames, js, original, out, painted, png, root, selected, send, settled, until, win } = t;
  // The style panel on the element's own <style>@scope, real input, on the source (1440) of
  // site-formato: a padding typed into the #cards section (its <style> exists: one line), a bad value
  // refused, the ↕ scrubbed (live while held, one line on release); the h1.title of sobre.html,
  // which has no <style> (the 1st write puts one as its 1st child, the selection stays on the h1);
  // the field's origin (here black, class and inherited grey with the title); an opacity of "0.5 !important"
// and "0.5</style><b>" refused (file and live page kept); Other's rows (K2) of what the "AI" wrote; a component variable
  // typed as a property of the element (--btn-bg on two a.btn, one with a style="" that moves into
  // the <style>) and --card-pad dragged; each undone with Ctrl+Z. --undo: a panel write and an "AI"
  // write, Ctrl+Z twice and Ctrl+Shift+Z.
  let ok = true;
  const check = (good, line) => (console.log(`  ${line} · ${good ? "ok" : "WRONG"}`), (ok &&= !!good), good);
  const read = (page) => readFileSync(join(root, page), "utf8");
  const of = (page) => `fs.filter(({ f }) => f.dataset.src === ${JSON.stringify(page)} && !f.nextElementSibling?.matches("iframe"))`;
  const F = (page, w) => `${of(page)}.find(({ f }) => f.dataset.width === "${w}")`;
  const versions = (page) => `${of(page)}.map(({ f }) => f.dataset.version).join()`;
  const cs = (page, q, prop) => frames(`${of(page)}.map(({ d }) => getComputedStyle(d.querySelector(${JSON.stringify(q)})).getPropertyValue(${JSON.stringify(prop)})).join(" ")`);
  const at = (q) => js(`(() => { const e = ${q}; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const inside = (page, w, q, dx) => frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector(${JSON.stringify(q)}).getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + ${dx}) * z), y: Math.round(r.top + (b.top + b.height / 2) * z) }; })(${F(page, w)})`);
  // The text before a step, in a file: what `wrote` measures against.
  const snap = (page) => {
    const p = join(out, `panel-from-${page}`);
    writeFileSync(p, read(page));
    return p;
  };
  const field = (prop, i = 0) => `document.querySelectorAll('.style [data-prop="${prop}"]')[${i}]`;
  const origin = (prop, i = 0) => js(`(() => { const l = ${field(prop, i)}?.closest(".style__field"); return l ? l.dataset.origin + " · " + l.title : "none"; })()`);
  // A write reaches the file, then every frame of the page loads it; 1.1 s more: the panel reads
  // again and the next write is a step of its own (the history joins writes less than 1 s apart).
  const saved = async (page, before, v) => {
    for (const t0 = Date.now(); read(page) === before; await wait(20)) if (Date.now() - t0 > 6000) return { changed: false, wave: false };
    await until(`${versions(page)} !== ${JSON.stringify(v)}`, 8000);
    const wave = await frames('fs.some(({ f }) => "busy" in f.dataset)');
    await settled();
    await wait(1100);
    return { changed: true, wave };
  };
  const choose = async (page, w, q, label, dx = 8) => {
    await settled();
    click(await inside(page, w, q, dx), 1, ["control"]);
    await wait(150);
    for (let i = 0; i < 8 && !(await selected())?.label.startsWith(label); i++) send({ type: "keyDown", keyCode: "Escape" }), await wait(60);
    const sel = await selected();
    if (!sel?.label.startsWith(label) || sel.width !== w) throw new Error(`--panel: ${label} at ${w} not selected (${sel?.label} at ${sel?.width})`);
    await until(`document.querySelector(".style")?.dataset.for === ${JSON.stringify(`${page}|${w}|${sel.selector}`)}`, 6000);
    await wait(300);
    return sel;
  };
  const type = async (page, q, text) => {
    const [before, v] = [read(page), await frames(versions(page))];
    click(await at(q));
    await wait(80);
    await js("document.activeElement.select?.()");
    text ? await win.webContents.insertText(text) : send({ type: "keyDown", keyCode: "Delete" });
    await painted();
    send({ type: "keyDown", keyCode: "Return" });
    return saved(page, before, v);
  };
  const undo = async (page, redo = false) => {
    const [before, v] = [read(page), await frames(versions(page))];
    await js("document.activeElement?.blur()");
    send({ type: "keyDown", keyCode: "Z", modifiers: redo ? ["control", "shift"] : ["control"] });
    return (await saved(page, before, v)).changed;
  };
  // Drag `handle` dx px right in steps of 4; `held()` is read before the release.
  const scrub = async (page, handle, dx, held) => {
    const h = await at(handle);
    const [before, v] = [read(page), await frames(versions(page))];
    send({ type: "mouseDown", ...h, button: "left", clickCount: 1 });
    for (let x = 4; x <= dx; x += 4) send({ type: "mouseMove", x: h.x + x, y: h.y, button: "left" }), await wait(10);
    await painted();
    const shown = await held();
    const untouched = read(page) === before;
    send({ type: "mouseUp", x: h.x + dx, y: h.y, button: "left", clickCount: 1 });
    return { shown, untouched, ...(await saved(page, before, v)) };
  };

  // 1. The #cards section on the source: its <style> exists, one line changes.
  const index = "index.html", sobre = "sobre.html";
  const orig = { [index]: read(index), [sobre]: read(sobre) };
  const cards = await choose(index, 1440, "#cards > .card", "section");
  const o0 = await origin("padding");
  let from = snap(index);
  const typed = await type(index, field("padding"), "1.5rem");
  const w1 = wrote(join(root, index), { from, lines: "1 1", has: ":scope { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.5rem; padding: 1.5rem; }" });
  const tops = await cs(index, "#cards", "padding-top");
  const kept = (await selected())?.selector === cards.selector;
  check(o0 === "class · from .section" && typed.changed && !typed.wave && w1.ok && tops === "24px 24px 24px 24px 24px" && kept && (await origin("padding")).startsWith("here · set here"),
    `#cards padding (${o0}) → "1.5rem": index.html ${w1.lines}, padding-top ${tops}, wave ${typed.wave ? "SHOWN" : "none"}, selection ${kept ? "kept" : "MOVED"}, field ${await origin("padding")}`);
  // A value smuggling a second declaration: the field says so, the file stays.
  const written = read(index);
  click(await at(field("padding")));
  await wait(80);
  await js("document.activeElement.select()");
  await win.webContents.insertText("1rem; color: red");
  await painted();
  send({ type: "keyDown", keyCode: "Return" });
  await until('document.querySelector(".style__field.is-failed")');
  const refused = await js('document.querySelector(".style__field.is-failed").title');
  await wait(600);
  check(!!refused && read(index) === written, `bad value "1rem; color: red" → "${refused}", file ${read(index) === written ? "kept" : "CHANGED"}`);
  await js("document.activeElement?.blur()");
  await wait(300);
  // Scrub the ↕ 40 px: 40 steps of 1px from 1.5rem (24px), live while held; the release writes one line, the ↕ in px.
  from = snap(index);
  const s1 = await scrub(index, `${field("padding")}.closest(".style__field").querySelector(".style__scrub")`, 40, () => cs(index, "#cards", "padding-top"));
  const w2 = wrote(join(root, index), { from, lines: "1 1", has: "gap: 1.5rem; padding: 64px 1.5rem; }" });
  check(s1.shown === "64px 64px 64px 64px 64px" && s1.untouched && s1.changed && !s1.wave && w2.ok && (await cs(index, "#cards", "padding-top")) === s1.shown,
    `↕ scrubbed 40 px → padding-top ${s1.shown} while held, file ${s1.untouched ? "untouched" : "WRITTEN"} · release ${w2.lines}, wave ${s1.wave ? "SHOWN" : "none"}`);
  await png("smoke-painel.png");
  const u1 = await undo(index);
  const u1Ok = read(index) === written;
  const u2 = await undo(index);
  check(u1 && u1Ok && u2 && read(index) === orig[index], `Ctrl+Z → the typed value ${u1Ok ? "back" : "NOT back"} · Ctrl+Z → ${read(index) === orig[index] ? "the original" : "DIFFERENT"}`);

  // 2. The h1.title of sobre.html has no <style>: the 1st write makes one, its 1st child.
  const h1 = await choose(sobre, 1440, ".section > h1", "h1");
  const [oSize, oColor, oPad] = [await origin("font-size"), await origin("color"), await origin("padding")];
  check(oSize === "class · from .title (font)" && /^inherited · inherited from body/.test(oColor) && oPad.startsWith("none"), `h1 origins: font-size "${oSize}" · color "${oColor}" · padding "${oPad}"`);
  const grey = await js(`getComputedStyle(${field("font-size")}).color !== getComputedStyle(${field("padding")}).color`);
  from = snap(sobre);
  const h1Typed = await type(sobre, field("padding"), "1rem");
  const w3 = wrote(join(root, sobre), { from, lines: "1 1", has: '<h1 class="title" data-name="Text 1"><style>@scope { :scope { padding: 1rem 0; } }</style>Sobre.</h1>' }); // named on its first touch (D5)
  const now = await selected();
  const styleRow = await js('[...document.querySelectorAll(".layers__name")].some((t) => t.textContent === "style")');
  const h1Tops = await cs(sobre, ".section > h1", "padding-top");
  const black = await js(`getComputedStyle(${field("padding")}).color`) !== (await js(`getComputedStyle(${field("font-size")}).color`));
  check(h1Typed.changed && w3.ok && now?.label.startsWith("h1") && now.selector === h1.selector && !styleRow && h1Tops === "16px 16px 16px 16px 16px" && (await origin("padding")).startsWith("here") && grey && black,
    `h1 ↕ "1rem" → sobre.html ${w3.lines} (<style> as its 1st child) · selection ${now?.label} ${now?.selector === h1.selector ? "same" : "MOVED"} · style layer ${styleRow ? "SHOWN" : "none"} · padding-top ${h1Tops} · field ${await origin("padding")} · class grey, here black ${grey && black ? "yes" : "NO"}`);
  check((await undo(sobre)) && read(sobre) === orig[sobre], `Ctrl+Z → sobre.html ${read(sobre) === orig[sobre] ? "the original" : "DIFFERENT"}`);
  // Values the format does not take, typed on the h1 (no <style>): the field says why, the file
  // and the live page (no <style> left by the preview) as they were.
  const h1s = `${of(sobre)}.map(({ d }) => d.querySelector(".section > h1").outerHTML).join("\\n")`;
  for (const bad of ["0.5 !important", "0.5</style><b>"]) {
    const [page0, dom0] = [read(sobre), await frames(h1s)];
    const prev = await js('document.querySelector(".style__field.is-failed")?.title ?? ""');
    click(await at(field("opacity")));
    await wait(80);
    await js("document.activeElement.select()");
    await win.webContents.insertText(bad);
    await painted();
    send({ type: "keyDown", keyCode: "Return" });
    await until(`(document.querySelector(".style__field.is-failed")?.title ?? ${JSON.stringify(prev)}) !== ${JSON.stringify(prev)}`);
    const why = await js('document.querySelector(".style__field.is-failed").title');
    await wait(600);
    const dom1 = await frames(h1s);
    check(why.startsWith("opacity: no ") && read(sobre) === page0 && dom1 === dom0, `h1 opacity "${bad}" → "${why}", file ${read(sobre) === page0 ? "kept" : "CHANGED"}, live h1 ${dom1 === dom0 ? "as it was" : `CHANGED: ${dom1.split("\n")[0].slice(0, 160)}`}`);
    await js("document.activeElement?.blur()");
    await wait(300);
  }

  // 3. Component variables, properties of the element as any other: --btn-bg on the header's a.btn
  // (no <style>) and the hero's (its style="" moves into a new <style>), emptied; --card-pad dragged.
  const vars = (name) => `document.querySelector('.style__section--vars [data-prop="${name}"]')`;
  const lineOf = (page, n) => read(page).split("\n")[n - 1].trim();
  await choose(index, 1440, ".header > .btn", "a.btn");
  await until(`!!${vars("--btn-bg")}`);
  // Grey: the component's defaults, from .btn.
  const list = await js('[...document.querySelectorAll(".style__section--vars [data-prop]")].map((i) => `${i.dataset.prop}=${i.value} (${i.closest(".style__field").dataset.origin})`).join(" ")');
  const swatch = await js(`!!${vars("--btn-bg")}.closest(".style__field").querySelector(".style__swatch")`);
  const d1 = await type(index, vars("--btn-bg"), "--color-accent");
  const bg = await frames(`${of(index)}.every(({ d }) => getComputedStyle(d.querySelector(".header > .btn")).backgroundColor === getComputedStyle(d.querySelector(".section > .btn")).backgroundColor)`);
  const l14 = lineOf(index, 14);
  const hero = "main > .section:first-child > .btn";
  await choose(index, 1440, hero, "a.btn");
  await until(`!!${vars("--btn-bg")}`);
  const v2 = await js(`${vars("--btn-bg")}.value`);
  const d2 = await type(index, vars("--btn-bg"), "color-primary"); // a token's name without -- is the variable (D7)
  await until(`${vars("--btn-bg")}?.value === "color-primary"`);
  const mark = await js(`!!${vars("--btn-bg")}.closest(".style__field").querySelector(".style__var.is-on")`);
  const l21 = lineOf(index, 21);
  const d3 = await type(index, vars("--btn-bg"), "");
  const l21e = lineOf(index, 21);
  check(swatch && list === "--btn-bg=color-primary (class) --btn-color=color-bg (class)" && d1.changed && bg && l14 === '<a class="btn" href="#contato"><style>@scope { :scope { --btn-bg: var(--color-accent); } }</style>Contato</a>' &&
    v2 === "color-accent" && d2.changed && mark && l21 === '<a class="btn" href="#cards"><style>@scope { :scope { --btn-bg: var(--color-primary); } }</style>Ver os cards</a>' &&
    d3.changed && l21e === '<a class="btn" href="#cards">Ver os cards</a>',
    `variables ${list} (swatch ${swatch ? "yes" : "NO"}) · header --btn-bg "--color-accent" → "${l14}", the hero's background ${bg ? "same" : "DIFFERENT"} · hero ("${v2}") "color-primary" → "${l21}", violet ${mark ? "yes" : "NO"} · emptied → "${l21e}"`);
  await choose(index, 1440, "#cards > .card", "article.card");
  await until(`!!${vars("--card-pad")}`);
  from = snap(index);
  const s2 = await scrub(index, `${vars("--card-pad")}.closest(".style__group").querySelector(".style__tag")`, 16, () => frames(`getComputedStyle(${F(index, 1440)}.d.querySelector("#cards > .card")).paddingTop`));
  const w4 = wrote(join(root, index), { from, lines: "3 0", has: /<article class="card">\n {16}<style>@scope \{\n {20}:scope \{ --card-pad: 40px; \}\n {16}\}<\/style>\n {16}<h2 class="h4">Tokens/ });
  check(s2.shown === "40px" && s2.untouched && s2.changed && w4.ok, `--card-pad dragged 16 px → padding ${s2.shown} while held, file ${s2.untouched ? "untouched" : "WRITTEN"} · release ${w4.lines} (a <style> of its own lines, as the fixture's)`);
  for (let i = 0; i < 4; i++) await undo(index);
  check(read(index) === orig[index], `Ctrl+Z × 4 → index.html ${read(index) === orig[index] ? "the original" : "DIFFERENT"}`);

  // 4. Other (K2): declarations with no field, written on disk by the "AI" into the h1's <style>: a row
  // each, in mono, the one the browser refuses struck (multiplyy); its value edited = one line; "+",
  // a name and a value = one more; its − takes one away; Ctrl+Z × 3 → the "AI"'s page again.
  const ai = orig[sobre].replace('<h1 class="title">', '<h1 class="title"><style>@scope { :scope { aspect-ratio: 16 / 9; mix-blend-mode: multiplyy; } }</style>');
  writeFileSync(join(root, sobre), ai);
  await settled();
  await wait(600);
  await choose(sobre, 1440, ".section > h1", "h1");
  await until(`!!document.querySelector('.style [data-other="aspect-ratio"]')`);
  const rows = () => js(`[...document.querySelectorAll(".style [data-other]")].map((r) => r.dataset.other + "=" + r.querySelector("input").value + (r.classList.contains("is-ignored") ? " (ignored)" : "")).join(" · ")`);
  const r0 = await rows();
  await js(`document.querySelector(".style [data-other]").scrollIntoView({ block: "center" })`), await painted(), await png("smoke-other.png");
  const o1 = await type(sobre, `document.querySelector('.style [data-other="aspect-ratio"] input')`, "4 / 3");
  const has = (s) => read(sobre).includes(s);
  const o1ok = o1.changed && has("aspect-ratio: 4 / 3; mix-blend-mode: multiplyy;");
  const [before4, v4] = [read(sobre), await frames(versions(sobre))];
  click(await at(`document.querySelector('.style [data-other-add]')`));
  await until(`document.activeElement?.matches("[data-other-name]")`);
  await win.webContents.insertText("filter");
  send({ type: "keyDown", keyCode: "Return" });
  await until(`document.activeElement?.matches("[data-other-value]")`);
  await win.webContents.insertText("grayscale(1)");
  await painted();
  send({ type: "keyDown", keyCode: "Return" });
  const o2 = await saved(sobre, before4, v4);
  await until(`!!document.querySelector('.style [data-other="filter"]') && !document.querySelector(".style [data-other-new]")`);
  const o2ok = o2.changed && has("mix-blend-mode: multiplyy; filter: grayscale(1); } }") && (await frames(`getComputedStyle(${F(sobre, 1440)}.d.querySelector(".section > h1")).filter`)) === "grayscale(1)";
  const [before5, v5] = [read(sobre), await frames(versions(sobre))];
  click(await at(`document.querySelector('.style [data-other-remove="mix-blend-mode"]')`));
  const o3 = await saved(sobre, before5, v5);
  await until(`!document.querySelector('.style [data-other="mix-blend-mode"]')`).catch(() => {}); // the panel reads again; the check below says it
  const r3 = await rows();
  const o3ok = o3.changed && !has("mix-blend-mode") && r3 === "aspect-ratio=4 / 3 · filter=grayscale(1)";
  for (let i = 0; i < 3; i++) await undo(sobre);
  const aiBack = read(sobre) === ai;
  check(r0 === "aspect-ratio=16 / 9 · mix-blend-mode=multiplyy (ignored)" && o1ok && o2ok && o3ok && aiBack,
    `Other: ${r0} · aspect-ratio "4 / 3" ${o1ok ? "one line" : "WRONG"} · + filter grayscale(1) ${o2ok ? "written, shown" : "WRONG"} · − mix-blend-mode → ${r3} · Ctrl+Z × 3 → ${aiBack ? "the AI's page" : "DIFFERENT"}`);
  writeFileSync(join(root, sobre), orig[sobre]);
  await settled();
  await wait(600);

  if (t.undo) {
    // The panel writes a padding; 1.5 s later the "AI" writes the page by hand (more than 1 s:
    // otherwise both are one step). Ctrl+Z undoes the AI's, Ctrl+Z the panel's, Ctrl+Shift+Z
    // redoes the panel's, a last Ctrl+Z leaves the page as it was.
    await choose(sobre, 1440, ".section > h1", "h1");
    await type(sobre, field("padding"), "0.5rem");
    const page1 = read(sobre);
    await js("document.activeElement?.blur()");
    await wait(500);
    const v = await frames(versions(sobre));
    writeFileSync(join(root, sobre), page1.replace("</body>", '    <p class="h4">ia</p>\n</body>'));
    await until(`${versions(sobre)} !== ${JSON.stringify(v)}`, 8000);
    await settled();
    await wait(400);
    const iaRow = () => js('[...document.querySelectorAll(".layers__row")].some((r) => r.textContent.replace(/\\s+/g, "") === "ia")'); // an unnamed text's row shows its text (0.108.0)
    const iaIn = await iaRow();
    const steps = [];
    for (const [redo, want] of [[false, page1], [false, orig[sobre]], [true, page1], [false, orig[sobre]]]) {
      const changed = await undo(sobre, redo);
      const notice = await js('document.querySelector(".notice")?.textContent ?? ""');
      const good = changed && read(sobre) === want;
      if (!steps.length) steps.push(iaIn && !(await iaRow()));
      steps.push(good);
      console.log(`  ${redo ? "Ctrl+Shift+Z" : "Ctrl+Z"} → "${notice}" · sobre.html vs original ${wrote(join(root, sobre), { from: join(original, sobre) }).lines} · ${good ? "ok" : "WRONG"}`);
    }
    await png("smoke-desfazer.png");
    check(steps.every(Boolean), `undo: panel write + AI write 1.5 s apart → 4 steps · the AI's <p class="h4"> ${iaIn ? "a row" : "NO row"}, gone after Ctrl+Z ${steps[0] ? "yes" : "NO"}`);
  }

  const back = [index, sobre].every((p) => wrote(join(root, p), { from: join(original, p), lines: "0 0" }).ok);
  const problems = lint(root);
  check(back && !problems.length, `end: pages ${back ? "as the fixture" : "DIFFERENT"} · lint ${problems.length ? JSON.stringify(problems).slice(0, 300) : "empty"}`);
  console.log(`panel: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await t.pick();
}
