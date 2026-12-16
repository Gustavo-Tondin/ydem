// A page's HTML edited as the editor asks (`editPage` of the document), with what the components
// add: a main's style is its class's, inside an instance nothing moves, goes, comes in nor changes
// tag, what comes into a main becomes a part, and a main's change of shape reaches its instances.
import { editPage, isPageOp, slot } from "../document/index.js";
import { readText, resolveInside } from "../kit/index.js";
import { editDesign, isDesign } from "../design/index.js";
import { componentStyle } from "./main-style.js";
import { partify } from "./create.js";
import { SHEET, isGroup, mainBlocks, syncPages } from "./group.js";
import { locked } from "./instances.js";

// {page, op, …} (an op of editPage) or {page, op: "batch", edits: [{op, …}]}: `spec(source)` the
// page's breakpoints; `variation` {page, path, …} the one made in place, edited as a main.
// → {writes: [{file, text}], reply: {path, shift?} | {all: [{path, shift?}]}} for one undo step.
export function pageEdit(root, { page, op, ...edit }, { spec, variation = null }) {
  const edits = op === "batch" ? edit.edits : [{ op, ...edit }];
  if (!page.endsWith(".html") || !resolveInside(root, page) || !edits.every((e) => isPageOp(e.op))) throw new Error(`cannot edit ${page} with "${op}"`);
  const reply = (all) => (op === "batch" ? { all } : all[0]);
  const group = isGroup(page);
  // The main of a component (a page of the Components canvas): its style is its class's (D16).
  if (group && edits.every((e) => e.op === "style")) {
    let w;
    for (const e of edits) w = componentStyle(root, { ...e, page, css: w?.text }); // all or nothing
    return { writes: [{ file: w.file, text: w.text }], reply: reply(edits.map((e) => ({ path: e.path }))) };
  }
  const html = readText(root, page);
  // Inside an instance: it hides, takes values of its own and its text; a change of shape is the component's (D6).
  const blocks = mainBlocks(root);
  const lock = (t, p, inside) => {
    const i = locked(t, p, blocks, { group, inside, open: variation?.page === page ? variation : null });
    if (i) throw new Error(`inside an instance of ${i.block}: change ${i.block} on the Components canvas`);
  };
  const guard = { move: (t, x) => (lock(t, x.from), lock(t, x.to, true)), remove: (t, x) => lock(t, x.path), insert: (t, x) => lock(t, slot(t, x.path, x.after).parent, true), tag: (t, x) => lock(t, x.path, true),
    copy: (t, x) => lock(t, x.path), wrap: (t, x) => x.paths.forEach((p) => lock(t, p)), unwrap: (t, x) => lock(t, x.path, true) };
  // A design canvas has no breakpoint, and its <body> only frames (editDesign).
  let { text, all } = isDesign(page) ? editDesign(html, edits, guard) : editPage(html, edits, { spec: spec(edits.find((e) => e.source != null)?.source), guard });
  const writes = [];
  // Inside a main (the Components canvas), what came in becomes a part: its class and rule (D16).
  const parts = text !== html && group && partify(root, page, text);
  if (parts) writes.push({ file: SHEET, text: parts.css }), (text = parts.html);
  // A main's shape changed: its instances on every page follow (D6).
  if (text !== html) writes.push({ file: page, text }, ...(group ? syncPages(root, page, text, parts ? parts.css : undefined) : []));
  return { writes, reply: reply(all) };
}
