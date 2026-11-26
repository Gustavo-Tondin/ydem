import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "parse5";
import { APP_DIR, encode, pagesOf } from "./canvas.js";
import { addPage, canvasName } from "./canvas-edit.js";
import { SHEETS } from "./format.js";

// A page drawn with the dock's Page (D22, D26): `<name>.html` at the project's root, in the format
// (the three sheets, the language and body class of the site's first page), and a frame for it on
// canvas `canvas` ({file, text}) at `x`, `y`, `width` wide; its height is its content's. → [{file, text}].
export function createPage(root, canvas, { name, width, x, y }) {
  const file = pageFile(root, { name, width });
  const first = pagesOf(root).find((p) => !p.startsWith(`${APP_DIR}/`));
  const html = first ? parse(readFileSync(join(root, first), "utf8")).childNodes.find((n) => n.tagName === "html") : null;
  const attr = (n, a) => n?.attrs.find((t) => t.name === a)?.value;
  const body = attr(html?.childNodes.find((n) => n.tagName === "body"), "class");
  const title = name.replace(/[<&]/g, "");
  const text = `<!DOCTYPE html>
<html lang="${encode(attr(html, "lang") ?? "en")}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title}</title>
${SHEETS.map((s) => `    <link rel="stylesheet" href="${s}">`).join("\n")}
</head>
<body${body ? ` class="${encode(body)}"` : ""}>
</body>
</html>
`;
  return [{ file, text }, { file: canvas.file, text: addPage(canvas.text, file, () => 0, String(width), { x: Math.round(x), y: Math.round(y) }) }];
}

// The new page's file, refused when it exists or the width is out of 100-3840.
export function pageFile(root, { name, width }) {
  const file = `${canvasName(name)}.html`;
  if (existsSync(join(root, file))) throw new Error(`${file} exists already`);
  if (!(Number.isInteger(width) && width >= 100 && width <= 3840)) throw new Error(`bad page width ${width}`);
  return file;
}
