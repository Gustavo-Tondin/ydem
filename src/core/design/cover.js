import { parse } from "parse5";
import { exists, listFiles, readText } from "../kit/index.js";
import { framesOf } from "../format/index.js";
import { designFiles } from "./design.js";

const kids = (n) => (n?.childNodes ?? []).filter((c) => c.tagName);
const drawn = (n) => kids(n).some((k) => k.tagName !== "style" && k.tagName !== "script") || (n?.childNodes ?? []).some((c) => c.nodeName === "#text" && c.value.trim());

// What stands for the project in Home: its main page (index.html, else the first), or, while that
// one is empty, the first frame with something in it of its design canvases → {file, frame?
// (framesOf's)}, null when nothing is drawn yet.
export function cover(root) {
  const file = exists(root, "index.html") ? "index.html" : listFiles(root, ".html").find((f) => f !== ".canvas.html");
  const body = (html) => kids(kids(parse(html))[0]).find((k) => k.tagName === "body");
  if (file && drawn(body(readText(root, file)))) return { file };
  for (const canvas of designFiles(root)) {
    const html = readText(root, canvas), els = kids(body(html));
    const frame = framesOf(html).frames.find((f) => drawn(els[f.path[1]]));
    if (frame) return { file: canvas, frame };
  }
  return null;
}
