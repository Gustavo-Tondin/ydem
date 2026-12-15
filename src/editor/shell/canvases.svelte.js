import { library } from "../features/components/index.js";

// The canvases themselves (D13, canvas-lista.html): `list` the canvases and the pages on none, bound
// to the Canvas with `file`, the one on screen. `+` names a new one, a double click renames, the right
// button on a page of Layers moves, copies or takes it off, and a page on no canvas goes on one.
// `c`: {canvas, editing}, as the App has them now.
export class Canvases {
  list = $state({ canvases: [], outside: [] });
  file = $state();
  current = $derived(this.list.canvases.find((c) => c.file === this.file));
  naming = $state(null); // {file (null: a new one), value, then?: {src, move}} while typed
  picked = $state([]);
  carry = $state.raw(null); // {srcs, op: "move" | "add", x, y, on, to: canvas, copy}
  #anchor = null;
  #c;
  constructor(c) {
    this.#c = c;
  }
  canvasEdit = async (edit) => {
    const r = await window.bridge.editCanvases(edit);
    if (r.error) this.#c.canvas.say(r.error);
    else if (r.moved) this.#c.canvas.say(`${r.moved.from ?? "The canvas"} moved to ${r.moved.created}`);
    return r;
  };
  // `src`: a page, or several (one write per canvas, so one undo step).
  pageOp = (op, src, c) => this.canvasEdit(op === "move" ? { op, file: this.file, to: c.file, src } : { op, file: c.file, src })
    .then((r) => r.error || r.moved || this.#c.canvas.say(`${[src].flat().length > 1 ? `${src.length} pages` : src} ${{ move: "moved to", add: "added to", remove: "taken off" }[op]} ${c.name}`));
  // Not on a canvas: a click picks a page, Shift the range from the last one, Ctrl one more or one
  // less; the right button, the + and a drag take the picked ones when the row is one of them.
  pick = (src, e) => {
    const all = this.list.outside, at = all.indexOf(src), from = Math.max(0, all.indexOf(this.#anchor));
    if (e.shiftKey && this.#anchor) return (this.picked = all.slice(Math.min(from, at), Math.max(from, at) + 1));
    this.#anchor = src;
    this.picked = e.ctrlKey || e.metaKey ? (this.picked.includes(src) ? this.picked.filter((s) => s !== src) : [...this.picked, src]) : [src];
  };
  group = (src) => (this.picked.includes(src) ? this.picked.filter((s) => this.list.outside.includes(s)) : [src]);
  // A page dragged onto a canvas of the list (D13; canvas-lista.html, 3): from Layers it moves
  // there, with Ctrl a copy; from Not on a canvas, it and the picked ones go on it. Past 4 px the
  // row follows (the panel holds the pointer, so the click after it lands on none); a canvas
  // that has one of them already takes none. Esc drops nothing.
  carryDown = (e, srcs, op) => {
    if (e.button === 0 && this.#c.editing) this.carry = { srcs, op, x: e.clientX, y: e.clientY, on: false, to: null, copy: false };
  };
  carryMove = (e) => {
    const carry = this.carry;
    if (!carry || (!carry.on && Math.hypot(e.clientX - carry.x, e.clientY - carry.y) < 4)) return;
    if (!carry.on) e.currentTarget.setPointerCapture(e.pointerId);
    const file = document.elementFromPoint(e.clientX, e.clientY)?.closest(".panel__row--canvas")?.dataset.file;
    const to = this.list.canvases.find((c) => c.file === file && !c.design && !carry.srcs.some((s) => c.pages.includes(s)));
    this.carry = { ...carry, on: true, to, copy: e.ctrlKey || e.metaKey };
  };
  carryUp = () => {
    const c = this.carry;
    this.carry = null;
    if (c?.on && c.to) this.pageOp(c.op === "move" && !c.copy ? "move" : "add", c.op === "move" ? c.srcs[0] : c.srcs, c.to);
  };
  carryKey = (e) => {
    if (!this.carry?.on) return;
    if (e.key === "Escape") e.stopPropagation(), (this.carry = null);
    else if (e.key === "Control" || e.key === "Meta") this.carry = { ...this.carry, copy: e.type === "keydown" };
  };
  carryLabel = (c) => `${this.carry.op === "add" ? "Add" : this.carry.copy ? "Copy" : "Move"} to ${c.name}`;
  nameCanvas = (c, then = null) => {
    let n = this.list.canvases.length + 1;
    while (this.list.canvases.some((x) => x.name === `canvas-${n}`)) n++;
    this.naming = c ? { file: c.file, value: c.name } : { file: null, value: `canvas-${n}`, then };
  };
  nameDone = async (value) => {
    const n = this.naming;
    this.naming = null;
    if (!n || !value.trim() || (n.file && value === n.value)) return;
    // The + makes a design canvas (D9 of the CL), a page's New canvas… one of breakpoints; a design
    // canvas's name is its <title>.
    const drawing = n.file ? this.list.canvases.find((c) => c.file === n.file)?.design : !n.then;
    const r = drawing ? await this.#designEdit(n.file ? { page: n.file, op: "title", value: value.trim() } : { op: "create", name: value })
      : await this.canvasEdit(n.file ? { op: "rename", file: n.file, name: value } : { op: "create", name: value });
    if (r.error) return;
    if (drawing) return n.file || this.#c.canvas.open(r.file);
    if (n.file === this.file) this.#c.canvas.open(r.file);
    if (n.then) this.pageOp(n.then.move ? "move" : "add", n.then.src, { file: r.file, name: r.file.split("/").pop().slice(0, -5) });
  };
  #designEdit = async (edit) => {
    const r = await (edit.page ? window.bridge.editHtml(edit) : window.bridge.editDesign(edit));
    if (r.error) this.#c.canvas.say(r.error);
    return r;
  };
  // The canvases a page can go to: those without it, then a new one.
  #targets = (src, op) => [...this.list.canvases.filter((c) => !c.reserved && !c.design && ![src].flat().some((s) => c.pages.includes(s))).map((c) => ({ name: c.name, run: () => this.pageOp(op, src, c) })),
    { icon: "plus", name: "New canvas…", divide: true, run: () => this.nameCanvas(null, { src, move: op === "move" }) }];
  pageMenu = (src, e) => this.#c.canvas.actionMenu(e.clientX, e.clientY, src, [
    ...(library.groups.some((g) => g.file === src) ? [] : [{ icon: "copy", name: "Duplicate page", run: () => this.canvasEdit({ op: "duplicate", file: this.file, src }) }]),
    { icon: "arrow-right", name: "Move to canvas", items: this.#targets(src, "move"), divide: true },
    { icon: "copy", name: "Copy to canvas", items: this.#targets(src, "add") },
    { icon: "minus", name: `Remove from ${this.current?.name}`, divide: true, run: () => this.pageOp("remove", src, this.current) },
  ]);
  outsideMenu = (src, e) => {
    if (!this.picked.includes(src)) (this.picked = [src]), (this.#anchor = src);
    const srcs = this.group(src);
    this.#c.canvas.actionMenu(e.clientX, e.clientY, srcs.length > 1 ? `${srcs.length} pages` : src, [{ icon: "plus", name: "Add to canvas", items: this.#targets(srcs, "add") }]);
  };
}
