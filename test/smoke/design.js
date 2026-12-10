// model · --design
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { addFrame, newDesign } from "../../src/core/design/index.js";
import { GAP, framesOf } from "../../src/core/format/index.js";
import { wait } from "./helpers.js";

export default async function design(t) {
  // The design canvases from the host (CL session 4): the editor's editDesign and edit-html write a
  // design canvas, each one undo step. Create "Explore" (Ctrl+Z deletes it), then on it each frame
  // op (add, move, size Fit content, rename, duplicate, remove) and an insert inside a frame: one
  // Ctrl+Z gives the file back byte for byte; a width or a frame out of the <body> refused; a
  // change the AI writes by hand undone to the text before, the file kept.
  const { js, root } = t;
  const FILE = ".ydem/design/explore.html";
  const at = join(root, FILE);
  const read = () => (existsSync(at) ? readFileSync(at, "utf8") : undefined);
  // Changes less than 1 s apart are one undo step (history.js): each call waits past it.
  const call = async (fn, arg) => (await wait(1100), js(`window.bridge.${fn}(${JSON.stringify(arg)})`));
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} · ${good ? "ok" : "WRONG"}`), (ok &&= good));

  // A design canvas already in the folder when it opens: its first edit undoes to its text, not to
  // nothing (the undo knows it from the start, app.js `reset`).
  const SEED = join(root, ".ydem/design/seed.html");
  await t.fresh((dir) => (mkdirSync(join(dir, ".ydem/design"), { recursive: true }), writeFileSync(join(dir, ".ydem/design/seed.html"), newDesign("Seed"))));
  const s = await call("editDesign", { op: "add", file: ".ydem/design/seed.html", name: "A", x: 0, y: 0, w: 100, h: 100 });
  await call("undo");
  check(!s.error && existsSync(SEED) && readFileSync(SEED, "utf8") === newDesign("Seed"), `a canvas there at open: add A ${s.error ?? "written"} · Ctrl+Z → ${existsSync(SEED) ? (readFileSync(SEED, "utf8") === newDesign("Seed") ? "its text" : "NOT its text") : "DELETED"}`);

  let r = await call("editDesign", { op: "create", name: "Explore", lang: "pt-BR" });
  const made = read();
  await call("undo");
  check(r.file === FILE && made === newDesign("Explore", "pt-BR") && read() === undefined, `create Explore: ${r.error ?? r.file} · ${made === undefined ? "NOT WRITTEN" : "newDesign's text"} · Ctrl+Z → ${read() === undefined ? "deleted" : "LEFT"}`);
  await call("redo");
  check(read() === made, `redo → ${read() === made ? "made again" : "NOT the same"}`);

  r = await call("editDesign", { op: "add", file: FILE, name: "Home", x: 0, y: 0, w: 1440, h: 900 });
  check(!r.error && r.path?.join() === "1,0" && read() === addFrame(made, { name: "Home", x: 0, y: 0, w: 1440, h: 900 }).text, `add Home 1440×900: ${r.error ?? `path ${r.path}`} · ${read() === made ? "NOTHING" : "addFrame's text"}`);
  const one = read();
  const path = r.path;
  const cases = [
    ["move to 200, 100", { op: "move", file: FILE, path, x: 200, y: 100 }, (f) => f.x === 200 && f.y === 100],
    ["size 390 Fit content", { op: "size", file: FILE, path, w: 390, h: null }, (f) => f.w === 390 && f.fit],
    ["rename Home 390", { op: "rename", file: FILE, path, name: "Home 390" }, (f) => f.name === "Home 390"],
    ["duplicate", { op: "duplicate", file: FILE, path }, (_, all) => all.length === 2 && all[1].name === "Home copy" && all[1].x === 1440 + GAP],
    ["remove", { op: "remove", file: FILE, path }, (_, all) => !all.length],
    ["insert a <p> in the frame (edit-html)", { page: FILE, op: "insert", path: [1, 0, 0], html: "<p>Oi</p>", named: "Text" }, (_, all, text) => all.length === 1 && /<p data-name="[^"]+">Oi<\/p>/.test(text)],
  ];
  for (const [label, edit, good] of cases) {
    const b = await call(edit.page ? "editHtml" : "editDesign", edit);
    const text = read() ?? "", all = framesOf(text).frames;
    await call("undo");
    check(!b.error && text !== one && good(all.find((f) => f.path.join() === path.join()) ?? {}, all, text) && read() === one,
      `${label}: ${b.error ?? `wrote ${all.map((f) => `${f.name} ${f.x},${f.y} ${f.w}×${f.h ?? "fit"}`).join(" · ") || "no frame"}`} · Ctrl+Z → ${read() === one ? "as before" : "NOT as before"}`);
  }
  const refused = [
    await call("editHtml", { page: FILE, op: "style", path, prop: "color", value: "red", width: 390 }),
    await call("editHtml", { page: FILE, op: "style", path, prop: "position", value: "" }),
    await call("editDesign", { op: "rename", file: FILE, path: [1, 3], name: "x" }),
    await call("editDesign", { op: "add", file: ".ydem/canvas/main.html", name: "x", x: 0, y: 0, w: 10 }),
  ];
  check(refused.every((x) => x.error) && read() === one, `refused: ${refused.map((x) => x.error ?? "WRITTEN").join(" · ")}`);

  // The AI writes the canvas by hand: the change is a step of its own, undone to the text before.
  const hand = addFrame(one, { name: "Sobre", x: 0, y: 1000, w: 768 }).text;
  writeFileSync(at, hand);
  await wait(400); // the watcher's 50 ms and the step's gap
  await call("undo");
  check(read() === one, `a frame the AI added by hand: Ctrl+Z → ${read() === undefined ? "DELETED the canvas" : read() === one ? "the text before" : "NOT the text before"}`);

  console.log(log.join("\n"));
  console.log(`design: ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
}
