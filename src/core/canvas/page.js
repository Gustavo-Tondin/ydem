import { exists, readText } from "../kit/index.js";
import { parse } from "parse5";
import { APP_DIR, decode, encode, pagesOf } from "./canvas.js";
import { addPage, canvasName, copyPage, retargetPage } from "./canvas-edit.js";
import { setAttrAll, setTitle } from "../document/index.js";
import { SHEETS } from "../format/index.js";

// A page drawn with the dock's Page (D22, D26): `<name>.html` at the project's root, in the format
// (the three sheets, the language and body class of the site's first page), and a frame for it on
// canvas `canvas` ({file, text}) at `x`, `y`, `width` wide; its height is its content's. → [{file, text}].
export function createPage(root, canvas, { name, width, x, y }) {
  const file = pageFile(root, { name, width });
  const first = pagesOf(root).find((p) => !p.startsWith(`${APP_DIR}/`));
  const html = first ? parse(readText(root, first)).childNodes.find((n) => n.tagName === "html") : null;
  const attr = (n, a) => n?.attrs.find((t) => t.name === a)?.value;
  const body = attr(html?.childNodes.find((n) => n.tagName === "body"), "class");
  const text = newPage(name, { lang: attr(html, "lang"), body });
  return [{ file, text }, { file: canvas.file, text: addPage(canvas.text, file, () => 0, String(width), { x: Math.round(x), y: Math.round(y) }) }];
}

// An empty page's text in the format: the three sheets, `name` its <title>.
export const newPage = (name, { lang = "en", body } = {}) => `<!DOCTYPE html>
<html lang="${encode(lang)}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${name.replace(/[<&]/g, "")}</title>
${SHEETS.map((s) => `    <link rel="stylesheet" href="${s}">`).join("\n")}
</head>
<body${body ? ` class="${encode(body)}"` : ""}>
</body>
</html>
`;

// The new page's file, refused when it exists or the width is out of 100-3840.
export function pageFile(root, { name, width }) {
  const file = `${canvasName(name)}.html`;
  if (exists(root, file)) throw new Error(`${file} exists already`);
  if (!(Number.isInteger(width) && width >= 100 && width <= 3840)) throw new Error(`bad page width ${width}`);
  return file;
}

// Duplicate page (B3): page `src` copied byte for byte beside it as `<name>-copy.html` (then
// -copy-2…), its <title> with " copy", and on canvas `canvas` ({file, text}) a section like the
// original's to the right of its row (`copyPage`); `canvas` null: the page alone. A component
// group's page is not a page. → [{file, text}].
export function duplicatePage(root, canvas, src, refWidth) {
  if (src.startsWith(`${APP_DIR}/`) || !src.endsWith(".html")) throw new Error(`${src} is not a page`);
  const base = src.slice(0, -5);
  let file = `${base}-copy.html`;
  for (let n = 2; exists(root, file); n++) file = `${base}-copy-${n}.html`;
  const text = readText(root, src);
  const title = parse(text).childNodes.find((n) => n.tagName === "html")?.childNodes.find((n) => n.tagName === "head")?.childNodes.find((n) => n.tagName === "title");
  const name = title?.childNodes.map((n) => n.value ?? "").join("").trim();
  return [{ file, text: name ? setTitle(text, `${name} copy`).text : text }, ...(canvas ? [{ file: canvas.file, text: copyPage(canvas.text, src, file, refWidth) }] : [])];
}

// Page `src` renamed: `<name>.html` in the same folder, its text as it was but the links to itself;
// the data-src of its frames on `canvases` and every href to it on `pages` (both [{file, html}];
// `pages` the site's, the design canvases and the groups' pages) follow, a ?query or #hash kept.
// An index.html stays: "./" and "/" reach it without its name. → {file, writes: [[file, text | undefined]]}, what changed.
export function renamePage(root, { pages, canvases }, src, name) {
  if (src.split("/").pop() === "index.html") throw new Error(`${src} keeps its name: links to its folder open it`);
  const file = src.slice(0, src.lastIndexOf("/") + 1) + `${canvasName(name)}.html`;
  if (exists(root, file)) throw new Error(`${file} exists already`);
  const linked = ({ file: page, html }) => {
    const base = `http://x/${page.startsWith(`${APP_DIR}/`) ? "" : encodeURI(page)}`; // the app's pages reach from the root (<base>)
    const target = new URL(encodeURI(src), "http://x/").pathname;
    for (const href of new Set([...html.matchAll(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi)].map((m) => decode(m[1] ?? m[2] ?? m[3])))) {
      const url = URL.parse(href, base);
      if (url?.origin !== "http://x" || url.pathname !== target || /^[?#]|^$/.test(href)) continue;
      const [, path, rest] = href.match(/^([^?#]*)(.*)$/s);
      html = setAttrAll(html, "href", href, path.slice(0, path.lastIndexOf("/") + 1) + encodeURIComponent(file.split("/").pop()) + rest).text;
    }
    return html;
  };
  const moved = (list, edit) => list.map((p) => [p.file, edit(p), p.html]).filter(([f, text, was]) => f === src || text !== was);
  const writes = [...moved(pages, linked).map(([f, text]) => [f === src ? file : f, text]), ...moved(canvases, (c) => retargetPage(c.html, src, file)).map(([f, text]) => [f, text])];
  return { file, writes: [...writes, [src, undefined]] };
}
