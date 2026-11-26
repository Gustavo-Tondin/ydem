// `npx electron test/convert.js <folder> --out <copy> [--maps <dir>]`: converts a site to
// the format in a new folder <copy> (src/main/convert.js), then compares each page × width of the
// original's canvases with the copy, in pixels, and lists what was lost, the notes and the lint.
import { app } from "electron";
import { resolve } from "node:path";
import { convert, same, sameLine } from "../src/main/convert.js";

const args = process.argv.slice(process.argv.findIndex((a) => a.endsWith("convert.js")) + 1);
const opt = (name) => (args.includes(name) ? resolve(args.splice(args.indexOf(name), 2)[1]) : null);
const [to, maps] = [opt("--out"), opt("--maps")];
const from = args[0] && resolve(args[0]);
if (!from || !to) {
  console.log("usage: electron test/convert.js <folder> --out <copy> [--maps <dir>]");
  process.exit(2);
}

app.on("window-all-closed", () => {});
app.whenReady().then(async () => {
  let code = 0;
  try {
    const t = performance.now();
    const r = await convert(from, to);
    console.log(`converted in ${((performance.now() - t) / 1000).toFixed(1)} s · HTML ${r.bytes[0]} → ${r.bytes[1]} bytes`);
    for (const p of r.pages) console.log(`  ${p.page}: ${p.elements} elements, rendered at ${p.samples.join(" ")} (branches ${p.keys.join(" ")})`);
    console.log(`lost (${r.losses.length}):`);
    for (const l of r.losses) console.log(`  ${l.kind} ${l.what}: ${l.why}${l.where.length ? ` (${l.where.join(", ")})` : ""}`);
    console.log(`notes (${r.notes.length}):`);
    for (const n of r.notes) console.log(`  ${n}`);
    console.log(`lint: ${r.lint.length ? "" : "clean"}`);
    for (const l of r.lint) console.log(`  ${l.file}:${l.line} ${l.rule} ${l.text}`);
    const rows = await same(from, to, { maps, dom: r.dom });
    for (const row of rows) console.log(sameLine(row));
    console.log(`${rows.filter((x) => !x.exact && x.heights[0] === x.heights[1]).length} of ${rows.length} the same`);
  } catch (e) {
    console.log("ERROR", e);
    code = 1;
  }
  app.exit(code);
});
