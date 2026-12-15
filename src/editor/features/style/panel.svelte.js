import { refusal } from "../../ui/refusal.js";
import { namedOf } from "./style.svelte.js";

// Typography's heading levels and the Tag list's names for them (D27).
export const HEADS = { p: "Paragraph", h1: "Heading 1", h2: "Heading 2", h3: "Heading 3", h4: "Heading 4", h5: "Heading 5", h6: "Heading 6" };
// A computed colour as a field shows it: no alpha is transparent; an rgb() as its #hex.
export const color = (c) => (c === "rgba(0, 0, 0, 0)" ? "transparent" : c);
export const hex = (c) => c.match(/^rgb\((\d+), (\d+), (\d+)\)$/)?.slice(1).reduce((h, n) => h + (+n).toString(16).padStart(2, "0"), "#") ?? c;

// What the style panel's sections share, one per panel. The panel's markup is made again for each
// element (`s.ready`), so what a section remembers for an element, or while the app is open, lives
// here; the lists over the panel and the refusals close when another element is picked (`close`,
// from StylePanel's $effect). `c`: the panel as the sections see it ({selected, many}).
// A project file's URL in the editor's origin, each part encoded.
export const projectUrl = (file) => `/project/${file.split("/").map(encodeURIComponent).join("/")}`;

export class Panel {
  listOf = $state(null); // the section whose Style list is open (D21)
  modeList = $state(null); // Modes (D20): {collection: name | null, anchor}
  tagList = $state(false); // "heading" | "a11y" while one is open
  applyList = $state(false); // the chip's Apply to… (C4)
  effectList = $state(false); // Effects' + (sessão 9)
  images = $state(null); // the project's images while their list is open (D28)
  imageFor = $state.raw(null); // what that list picks for: {anchor, put(url), now()}
  adding = $state(null); // Other's new row (K2): the element it is open for
  tagFailed = $state("");
  imageFailed = $state("");
  attrFailed = $state("");
  otherFailed = $state("");
  added = $state(""); // `${el}|${section}`: Fill, Border or Effects opened by its "+" (D9)
  chip = $state(null); // the element whose width chip is open (a click; the hover opens it too)
  sidePads = $state({}); // padding, radius and border per side (sessão 9): on for an element while the app is open
  corners = $state({});
  sideBorders = $state({});
  folds = $state({}); // Typography opened or folded by a click, for an element
  a11y = $state(false); // Accessibility open
  layerPick = $state(null); // Fill's layer picked: {el, i}
  chosen = $state(null); // the gradient's stop picked on the bar or in its row: {el, i}
  palette = $state.raw(null); // Selection colors: {el, list}
  recolored = $state(null); // a recolor refused: {el, message}
  head = $state({ title: "", lang: "" }); // Page: the <title> and <html lang> last read
  pageFailed = $state("");
  #c;

  constructor(c) {
    this.#c = c;
  }
  get many() {
    return this.#c.many;
  }
  // Every list closed and every refusal gone: another element.
  close() {
    Object.assign(this, { listOf: null, modeList: null, tagList: false, applyList: false, tagFailed: "", images: null, imageFailed: "", effectList: false, adding: null, otherFailed: "", attrFailed: "" });
  }
  // An attribute of the panel's (ATTRS: Accessibility, Image, Form field), one element at a time.
  async writeAttr(name, value) {
    const sel = this.#c.selected;
    const r = await window.bridge.editHtml({ page: sel.page, op: "attr", path: [...sel.path], el: { tag: sel.node.tag, classes: [...sel.node.classes] }, name, value, ...namedOf(sel) });
    this.attrFailed = r.error ? refusal(r.error) : "";
  }
  // The project's images (D28) for `to`, the Fill's image or an <img>'s src; again, closed.
  async openImages(to) {
    this.imageFor = to;
    this.images = this.images ? null : await window.bridge.images();
  }
  // A var() in a colour as the frame resolves it, for a gradient's bar and the swatches.
  paint(c) {
    return c.replace(/var\((--[\w-]+)\)/g, (m, n) => this.#c.selected.value(n) || m);
  }
}
