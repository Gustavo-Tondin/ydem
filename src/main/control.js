import { nativeImage } from "electron";
import { createServer } from "node:http";
import { COMPONENTS, canvasList, loadCanvas, loadCanvases, pageSpecs, pagesOf, refFrames } from "../core/canvas/index.js";
import { clearSocket, diffBitmaps, diffRegions, exists, existsAt, isFolder, listening, listFiles, outlineRegions, readText, resolveInside, socketDir, socketPath } from "../core/kit/index.js";
import { readTokens, readModes } from "../core/tokens/index.js";
import { readClasses, readStyles } from "../core/sheets/index.js";
import { lint } from "../core/check/index.js";
import { SHEETS } from "../core/format/index.js";
import { componentProblems, readComponents, unnamedLayers, statesOf } from "../core/components/index.js";
import { proposals } from "../core/organize/index.js";
import { designFiles, designWarnings, isDesign, loadDesign } from "../core/design/index.js";
import { render } from "./render.js";
import { inState, matchedRules } from "./rules.js";

const checkState = (state) => {
  if (!/^(|:[a-z-]+|\.-?[_a-zA-Z][\w-]*)$/.test(state)) throw new Error(`state is a pseudo-class (":hover") or a class (".is-open"), not ${JSON.stringify(state)}`);
};

export const WIDTHS = [1440, 1024, 768, 540, 360];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// `a` without one of each item of `b` (lists with repeats).
const minus = (a, b) => { const rest = [...b]; return a.filter((x) => { const i = rest.indexOf(x); return i < 0 || !rest.splice(i, 1); }); };

// The canvas and frames of page `p` (`w`: only that width) that `show` frames: on the canvas
// `current` if it has the page, else on the first one that has it. Throws when none has.
function showTarget(root, p, w, current) {
  const all = loadCanvases(root);
  const has = (c) => c.frames.some((f) => f.src === p);
  const c = all.find((c) => c.file === current && has(c)) ?? all.find(has);
  if (!c) throw new Error(`"${p}" is on no canvas; ${canvasList(root).canvases.map((c) => `${c.name}: ${c.pages.join(", ") || "no pages"}`).join(" · ")}`);
  const frames = c.frames.filter((f) => f.src === p);
  if (w && !frames.some((f) => f.width === w)) throw new Error(`"${p}" has no ${w} frame; widths: ${frames.map((f) => f.width).join(" ")}`);
  return { c, frames };
}

