import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, posix, relative } from "node:path";
import { promisify } from "node:util";
import { FC_FORMAT, faceFile, parseFcList, parseGoogleCss, parseGoogleList } from "../core/fonts/index.js";
import { resolveInside } from "../core/kit/index.js";

const run = promisify(execFile);
// css2 answers woff2 only to a browser.
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";

// GET with a 30 s timeout and one retry on a network error or a 5xx.
async function get(url, as = "text") {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(30000) }).catch((e) => e);
    if (r.ok) return as === "bytes" ? Buffer.from(await r.arrayBuffer()) : r.text();
    if (i || r.status < 500) throw new Error(r.status ? `${url}: HTTP ${r.status}` : `no connection to Google Fonts (${r.message})`);
    await new Promise((ok) => setTimeout(ok, 1000));
  }
}

// Read once per run; a failure is read again next time.
const once = (load) => {
  let p;
  return () => (p ??= load().catch((e) => ((p = null), Promise.reject(e))));
};
export const localFonts = once(async () => parseFcList((await run("fc-list", ["--format", FC_FORMAT], { maxBuffer: 64 << 20 })).stdout));
export const googleFonts = once(async () => parseGoogleList(await get("https://fonts.google.com/metadata/fonts")));

// Makes `family` the project's (D12, D13): its woff2 into fonts/ at the root (a file already
// there is kept, never written over) and the faces for an @font-face each, with `url` relative to
// stylesheet `css` → {faces, value} (`value`: what font-family gets). Google: the latin and
// latin-ext faces of every style; the computer: each file of the family, compressed with
// woff2_compress unless it is woff2 already, named after it. `known`: the stylesheet declares
// the family already: no files, no faces, only the value.
export async function fetchFaces(root, css, family, source, known) {
  const dir = resolveInside(root, "fonts");
  if (!dir) throw new Error("fonts/ is outside the project");
  mkdirSync(dir, { recursive: true });
  const url = (name) => posix.join(...relative(dirname(resolveInside(root, css)), join(dir, name)).split(/[\\/]/));
  // Each file checked inside the root, written with O_EXCL ("wx"): a link left in fonts/ is
  // never followed out of the project, and nothing there is written over.
  const put = async (name, bytes) => {
    const file = resolveInside(root, `fonts/${name}`);
    if (!file) throw new Error(`fonts/${name} is outside the project`);
    if (!existsSync(file)) writeFileSync(file, await bytes(), { flag: "wx" });
  };
  if (source === "google") {
    const f = (await googleFonts()).find((f) => f.family === family);
    if (!f) throw new Error(`"${family}" is not on Google Fonts`);
    if (known) return { faces: [], value: `"${family}", ${f.generic}` };
    const faces = parseGoogleCss(await get(`https://fonts.googleapis.com/css2?family=${f.query}&display=swap`));
    if (!faces.length) throw new Error(`Google Fonts has no latin face of "${family}"`);
    for (const face of faces) await put(faceFile(family, face), () => get(face.url, "bytes"));
    return { faces: faces.map((face) => ({ family, ...face, url: url(faceFile(family, face)) })), value: `"${family}", ${f.generic}` };
  }
  if (known) return { faces: [], value: `"${family}", sans-serif` };
  const f = (await localFonts()).find((f) => f.family === family);
  if (!f) throw new Error(`"${family}" is not installed on this computer`);
  const own = (face) => faceFile(basename(face.file).replace(/\.\w+$/, ""), {});
  const tmp = mkdtempSync(join(tmpdir(), "fonts-"));
  try {
    for (const face of f.faces)
      await put(own(face), async () => {
        if (face.file.endsWith(".woff2")) return readFileSync(face.file);
        const copy = join(tmp, basename(face.file));
        writeFileSync(copy, readFileSync(face.file));
        await run("woff2_compress", [copy]).catch((e) => Promise.reject(new Error(e.code === "ENOENT" ? "woff2_compress is not installed (package woff2)" : `woff2_compress: ${e.stderr || e.message}`)));
        return readFileSync(copy.replace(/\.\w+$/, ".woff2"));
      });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  return { faces: f.faces.map((face) => ({ family, style: face.style, weight: face.weight, url: url(own(face)) })), value: `"${family}", sans-serif` };
}
