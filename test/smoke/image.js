// gesture · --image
import { ClipboardItem, clipboard, dialog, nativeImage } from "electron";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/format.js";
import { wait } from "./helpers.js";

export default async function image(t) {
  const { js, out, png, root, selected, send, settled, tap, until } = t;
  // An image as Fill (D28), on a Rectangle added from the dock after the text the modules start
  // from: Fill's Image opens the list of the folder's images (img/ref holds two), a pick writes
  // url() from the page with cover and center, the field shows its name; Fit = contain. Import
  // (the dialog answered by the smoke) copies a PNG into img/ and puts it there. A picture on the
  // clipboard and Ctrl+V: img/pasted.png and an Image after the selection at the picture's size.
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
  const rect = await selected();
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
  const pasteOk = existsSync(join(root, "img/pasted.png")) && /width: 3rem; height: 2rem; background-image: url\("img\/pasted\.png"\); background-size: cover;/.test(pasted) && sel?.label === "div" && sel.selector !== rect.selector;
  console.log(`  Ctrl+V: img/pasted.png ${existsSync(join(root, "img/pasted.png")) ? "made" : "MISSING"} · ${pasted.slice(0, 140) || "NO IMAGE"} · selected ${sel?.label} · ${pasteOk ? "ok" : "FAIL"}`);
  await png("smoke-image.png");
  const problems = lint(root);
  const imageOk = pickOk && imported && pasteOk && !problems.length;
  console.log(`image: Rectangle from the dock, Fill Image from the folder, Fit, Import, Ctrl+V · lint ${problems.length ? JSON.stringify(problems).slice(0, 200) : "empty"} · ${imageOk ? "ok" : "FAIL"}`);
  if (!imageOk) return 1;
}
