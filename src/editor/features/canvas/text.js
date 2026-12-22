// The Text tool (P1a 9, as Figma's): a click on a page opens a text box there, already typed in,
// that grows with its text; a drag opens one as wide as the drag. A double click on a text types in
// it. Enter, Esc or a press off it writes it, one Ctrl+Z step: a new one by `insertHtml` (empty, it
// goes and nothing is written), one that was there by the op `text` (emptied, it is deleted).
// `c`: the canvas as Canvas.svelte hands it; `w`: its writes.
import { TEXT, VOID, textShape } from "../../../core/format/index.js";

const TAIL = new Set(["script", "template", "noscript", "style", "link", "meta"]);
// What the page shows as the element's text: its own text nodes (not its <style>'s), blanks collapsed.
const textOf = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join("").replace(/\s+/g, " ").trim();
// A text alone (the op `text` takes it): no element in it but its <style>, and a text tag or a text in it.
const own = (el) => [...el.children].every((k, i) => !i && k.localName === "style");
const typable = (el) => !!el && !["html", "body"].includes(el.localName) && own(el) && (TEXT.has(el.localName) || !!textOf(el));

export function typing(c, w) {
  let open = null; // {k, el, path, node, was, attr, fresh?: {path, node, width}}

  // The text box at `el` (live, in frame `k`) typed in, the caret at window point `at` or at its end.
  function begin(o, at) {
    const { el } = (open = o);
    el.setAttribute("contenteditable", "plaintext-only");
    el.style.outline = "1px solid Highlight"; // on screen only: the write takes the text, not the element
    el.style.minHeight = "1lh"; // an empty one keeps a line for the caret
    el.focus({ preventScroll: true });
    caret(at);
    el.addEventListener("keydown", keys);
    addEventListener("pointerdown", press, true);
    c.mode = "select"; // as Figma's: the tool goes back to Select once the box is open
  }
  function caret(at) {
    const { el } = open, d = el.ownerDocument;
    const p = at && d.caretPositionFromPoint(...c.frameRefs[open.k].local(...at));
    const r = d.createRange();
    if (p && el.contains(p.offsetNode)) r.setStart(p.offsetNode, p.offset);
    else r.selectNodeContents(el), r.collapse(false);
    d.getSelection().removeAllRanges();
    d.getSelection().addRange(r);
  }
  const keys = (e) => (e.key === "Enter" && !e.shiftKey) || e.key === "Escape" ? (e.preventDefault(), e.stopPropagation(), finish()) : e.stopPropagation();
  // A press on the box moves the caret there; anywhere else it writes the box, and goes on as a press.
  function press(e) {
    const r = open.el.getBoundingClientRect(), [x, y] = c.frameRefs[open.k].local(e.clientX, e.clientY);
    if (e.target.closest?.(".frame__hit") && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return void (e.preventDefault(), e.stopPropagation(), caret([e.clientX, e.clientY]));
    finish();
  }

  async function finish() {
    const o = open;
    if (!o) return;
    open = null;
    o.el.removeEventListener("keydown", keys);
    removeEventListener("pointerdown", press, true);
    const v = textOf(o.el);
    o.el.removeAttribute("contenteditable");
    o.attr === null ? o.el.removeAttribute("style") : o.el.setAttribute("style", o.attr);
    o.el.ownerDocument.getSelection().removeAllRanges();
    if (o.fresh) {
      o.el.remove();
      const f = c.frames.find((g) => g.key === o.k);
      if (v && !(await w.insertHtml(o.k, o.fresh.path, o.fresh.node, textShape(v, o.fresh.width), false, "Text")) && !f.source) c.say(`At ${f.width} only`);
      return;
    }
    if (v === o.was) return;
    if (!v) return w.deleteLayer(o.k, o.path, o.node);
    w.textLayer(o.k, o.path, o.node, v);
  }

  // Text mode, a press on a page: a click opens a box at the place an insert there gets (inside the
  // stop under the pointer when it takes children, else right after it), a drag one that wide.
  function start(e) {
    const frame = e.target.closest?.(".frame");
    const f = frame && e.target.closest(".frame__hit") && c.frameRefs[frame.dataset.key];
    const hit = f?.pick(e.clientX, e.clientY);
    const path = hit?.path.slice(0, hit.levels.at(-1) ?? hit.path.length);
    if (c.design && !(path?.length >= 2)) return c.say("Text goes in a frame");
    if (!hit) return;
    const k = frame.dataset.key, a = f.local(e.clientX, e.clientY);
    const up = (m) => {
      removeEventListener("pointerup", up);
      const dx = Math.abs(f.local(m.clientX, m.clientY)[0] - a[0]);
      const width = Math.abs(m.clientX - e.clientX) >= 3 ? Math.max(1, Math.round(dx)) : null;
      const target = f.resolve(path), node = f.nodeAt(path), el = target.ownerDocument.createElement("p");
      if (TEXT.has(target.localName) || VOID.has(target.localName) || textOf(target)) target.after(el);
      else target.insertBefore(el, [...target.children].find((x, i, l) => l.slice(i).every((y) => TAIL.has(y.localName))) ?? null);
      if (width) el.style.width = `${width}px`;
      begin({ k, el, attr: null, fresh: { path, node, width } }, null);
    };
    addEventListener("pointerup", up);
  }

  // A double click on the selected element, a text alone under the pointer: typed in, the caret there.
  function dbl(e) {
    const s = c.selection, f = s && c.frameRefs[s.key];
    if (!f || open || c.selectedAll.length > 1 || !e.target.closest?.(".frame__hit")) return;
    const el = f.resolve(s.path), [x, y] = f.local(e.clientX, e.clientY), r = el?.getBoundingClientRect();
    if (!typable(el) || x < r.left || x > r.right || y < r.top || y > r.bottom) return;
    begin({ k: s.key, el, path: [...s.path], node: f.nodeAt(s.path), was: textOf(el), attr: el.getAttribute("style") }, [e.clientX, e.clientY]);
  }

  return { start, dbl, finish, get open() { return !!open; } };
}