// The tools the MCP server calls over the control socket. Each takes the JSON args and returns
// JSON; a thrown Error goes back as {error}. `web` null: a folder no tab shows (renders only;
// `selection` has nothing, `show` and `open` never get one). They only read, but the commands
// (breakpoint, component, page): the buttons' edits by name (`project.edit`, src/main/structure.js),
// one undo step with a window, written straight without one (D6).
function tools(project, tabs, front) {
  const { web, port } = project;
  const pages = () => pagesOf(project.root);
  const page = (p) => {
    if (typeof p !== "string" || !p.endsWith(".html") || !exists(project.root, p)) throw new Error(`unknown page "${p}"; pages: ${pages().join(", ") || "none"}`);
    return p;
  };
  const width = (w) => {
    if (!Number.isInteger(w) || w < 200 || w > 3840) throw new Error(`bad width ${w} (integer, 200-3840)`);
    return w;
  };
  const designed = (p) => typeof p === "string" && isDesign(p);
  // A frame of design canvas `p` by its name (one per name, D11 of the CL).
  const frameIn = (p, name) => {
    const { frames } = loadDesign(project.root, p);
    const list = frames.map((f) => `"${f.name}"`).join(", ") || "none";
    if (typeof name !== "string") throw new Error(`${p} is a design canvas: pass its frame by name; frames: ${list}`);
    const f = frames.find((x) => x.name === name);
    if (!f) throw new Error(`no frame "${name}" in ${p}; frames: ${list}`);
    return f;
  };
  // The frame's element in the rendered canvas; `selector` scoped to it (the frame itself or inside).
  const nth = (f) => `body > :nth-child(${f.path[1] + 1})`;
  const scoped = (p, frame, selector) => {
    if (!designed(p)) return selector;
    const n = nth(frameIn(p, frame));
    return selector === undefined ? n : `${n}:is(${selector}), ${n} :is(${selector})`;
  };
  // At the width's Height (H3): Fixed, the window the canvas gives it; Auto, as tall as the page.
  // A design canvas's `frame`: alone at 0,0 (the others hidden by a user stylesheet, the file as it
  // is), at its own width and height (Fit content: as tall as its content).
  const at = (p, w, fn, frame) => {
    const url = `http://127.0.0.1:${port}/project/${encodeURI(page(p))}`;
    if (!designed(p)) {
      if (frame !== undefined) bad(p);
      return render(url, width(w), fn, { height: pageSpecs(project.root).specs.get(p)?.heights?.[w] });
    }
    const f = frameIn(p, frame), fw = Math.ceil(f.w);
    if (w !== undefined && w !== fw) throw new Error(`frame "${f.name}" renders at its own width, ${fw}: pass no width`);
    const css = `body > :not(:nth-child(${f.path[1] + 1})) { display: none !important } ${nth(f)} { left: 0 !important; top: 0 !important }`;
    return render(url, fw, fn, { height: f.h == null ? undefined : Math.ceil(f.h), css });
  };
  const bad = (p) => { throw new Error(`frame is for a design canvas (.ydem/design/<name>.html), not ${p}`); };
  // What `check` names: a page, or a design canvas's frame.
  const label = (p, frame) => (designed(p) ? `${p} › ${frame}` : p);
  // The pages of the component groups (.ydem/components/<group>.html, on the Components canvas).
  const groups = () => readComponents(project.root).groups.map((g) => g.file);
  // The lint's problems and the components' of `p` and of the sheets.
  const ofPage = (list, p) => list.filter((f) => f.file === p || SHEETS.includes(f.file));
  const rel = (path) => decodeURIComponent(path).replace(/^\/(project\/)?/, "");
  const onDisk = (path) => {
    const r = rel(path);
    return exists(project.root, r) && (!isFolder(project.root, r) || exists(project.root, r ? `${r}/index.html` : "index.html"));
  };
  // What `check` finds in the rendered page `r` at its width (`selector`: only inside it, a
  // frame), but the format's.
  const probe = async (r, selector) => {
    const list = [];
    for (const i of await r.run("check", selector && { selector }))
      if (i.type !== "link") list.push(i);
      else if (!onDisk(i.detail)) list.push({ type: "broken-link", selector: i.selector, detail: `${rel(i.detail)} is not in the project` });
    for (const e of r.errors) list.push({ type: "console-error", selector: "", detail: e });
    for (const src of r.pending) list.push({ type: "load-timeout", selector: src, detail: "image still loading after 5 s" });
    return list;
  };
  // The last `check` of each page and width ("page width" → its problems as `type selector`, the
  // format's as `rule file`), for `screenshot` to say what came or went since.
  const checked = new Map();
  const named = (issues, format) => [...format.map((f) => `${f.rule} ${f.file}`), ...issues.map((i) => `${i.type} ${i.selector}`.trim())];

  // One line for `screenshot`: what `check` finds now at page `p` and width `w` (`found`, and the
  // format's) against its last check there.
  const since = (p, w, found, frame) => {
    const now = named(found, [lint(project.root), componentProblems(project.root)].flatMap((l) => ofPage(l, p)));
    p = label(p, frame);
    const last = checked.get(`${p} ${w}`);
    const n = (k) => `${k} problem${k === 1 ? "" : "s"}`;
    if (!last) return `check: ${n(now.length)} at ${w} now; no check of ${p} at ${w} yet`;
    const show = (sign, l) => l.length ? [`${sign}${l.length} (${l.slice(0, 5).join(", ")}${l.length > 5 ? ", …" : ""})`] : [];
    const moved = [...show("+", minus(now, last)), ...show("−", minus(last, now))];
    return moved.length ? `since the last check at ${w}: ${moved.join(" · ")}; ${n(now.length)} now` : `check: as the last one at ${w}, ${n(now.length)}`;
  };

  return {
    project_info: () => ({
      folder: project.root, pid: process.pid, tabs: tabs(), front: front(), pages: pages(), css: listFiles(project.root, ".css"), js: listFiles(project.root, ".js"), ...loadCanvas(project.root),
      ...canvasList(project.root), format: lint(project.root),
      designs: designFiles(project.root).map((file) => {
        const d = loadDesign(project.root, file);
        return { name: d.name, file, frames: d.frames.map((f) => ({ name: f.name, w: f.w, h: f.h })), problems: d.problems.length };
      }),
      groups: readComponents(project.root).groups.map((g) => ({ name: g.name, file: g.file, components: g.components.map((c) => c.name),
        widths: loadCanvas(project.root, COMPONENTS).frames.filter((f) => f.src === g.file).map((f) => f.width) })),
    }),

    // `maxHeight` and `clip` only crop the capture: the page is laid out at its own height.
    screenshot: ({ page: p, width: w, frame, selector, clip, maxHeight = 16000, state = "" }) => {
      if (selector && clip) throw new Error("pass selector or clip, not both");
      if (state && !selector) throw new Error("state needs the selector of the element to put in it");
      checkState(state);
      const c = clip === undefined ? null : String(clip).trim().split(/[\s,]+/).map(Number);
      if (c && (c.length !== 4 || !c.every(Number.isFinite) || c[2] <= 0 || c[3] <= 0)) throw new Error(`bad clip "${clip}" ("x y width height" in page px)`);
      const sel = scoped(p, frame, selector);
      return at(p, w, async (r) => {
        w = r.width;
        const notes = [];
        const full = Math.min(r.full, maxHeight);
        if (r.fixed) notes.push(`Height Fixed: a ${r.height} px window, the page cut there`);
        if (r.scrolls) notes.push(`page height follows the viewport: rendered with a ${r.height} px viewport (as on the canvas), captured all ${r.full} px`);
        if (r.full > full) notes.push(`cut at maxHeight ${maxHeight} px`);
        if (r.pending.length) notes.push(`still loading after 5 s: ${r.pending.join(", ")}`);
        notes.push(since(p, w, await probe(r, designed(p) ? scoped(p, frame) : undefined), frame));
        if (state) await inState(r.dbg, sel, state);
        const [x, y, bw, bh] = selector ? await r.run("box", { selector: sel }) : (c ?? [0, 0, w, full]);
        const rect = { x: Math.max(0, x), y: Math.max(0, y) };
        Object.assign(rect, { width: Math.min(x + bw, w) - rect.x, height: Math.min(y + bh, full) - rect.y });
        if (rect.width < 1 || rect.height < 1) throw new Error(`${selector ?? `clip ${clip}`} is outside the page ${w}×${full} (${bw}×${bh} at ${x},${y})`);
        if (c && (rect.width !== bw || rect.height !== bh)) notes.push(`clip cut to the page: ${rect.width}×${rect.height} at ${rect.x},${rect.y}`);
        return { png: (await r.capture(rect)).toString("base64"), notes };
      }, frame);
    },

    // Page × image over their intersection from 0,0; the image is cropped, the page is not scaled.
    // The regions that differ beyond `fuzz` come as boxes (the 10 largest outlined on the map).
    // Without page, width and image: every reference beside a frame on the canvas, no maps.
    compare: async ({ page: p, width: w, image, fuzz = 10 }) => {
      if (typeof fuzz !== "number" || fuzz < 0 || fuzz > 100) throw new Error(`bad fuzz ${fuzz} (0-100 %)`);
      const one = (p, w, image, withMap) => {
        const file = typeof image === "string" && exists(project.root, image) && resolveInside(project.root, image);
        if (!file) throw new Error(`unknown image "${image}" (path relative to the project)`);
        const ref = nativeImage.createFromPath(file);
        if (ref.isEmpty()) throw new Error(`"${image}" is not a PNG or JPEG`);
        const size = ref.getSize();
        return at(p, w, async (r) => {
          const area = { x: 0, y: 0, width: Math.min(w, size.width), height: Math.min(r.full, size.height) };
          const shot = nativeImage.createFromBuffer(await r.capture(area));
          const { exact, fuzzy, map } = diffBitmaps(shot.toBitmap(), ref.crop(area).toBitmap(), fuzz / 100);
          const regions = diffRegions(map, area.width);
          const notes = size.width === w && size.height === r.full ? []
            : [`sizes differ: page ${w}×${r.full}, image ${size.width}×${size.height}; compared ${area.width}×${area.height} from 0,0`];
          const png = withMap && nativeImage.createFromBitmap(outlineRegions(map, area.width, regions.slice(0, 10)), { width: area.width, height: area.height }).toPNG();
          return { page: p, width: area.width, height: area.height, fuzz, exact, fuzzy, regions, notes, ...(png && { map: png.toString("base64") }) };
        });
      };
      if (p !== undefined || w !== undefined || image !== undefined) {
        if (p === undefined || w === undefined || image === undefined) throw new Error("pass page, width and image, or none of them (every reference on the canvas)");
        return one(p, w, image, true);
      }
      const pairs = loadCanvases(project.root).flatMap(refFrames);
      if (!pairs.length) throw new Error("no reference on a canvas (<figure class=\"ref\"> in a canvas file)");
      const all = [];
      for (const { ref, frame } of pairs)
        all.push(frame ? { image: ref.src, frameWidth: frame.width, ...(await one(frame.src, frame.width, ref.src, false)) } : { image: ref.src, alone: true });
      return { all };
    },

    tree: ({ page: p, width: w, frame, selector, depth }) => at(p, w, (r) => r.run("tree", { selector: scoped(p, frame, selector), depth }), frame),

    rules: ({ page: p, width: w, frame, selector, state = "" }) => {
      if (typeof selector !== "string" || !selector.trim()) throw new Error("selector is required");
      checkState(state);
      return at(p, w, (r) => matchedRules(r.dbg, scoped(p, frame, selector), state), frame);
    },

    // The canvas selection (frames publish it in `data-selection`), with its rules at that width;
    // with several selected, that is the one clicked last and `also` the others (`data-also`), in the file's order.
    selection: async () => {
      if (!web) return null;
      const [s, ...also] = JSON.parse(await web.executeJavaScript('JSON.stringify([...document.querySelectorAll("[data-selection], [data-also]")].map((e) => JSON.parse(e.dataset.selection ?? e.dataset.also)))'));
      return s ? at(s.page, s.width, async (r) => ({ ...s, rules: await matchedRules(r.dbg, s.selector), ...(also.length && { also }) })) : null;
    },

    // A same-origin link's path (under /project/, or from the site's root) names a file or a
    // folder with index.html in the project. Without a page: every page and component group, each
    // issue with its `page`. `format`: what the lint finds (the app edits the folder only with
    // none), `components` what it leaves to the components (componentProblems); with a page, its
    // own and the sheets'. Each page and width is kept for `screenshot` (`checked`).
    // A design canvas's frame is checked at its own width (no `widths`), alone; `design`: the
    // viewport units of the design canvases and the sheets (designWarnings; the app still edits).
    check: async ({ page: p, frame, widths = WIDTHS }) => {
      const all = [lint(project.root), componentProblems(project.root)];
      const [format, components] = p === undefined ? all : all.map((l) => ofPage(l, p));
      const unnamed = unnamedLayers(project.root).filter((u) => p === undefined || u.file === p); // a warning (F1, D5)
      const design = designWarnings(project.root).filter((d) => p === undefined || d.file === p || SHEETS.includes(d.file));
      const frames = (file, only) => (only === undefined ? loadDesign(project.root, file).frames : [frameIn(file, only)])
        .map((f) => ({ page: file, frame: f.name, widths: [Math.ceil(f.w)] }));
      const list = p === undefined ? [...[...pages(), ...groups()].map((page) => ({ page, widths })), ...designFiles(project.root).flatMap((file) => frames(file))]
        : designed(page(p)) ? frames(p, frame) : frame === undefined ? [{ page: p, widths }] : bad(p);
      const issues = [];
      for (const { page, frame, widths } of list)
        for (const w of widths)
          await at(page, w, async (r) => {
            const found = await probe(r, frame === undefined ? undefined : scoped(page, frame));
            checked.set(`${label(page, frame)} ${w}`, named(found, all.flatMap((l) => ofPage(l, page))));
            issues.push(...found.map((i) => ({ page: label(page, frame), width: w, ...i })));
          }, frame);
      return { pages: list.map((t) => label(t.page, t.frame)), issues, format, components, unnamed, design };
    },

    // The tokens, and the collections of tokens.css with their modes (D20) and the containers in each.
    tokens: () => ({ ...readTokens(project.root), ...readModes(project.root) }),

    // The Styles (styles.css, D17), the components (components.css, D16) with their parts,
    // variations, states, main and instances, the classes of the pages no sheet defines, and any
    // other class (outside the format: a page's <style>, another sheet); with `organize`, what
    // repeats (src/core/organize/organize.js), only in a folder in the format.
    styles: ({ organize }) => {
      const { classes, unruled, warnings } = readClasses(project.root);
      const has = (f) => exists(project.root, f);
      const styles = has("styles.css") ? readStyles(project.root) : [];
      const css = has("components.css") ? readText(project.root, "components.css") : "";
      const { groups, loose } = readComponents(project.root);
      const names = classes.map((c) => c.name);
      const use = (name) => classes.find((c) => c.name === name) ?? { used: 0, pages: 0 };
      const sub = (name, sep) => names.filter((n) => n.startsWith(name + sep) && !n.slice(name.length + sep.length).includes(sep === "--" ? "__" : "--")).map((n) => n.slice(name.length + sep.length));
      const comp = (name, group) => ({ name, group, line: use(name).line, parts: sub(name, "__"), variants: sub(name, "--"), states: statesOf(css, name), used: use(name).used, pages: use(name).pages });
      const components = [...groups.flatMap((g) => g.components.map((c) => comp(c.name, g.file))), ...loose.map((c) => comp(c.name, null))];
      const known = new Set([...styles.map((x) => x.name), ...components.map((c) => c.name)]);
      const other = classes.filter((c) => !known.has(c.name.split(/__|--/)[0]) && !c.name.startsWith("is-"));
      const ready = organize && !lint(project.root).some((p) => p.severity === "block");
      return { styles, components, unruled, other, warnings, ...(organize && { organize: ready ? proposals(project.root) : null }) };
    },

    // The page on the canvas the window shows, else on the first canvas that has it (the window
    // switches to it).
    // A design canvas: the canvas itself, its frames or the one named `frame`.
    show: async ({ page: p, width: w, frame }) => {
      const drawn = designed(p) && loadDesign(project.root, p);
      if (drawn && w !== undefined) throw new Error(`${p} is a design canvas, with no width: pass a frame by name, or none`);
      if (!drawn && frame !== undefined) bad(p);
      const { c, frames } = drawn ? { c: { name: drawn.name, file: p }, frames: frame === undefined ? drawn.frames : [frameIn(p, frame)] } : showTarget(project.root, p, w, project.canvas());
      const view = () => web.executeJavaScript('document.querySelector(".canvas")?.dataset.view');
      const before = await view();
      web.send("show", { src: p, width: w, file: c.file, ...(frame !== undefined && { frame }) });
      for (let t = 0; t < 20 && (await view()) === before; t++) await wait(50);
      return { canvas: c.name, view: await view(), frames: frames.filter((f) => !w || f.width === w).length };
    },

    // The folder the call names is this project's (the control server opened or found its window).
    open: () => ({ folder: project.root, pages: pages() }),

    ...Object.fromEntries(["breakpoint", "component", "page", "rename"].map((name) => [name, (input) => project.edit(name, input)])),
  };
}

