const { contextBridge, ipcRenderer } = require("electron");

// The editor's only way to the main. Paths are child-element indices from <html>, the element's
// <style> counted (decision 2); `el` is {tag, classes} of the live DOM there, checked against the
// file. A write that fails answers {error} and leaves the disk as it was.
contextBridge.exposeInMainWorld("bridge", {
  // getCanvas(file?) → {name, file, frames: [{src, width, x, y, line, section, source}], refs:
  // [{src, x, y, line}], warnings}: canvas `file`, else the one kept for the folder, else the default.
  // getCanvases() → {canvases: [{name, file, pages}], outside: [pages on no canvas]}.
  getCanvas: (file) => ipcRenderer.invoke("get-canvas", file),
  getCanvases: () => ipcRenderer.invoke("get-canvases"),
  // getInfo() → {name: the app's, project: the folder's name, radius: the window's corner in px, or null,
  // buttons: {left, right} of "minimize" | "maximize" | "close", as the desktop places them}.
  getInfo: () => ipcRenderer.invoke("get-info"),
  // getUi() → {left?, right?, split?, vars?} kept in the app's ui.json; setUi({left, right, split, vars}) → undefined.
  getUi: () => ipcRenderer.invoke("get-ui"),
  setUi: (ui) => ipcRenderer.invoke("set-ui", ui),
  // getAccess() → {access: "edit" | "read", count, locked}: "read" when a sheet has a blocking problem
  // (D11), else "edit"; `count` the lint's problems, `locked` the files with a blocking one (a write
  // to one answers "view only: <file> is not in the format"). Read again at every call.
  getAccess: () => ipcRenderer.invoke("get-access"),
  // convert() → {copy: folder, name, frames: page × width pairs compared, same: how many without a
  // pixel of difference, worst: {page, width, share: % of its pixels} | null, lint: the copy's
  // problems, losses: [{kind, what, why}]} | {canceled} | {error}: the folder converted into the
  // format in a new folder the user picks (the original stays). convertHere() → the same with
  // {here: true} | {error}: the folder itself converted, its original kept in .<app>/original.
  // openCopy(): that copy (or the folder, converted) opens in this window.
  convert: () => ipcRenderer.invoke("convert"),
  convertHere: () => ipcRenderer.invoke("convert-here"),
  openCopy: () => ipcRenderer.invoke("open-copy"),
  // Export (the folder as a plain site): exportTarget(change) → {path, shown} | null, the new folder
  // it goes to (beside the folder; change: a place the user picks); exportFolder() → {site, name,
  // frames, same, worst: {page, width, share} | null} | {error}; showFolder("project" | "site").
  exportTarget: (change) => ipcRenderer.invoke("export-target", change),
  exportFolder: () => ipcRenderer.invoke("export"),
  showFolder: (which) => ipcRenderer.invoke("show-folder", which),
  // plain({page, path, el, copy?}) → {html, css} | {error}: the element as Export writes it and
  // the CSS it needs (Code tab); copy "html" | "css" also puts that one on the clipboard.
  plain: (call) => ipcRenderer.invoke("plain", call),
  // exportShots({page, width, selector, name, path, el, rows: [{format: "png" | "jpeg" | "webp" |
  // "pdf" | "html" | "svg", scale}]}) → {files, dir} | {canceled} | {error}: one file per row, in a
  // folder the user picks (Export of the selection).
  exportShots: (call) => ipcRenderer.invoke("export-shots", call),
  // The tabs of the window: getTabs() → [{id, name, path, here: this view's}], the open projects; onTabs(cb): cb(them)
  // when one opens, closes or moves, and when a tab comes to the front. tab("activate" | "close", id),
  // tab("home"). openFolder(path?): that folder in a tab, without a path the one a dialog asks for.
  // getRecents() → [{name, path, opened: ms}], the last opened first. getThumb(path) → its picture as a
  // data: URL, or null; onThumb(cb): cb(path) when one was taken again. newProject(): an empty project in a
  // new folder a dialog asks for, in a tab. recent("show" | "remove", path): in the file manager, off the list.
  getTabs: () => ipcRenderer.invoke("get-tabs"),
  onTabs: (cb) => ipcRenderer.on("tabs", (_event, tabs) => cb(tabs)),
  tab: (action, id) => ipcRenderer.send("tab", action, id),
  openFolder: (path) => ipcRenderer.invoke("open-folder", path),
  getRecents: () => ipcRenderer.invoke("get-recents"),
  getThumb: (path) => ipcRenderer.invoke("get-thumb", path),
  onThumb: (cb) => ipcRenderer.on("thumb", (_event, path) => cb(path)),
  newProject: () => ipcRenderer.invoke("new-project"),
  recent: (action, path) => ipcRenderer.invoke("recent", action, path),
  // getUpdates() → {version: the app's, can: this copy can swap itself, daily: it looks for a new
  // version once a day, found: {version, step: "available" | "downloading" | "ready" | "failed",
  // percent} | null}; onUpdates(cb): cb(them) at each change. update("download" | "restart" |
  // "later"), update("daily", on).
  getUpdates: () => ipcRenderer.invoke("get-updates"),
  onUpdates: (cb) => ipcRenderer.on("updates", (_event, updates) => cb(updates)),
  update: (action, on) => ipcRenderer.send("update", action, on),
  // capture() → {width, height, data: BGRA bytes}: this window as it is on screen (the picker's dropper).
  capture: () => ipcRenderer.invoke("capture"),
  // windowAction("close" | "minimize" | "maximize").
  windowAction: (action) => ipcRenderer.send("window", action),
  // onShow(cb): cb({src, width?, file}) when the MCP's `show` asks for a page (of canvas `file`).
  onShow: (cb) => ipcRenderer.on("show", (_event, frame) => cb(frame)),
  // onBusy(start, end): an MCP call on a page; start({id, src, width?}) marks its frames and
  // returns their keys; end(id) when it answers.
  onBusy: (start, end) => {
    ipcRenderer.on("busy", (_event, call) => ipcRenderer.send("busy-marked", call.id, start(call)));
    ipcRenderer.on("idle", (_event, id) => end(id));
  },
  // inspect({page, width, selector, path?, el?}) → {count, groups, own?}, from a fresh
  // render of the saved page at `width`: `groups` as the main's matchedRules (each {inherited, from,
  // origin: "rule" | "own" | "style-attribute", conditions: ["@media …"], selector, rule, where:
  // "file:line", level, decls: [{name, value, important, status, longhands, lost, computed?}]};
  // "own" is the `:scope` rule of an element's <style>, its `conditions` only its @media). With
  // `path`: `own` {form: "scope" | "attr" | "none", decls: [{name,
  // value}]} | {error} (its own CSS from the file, each value the width-value text).
  inspect: (sel) => ipcRenderer.invoke("inspect", sel),
  // forceState({src, path, state}): a pseudo-class (":hover") forced on screen on the element at
  // `path` of every frame of page `src`; state null takes it off (D23).
  forceState: (call) => ipcRenderer.invoke("force-state", call),
  // own({page, paths}) → [{form, decls} | {error}], the own CSS of each element, from the file.
  own: (call) => ipcRenderer.invoke("own", call),
  // setStyle({where: "file:line", selector: a rule of variables (":root", ':root, [data-c="m"]',
  // '[data-c="m"]'), prop, value, media?}) → undefined:
  // a token, the only write into a stylesheet ("" removes it; any other selector is refused).
  setStyle: (edit) => ipcRenderer.invoke("set-style", edit),
  // The Styles of styles.css (D17): styles() → [{name, kind, decls, line, used, pages}];
  // editStyles({op: "create"|"apply"|"detach"|"set"|"rename"|"drop", …}) → {path, shift} | {error}:
  // every file it changes in one undo step (src/core/sheets/styles.js).
  styles: () => ipcRenderer.invoke("styles"),
  editStyles: (edit) => ipcRenderer.invoke("edit-styles", edit),
  // Organize (src/core/organize/organize.js): organize() → [{id, kind: "link"|"token"|"style"|"component",
  // icon, value, name, token?, places: [{file, path, line, layer, prop?}]}]; editOrganize({id, name})
  // → {} | {error}: one proposal accepted, every file it changes in one undo step.
  organize: () => ipcRenderer.invoke("organize"),
  editOrganize: (edit) => ipcRenderer.invoke("edit-organize", edit),
  // The variables in collections (D20): modes() → {collections: [{name, modes: [{name, base,
  // selector, line}], vars: [{name, values: {mode: {value, line}}}]}], used: {"c=m": containers}};
  // editModes({op: "set"|"variable"|"collection"|"mode"|"rename"|"default"|"drop"|"element", …})
  // → {} | {error}: every file it changes in one undo step (src/core/tokens/modes.js).
  // The components (D16): components() → {groups: [{name, file, components: [{name, path, text,
  // instances, pages}]}], loose: [{name, instances, pages}]}; editComponents({op: "create", page,
  // path, el, name, group, source}) → {path, main: {file, path}} | {error}: the selection made a
  // component, its 1st instance in place; one undo step (src/core/components/). The variations:
  // {op: "variant-new", block, name?, from?} → {path, name}, "variant-rename" {block, from, to},
  // "variant-delete" {block, name}, "variant-set" {page, path, el, variant} → {path} (variantEdit).
  // The instances (D6, instanceEdit): "instance-reset" {page, path, el}, "instance-variable" {page,
  // path, el, source} → {names}; a variation made in place (D13): "instance-open" {page, path, el}
  // → {page, path, block, name}, then "instance-done" {name, source} → {path, name, lost} or
  // "instance-cancel"; open to done one undo step.
  components: () => ipcRenderer.invoke("components"),
  editComponents: (edit) => ipcRenderer.invoke("edit-components", edit),
  modes: () => ipcRenderer.invoke("modes"),
  editModes: (edit) => ipcRenderer.invoke("edit-modes", edit),
  // editHtml(edit) → {path, shift?} | {error}, `path` the element after the edit, `shift` +1 or -1
  // when it gained or lost its <style> (the paths below it move by that; selectors' shiftPath):
  //   {page, op: "style", path, el, prop, value, width?, source, all?}: its own CSS (`source`: the
  //     plate's source width, which writes the base; another `width` writes its @media; value ""
  //     takes that width's value off, at the source the property; `all` one value at every width).
  //   {page, op: "remove", path, el} → {path} of the parent.
  //   {page, op: "move", from, to, index, fromEl, toEl}: to before child `index` of `to` (0 is
  //     after its <style>).
  //   {page, op: "insert", path, el, html, only?}: `html` (one element) inside or after the one at
  //     `path`; `only` {width, source, widths, display}: shown at `width` only (`display` there,
  //     `none` at the source and at the next width of `widths` farther from it).
  //   {page, op: "name", path, el, name}: the layer renamed (its data-name).
  //   Any of them with `named` (a layer type, "Text"): the element it leaves at `path` named
  //   "<type> <n>"; an insert always, the others only if it has no name (D5).
  //   {page, op: "batch", edits: [{op, …}]}: several of those, every path as before the batch;
  //     one write, one undo step → {all: [{path, shift?}]}, each where it ends.
  editHtml: (edit) => ipcRenderer.invoke("edit-html", edit),
  // copyLayers({page, width, items: [{path, el, name?}]}) → [{raw, flat, loose}] | {error} (Ctrl+C);
  // copied() → whether the clipboard still holds what it put there.
  copyLayers: (what) => ipcRenderer.invoke("copy-layers", what),
  copied: () => ipcRenderer.invoke("copied"),
  // tokens() → [{name, value, kind: "color" | "length" | "font" | "other", selector, media, file, line, used}].
  // fonts() → {project: [family], local: [family], google: [{family, generic}], error?}.
  // installFont({family, source: "local" | "google"}) → {value} for font-family: its woff2 into
  // fonts/ and its @font-face into tokens.css.
  tokens: () => ipcRenderer.invoke("tokens"),
  fonts: () => ipcRenderer.invoke("fonts"),
  installFont: (call) => ipcRenderer.invoke("install-font", call),
  // editCanvas({file?, op: "add" | "remove" | "source", line, src, width}) → {} | {error}: a width
  // of the <section> at `line` with data-src `src` of canvas `file` (the default one) added, taken
  // off or made the source; {file?, op: "move", line, src, x, y, ref?}: that <section>, or with
  // `ref` that <figure>, put at x, y; {op: "sense", line, src, sense} (and `sense` with "add"): the
  // page's sense, "max" (≤) or "min" (≥), its <style>s with it; {op: "width", line, src, width, to}:
  // the page's width `width` becomes `to` on every canvas (a frame's border dragged); {op: "place",
  // line, src, places: [[width, x, y]], box: [x, y, w, h] | null}: frames let loose on the page's
  // background (B1); {op: "tidy", line, src}: back in a row.
  editCanvas: (edit) => ipcRenderer.invoke("edit-canvas", edit),
  // editCanvases({op: "create", name} | {op: "rename", file, name} | {op: "add" | "remove", file,
  // src} | {op: "move", file, to, src} | {op: "page", file, name, width, x, y} | {op: "duplicate",
  // file, src}) → {file, moved} | {error}; `src` one page or several; "page": a page drawn with the
  // dock (D26), "duplicate": Duplicate page (B3), `file` the new page; `moved`: the legacy .canvas.html moved into .ydem/canvas/ first, else null.
  editCanvases: (edit) => ipcRenderer.invoke("edit-canvases", edit),
  // editDesign({op: "create", name, lang?} → {file} | {op: "add", file, name, x, y, w, h?} |
  // {op: "move" | "size" | "rename" | "duplicate" | "remove", file, path, …} → {file, path}) | {error}:
  // a design canvas and its frames (h null: Fit content), one undo step each; {op: "paste", file,
  // items: [{html, frame, x, y, w, h, shown, name}], at: [x, y]} → {file, path, paths} (Ctrl+V).
  editDesign: (edit) => ipcRenderer.invoke("edit-design", edit),
  // images() → the project's image files (D28); importImages() → the ones picked in a dialog, copied
  // into img/; pasteImages() → the clipboard's image files or picture, put into img/. Both →
  // [{file, width, height}] ([] when none) | {error}.
  images: () => ipcRenderer.invoke("images"),
  importImages: () => ipcRenderer.invoke("import-images"),
  pasteImages: () => ipcRenderer.invoke("paste-images"),
  // undo() / redo() → {done: [files], conflicts: [files]} | null (nothing to undo / redo).
  undo: () => ipcRenderer.invoke("undo"),
  redo: () => ipcRenderer.invoke("redo"),
  // onFileChanged(cb): cb(path, own) for a file of the project changed on disk; `own`: the app's
  // own write (no wave).
  onFileChanged: (cb) => ipcRenderer.on("file-changed", (_event, path, own) => cb(path, own)),
  // onProgress(cb) → stop(): cb({phase: "convert" | "compare", at, total}) as Convert and Export
  // start each page and each frame they compare.
  onProgress: (cb) => {
    const f = (_event, step) => cb(step);
    ipcRenderer.on("progress", f);
    return () => ipcRenderer.off("progress", f);
  },
});
