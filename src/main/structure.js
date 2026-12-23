// The edits of a project's structure, shared by the window's buttons (IPC) and the MCP's commands:
// the canvases' widths and source (`canvas`), the canvases and the page drawn with the dock's Page
// (`canvases`), the components (`components`), and the commands that name what they change
// (`command`: breakpoint, component, page, rename) and the design canvases' frames (`design`).
// `write([[file, text | undefined]])` writes (the window's
// own: one undo step); `migrated(moved)` hears of a legacy canvas moved in; `made` keeps the pages made
// or renamed; `keep(file)` the canvas the window opens next.
import { nativeImage } from "electron";
import { dirname } from "node:path";
import { CANVAS_DIR, COMPONENTS, hasCanvases, loadCanvas, loadCanvases, migrate, pagesOf, parseCanvas, specsFrom, addPage, addWidth, canvasName, moveTo, newCanvas, placeFrames, removePage, removeWidth, setHeight, setHeld, setRange, setSource, setWidth, tidy, createPage, duplicatePage, pageFile, renamePage } from "../core/canvas/index.js";
import { createComponent, groupFiles, instanceEdit, isGroup, variantEdit } from "../core/components/index.js";
import { DESIGN_DIR, addFrame, designFiles, duplicateFrame, isDesign, loadDesign, moveFrame, newDesign, pasteFrames, removeFrame, renameFrame, sizeFrame, unwrapFrame, wrapFrames } from "../core/design/index.js";
import { lint, locks } from "../core/check/index.js";
import { SHEETS, rebreak, senseIn } from "../core/format/index.js";
import { locate, rebreakPage, rename } from "../core/document/index.js";
import { exists, makeDir, remove, resolveInside, write } from "../core/kit/index.js";
import { render } from "./render.js";

// `writes` written as they are, folders made, undefined deleted; `each(file, text)` after each.
export function writeFiles(root, writes, each = () => {}) {
  for (const [f, text] of writes) {
    if (text === undefined) remove(root, f);
    else makeDir(root, dirname(f)), write(root, f, text);
    each(f, text);
  }
}