const marked = new Map(); // call id → resolve(frames the window marked)
const handlers = new WeakMap(); // project → its tools
const toolsOf = (project, tabs, front) => {
  if (!handlers.has(project)) {
    project.web?.ipc.on("busy-marked", (_event, id, frames) => marked.get(id)?.(frames));
    handlers.set(project, tools(project, tabs, front));
  }
  return handlers.get(project);
};

// Listens on the control socket while the app runs. Each call names its folder (`folder`: the
// MCP session's, or the one `open` asks for) and `projectFor` finds what answers it: the tab of
// that folder or of the one under it with the page, else the folder with no tab; only `open` and
// `show` open one, and only `show` brings it to the front. Sessions on different folders never see
// each other's. The answer says which: `window` (false: nothing open), `root` and `page` when
// another tab's. `tabs()`: the folders open in tabs, `front()` the one on screen, if any. Another
// live app on the socket wins: this one runs without control and says so.
export async function startControl(projectFor, tabs, front = () => tabs()[0]) {
  const path = socketPath();
  socketDir();
  if (existsAt(path) && (await listening(path))) return console.warn(`control socket ${path} is taken by another app; MCP disabled here`);
  clearSocket(path); // stale, from an app that crashed
  let calls = 0;
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const name = req.url.slice(1);
    const id = ++calls;
    let wave, web;
    try {
      const { folder, ...input } = JSON.parse(body || "{}");
      // `show` refuses a page on no canvas before a window opens for it.
      const open = name === "open" ? () => {} : name === "show" ? (root) => showTarget(root, input.page, input.width) : null;
      const { project, page } = await projectFor(folder, { page: input.page, open, front: name === "show" });
      const handler = toolsOf(project, tabs, front)[name];
      if (!handler) throw new Error(`unknown tool ${name}`);
      const moved = page !== input.page;
      input.page = page;
      // A call on a page waves its frames on the canvas, when a window shows it; objects say which (`marked`).
      web = project.web;
      wave = web && typeof page === "string" &&
        Promise.race([new Promise((r) => marked.set(id, r)), wait(1000).then(() => [])]);
      if (wave) web.send("busy", { id, src: page, width: input.width });
      const result = await handler(input);
      if (wave && result && typeof result === "object" && !Array.isArray(result)) result.marked = await wave;
      res.writeHead(200).end(JSON.stringify({ result, window: !!web, ...(moved && { root: project.root, page }) }));
    } catch (err) {
      res.writeHead(400).end(JSON.stringify({ error: err.message }));
    } finally {
      if (wave) marked.delete(id), web.isDestroyed() || web.send("idle", id);
    }
  });
  await new Promise((ok) => server.listen(path, ok));
  return server;
}
