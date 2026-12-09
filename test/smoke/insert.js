// gesture · --insert
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait } from "./helpers.js";

export default async function insert(t) {
  const { aim, click, frames, js, png, root, selected, send, until } = t;
  // Real input: Ctrl + click the text of the first frame, then the dock's Text, then its Frame (D22).
  // Text takes no children, so each goes right after the selection, one block at its indentation,
  // selected, each named by its type ("Text 3", "Frame 2", F2). The Frame is a <div data-name="Frame <n>"> with its <style>@scope (10rem × 10rem) and no
  // text, its layer selected, every frame of the page drawing it; Delete takes it out, Ctrl+Z puts
  // it back, two more Ctrl+Z give the page as it was. The lint stays empty.
  click(await aim(), 1, ["control"]);
  await wait(50);
  const first = await selected();
  const page0 = readFileSync(join(root, first.page), "utf8");
  const P = JSON.stringify(first.page);
  const pageFile = join(root, first.page);
  const shown = `fs.filter(({ f }) => f.dataset.src === ${P} && !f.nextElementSibling?.matches("iframe")).map(({ f }) => f.dataset.version).join()`;
  const at = (sel) => js(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  await until('document.querySelector(".dock__tool[data-tool=text]")');
  // One step: the row clicked, the file has exactly one block more right after the selection's
  // block, at its indentation; the frames show it at once and the new element is selected.
  const step = async (tool, row, sel) => {
    const before = readFileSync(pageFile, "utf8");
    const v = await frames(shown);
    const t0 = performance.now();
    click(await at(`.dock__tool[data-tool="${tool}"]`));
    // The new element selected: its path, and its label once its frame shows it.
    await until(`document.querySelector("[data-selection]") && ((s) => s.selector !== ${JSON.stringify(sel.selector)} && s.label === ${JSON.stringify(row)})(JSON.parse(document.querySelector("[data-selection]").dataset.selection))`, 2000).catch(() => {});
    const ms = Math.round(performance.now() - t0);
    await until(`${shown} !== ${JSON.stringify(v)}`);
    const now = await selected();
    const [a, b] = [before.split("\n"), readFileSync(pageFile, "utf8").split("\n")];
    let i = 0;
    while (a[i] === b[i]) i++;
    const n = b.length - a.length;
    const added = b.slice(i, i + n);
    const exact = n > 0 && [...b.slice(0, i), ...b.slice(i + n)].join("\n") === before;
    const indent = (l) => l.match(/^[ \t]*/)[0];
    const prev = a.slice(0, i).findLast((l) => l.trim());
    const ok = exact && indent(added[0]) === indent(prev) && now.label === row &&
      now.selector.split(" > ").length === sel.selector.split(" > ").length && !(await frames('fs.some(({ f }) => "busy" in f.dataset)'));
    console.log(`  ${row}: +${n} line(s) at ${i + 1}, after "${prev.trim().slice(0, 60)}" · ${added.map((l) => JSON.stringify(l)).join(" ")} · selected ${now.label} in ${ms} ms · ${ok ? "ok" : "FAIL"}`);
    return [ok, now, added];
  };
  const [pOk0, p, pLines] = await step("text", "p", first);
  const pOk = pOk0 && /^<p data-name="Text \d+">Texto<\/p>$/.test(pLines.join("").trim()); // named by type (F2)
  const textP = readFileSync(pageFile, "utf8");
  console.log(`  frames of ${first.page} before: ${await frames(`fs.filter(({ f }) => f.dataset.src === ${P}).map(({ f }) => f.dataset.width + ":" + f.dataset.scrolls + ":" + f.offsetHeight).join(" ")`)}`);
  await wait(1100); // its own undo step
  const [divOk, box, lines] = await step("frame", "div", p);
  await until(`document.querySelector(".style")?.dataset.for?.endsWith(${JSON.stringify(`|${box.selector}`)})`); // the style panel reads the new element
  const textB = readFileSync(pageFile, "utf8");
  const [l0, l1, l2] = lines.map((l) => l.match(/^[ \t]*/)[0]);
  const shape = /^<div data-name="Frame \d+">\|<style>@scope \{ :scope \{ width: 10rem; height: 10rem; \} \}<\/style>\|<\/div>$/.test(lines.map((l) => l.trim()).join("|")) && l0 === l2 && l1.startsWith(l0) && l1.length > l0.length;
  const row = await js('document.querySelector(".layers__row[aria-selected=true] .layers__name")?.textContent ?? null');
  const drawn = await frames(`fs.filter(({ f }) => f.dataset.src === ${P} && !f.nextElementSibling?.matches("iframe")).map(({ d }) => { const b = d.querySelector(${JSON.stringify(box.selector)});
    return b?.localName === "div" && ![...b.childNodes].filter((n) => n.localName !== "style").map((n) => n.textContent).join("").trim() ? getComputedStyle(b).width + "×" + getComputedStyle(b).height : "none"; }).join(" ")`);
  const boxOk = divOk && shape && /^Frame \d+$/.test(row) && drawn.split(" ").every((d) => d === "160px×160px");
  console.log(`  Frame: ${shape ? "a <div data-name=Frame>, its <style> one step in, no text" : "NOT THE FRAME'S SHAPE"} · layer row ${row} selected · frames ${drawn} · ${boxOk ? "ok" : "FAIL"}`);
  console.log(`  frames of ${first.page}: scrolls ${await frames(`fs.filter(({ f }) => f.dataset.src === ${P}).map(({ f }) => f.dataset.width + ":" + f.dataset.scrolls + ":" + f.offsetHeight).join(" ")`)}`);
  await png("smoke-inserir.png");
  // Delete takes the Box out (its source frame is the selection's); Ctrl+Z puts it back; two more
  // give the page as it was.
  await wait(1100);
  const key = async (keyCode, modifiers = []) => {
    const [before, v] = [readFileSync(pageFile, "utf8"), await frames(shown)];
    await js("document.activeElement?.blur()");
    send({ type: "keyDown", keyCode, modifiers });
    for (const t0 = Date.now(); readFileSync(pageFile, "utf8") === before && Date.now() - t0 < 5000; ) await wait(10);
    await until(`${shown} !== ${JSON.stringify(v)}`).catch(() => {});
    await wait(1100);
    return readFileSync(pageFile, "utf8");
  };
  const walk = [await key("Delete") === textP, await key("Z", ["control"]) === textB, await key("Z", ["control"]) === textP, await key("Z", ["control"]) === page0];
  const problems = lint(root);
  const insertOk = pOk && boxOk && walk.every(Boolean) && !problems.length;
  console.log(`insert: ${first.label} in ${first.page} → dock Text, then Frame · Delete, Ctrl+Z × 3 → ${walk.map((w) => (w ? "ok" : "WRONG")).join(" ")} · lint ${problems.length ? JSON.stringify(problems).slice(0, 300) : "empty"} · ${insertOk ? "ok" : "FAIL"}`);
  if (!insertOk) return 1;
}