export function structure(root, { read, write: put, migrated = () => {}, made = new Set(), port, shown = () => null, keep = () => {} }) {
  // D11: a file with a "block" problem is not written, and one in a sheet locks the folder.
  // `files`: the ones a write changes; none checks the folder alone.
  const writable = (files = []) => {
    const l = locks(lint(root));
    const shut = l.folder ? l.files.find((f) => SHEETS.includes(f)) : files.find((f) => l.files.includes(f));
    if (shut) throw new Error(`view only: ${shut} is not in the format`);
  };
  const write = (writes) => (writable(writes.map(([f]) => f)), put(writes));
  // Every canvas file of the project, the Components one included, as pageSpecs reads them: [{file, html}].
  const canvasTexts = () => [...new Set([...loadCanvases(root).map((c) => c.file), COMPONENTS])]
    .flatMap((file) => { const html = resolveInside(root, file) && read(file); return typeof html === "string" ? [{ file, html }] : []; });
  // The page's breakpoints (pageSpecs); one on no canvas has its source alone.
  const specOf = (page, source) => specsFrom(canvasTexts()).specs.get(page) ?? (source == null ? {} : { widths: [source], source, sense: null });

  // The canvases as `next` leaves them (Map file → text, undefined: gone) with every page whose
  // breakpoints that changes brought along (contract, "rebreak"): its sections keep the page's
  // data-range, or all take `want.sense` (the first breakpoint's sense, Switch to ≥/≤); when its source moves (`want` {src, source}: Make source; or a new widest width
  // would take an unmarked one) every section that shows it marks it and no other marks one; its
  // <style>s go through `rebreakPage` one change at a time: the sense, each new width (a copy of the range
  // that held it: nothing changes on screen), the source, each width gone (a page left on no
  // canvas keeps its source alone); `want.move` [w, to]: w became `to` on every section (its border
  // dragged), the one change. A group's page keeps its Device's breakpoints.
  // → [[file, text]] that differ from the disk, for one undo step.
  const relist = (next, want = {}) => {
    const all = new Map(canvasTexts().map((c) => [c.file, c.html]));
    const specsNow = () => specsFrom([...all].flatMap(([file, html]) => (html === undefined ? [] : [{ file, html }])));
    const before = specsNow().specs;
    for (const [f, t] of next) all.set(f, t);
    const pages = [];
    for (const [src, was] of before) {
      if (isGroup(src)) continue;
      const sections = () => [...all].flatMap(([f, html]) => (html === undefined ? [] : Object.values(Object.groupBy(parseCanvas(html).frames.filter((x) => x.src === src), (x) => x.line)).map((own) => ({ f, own }))));
      const set = ({ f, own }, edit, v) => all.set(f, edit(all.get(f), { line: own[0].line, src }, v));
      const sense = want.src === src && "sense" in want ? want.sense : was.sense;
      for (const s of sections()) if (s.own[0].range !== sense) set(s, setRange, sense);
      const moved = specsNow().specs.get(src);
      const pick = want.src === src && want.source != null;
      const to = pick ? want.source : was.source;
      if (pick || (moved && moved.source !== was.source && moved.widths.includes(was.source)))
        for (const s of sections()) s.own.some((x) => x.width === to) ? set(s, setSource, to) : s.own.some((x) => x.marked) && set(s, setSource, null);
      // Height (H3) is the page's: every section with a width gets the one the page had for it (a section
      // put, copied or moved in, a width added there), or `want.height` [w, h] (the Page section's edit).
      const tall = (w) => (want.src === src && want.height?.[0] === w ? want.height[1] : was.heights?.[want.src === src && want.move?.[1] === w ? want.move[0] : w]) ?? null;
      for (const s of sections()) for (const { width: w, fixed = null } of s.own) if (fixed !== tall(w)) set(s, (html, at, h) => setHeight(html, at, w, h), tall(w));
      const now = specsNow().specs.get(src) ?? { widths: [was.source], source: was.source };
      if (pick && now.source !== to) throw new Error(`${src}: ${to} did not become its source`);
      const ops = want.src === src && want.move ? [{ move: want.move }] : [...(sense !== was.sense ? [{ sense }] : []), ...now.widths.filter((w) => !was.widths.includes(w)).map((w) => ({ add: w })), ...(now.source !== was.source ? [{ source: now.source }] : []),
        ...was.widths.filter((w) => !now.widths.includes(w)).map((w) => ({ remove: w }))];
      const page = ops.length ? read(src) : undefined;
      if (page === undefined) continue;
      let [text, spec] = [page, was];
      for (const op of ops) [text, spec] = [rebreakPage(text, op, spec).text, rebreak([], op, spec).spec];
      if (text !== page) pages.push([src, text]);
    }
    const bad = specsNow().problems[0];
    if (bad) throw new Error(`${bad.file}:${bad.line}: ${bad.text}`);
    return [...[...all].filter(([f, t]) => t !== read(f)), ...pages];
  };

  // The right button on a page of the canvas (D10): a width of its <section> added or taken off,
  // or made the source, through canvas-edit; the watcher redraws the canvas. {op: "move", x, y,
  // ref}: a plate, or a reference image (`ref`), dragged on the canvas; {op: "held", path, state}:
  // an instance held in a state (D23); {op: "sense", sense}: the page's sense switched ("max" ≤,
  // "min" ≥), every <style> of it with it; `sense` with "add": the first breakpoint's, or the page's.
  // {op: "place", places, box}: frames of the section let loose on its background (B1,
  // `placeFrames`); {op: "tidy"}: back in a row.
  const canvasOps = { add: addWidth, remove: removeWidth, source: setSource, sense: (html, at, _, sense) => setRange(html, at, sense), tidy: (html, at) => tidy(html, at) };
  // {op: "width", width, to}: a width's value changed on every section of the page (C2);
  // {op: "height", width, height}: its Height, a number Fixed, null Auto (H3, `pageHeight`).
  const canvas = ({ file, op, line, src, width, x, y, ref, path, state, sense, to, places, box, height }) => {
    writable(src ? [src] : []);
    ({ file } = loadCanvas(root, file));
    const html = read(file);
    if (html === undefined) throw new Error(`the project has no ${file}`);
    if (!["move", "held", "width", "place", "height"].includes(op) && !Object.hasOwn(canvasOps, op)) throw new Error(`no canvas op "${op}"`);
    if (op === "width") return moveWidth(src, width, to);
    if (op === "height") return pageHeight(src, width, height);
    if (sense !== undefined || op === "sense") {
      if (op !== "add" && op !== "sense") throw new Error(`no sense with "${op}"`);
      if (sense !== "max" && sense !== "min") throw new Error(`sense is max (≤) or min (≥), not ${JSON.stringify(sense)}`);
      if (isGroup(src)) throw new Error(`${src} keeps its Device's breakpoints`);
      const was = specOf(src);
      const now = was.widths?.length > 1 && senseIn(was);
      if (op === "add" && now !== false && now !== sense) throw new Error(`${src} has its breakpoints ${now === "min" ? "≥" : now === "max" ? "≤" : "both ways"}: switch its sense first`);
    }
    if (op === "place" && !(Array.isArray(places) && places.every((p) => Array.isArray(p) && p.length === 3) && (box == null || (Array.isArray(box) && box.length === 4)))) throw new Error("op place takes places [[width, x, y]] and box [x, y, w, h]");
    const text = op === "move" ? moveTo(html, { line, src, ref: !!ref }, x, y) : op === "place" ? placeFrames(html, { line, src }, places, box) : op === "held" ? setHeld(html, { line, src }, path, state) : canvasOps[op](html, { line, src }, width, sense);
    write(relist(new Map([[file, text]]), op === "source" ? { src, source: width } : sense !== undefined ? { src, sense } : {}));
    return {};
  };

  // Width `width` of page `src` becomes `to` on every section that has it, in every canvas, the
  // page's <style>s with it (`rebreak` move), one undo step. It stays between its neighbours.
  const moveWidth = (src, width, to) => {
    writable([src]);
    if (!Number.isInteger(to)) throw new Error(`bad width "${to}" (200-3840)`);
    if (isGroup(src)) throw new Error(`${src} keeps its Device's breakpoints`);
    const { widths = [] } = specOf(src), list = widths.toSorted((a, b) => a - b), i = list.indexOf(width);
    if (i < 0) throw new Error(`${src} has no ${width}`);
    if (!(to > (list[i - 1] ?? 199) && to < (list[i + 1] ?? 3841))) throw new Error(`${to} is not between ${list[i - 1] ?? 200} and ${list[i + 1] ?? 3840}: ${width}'s neighbours`);
    const next = new Map();
    for (const { file, html } of canvasTexts()) {
      let text = html;
      for (const own of Object.values(Object.groupBy(parseCanvas(html).frames.filter((f) => f.src === src), (f) => f.line)))
        if (own.some((f) => f.width === width)) text = setWidth(text, { line: own[0].line, src }, width, to);
      if (text !== html) next.set(file, text);
    }
    // A section the edit could not reach (two of the page on one line) would leave `width` behind.
    const after = specsFrom(canvasTexts().map((c) => ({ file: c.file, html: next.get(c.file) ?? c.html }))).specs.get(src);
    if (!after?.widths.includes(to) || after.widths.includes(width)) throw new Error(`${src}: ${width} did not become ${to} on every canvas`);
    write(relist(next, { src, move: [width, to] }));
    return {};
  };

  // Width `width` of page `src` takes Height `height` (H3: a number Fixed, null Auto) on every
  // section that has it, in every canvas (`relist`), one undo step; the page's file does not change.
  const pageHeight = (src, width, height = null) => {
    writable();
    if (height != null && (!Number.isInteger(height) || height < 100 || height > 16000)) throw new Error(`bad height "${height}" (100-16000)`);
    if (!specOf(src).widths?.includes(width)) throw new Error(`${src} has no ${width}`);
    write(relist(new Map(), { src, height: [width, height] }));
    return {};
  };

  // The canvases themselves (D13): {op: "create", name} (an empty canvas, D6) → {file}; {op:
  // "rename", file, name} → {file}; {op: "add" | "remove", file, src} (a page put on canvas `file`
  // or taken off); {op: "move", file, to, src} (taken off `file`, put on `to`); {op: "page", file,
  // name, width, x, y} (D26: the page and its frame); {op: "duplicate", file, src} (B3: `<src>-copy.html`
  // beside it, `duplicatePage`; `from`, x, y: a page of canvas `from` copied onto `file` there,
  // Ctrl+V) → {file: the copy}. Only files in CANVAS_DIR; every text is made
  // before the first write. A folder with its canvas still in `.canvas.html` (no canvas in
  // CANVAS_DIR) has it moved in first (`migrate`), so no canvas made hides it. → {file, moved}.
  const canvases = (edit) => {
    let { op, file, to, name, src } = edit;
    writable();
    if (op === "page") pageFile(root, edit); // a bad name or width before the legacy canvas moves
    const moved = hasCanvases(root) ? null : migrate(root);
    if (moved) {
      migrated(moved);
      [file, to] = [file, to].map((f) => (f === ".canvas.html" ? moved.created : f));
    }
    const own = (f) => {
      const c = loadCanvas(root, f);
      if (c.file === COMPONENTS) throw new Error("the Components canvas holds the components only");
      if (!c.file.startsWith(`${CANVAS_DIR}/`)) throw new Error(`${c.file} is not in ${CANVAS_DIR}/`);
      return c.file;
    };
    const fresh = (n) => {
      const f = `${CANVAS_DIR}/${canvasName(n)}.html`;
      if (f === COMPONENTS) throw new Error(`"${canvasName(n)}" is the Components canvas's name`);
      if (exists(root, f)) throw new Error(`a canvas ${canvasName(n)} exists already`);
      return f;
    };
    // `src`: one page or several, each canvas written once (one undo step).
    const srcs = [src].flat();
    const pages = () => {
      const all = pagesOf(root), no = srcs.find((s) => !all.includes(s));
      if (no !== undefined || !srcs.length) throw new Error(`no page ${no ?? ""}`);
      return srcs;
    };
    // A reference's width, for the new page to clear it: the image's (PNG or JPEG), else a desktop's.
    const refWidth = (image) => nativeImage.createFromPath(resolveInside(root, image) ?? "").getSize().width || 1440;
    // `from`: the canvas a moved page leaves; its frames go along (widths and marked source), so
    // the page's list stays and no breakpoint loses its values.
    const add = (f, from = null) => pages().reduce((html, page) => like(html, page, from, page), read(own(f)));
    // Page `page` on canvas text `html` with the frames `src` has on canvas `from` (`at` as addPage's).
    const like = (html, page, from, src, at = null) => {
      const old = from ? parseCanvas(read(own(from))).frames.filter((x) => x.src === src) : [];
      if (!old.length) return addPage(html, page, refWidth, undefined, at);
      let out = addPage(html, page, refWidth, [...new Set(old.map((x) => x.width))].join(" "), at);
      const [mark, range] = [old.find((x) => x.marked), old.find((x) => x.range)?.range];
      const sec = () => ({ line: parseCanvas(out).frames.find((x) => x.src === page).line, src: page });
      if (mark) out = setSource(out, sec(), mark.width);
      return range ? setRange(out, sec(), range) : out;
    };
    const copied = () => {
      const [page] = duplicatePage(root, null, pages()[0]);
      return [page, { file: own(file), text: like(read(own(file)), page.file, edit.from, src, { x: Math.round(edit.x), y: Math.round(edit.y) }) }];
    };
    const remove = (f) => srcs.reduce(removePage, read(own(f)));
    const writes = op === "create" ? [[fresh(name), newCanvas(name)]]
      : op === "rename" ? [[fresh(name), read(own(file))], [own(file), undefined]]
      : op === "add" ? [[own(file), add(file)]]
      : op === "remove" ? [[own(file), remove(file)]]
      : op === "move" ? [[own(to), add(to, file)], [own(file), remove(file)]]
      : op === "page" || op === "duplicate" ? (op === "page" ? createPage(root, { file: own(file), text: read(own(file)) }, edit) : edit.from ? copied() : duplicatePage(root, { file: own(file), text: read(own(file)) }, pages()[0], refWidth))
        .map((w) => (made.add(w.file), [w.file, w.text]))
      : (() => { throw new Error(`no canvas op "${op}"`); })();
    write(relist(new Map(writes)));
    return { file: writes[0][0], moved };
  };

  // The components (D16): Create component from the selection (the page, components.css, the
  // group's page and the Components canvas) → {path, main: {file, path}}; the variations
  // (`variant-*`, `variantEdit`) and the instances (`instance-*`, `instanceEdit`).
  const components = ({ op, ...e }) => {
    writable();
    if (e.page && !resolveInside(root, e.page)) throw new Error(`no page ${e.page}`);
    if (op !== "create" && !op?.startsWith("variant-") && !op?.startsWith("instance-")) throw new Error(`no component op "${op}"`);
    const { writes, ...r } = op === "create" ? createComponent(root, e) : op.startsWith("variant-") ? variantEdit(root, op.slice(8), e) : instanceEdit(root, op.slice(9), e);
    write(writes.map((w) => [w.file, w.text]));
    return r;
  };

  // A design canvas (CL, docs/formato.md › "Canvas de desenho"), one undo step each: {op: "create",
  // name, lang?} (an empty one in DESIGN_DIR) → {file}; on canvas `file`, {op: "add", name, x, y, w,
  // h?}, and on its frame at `path` ([1, i], framesOf's) {op: "move", x, y}, {op: "size", w?, h?} (h
  // null: Fit content), {op: "rename", name}, {op: "duplicate", x?, y?}, {op: "remove"},
  // {op: "paste", items, at} (Ctrl+V, `pasteFrames` → paths too), {op: "unwrap"} (→ paths too: the frames it held); {op: "wrap", paths, heights?} → {file, path}.
  // What goes inside a frame is the edit-html of the file (pageEdit → editDesign).
  const frameOps = {
    add: (html, e) => addFrame(html, e), move: (html, e) => moveFrame(html, e.path, e.x, e.y), size: (html, e) => sizeFrame(html, e.path, e),
    rename: (html, e) => renameFrame(html, e.path, e.name), duplicate: (html, e) => duplicateFrame(html, e.path, e.x == null ? null : [e.x, e.y]), remove: (html, e) => removeFrame(html, e.path),
    paste: (html, e) => pasteFrames(html, e.items, e.at),
    wrap: (html, e) => wrapFrames(html, e.paths, e.heights), unwrap: (html, e) => unwrapFrame(html, e.path),
  };
  const design = ({ op, file, ...e }) => {
    writable();
    if (op === "create") {
      const f = `${DESIGN_DIR}/${canvasName(e.name)}.html`;
      if (exists(root, f)) throw new Error(`a design canvas ${canvasName(e.name)} exists already`);
      if (!resolveInside(root, f)) throw new Error(`${DESIGN_DIR} leads outside the project`);
      write([[f, newDesign(String(e.name).trim(), e.lang)]]);
      return { file: f };
    }
    if (!Object.hasOwn(frameOps, op)) throw new Error(`no design op "${op}"`);
    if (!isDesign(String(file))) throw new Error(`${file} is not a design canvas (${DESIGN_DIR}/<name>.html)`);
    loadDesign(root, file); // one the folder lists, else an error naming them
    const r = frameOps[op](read(file), e);
    write([[file, r.text]]);
    return { file, path: r.path, ...(r.paths && { paths: r.paths }) };
  };

  // The commands of the MCP: what they change by name, resolved here to what the button sends.
  const named = (page) => {
    if (typeof page !== "string" || !page.endsWith(".html") || !pagesOf(root).includes(page)) throw new Error(`unknown page "${page}"; pages: ${pagesOf(root).join(", ") || "none"}`);
    return page;
  };
  // The sections that show `page`, the canvas on screen first: [{file, line, widths}].
  const sections = (page) => [...new Set([shown(), ...canvasTexts().map((c) => c.file)].filter(Boolean))].flatMap((file) => {
    const html = read(file);
    return html === undefined ? [] : Object.values(Object.groupBy(parseCanvas(html).frames.filter((f) => f.src === page), (f) => f.line))
      .map((own) => ({ file, line: own[0].line, widths: own.map((f) => f.width) }));
  });
  const commands = {
    // A breakpoint of the page (its widths on every canvas): `add` on the first section that shows
    // it (`sense`: the first one's), `remove` from every section that has it, `source` on one that
    // has it; `sense` the page's, switched (no width); `move` its value to `to` everywhere.
    breakpoint: ({ page, width, op, sense, to, height }) => {
      named(page);
      if (!["add", "remove", "source", "sense", "move", "height"].includes(op)) throw new Error(`op is add, remove, source, sense, move or height, not ${JSON.stringify(op)}`);
      const all = sections(page);
      if (!all.length) throw new Error(`${page} is on no canvas: put it on one first`);
      const has = () => sections(page).find((s) => s.widths.includes(width));
      const go = (s) => canvas({ file: s.file, op, line: s.line, src: page, width, sense });
      if (op !== "sense" && !Number.isInteger(width)) throw new Error(`op ${op} takes a width`);
      if (op === "move" && !Number.isInteger(to)) throw new Error("op move takes the new width in `to`");
      if (op === "sense") go(all[0]);
      else if (op === "move") moveWidth(page, width, to);
      else if (op === "height") pageHeight(page, width, height ?? null);
      else if (op === "add") {
        if (has()) throw new Error(`${page} has ${width} already`);
        go(all[0]);
      } else if (!has()) throw new Error(`${page} has no ${width}; its widths: ${[...new Set(all.flatMap((s) => s.widths))].sort((a, b) => b - a).join(" ")}`);
      else if (op === "source") go(has());
      else for (let s = has(); s; s = has()) go(s);
      return { page, ...specOf(page) };
    },
    // Create component from the element at `path` (child indices from <html>, the <style> counted)
    // or the one `selector` matches, rendered at the page's source width.
    component: async ({ page, selector, path, name, group }) => {
      named(page);
      if ((selector === undefined) === (path === undefined)) throw new Error("pass selector or path, one of them");
      const { source = 1440 } = specOf(page);
      let el;
      if (selector !== undefined)
        ({ path, ...el } = await render(`http://127.0.0.1:${port}/project/${encodeURI(page)}`, source, (r) => r.run("path", { selector })));
      if (!Array.isArray(path) || !path.every((i) => Number.isInteger(i) && i >= 0)) throw new Error(`bad path ${JSON.stringify(path)} (child indices from <html>)`);
      return { name, ...components({ op: "create", page, path, el, name, group, source }) };
    },
    // A layer renamed, as a double click on its row (F2): the data-name of the element at `path` or
    // the one `selector` matches (rendered at the page's source width). With `page` and neither, the
    // page's file (`renamePage`: its frames and the links to it follow); with `canvas` (its name or
    // file), a canvas of breakpoints, as a double click on its row.
    rename: async ({ page, selector, path, canvas: c, name }) => {
      if ((page === undefined) === (c === undefined)) throw new Error("pass page or canvas, one of them");
      if (c !== undefined) {
        const list = loadCanvases(root), hit = list.find((x) => x.name === c || x.file === c);
        if (!hit) throw new Error(`no canvas ${c}; canvases: ${list.map((x) => x.name).join(", ")}`);
        const { file } = canvases({ op: "rename", file: hit.file, name });
        if (hit.file === shown()) keep(file);
        return { canvas: file, from: hit.file };
      }
      if (selector === undefined && path === undefined) {
        named(page);
        const pages = [...pagesOf(root), ...groupFiles(root), ...designFiles(root)].map((file) => ({ file, html: read(file) }));
        const { file, writes } = renamePage(root, { pages, canvases: canvasTexts() }, page, name);
        made.add(page).add(file); // so Ctrl+Z may give the old file back and take the new one
        write(writes);
        return { page: file, from: page, files: writes.length - 2 };
      }
      if (!(isGroup(page) && typeof read(page) === "string")) named(page); // a group page of the Components canvas too
      if (selector !== undefined && path !== undefined) throw new Error("pass selector or path, one of them");
      let el;
      if (selector !== undefined)
        ({ path, ...el } = await render(`http://127.0.0.1:${port}/project/${encodeURI(page)}`, specOf(page).source ?? 1440, (r) => r.run("path", { selector })));
      if (!Array.isArray(path) || !path.every((i) => Number.isInteger(i) && i >= 0)) throw new Error(`bad path ${JSON.stringify(path)} (child indices from <html>)`);
      writable([page]);
      const html = read(page);
      if (el) locate(html, path, el);
      write([[page, rename(html, path, name).text]]);
      return { page, path, name: String(name).trim().replace(/\s+/g, " ") };
    },
    // A new page with the dock's Page: `name`.html at the root, `width` wide, on canvas `canvas`
    // (its name or file; the one on screen, else the first) to the right of what is on it.
    // `duplicate`: that page copied instead (Duplicate page, B3), on the canvas given or one that
    // shows it (the one on screen first).
    page: ({ name, width = 1440, canvas: c, duplicate }) => {
      const list = loadCanvases(root).filter((x) => x.file.startsWith(`${CANVAS_DIR}/`) && x.file !== COMPONENTS);
      if (duplicate !== undefined) {
        named(duplicate);
        const on = list.filter((x) => (c === undefined || x.name === c || x.file === c) && x.frames.some((f) => f.src === duplicate)).sort((a) => (a.file === shown() ? -1 : 0));
        if (!on.length) throw new Error(`${duplicate} is on no canvas${c === undefined ? "" : ` ${c}`}: put it on one first`);
        const r = canvases({ op: "duplicate", file: on[0].file, src: duplicate });
        const f = parseCanvas(read(on[0].file)).frames.find((x) => x.src === r.file);
        return { page: r.file, canvas: on[0].file, x: f.ox, y: f.oy };
      }
      if (typeof name !== "string") throw new Error("pass name (a new page) or duplicate (a page to copy)");
      const pick = c === undefined ? list.find((x) => x.file === shown()) ?? list[0] : list.find((x) => x.name === c || x.file === c);
      if (c !== undefined && !pick) throw new Error(`no canvas ${c}; canvases: ${list.map((x) => x.name).join(", ") || "none"}`);
      const { frames } = pick ?? loadCanvas(root);
      const x = frames.length ? Math.max(...frames.map((f) => Math.max(f.x + f.width, f.ox + (f.size?.[0] ?? 0)))) + 160 : 0;
      const y = frames.length ? Math.min(...frames.map((f) => f.y)) : 0;
      const r = canvases({ op: "page", file: pick?.file ?? ".canvas.html", name, width, x, y });
      return { page: r.file, canvas: pick?.file ?? r.moved?.created, x, y, ...(r.moved && { moved: r.moved }) };
    },
  };
  const command = (name, input) => {
    if (!Object.hasOwn(commands, name)) throw new Error(`no command ${name}`);
    return commands[name](input);
  };
  return { writable, canvasTexts, specOf, canvas, canvases, components, design, command };
}
