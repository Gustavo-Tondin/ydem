// gesture · --text
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait } from "./helpers.js";

export default async function text(t) {
  const { win, aim, click, js, png, root, selected, send, settled, until } = t;
  // The Text tool (P1a 9), with real input on the text the modules start from:
  // 1. T, a click on that text: a box opens right after it, typed in (the page's focus in it), the
  //    tool back to Select; typed with accents, Enter writes `<p data-name="Text n">` with that text,
  //    one block right after the text's, selected. Ctrl+Z gives the page as it was.
  // 2. T, a click, Esc with nothing typed: the box goes, nothing written, Ctrl+Z has nothing to undo.
  // 3. T, a drag of 200 px on screen: the box as wide as the drag in frame px, written with its
  //    <style>@scope width when a press off it (on the canvas's background) ends it.
  // 4. A double click on the text: typed in; Ctrl+A and a new text, Enter writes only that text (one
  //    line of the file changes); emptied, the layer goes as Delete takes it (off the source, hidden
  //    at that width, D15). The lint stays empty.
  const first = await selected();
  const file = join(root, first.page);
  const read = () => readFileSync(file, "utf8");
  const page0 = read();
  const changed = async (before, ms = 5000) => {
    for (const t0 = Date.now(); read() === before && Date.now() - t0 < ms; ) await wait(10);
    await settled();
    await wait(1100); // its own undo step
    return read();
  };
  const typing = () => frames(`fs.map(({ d }) => d.activeElement?.getAttribute("contenteditable")).find(Boolean) ?? null`);
  const frames = t.frames;
  const mode = () => js('document.querySelector(".canvas").dataset.mode');
  const key = (keyCode, modifiers = []) => (send({ type: "keyDown", keyCode, modifiers }), send({ type: "keyUp", keyCode, modifiers }));
  const added = (a, b) => { // the lines b has that a has not, in one run
    const [x, y] = [a.split("\n"), b.split("\n")];
    let i = 0;
    while (x[i] === y[i]) i++;
    const n = y.length - x.length;
    return n > 0 && [...y.slice(0, i), ...y.slice(i + n)].join("\n") === a ? y.slice(i, i + n) : null;
  };
  const results = [];

  // 1. A click.
  const at = await aim();
  key("T");
  await until('document.querySelector(".canvas").dataset.mode === "text"');
  click(at);
  await until(`fs.some(({ d }) => d.activeElement?.getAttribute("contenteditable"))`, 3000).catch(() => {});
  const open1 = [await typing(), await mode()];
  await win.webContents.insertText("Olá, ação");
  key("Return");
  const one = await changed(page0);
  const lines = added(page0, one);
  const now = await selected();
  const ok1 = open1.join() === "plaintext-only,select" && lines?.length === 1 && /^\s*<p data-name="Text \d+">Olá, ação<\/p>$/.test(lines[0]) && now?.label.startsWith("p") && now.selector !== first.selector;
  results.push(ok1);
  console.log(`  click: box ${open1[0] ?? "NOT TYPED IN"}, tool ${open1[1]} · ${lines ? lines.map((l) => JSON.stringify(l.trim())).join(" ") : "NOT ONE BLOCK"} · selected ${now?.label} · ${ok1 ? "ok" : "FAIL"}`);
  await png("smoke-text.png");
  key("Z", ["control"]);
  const undone = (await changed(one)) === page0;
  results.push(undone);
  console.log(`  Ctrl+Z → the page as it was · ${undone ? "ok" : "FAIL"}`);

  // 2. Empty.
  key("T");
  await until('document.querySelector(".canvas").dataset.mode === "text"');
  click(await aim());
  await until(`fs.some(({ d }) => d.activeElement?.getAttribute("contenteditable"))`, 3000).catch(() => {});
  const open2 = await typing();
  key("Escape");
  await wait(800);
  const left = await frames(`fs.filter(({ d }) => d.querySelector("[contenteditable]")).length`);
  key("Z", ["control"]);
  await wait(300);
  const note = await js('document.querySelector(".notice")?.textContent.trim() ?? ""');
  const ok2 = open2 === "plaintext-only" && !left && read() === page0 && /Nothing to undo/.test(note);
  results.push(ok2);
  console.log(`  empty: box ${open2 ?? "NOT TYPED IN"}, Esc → ${left} box left, file ${read() === page0 ? "as it was" : "CHANGED"}, Ctrl+Z "${note}" · ${ok2 ? "ok" : "FAIL"}`);

  // 3. A drag, ended by a press off it.
  await settled();
  const a = await aim();
  key("T");
  await until('document.querySelector(".canvas").dataset.mode === "text"');
  const z = await frames(`(({ f }) => f.getBoundingClientRect().width / f.dataset.width)(fs.find(({ f }) => f.dataset.scrolls !== "true"))`);
  send({ type: "mouseDown", ...a, button: "left", clickCount: 1 });
  for (let i = 1; i <= 4; i++) send({ type: "mouseMove", x: a.x + 50 * i, y: a.y + 10, button: "left" });
  send({ type: "mouseUp", x: a.x + 200, y: a.y + 10, button: "left", clickCount: 1 });
  await until(`fs.some(({ d }) => d.activeElement?.getAttribute("contenteditable"))`, 3000).catch(() => {});
  await win.webContents.insertText("Largo");
  const off = await js(`(() => { const r = document.querySelector(".canvas").getBoundingClientRect(); return { x: Math.round(r.right - 340), y: Math.round(r.bottom - 60) }; })()`);
  click(off);
  const three = await changed(page0);
  const block = added(page0, three)?.map((l) => l.trim()).join("|") ?? "";
  const w = Math.round(200 / z);
  const ok3 = block === `<p data-name="Text 1">|<style>@scope { :scope { width: ${w}px; } }</style>|Largo|</p>`.replace("Text 1", block.match(/Text \d+/)?.[0] ?? "Text ?");
  results.push(ok3);
  console.log(`  drag 200 px at ${z.toFixed(3)}: ${JSON.stringify(block)} (want ${w}px) · ${ok3 ? "ok" : "FAIL"}`);

  // 4. A double click on the text: new text, then emptied.
  await t.pick();
  const b = await aim();
  const before = read();
  send({ type: "mouseDown", ...b, button: "left", clickCount: 1 }), send({ type: "mouseUp", ...b, button: "left", clickCount: 1 });
  send({ type: "mouseDown", ...b, button: "left", clickCount: 2 }), send({ type: "mouseUp", ...b, button: "left", clickCount: 2 });
  await until(`fs.some(({ d }) => d.activeElement?.getAttribute("contenteditable"))`, 3000).catch(() => {});
  const open4 = await typing();
  key("A", ["control"]);
  await win.webContents.insertText("Novo & <título>");
  key("Return");
  const four = await changed(before);
  const [x, y] = [before.split("\n"), four.split("\n")];
  const diff = x.length === y.length ? x.flatMap((l, i) => (l === y[i] ? [] : [[l.trim(), y[i].trim()]])) : null;
  const ok4 = open4 === "plaintext-only" && diff?.length === 1 && diff[0][1].includes("Novo &amp; &lt;título>") && diff[0][1].replace(/Novo &amp; &lt;título>/, "") === diff[0][0].replace(/>[^<]+</, "><");
  results.push(ok4);
  console.log(`  double click: box ${open4 ?? "NOT TYPED IN"} · ${diff ? diff.map(([p, q]) => `${JSON.stringify(p)} → ${JSON.stringify(q)}`).join(" ") : "LINES ADDED OR GONE"} · ${ok4 ? "ok" : "FAIL"}`);
  await t.pick();
  const c = await aim();
  click(c), click(c, 2);
  await until(`fs.some(({ d }) => d.activeElement?.getAttribute("contenteditable"))`, 3000).catch(() => {});
  key("A", ["control"]);
  key("Delete");
  key("Return");
  const five = await changed(four);
  // As Delete: out of the file on the source; at another width hidden in its range (D15), its text kept.
  const gone = !five.includes("Novo &amp; &lt;título>") ? five.split("\n").length < four.split("\n").length
    : /<h1 class="title"><style>@scope \{ @media \([^)]*\) \{ :scope \{ display: none; \} \} \}<\/style>Novo &amp; &lt;título><\/h1>/.test(five);
  results.push(gone);
  console.log(`  emptied → the layer deleted (off the source: hidden at that width) · ${gone ? "ok" : `FAIL ${JSON.stringify(added(five, four) ?? five.split("\n").filter((l, i) => l !== four.split("\n")[i]).slice(0, 3))}`}`);

  const problems = lint(root);
  const okAll = results.every(Boolean) && !problems.length;
  console.log(`text: click, empty, drag, double click · lint ${problems.length ? JSON.stringify(problems).slice(0, 300) : "empty"} · ${okAll ? "ok" : "FAIL"}`);
  return okAll ? 0 : 1;
}
