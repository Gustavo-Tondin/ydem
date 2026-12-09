// `npx electron test/export.js <folder> --out <site> [--maps <dir>]`: exports a folder in the format
// as a plain site in a new folder <site> (src/core/export/export.js), then compares each page × width of
// the folder's canvases with the site, in pixels, and counts what the format leaves behind: if(),
// style="", <style>@scope and revert-layer. Exits 1 when a frame differs or one is left.
import { app } from "electron";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { exportFolder } from "../src/core/export/index.js";
import { listFiles } from "../src/core/kit/fsio.js";
import { same, sameLine } from "../src/main/convert.js";

const args = process.argv.slice(process.argv.findIndex((a) => a.endsWith("export.js")) + 1);
const opt = (name) => (args.includes(name) ? resolve(args.splice(args.indexOf(name), 2)[1]) : null);
const [to, maps] = [opt("--out"), opt("--maps")];
const from = args[0] && resolve(args[0]);
if (!from || !to) {
  console.log("usage: electron test/export.js <folder> --out <site> [--maps <dir>]");
  process.exit(2);
}

app.on("window-all-closed", () => {});
app.whenReady().then(async () => {
  let code = 0;
  try {
    const r = exportFolder(from, to);
    console.log(`exported ${r.pages.length} pages · ${r.classes} local classes`);
    const left = { "if(": /(^|[^\w-])if\(/g, 'style="': /\sstyle\s*=/g, "@scope": /@scope/g, "revert-layer": /revert-layer/g };
    for (const [what, re] of Object.entries(left)) {
      const n = listFiles(to, /\.(html|css)$/).reduce((s, f) => s + (readFileSync(join(to, f), "utf8").match(re)?.length ?? 0), 0);
      console.log(`${what}: ${n}`);
      if (n) code = 1;
    }
    const rows = await same(from, to, { maps });
    for (const row of rows) console.log(sameLine(row));
    const ok = rows.filter((x) => !x.exact && x.heights[0] === x.heights[1]).length;
    console.log(`${ok} of ${rows.length} the same`);
    if (ok !== rows.length) code = 1;
  } catch (e) {
    console.log("ERROR", e);
    code = 1;
  }
  app.exit(code);
});
