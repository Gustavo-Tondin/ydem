// Page × page, at every width the canvases of folder A give each page (`same` in src/main/convert.js).
// `electron test/format/same.cjs <folder A> <folder B> [--out <dir>]`: one line per page and width;
// --out writes the map of each pair that differs (A faded, what differs beyond 10 % in red).
const { app } = require("electron");
const { resolve } = require("node:path");

const args = process.argv.slice(process.argv.findIndex((a) => a.endsWith("same.cjs")) + 1);
const outAt = args.indexOf("--out");
const maps = outAt >= 0 ? resolve(args.splice(outAt, 2)[1]) : undefined;
const [a, b] = args.map((p) => resolve(p));
if (!a || !b) {
  console.log("usage: electron test/format/same.cjs <folder A> <folder B> [--out <dir>]");
  process.exit(2);
}

app.on("window-all-closed", () => {});
app.whenReady().then(async () => {
  let code = 0;
  try {
    const { same, sameLine } = await import("../../src/main/convert.js");
    const rows = await same(a, b, { maps });
    for (const r of rows) console.log(sameLine(r));
    console.log(`${rows.filter((r) => !r.exact && r.heights[0] === r.heights[1]).length} of ${rows.length} the same`);
  } catch (e) {
    console.log("ERROR", e);
    code = 1;
  }
  app.exit(code);
});
