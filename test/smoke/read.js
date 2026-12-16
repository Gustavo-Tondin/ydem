// model · --read
// --read (decision 5): a copy of site-exemplo (outside the format) opens in this window View only:
// the bar with the lint's "N problems", no tool dock, the right pane inert; a click selects, and
// Delete, a drag of the selection, the arrows, the right button and a drag of a plate's head write
// nothing (the folder byte for byte). A copy of site-js: View only, no frame's <body> with the mark
// its script puts, nor in the off-screen render; converted (TEST_COPY_TO), the dialog says "2 of 2
// frames match the site" (the original measured with its script run) and lists main.js. Convert to
// a copy of site-exemplo: "10 of 10 frames match the site", .btn:hover in the list; Open the copy:
// the window on the copy, editable (the dock back, no bar), its lint empty; the original as it was. In the copy: Delete (an app write), then the "AI" adds a page with details out of the format
// (D11: "2 warnings" beside the folder's name, still editable) and takes it away, then takes styles.css away:
// View only, and Ctrl+Z still undoes the Delete; the sheet back, editable again. Each
// conversion's button counts its steps (D10: "Converting 1 of 1", "Comparing 1 of 2"…) before the
// result. Convert this folder (D11) on another copy of site-exemplo: the folder converted in place,
// its files as they were in .<app>/original (a nested .git too; the folder's own .git stays), the
// lint empty, Ctrl+Z after it writes nothing, reopened it is editable; on
// a folder that cannot be written it refuses and touches nothing. Then back to the smoke's folder.
import { chmodSync, cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { APP_DIR } from "../../src/core/canvas/index.js";
import { lint } from "../../src/core/check/index.js";
import { render } from "../../src/main/render.js";
import { wait } from "./helpers.js";

export default async function read(t) {
  const { aim, click, frames, js, out, painted, project, root, selected, send, until } = t;
  const place = (name, as) => (cpSync(resolve(import.meta.dirname, "../fixtures", name), join(out, as), { recursive: true }), join(out, as));
  const loaded = 'document.querySelector(".canvas")?.dataset.fitted === "true" && fs.length && fs.every(({ d }) => d?.readyState === "complete")';
  const openIn = async (dir) => (await project.open(dir), await until(loaded, 15000), await painted());
  const disk = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((d) => d.isFile()).map((d) => join(relative(dir, d.parentPath), d.name) + "\0" + readFileSync(join(d.parentPath, d.name), "utf8")).sort().join("\0");
  const shell = () => js(`(() => { const bar = document.querySelector("[data-view-only]");
    return { bar: bar?.textContent.replace(/\\s+/g, " ").trim() ?? null, title: bar?.querySelector("[title]")?.title ?? null, dock: !!document.querySelector(".dock"),
      inert: document.querySelector(".panel__pane").inert, notice: document.querySelector(".notice")?.textContent ?? null }; })()`);
  const viewOnly = (s, dir) => s.bar?.startsWith("View only") && s.title === `${lint(dir).length} problem${lint(dir).length === 1 ? "" : "s"}` && !s.dock && s.inert;
  const center = (q) => js(`(() => { const r = document.querySelector(${JSON.stringify(q)}).getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);

  const v0 = await t.view();

  // site-exemplo: View only; every gesture that writes in the format writes nothing here.
  const exemplo = place("site-exemplo", "read-exemplo");
  const before = disk(exemplo);
  await openIn(exemplo);
  const s0 = await shell();
  const p = await aim();
  click(p, 1, ["control"]);
  await until(`(() => { const s = JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null"); return s?.label.startsWith("${p.tag}"); })()`).catch(() => {});
  const picked = (await selected())?.label;
  send({ type: "keyDown", keyCode: "Delete" });
  await wait(300);
  for (const k of ["Down", "Right"]) send({ type: "keyDown", keyCode: k }), send({ type: "keyUp", keyCode: k }), await wait(100);
  send({ type: "mouseDown", ...p, button: "left", clickCount: 1 });
  for (let i = 1; i <= 8; i++) send({ type: "mouseMove", x: p.x + 5 * i, y: p.y + 10 * i, button: "left" }), await wait(15);
  send({ type: "mouseUp", x: p.x + 40, y: p.y + 80, button: "left", clickCount: 1 });
  await wait(300);
  send({ type: "mouseDown", ...p, button: "right", clickCount: 1 });
  send({ type: "mouseUp", ...p, button: "right", clickCount: 1 });
  await wait(200);
  const menu = await js('!!document.querySelector(":popover-open")');
  send({ type: "keyDown", keyCode: "Escape" });
  const head = await center(".plate__head");
  send({ type: "mouseDown", ...head, button: "left", clickCount: 1 });
  for (let i = 1; i <= 4; i++) send({ type: "mouseMove", x: head.x + 10 * i, y: head.y + 5 * i, button: "left" }), await wait(10);
  await painted();
  const stayed = JSON.stringify(await center(".plate__head")) === JSON.stringify(head);
  send({ type: "mouseUp", x: head.x + 40, y: head.y + 20, button: "left", clickCount: 1 });
  await wait(1200);
  const quiet = disk(exemplo) === before;
  const exemploOk = viewOnly(s0, exemplo) && picked?.startsWith(p.tag) && quiet && stayed;
  console.log(`read: site-exemplo · "${s0.bar}" (${s0.title}) · dock ${s0.dock ? "SHOWN" : "none"} · pane ${s0.inert ? "inert" : "LIVE"} · Ctrl+click → ${picked} · Delete, arrows, drag, right button${menu ? " (a menu)" : ""}, plate head ${stayed ? "kept" : "MOVED"} → the folder ${quiet ? "as it was" : "CHANGED"} · ${exemploOk ? "ok" : "WRONG"}`);

  // site-js: View only and no script runs, on the canvas nor off screen.
  const scripted = place("site-js", "read-js");
  await openIn(scripted);
  const s1 = await shell();
  await wait(300);
  const marks = await frames('fs.map(({ d }) => d.body.dataset.js ?? "-").join(",")');
  const offscreen = await render(`http://127.0.0.1:${project.port}/project/index.html`, 800, async ({ dbg }) => (await dbg.sendCommand("Runtime.evaluate", { expression: 'document.body.dataset.js ?? "-"' })).result.value);
  // Convert, in the dialog: what it asks, then the result line and the list of what was not converted.
  const copies = join(out, "read-copies");
  mkdirSync(copies, { recursive: true });
  process.env.TEST_COPY_TO = copies;
  const text = (q) => `document.querySelector(${JSON.stringify(q)})?.textContent.replace(/\\s+/g, " ").trim() ?? ""`;
  // Every text the main button shows while it works, in order (a MutationObserver on the dialog).
  const watchGo = () => js(`(() => { const d = document.querySelector("[data-convert-dialog]"); window.__go = [];
    const seen = () => { const t = d.querySelector("[data-go]")?.textContent.trim(); t && t !== window.__go.at(-1) && window.__go.push(t); };
    window.__goStop?.(); const o = new MutationObserver(seen); o.observe(d, { subtree: true, childList: true, characterData: true }); window.__goStop = () => o.disconnect(); })()`);
  const counted = (texts, pages, frames) => {
    const want = [...Array.from({ length: pages }, (_, i) => `Converting ${i + 1} of ${pages}`), ...Array.from({ length: frames }, (_, i) => `Comparing ${i + 1} of ${frames}`)];
    return want.every((w) => texts.includes(w)) && texts.filter((t) => /^(Converting|Comparing) \d+ of \d+$/.test(t)).join() === want.join();
  };
  const convertHere = async (here = false) => {
    click(await center("[data-convert]"));
    await until('document.querySelector("[data-convert-dialog]").open');
    if (here) click(await center("[data-convert-dialog] [data-here]")), await until('document.querySelector("#convert-title").textContent.trim() === "Convert this folder"');
    const asked = await js(text("[data-convert-dialog]"));
    // Every button inside the dialog's box.
    const fits = await js('(() => { const d = document.querySelector("[data-convert-dialog]").getBoundingClientRect(); return [...document.querySelectorAll("[data-convert-dialog] button")].every((b) => { const r = b.getBoundingClientRect(); return r.left >= d.left && r.right <= d.right; }); })()');
    await t.png(`smoke-convert${here ? "-here" : ""}.png`);
    await watchGo();
    click(await center("[data-convert-dialog] [data-go]"));
    await until('!!document.querySelector("[data-open-copy]") || !!document.querySelector("[data-convert-dialog] .modal__error")', 120000);
    const texts = await js("(window.__goStop(), window.__go)");
    return { asked, fits, texts, error: await js(text("[data-convert-dialog] .modal__error")), status: await js(text("[data-convert-status]")),
      lost: await js('[...document.querySelectorAll("[data-convert-lost] li")].map((l) => l.textContent.replace(/\\s+/g, " ").trim())') };
  };
  const c1 = await convertHere();
  await js('document.querySelector("[data-convert-dialog]").close()');
  const jsOk = viewOnly(s1, scripted) && marks.split(",").every((m) => m === "-") && offscreen === "-" && c1.status === "2 of 2 frames match the site" && c1.lost.some((l) => l.startsWith("main.js")) && counted(c1.texts, 1, 2) && c1.fits;
  console.log(`read: site-js · "${s1.bar}" (${s1.title}) · marks on the frames' <body> ${marks} · off screen ${offscreen} · buttons ${c1.fits ? "inside the dialog" : "OUT OF IT"} · converted: ${JSON.stringify(c1.texts)} → "${c1.status}", not converted ${JSON.stringify(c1.lost)} · ${jsOk ? "ok" : "WRONG"}`);

  // Convert to a copy of site-exemplo: 10 of 10; Open the copy: the window goes to it, editable.
  await openIn(exemplo);
  const c2 = await convertHere();
  const dialog = c2.asked;
  click(await center("[data-open-copy]"));
  for (const t0 = Date.now(); project.root === exemplo; await wait(100)) if (Date.now() - t0 > 30000) throw new Error("the copy did not open");
  delete process.env.TEST_COPY_TO;
  const copy = project.root;
  await until(loaded, 20000);
  const s2 = await shell();
  const problems = lint(copy);
  const copyOk = copy.startsWith(copies) && !problems.length && !s2.bar && s2.dock && !s2.inert && c2.status === "10 of 10 frames match the site" && c2.lost.length === 1 && c2.lost[0].startsWith(".btn:hover") && disk(exemplo) === before && counted(c2.texts, 3, 10);
  console.log(`read: Convert to a copy · "${dialog}" · ${JSON.stringify(c2.texts)} → "${c2.status}", not converted ${JSON.stringify(c2.lost)} · Open the copy → ${copy} · lint ${problems.length ? JSON.stringify(problems).slice(0, 200) : "empty"} · bar ${s2.bar ? "SHOWN" : "none"}, dock ${s2.dock ? "back" : "MISSING"}, pane ${s2.inert ? "INERT" : "live"} · the original ${disk(exemplo) === before ? "as it was" : "CHANGED"} · ${copyOk ? "ok" : "WRONG"}`);

  // View only after an app write: Ctrl+Z undoes it (a new page is no undo step of its own).
  const before2 = disk(copy);
  const q = await aim();
  click(q, 1, ["control"]);
  await until(`(() => { const s = JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null"); return s?.label.startsWith("${q.tag}"); })()`).catch(() => {});
  await wait(400);
  send({ type: "keyDown", keyCode: "Delete" });
  for (const t0 = Date.now(); disk(copy) === before2 && Date.now() - t0 < 5000; ) await wait(50);
  const deleted = disk(copy) !== before2;
  await wait(1100);
  // D11: a page with details out of the format only warns (the bar's count, the folder edits);
  // a sheet gone locks the folder (a file deleted is no undo step of its own).
  writeFileSync(join(copy, "extra.html"), '<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n    <title>extra</title>\n</head>\n<body>\n    <p style="color: red !important">extra</p>\n</body>\n</html>\n');
  await until('!!document.querySelector("[data-format]")', 8000).catch(() => {});
  const warned = await js('({ chip: document.querySelector("[data-format]")?.textContent.trim() ?? null, bar: !!document.querySelector("[data-view-only]") })');
  rmSync(join(copy, "extra.html"));
  await until('!document.querySelector("[data-format]")', 8000).catch(() => {});
  const sheet = readFileSync(join(copy, "styles.css"), "utf8");
  rmSync(join(copy, "styles.css"));
  await until('!!document.querySelector("[data-view-only]")', 8000).catch(() => {});
  const s3 = await shell();
  send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
  await until('document.querySelector(".notice")?.textContent.startsWith("Undone")', 5000).catch(() => {});
  const notice3 = await js('document.querySelector(".notice")?.textContent ?? ""');
  const still = (await shell()).bar?.startsWith("View only");
  writeFileSync(join(copy, "styles.css"), sheet);
  await until('!document.querySelector("[data-view-only]")', 8000).catch(() => {});
  const s4 = await shell();
  const readUndoOk = deleted && warned.chip === "2 warnings" && !warned.bar && s3.bar?.startsWith("View only") && still && notice3.startsWith("Undone") && disk(copy) === before2 && !s4.bar;
  console.log(`read: the copy, Delete on ${q.tag} (${deleted ? "written" : "NOT WRITTEN"}), the "AI" adds extra.html with details out of the format → "${warned.chip}", ${warned.bar ? "VIEW ONLY" : "editable"} · takes styles.css away → "${s3.bar}" · Ctrl+Z → "${notice3}", still ${still ? "View only" : "EDITABLE"} · styles.css back → ${s4.bar ? "STILL VIEW ONLY" : "editable"}, the copy ${disk(copy) === before2 ? "as before the Delete" : "DIFFERENT"} · ${readUndoOk ? "ok" : "WRONG"}`);

  // Convert this folder: a folder that cannot be written is refused, untouched; then a copy of
  // site-exemplo converted in place, its original in .<app>/original, reopened editable.
  const locked = place("site-exemplo", "read-locked");
  const lockedBefore = disk(locked);
  await openIn(locked);
  chmodSync(locked, 0o555);
  let c3;
  try {
    c3 = await convertHere(true);
  } finally {
    chmodSync(locked, 0o755);
  }
  await js('document.querySelector("[data-convert-dialog]").close()');
  const lockedOk = !!c3.error && !c3.status && disk(locked) === lockedBefore;
  console.log(`read: Convert this folder, not writable → "${c3.error}" · the folder ${disk(locked) === lockedBefore ? "as it was" : "CHANGED"} · ${lockedOk ? "ok" : "WRONG"}`);
  // A nested repository goes with its folder; the folder's own .git stays where it is.
  const inPlace = place("site-exemplo", "read-here");
  mkdirSync(join(inPlace, "vendor/lib/.git"), { recursive: true });
  writeFileSync(join(inPlace, "vendor/lib/.git/HEAD"), "ref: refs/heads/main\n");
  const hereBefore = disk(inPlace);
  mkdirSync(join(inPlace, ".git"));
  writeFileSync(join(inPlace, ".git/HEAD"), "ref: refs/heads/main\n");
  await openIn(inPlace);
  const c4 = await convertHere(true);
  const kept = join(inPlace, APP_DIR, "original");
  const keptOk = disk(kept) === hereBefore;
  const hereProblems = lint(inPlace);
  const gitKept = readFileSync(join(inPlace, ".git/HEAD"), "utf8").startsWith("ref:") && !readdirSync(kept).includes(".git");
  // Ctrl+Z with the dialog closed (Esc, not Edit the folder): the swap is no undo step.
  const converted = disk(inPlace);
  await js('document.querySelector("[data-convert-dialog]").close()');
  send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
  await wait(800);
  const undoNothing = disk(inPlace) === converted;
  const leftover = readFileSync(join(inPlace, "styles.css"), "utf8") === readFileSync(join(kept, "styles.css"), "utf8") ? ["styles.css"] : [];
  await openIn(inPlace);
  const s5 = await shell();
  const hereOk = c4.asked.startsWith("Convert this folder") && c4.fits && counted(c4.texts, 3, 10) && c4.status === "10 of 10 frames match the site" && keptOk && gitKept && undoNothing && !hereProblems.length && !leftover.length &&
    project.root === inPlace && !s5.bar && s5.dock && !s5.inert;
  console.log(`read: Convert this folder · "${c4.asked}" · ${JSON.stringify(c4.texts)} → "${c4.status}" · .${APP_DIR.slice(1)}/original ${keptOk ? "the folder as it was" : "DIFFERENT"} · lint ${hereProblems.length ? JSON.stringify(hereProblems).slice(0, 200) : "empty"} · old sheet ${leftover.length ? "LEFT" : "gone"} · .git ${gitKept ? "stays, vendor/lib/.git in the original" : "WRONG"} · Ctrl+Z after ${undoNothing ? "writes nothing" : "WROTE"} · reopened → bar ${s5.bar ? "SHOWN" : "none"}, dock ${s5.dock ? "back" : "MISSING"} · ${hereOk ? "ok" : "WRONG"}`);

  // Back where the smoke was: the same fit, every frame settled (the next steps click at `target`).
  await openIn(root);
  await until(`document.querySelector(".canvas").dataset.view === ${JSON.stringify(v0)}`, 10000);
  await t.settled();
  await wait(500);
  if (!exemploOk || !jsOk || !copyOk || !readUndoOk || !lockedOk || !hereOk) return 1;
}
