import postcss from "postcss";
import { parse } from "parse5";
import { listDir, productName, readText, exists, resolveInside } from "../kit/index.js";
import { SHEETS, framesOf } from "../format/index.js";

// The design canvases (docs/formato.md › "Canvas de desenho"): one file each, frames of any size
// and no breakpoint; the breakpoint canvases are in canvas/.
export const DESIGN_DIR = `.${productName}/design`;

// Whether project path `file` is a design canvas's (in DESIGN_DIR).
export const isDesign = (file) => file.startsWith(`${DESIGN_DIR}/`) && !file.slice(DESIGN_DIR.length + 1).includes("/");

// The design canvas files, by name; none when the folder is missing or leads outside.
export const designFiles = (root) => listDir(root, DESIGN_DIR)
  .filter((e) => e.isFile() && e.name.endsWith(".html") && resolveInside(root, `${DESIGN_DIR}/${e.name}`))
  .map((e) => `${DESIGN_DIR}/${e.name}`).sort();

// One design canvas → {name (its <title>, else the file's), file, frames, problems} (framesOf's);
// `file` one designFiles lists, else an error.
export function loadDesign(root, file) {
  if (!designFiles(root).includes(file)) throw new Error(`no design canvas ${file}; ${DESIGN_DIR}/ holds ${designFiles(root).join(", ") || "none"}`);
  const { title, frames, problems } = framesOf(readText(root, file));
  return { name: title || file.slice(DESIGN_DIR.length + 1, -5), file, frames, problems };
}

// An empty design canvas's text: <base> at the project's root, so the sheets and the src/href of
// what goes in resolve as on a page there; `name` its <title>.
export const newDesign = (name, lang = "en") => `<!DOCTYPE html>
<html lang="${lang.replace(/[<&"]/g, "")}">
<head>
    <meta charset="utf-8">
    <base href="../../">
    <title>${name.replace(/[<&]/g, "")}</title>
${SHEETS.map((s) => `    <link rel="stylesheet" href="${s}">`).join("\n")}
</head>
<body>
</body>
</html>
`;

// A viewport unit (vw, vh, and their s/l/d, i/b, min/max), and a container unit a Fit content frame
// cannot give (its height: cqh, cqb, cqmin, cqmax), each after a number.
const VIEWPORT = /(?<![\w.-])(\d*\.?\d+[sld]?v(?:w|h|i|b|min|max))(?![\w-])/i;
const HEIGHT = /(?<![\w.-])(\d*\.?\d+cq(?:h|b|min|max))(?![\w-])/i;
const kids = (n) => (n.childNodes ?? []).filter((c) => c.tagName);

// The check's warnings of the design canvases (D8, D13 of the CL; the edit goes on) →
// [{file, line, rule, text}] by file and line:
//   design-viewport: a viewport unit in an element's CSS on a design canvas: it is the canvas's
//     viewport, not the frame's;
//   design-cqh: a unit of the height inside a Fit content frame, which has none: it falls to the viewport;
//   sheet-viewport: a viewport unit in a sheet (a Style's Fluid, a token): in a frame it is the
//     canvas's viewport; cqw/cqh are the frame's, and on the site the same as svw/svh. Only with
//     a design canvas: with none, the viewport is the site's and right.
export function designWarnings(root) {
  const out = [], files = designFiles(root);
  if (!files.length) return out;
  for (const file of files) {
    const html = readText(root, file);
    const fits = new Set(framesOf(html).frames.filter((f) => f.fit).map((f) => f.path[1]));
    const walk = (n, fit) => kids(n).forEach((k) => {
      const css = [kids(k)[0]?.tagName === "style" && k.tagName !== "style" ? kids(k)[0].childNodes.map((c) => c.value ?? "").join("") : "", k.attrs.find((a) => a.name === "style")?.value ?? ""].join(";");
      const line = k.sourceCodeLocation?.startLine ?? 0;
      const v = css.match(VIEWPORT)?.[1], h = fit && css.match(HEIGHT)?.[1];
      if (v) out.push({ file, line, rule: "design-viewport", text: `${v}: the design canvas's viewport, not the frame's; cqw (cqh in a fixed-height frame)` });
      if (h) out.push({ file, line, rule: "design-cqh", text: `${h} in a Fit content frame: it has no height and falls to the viewport; cqw, or a fixed height` });
      walk(k.tagName === "template" ? k.content : k, fit);
    });
    const top = kids(kids(parse(html, { sourceCodeLocationInfo: true }))[0]);
    kids(top.find((k) => k.tagName === "body") ?? {}).forEach((k, i) => walk({ childNodes: [k] }, fits.has(i)));
  }
  for (const file of SHEETS.filter((f) => exists(root, f))) {
    try {
      postcss.parse(readText(root, file)).walkDecls((d) => {
        const v = d.value.match(VIEWPORT)?.[1];
        if (v) out.push({ file, line: d.source.start.line, rule: "sheet-viewport", text: `${d.prop}: ${v} is the viewport's: in a frame of a design canvas, the canvas's; cqw/cqh are the frame's (on the site, svw/svh)` });
      });
    } catch {} // a sheet PostCSS cannot read is the lint's
  }
  return out.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}
