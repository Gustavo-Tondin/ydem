// gesture · --image
import { ClipboardItem, clipboard, dialog, nativeImage } from "electron";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait } from "./helpers.js";

export default async function image(t) {
  const { js, out, png, root, selected, send, settled, tap, until } = t;
  // An image as Fill (D28), on a Rectangle added from the dock after the text the modules start
  // from: Fill's Image opens the list of the folder's images (img/ref holds two), a pick writes
  // url() from the page with cover and center, the field shows its name; Fit = contain. Import
  // (the dialog answered by the smoke) copies a PNG into img/ and puts it there. A picture on the
  // clipboard and Ctrl+V: img/pasted.png and an Image right after the selection, its sibling, at the
  // picture's size; Image in the dock adds the dialog's file.
  // The lint stays empty.
  const first = await selected();
  const file = join(root, first.page);
  const read = () => readFileSync(file, "utf8");
  const changed = async (before) => {
    for (const t0 = Date.now(); read() === before && Date.now() - t0 < 5000; ) await wait(10);
    await settled();
    await wait(300);
  };
  let before = read();
  await tap('.dock__tool[data-tool="frame"]'); // the Frame button: Frame
  send({ type: "keyDown", keyCode: "R" }); // Rectangle, as the dock's key
  await changed(before);
  let rect = await selected(); // the Rectangle's selection may come after its write
  for (const t0 = Date.now(); (!rect || rect.selector === first?.selector) && Date.now() - t0 < 5000; await wait(10)) rect = await selected();
  await until(`document.querySelector(".style")?.dataset.for?.endsWith(${JSON.stringify(`|${rect.selector}`)})`);
  const line = () => read().match(/<div data-name="Rectangle \d+">\s*<style>([^<]*)<\/style>/)?.[1] ?? ""; // the Rectangle's own CSS
  await tap("[data-fill-image]");
  await until('document.querySelector(".image-list [data-pick-image]")');
  const list = await js('[...document.querySelectorAll(".image-list [data-pick-image]")].map((b) => b.dataset.pickImage).join(" ")');
  before = read();
  await tap('.image-list [data-pick-image="img/ref/index-360.png"]');
  await changed(before);
  const picked = line();
  const shown = [await js('document.querySelector("[data-fill]")?.dataset.fill'), await js('document.querySelector("[data-image-pick]")?.textContent.trim()')];
  before = read();
  await tap('[data-fit] .style__segment:nth-child(2)');
  await changed(before);
  const fit = line();
  const pickOk = list === "img/ref/index-360-alterada.png img/ref/index-360.png" && /background-image: url\("img\/ref\/index-360\.png"\); background-size: cover; background-position: center;/.test(picked)
    && shown[0] === "image" && shown[1] === "index-360.png" && /background-size: contain;/.test(fit);
  console.log(`  Fill Image: list ${list} · pick → ${picked.slice(0, 160)} · fill "${shown[0]}", field "${shown[1]}" · Fit → ${/contain/.test(fit) ? "contain" : "NOT CONTAIN"} · ${pickOk ? "ok" : "FAIL"}`);

  // Import: the dialog answers with a PNG of 48 × 32 named "Foto Nova.png".
  const shot = nativeImage.createFromBitmap(Buffer.alloc(48 * 32 * 4, 128), { width: 48, height: 32 }).toPNG();
  const source = join(out, "Foto Nova.png");
  writeFileSync(source, shot);
  const real = dialog.showOpenDialog;
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [source] });
  await tap("[data-image-pick]");
  await until('document.querySelector(".image-list [data-import]")');
  before = read();
  await tap(".image-list [data-import]");
  await changed(before);
  dialog.showOpenDialog = real;
  const imported = existsSync(join(root, "img/foto-nova.png")) && /url\("img\/foto-nova\.png"\)/.test(line());
  console.log(`  Import: "Foto Nova.png" → img/foto-nova.png ${existsSync(join(root, "img/foto-nova.png")) ? "copied" : "MISSING"}, Fill ${/foto-nova/.test(line()) ? "on it" : "NOT ON IT"} · ${imported ? "ok" : "FAIL"}`);

  // Ctrl+V with a picture on the clipboard, the Rectangle selected.
  await clipboard.write([new ClipboardItem({ "image/png": new Blob([shot], { type: "image/png" }) })]);
  await js("document.activeElement?.blur()");
  before = read();
  send({ type: "keyDown", keyCode: "V", modifiers: ["control"] });
  await changed(before);
  const pasted = read().match(/<div data-name="Image \d+">\s*<style>([^<]*)<\/style>/)?.[1] ?? "";
  const sel = await selected();
  const pasteOk = existsSync(join(root, "img/pasted.png")) && /width: 48px; height: 32px; background-image: url\("img\/pasted\.png"\); background-size: cover;/.test(pasted) && sel?.label === "div" && sel.selector !== rect.selector;
  // Ctrl+V puts it right after the Rectangle, its sibling (as Figma's), not inside it.
  const sibling = /<div data-name="Rectangle \d+">\s*<style>[^<]*<\/style>\s*<\/div>\s*<div data-name="Image \d+">/.test(read());
  console.log(`  Ctrl+V: img/pasted.png ${existsSync(join(root, "img/pasted.png")) ? "made" : "MISSING"} · ${pasted.slice(0, 140) || "NO IMAGE"} · selected ${sel?.label} · ${sibling ? "after the Rectangle" : "NOT ITS SIBLING"} · ${pasteOk && sibling ? "ok" : "FAIL"}`);
  // Image in the dock (the shapes' menu): the files of the dialog, each an Image at the selection.
  const count = () => read().match(/<div data-name="Image \d+">/g)?.length ?? 0;
  const had = count();
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [source] });
  before = read();
  await js('document.querySelector(\'.dock__tool[data-tool="rectangle"] + .dock__caret\').click()');
  await until('document.querySelector("#dock-tools:popover-open")');
  await js('[...document.querySelectorAll("#dock-tools .dock__item")].find((b) => b.textContent.includes("Image")).click()');
  await changed(before);
  dialog.showOpenDialog = real;
  const tool = await js('document.querySelector(".dock__tool[data-tool=image]") ? "image" : ""');
  const docked = count() === had + 1 && /<div data-name="Image \d+">\s*<style>[^<]*url\("img\/[^"]+\.png"\)/.test(read()) && tool === "image";
  console.log(`  Image in the dock: ${count() - had} Image added · the dock shows ${tool || "NOT IMAGE"} · ${docked ? "ok" : "FAIL"}`);
  await png("smoke-image.png");
  const problems = lint(root);
  const imageOk = pickOk && imported && pasteOk && sibling && docked && !problems.length;
  console.log(`image: Rectangle from the dock, Fill Image from the folder, Fit, Import, Ctrl+V after the selection, Image in the dock · lint ${problems.length ? JSON.stringify(problems).slice(0, 200) : "empty"} · ${imageOk ? "ok" : "FAIL"}`);
  if (!imageOk) return 1;

  // Image and Form field (D6 of UX/UI 2, sessão 11): an <img> and an <input> written after the lead.
  // The <img> opens Image after Appearance, with no Typography: Source picks from the folder's images
  // (src from the page), Fit and Focus write object-fit and object-position in its style="", Alt its
  // alt; the <input> opens Form field: Type, Placeholder, Name and Required (bare). Each a line of
  // the page, its own undo step; every Ctrl+Z → the page as written; the lint empty all along.
  await t.fresh((root) => {
    const f = join(root, "index.html");
    writeFileSync(f, readFileSync(f, "utf8").replace(/(<p class="lead">.*?<\/p>)/, '$1\n            <img data-name="Photo" src="img/ref/index-360.png" alt="" style="width: 12rem; height: 6rem;">\n            <input data-name="Email">'));
  });
  const page = join(root, "index.html");
  const frame = `fs.find(({ f }) => f.dataset.src === "index.html" && f.dataset.width === "1440")`;
  await until(`${frame}?.d.querySelector('[data-name="Email"]')`, 10000);
  await settled();
  const choose = async (name) => {
    const at = await t.frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, a = d.querySelector('[data-name="${name}"]').getBoundingClientRect();
      return { x: Math.round(r.left + (a.left + a.width / 2) * z), y: Math.round(r.top + (a.top + a.height / 2) * z) }; })(${frame})`);
    t.click(at, 1, ["control"]);
    await until(`JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null")?.name === "${name}"`);
    await wait(300);
  };
  const written = readFileSync(page, "utf8");
  const tagLine = (tag) => readFileSync(page, "utf8").split("\n").find((l) => l.includes(`<${tag} data-name=`))?.trim() ?? "";
  const lines = () => readFileSync(page, "utf8").split("\n").filter((l, i) => l !== written.split("\n")[i]).length;
  const step = async (act) => {
    const before = readFileSync(page, "utf8");
    await act();
    for (const t0 = Date.now(); readFileSync(page, "utf8") === before && Date.now() - t0 < 5000; ) await wait(10);
    await settled();
    await wait(1100); // its own undo step
  };
  const setSelect = (q, v) => js(`(() => { const s = document.querySelector(${JSON.stringify(q)}); s.value = ${JSON.stringify(v)}; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  const type = async (q, v) => {
    await js(`(() => { const i = document.querySelector(${JSON.stringify(q)}); i.focus(); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  };
  await choose("Photo");
  await until('document.querySelector("[data-section=Image]")');
  const sections = await js('[...document.querySelectorAll(".style [data-section]")].map((e) => e.dataset.section).join(" ")');
  const fields = await js('[...document.querySelectorAll("[data-image-row]")].map((e) => e.dataset.imageRow + "=" + (e.querySelector("select")?.selectedOptions[0]?.textContent ?? e.querySelector("input")?.value ?? e.querySelector("[data-image-src]")?.textContent.trim())).join(" ")');
  const shots = [];
  await step(async () => {
    await tap("[data-image-src]");
    await until('document.querySelector(".image-list [data-pick-image]")');
    await tap('.image-list [data-pick-image="img/ref/index-360-alterada.png"]');
  });
  shots.push([lines(), tagLine("img")]);
  await step(() => setSelect('[data-image-row="fit"] select', "cover"));
  shots.push([lines(), tagLine("img")]);
  await step(() => setSelect('[data-image-row="focus"] select', "top"));
  shots.push([lines(), tagLine("img")]);
  await step(() => type('[data-image-row="alt"] input', "Página de exemplo"));
  shots.push([lines(), tagLine("img")]);
  await png("smoke-image-section.png");
  const img = tagLine("img");
  const imageSec = sections.includes("Appearance Image Fill") && !sections.includes("Typography") && !/data-a11y="alt"/.test(await js('document.querySelector("[data-section=Accessibility]").outerHTML'))
    && fields === "src=index-360.png fit=Stretch focus=Center alt=" && shots.every(([n]) => n === 1)
    && img === '<img data-name="Photo" src="img/ref/index-360-alterada.png" alt="Página de exemplo" style="width: 12rem; height: 6rem; object-fit: cover; object-position: top;">';
  console.log(`  Image: sections ${sections} · fields ${fields} · ${shots.map(([n, l]) => `${n} line: ${l.replace(/^<img data-name="Photo" /, "")}`).join(" → ")} · ${imageSec ? "ok" : "FAIL"}`);

  await choose("Email");
  await until('document.querySelector("[data-section=\'Form field\']")');
  const formFields = await js('[...document.querySelectorAll("[data-field]")].map((e) => e.dataset.field).join(" ")');
  const steps = [];
  await step(() => setSelect('[data-field="type"] select', "email"));
  steps.push(tagLine("input"));
  await step(() => type('[data-field="placeholder"] input', "you@site.com"));
  steps.push(tagLine("input"));
  await step(() => type('[data-field="name"] input', "email"));
  steps.push(tagLine("input"));
  await step(() => tap('[data-field="required"] [data-attr="required"]'));
  steps.push(tagLine("input"));
  const checked = await js('document.querySelector("[data-attr=required]").getAttribute("aria-checked")');
  await png("smoke-form-field.png");
  const formOk = formFields === "type placeholder name required" && checked === "true" && steps.at(-1) === '<input data-name="Email" type="email" placeholder="you@site.com" name="email" required>';
  console.log(`  Form field: ${formFields} · ${steps.join(" → ")} · Required ${checked} · ${formOk ? "ok" : "FAIL"}`);
  const problems2 = lint(root);
  await js("document.activeElement?.blur()");
  for (let i = 0; i < 8; i++) {
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    await wait(150);
  }
  for (const t0 = Date.now(); readFileSync(page, "utf8") !== written && Date.now() - t0 < 5000; ) await wait(20);
  const back = readFileSync(page, "utf8") === written;
  const sectionsOk = imageSec && formOk && back && !problems2.length;
  console.log(`image sections: Image and Form field, each field a line · lint ${problems2.length ? JSON.stringify(problems2).slice(0, 200) : "empty"} · Ctrl+Z ×8 → ${back ? "as written" : "NOT AS WRITTEN"} · ${sectionsOk ? "ok" : "FAIL"}`);
  if (!sectionsOk) return 1;
}
