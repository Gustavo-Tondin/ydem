import { pxText } from "./units.js";
import { VIEWPORT } from "./viewport.js";

// What the dock adds (D22), as Figma's tools: no class; Frame, Rectangle and Ellipse named as
// layers (D10) and sized in their local style, the shapes Figma's 100 × 100 grey. A tab is one
// level of the file's own indentation (`insert` swaps it).
const div = (name, style) => `<div data-name="${name}">\n\t<style>@scope { :scope { ${style} } }</style>\n</div>`;
const GREY = "width: 100px; height: 100px; background-color: #d9d9d9;";
// A Frame `w` × `h` px (the Frame tool dragged in a frame of a design canvas).
export const frameShape = (w = 160, h = 160) => div("Frame", `width: ${pxText(w)}; height: ${pxText(h)};`);
export const SHAPES = {
  frame: frameShape(),
  fill: div("Frame", "width: 100%; height: 160px;"), // the + of the Layers (D16 of the P1a): as wide as its parent, no Fill
  rectangle: div("Rectangle", GREY),
  ellipse: div("Ellipse", `${GREY} border-radius: 50%;`),
};
// A Text (the Text tool, P1a 9): a <p> with text `t`; `width` px, a drag's: fixed in its <style>.
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
export const textShape = (t, width = null) => (width ? `<p>\n\t<style>@scope { :scope { width: ${pxText(width)}; } }</style>\n\t${esc(t)}\n</p>` : `<p>${esc(t)}</p>`);

// A Rectangle filled with image `url` (D28: an image pasted on the canvas), at its size in px.
export const imageShape = (url, width, height) =>
  div("Image", `width: ${pxText(width)}; height: ${pxText(height)}; background-image: url("${url.replace(/["\\\n<]/g, "")}"); background-size: cover; background-position: center;`);

// The own CSS (each <style> and style="") of a page's element pasted on a design canvas, where the viewport is the world's: vw
// becomes the frame's cqw, vh the px of the window the page was seen in.
export const inFrame = (html) => html.replace(/<style>[\s\S]*?<\/style>|\sstyle\s*=\s*(?:"[^"]*"|'[^']*')/g, (s) => s.replace(/(\d)[sld]?vw\b/g, "$1cqw").replace(/(\d*\.?\d+)[sld]?vh\b/g, (_, n) => `${+((n * VIEWPORT) / 100).toFixed(2)}px`));

// Project file `file` as a page's url() reaches it: from the page's folder; a page of the
// Components canvas (.ydem/) has its <base> at the root.
// Each segment encoded: a name with #, ?, a space or a quote stays one path.
export const urlFrom = (page, file) => (page.startsWith(".ydem/") ? "" : "../".repeat(page.split("/").length - 1)) + file.split("/").map(encodeURIComponent).join("/");
