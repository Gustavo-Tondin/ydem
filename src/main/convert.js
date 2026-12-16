import { nativeImage, session } from "electron";
import { join, posix, relative } from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parse, serializeOuter } from "parse5";
import { render } from "./render.js";
import { startServer } from "./server.js";
import { loadCanvases } from "../core/canvas/index.js";
import { designFiles, loadDesign } from "../core/design/index.js";
import { copyForConvert, diffBitmaps, makeFolder, readText, write } from "../core/kit/index.js";
import { NAME, lint } from "../core/check/index.js";
import { takesStyle } from "../core/document/index.js";
import { worldOf } from "../core/format/index.js";
import { contentText, convertPages, cuts, elementsOf, hiddenCuts, isolateCanvas, lostToReset, merge, rebase, samples, styleText, tokenClash, tokensCss, widthRules, winners, writePage } from "../core/convert/index.js";

// A site → a copy in the format (docs/formato.md), checked by pixels. A page with scripts is run
// once, in a session of its own with no network (`withScripts`), and its DOM as they left it is
// what is converted; the scripts are not copied. Each page is rendered off screen at one width
// per interval of its @media conditions (D12); the DevTools Protocol gives each element's
// declarations as written, the cascade's winners go in its <style>@scope (a @media per width
// where they change), :root's tokens in tokens.css; a ::before/::after whose content is text
// becomes a <span> of its own. What the format has no place for (:hover, a ::before drawn by
// counter(), @keyframes, @container, a mode whose name is not the lint's, a script, a request
// to the network) is listed with why, not converted.

// Why each kind of loss is not in the copy (the Convert dialog's list).
const WHY = {
  state: "states belong to components",
  "pseudo-element": "drawn by CSS, not an element",
  "@keyframes": "animations are not part of the format",
  "@container": "container queries are not part of the format",
  mode: "a mode's name is lower case, digits and single hyphens",
  script: "scripts are not part of the format",
  built: "does not run; what it built is in the copy",
  request: "blocked: the copy is made off line",
  remote: "from the network: blocked, not run",
};

// The one place a project's scripts run: per conversion, a session of its own, in memory and
// cleared at the end (no storage, cache or service worker outlives it or reaches the editor's),
// served by a server of its own (its own token, no CSP). Its requests reach only that server:
// every other one is refused by the webRequest and kept in `blocked` (url → its resourceType),
// the proxy is one that does not exist (127.0.0.1 skips it) and the window sends no WebRTC
// outside the proxy (render's `offline`).
// fn(open, blocked): `open(page, width, f)` renders `page` of `root` with its scripts run (as
// render does).
async function withScripts(root, fn) {
  const server = await startServer(() => root, null, { csp: "" });
  const base = `http://127.0.0.1:${server.address().port}/project/`;
  const blocked = new Map();
  const ses = session.fromPartition(`convert-scripts-${randomUUID()}`);
  await ses.setProxy({ proxyRules: "invalid:0" });
  ses.webRequest.onBeforeRequest((d, cb) => {
    const ok = /^(about|data|blob|devtools):/.test(d.url) || d.url.startsWith(base);
    if (!ok) blocked.set(d.url, d.resourceType);
    cb({ cancel: !ok });
  });
  ses.webRequest.onBeforeSendHeaders((d, cb) => cb({ requestHeaders: d.url.startsWith(base) ? { ...d.requestHeaders, [server.token.name]: server.token.value } : d.requestHeaders }));
  try {
    return await fn((page, width, f) => render(base + encodeURI(page), width, f, { session: ses, offline: true }), blocked);
  } finally {
    server.close();
    await ses.clearStorageData();
    await ses.clearCache();
  }
}

// The page's <html> as its scripts left it (lazy images as they were: render loads them all).
const SNAPSHOT = `(() => { for (const [i, v] of window.__lazy ?? []) v === null ? i.removeAttribute("loading") : i.setAttribute("loading", v);
  return document.documentElement.outerHTML; })()`;

// Reads, in the page: the @media texts, @font-face, mode rules ([data-x="y"] with only tokens),
// what is lost, every element's tag and what the reset changes (box-sizing, margins, font size).
const SCAN = `(() => {
  const medias = [], fonts = [], modes = [], losses = [];
  const walk = (rules, href) => { for (const r of rules) {
    if (r instanceof CSSMediaRule) medias.push(r.media.mediaText);
    if (r instanceof CSSFontFaceRule) fonts.push({ text: r.cssText, href });
    else if (r instanceof CSSKeyframesRule) losses.push(["@keyframes", r.name, href]);
    else if (r instanceof CSSContainerRule) losses.push(["@container", r.conditionText, href]);
    else if (r instanceof CSSImportRule) { r.media.mediaText && medias.push(r.media.mediaText); r.styleSheet && walk(r.styleSheet.cssRules, r.styleSheet.href); continue; }
    else if (r instanceof CSSStyleRule) {
      const s = r.selectorText, m = s.match(/^(?::root)?\\[(data-[\\w-]+)=["']?([\\w-]+)["']?\\]$/);
      if (m && [...r.style].every((n) => n.startsWith("--"))) modes.push({ attr: m[1], name: m[2], decls: [...r.style].map((n) => ({ name: n, value: r.style.getPropertyValue(n).trim() })), href });
      else if (/::(marker|placeholder|selection|first-line|first-letter|backdrop)\\b/i.test(s)) losses.push(["pseudo-element", s, href]);
      else if (/:(hover|focus|focus-visible|focus-within|active|visited|checked|disabled|target)\\b/i.test(s)) losses.push(["state", s, href]);
    }
    if (r.cssRules) walk(r.cssRules, href);
  } };
  for (const sh of document.styleSheets) { sh.media.mediaText && medias.push(sh.media.mediaText); walk(sh.cssRules, sh.href ?? location.href); }
  const all = [...document.querySelectorAll("*")];
  const box = (s) => ({ boxSizing: s.boxSizing, fontSize: parseFloat(s.fontSize), margins: ["Top", "Right", "Bottom", "Left"].map((x) => parseFloat(s["margin" + x]) || 0) });
  // A ::before/::after that is drawn (content not none): its box and computed content.
  const pseudo = (e, p) => { const s = getComputedStyle(e, p); return s.content === "none" || s.content === "normal" ? null : { ...box(s), content: s.content }; };
  return { medias, fonts, modes, losses, tags: all.map((e) => e.tagName.toLowerCase()), boxes: all.map((e) => box(getComputedStyle(e))),
    pseudo: all.map((e) => ({ before: pseudo(e, "::before"), after: pseudo(e, "::after") })) };
})()`;

const evaluate = async (dbg, expression) => (await dbg.sendCommand("Runtime.evaluate", { expression, returnByValue: true })).result.value;

// The folder of `url` (a file of the project) relative to `root`, posix; null when outside.
const dirOf = (root, url) => {
  if (!url?.startsWith("file:")) return null;
  const rel = relative(root, fileURLToPath(url)).split("\\").join("/");
  return rel.startsWith("..") ? null : posix.dirname(rel).replace(/^\.$/, "");
};

// One render of `page` at `width` (`html`: the page as its scripts left it, else the file; `dir`:
// the folder the page's own URLs are written from; `height`: the window's, else the page's): the
// scan and, for each styled element `i`, its declarations in cascade order [{name, value,
// important, dir}] (`dir`: the folder its url()s are written from), and those of its drawn
// ::before and ::after (`pseudos[i]` {before, after}).
async function collect(root, page, width, styled, { html, dir, height }) {
  const url = pathToFileURL(join(root, page)).href;
  return render(url, width, async ({ dbg }) => {
    const scan = await evaluate(dbg, SCAN);
    const sheets = new Map();
    const added = (e, method, p) => method === "CSS.styleSheetAdded" && sheets.set(p.header.styleSheetId, p.header.sourceURL);
    dbg.on("message", added);
    try {
      await dbg.sendCommand("DOM.enable");
      await dbg.sendCommand("CSS.enable");
    } finally {
      dbg.off("message", added);
    }
    const { root: doc } = await dbg.sendCommand("DOM.getDocument");
    const { nodeIds } = await dbg.sendCommand("DOM.querySelectorAll", { nodeId: doc.nodeId, selector: "*" });
    const pseudos = [];
    const from = (u) => (u === url ? dir : dirOf(root, u) ?? dir);
    const groupsOf = (rules) => rules.filter((r) => r.rule.origin === "regular").map((r) => [r.rule.style, from(sheets.get(r.rule.styleSheetId))]);
    const declsOf = (groups) => groups.flatMap(([style, dir]) => style.cssProperties.filter((p) => p.range && p.parsedOk !== false && !p.disabled)
      .map((p) => ({ name: p.name, value: p.value.replace(/\s*!important\s*$/i, "").trim(), important: !!p.important, dir })));
    const lists = await Promise.all(nodeIds.map(async (nodeId, i) => {
      if (!styled[i]) return null;
      const m = await dbg.sendCommand("CSS.getMatchedStylesForNode", { nodeId });
      const drawn = scan.pseudo[i];
      if (drawn?.before || drawn?.after)
        pseudos[i] = Object.fromEntries(["before", "after"].map((k) => [k, drawn[k] && declsOf(groupsOf(m.pseudoElements?.find((p) => p.pseudoType === k)?.matches ?? []))]));
      return declsOf([...groupsOf(m.matchedCSSRules), ...(m.inlineStyle ? [[m.inlineStyle, dir]] : [])]);
    }));
    return { ...scan, lists, pseudos, count: nodeIds.length };
  }, { html, height });
}

// `from` → `to` (a new folder). → {pages: [{page, samples, elements}], losses: [{kind, what,
// why, where}], notes, lint, bytes: [before, after], dom: page → its HTML as its scripts left it
// (only the pages they change; `same` compares with it)}. `onStep({phase: "convert", at, total})`,
// if given, is called as each page starts.
export async function convert(from, to, { onStep } = {}) {
  // Everything but git, the old sheets and the scripts; the pages are written over below.
  copyForConvert(from, to);
  const pages = convertPages(from);
  const notes = [], losses = new Map(), tokens = new Map(), modes = new Map(), fonts = new Set(), out = [];
  const bytes = [0, 0];
  let tokenSource = null;
  const longhands = {};
  const lose = (kind, what, where, why = WHY[kind]) => {
    const key = `${kind} ${what}`;
    losses.set(key, { kind, what, why, where: [...new Set([...(losses.get(key)?.where ?? []), ...where])] });
  };
  const where = (href) => (dirOf(from, href) === null ? href : relative(from, fileURLToPath(href)));

  // A page with scripts runs them once, at its source width; when they change its DOM, that DOM
  // is the page converted (`dom`).
  const dom = new Map();
  const scripted = pages.filter((p) => !p.world).map((p) => [p, readText(from, p.page)]).filter(([, html]) => elementsOf(html).some((e) => e.tag === "script"));
  if (scripted.length)
    await withScripts(from, async (open, blocked) => {
      for (const [{ page, spec }, html] of scripted) {
        const after = await open(page, spec.source, ({ dbg }) => evaluate(dbg, SNAPSHOT));
        const doc = parse(html, { sourceCodeLocationInfo: true }).childNodes.find((n) => n.tagName === "html");
        const changed = after !== serializeOuter(doc);
        const dir = posix.dirname(page).replace(/^\.$/, "");
        for (const { el } of elementsOf(html).filter((e) => e.tag === "script")) {
          const src = el.attrs.find((a) => a.name === "src")?.value;
          lose("script", src ? (/^[a-z][\w+.-]*:|^\/\//i.test(src) ? src : posix.join(dir, src)) : `<script> in ${page}`, [page], changed ? WHY.built : WHY.script);
        }
        if (changed) {
          dom.set(page, `${doc.sourceCodeLocation ? html.slice(0, doc.sourceCodeLocation.startOffset) : "<!DOCTYPE html>\n"}${after}\n`);
          notes.push(`${page}: converted as its scripts left it`);
        }
      }
      // What a script asks of the network is lost; a stylesheet, font or image of the page is read
      // again, with the network, by the renders that collect the styles.
      for (const [url, type] of blocked) {
        notes.push(`blocked ${type} ${url}`);
        if (type === "script") lose("script", url, [], WHY.remote);
        else if (["xhr", "webSocket", "ping", "other"].includes(type)) lose("request", url, []);
      }
    });
  await render("about:blank", 400, async ({ dbg }) => {
    // The longhands of each property, and the value a list of declarations gives one, by the browser.
    const learn = async (names) => {
      const fresh = [...new Set(names)].filter((n) => !longhands[n]);
      if (!fresh.length) return;
      const got = await evaluate(dbg, `${JSON.stringify(fresh)}.map((n) => { const s = document.createElement("i").style; s.setProperty(n, "inherit"); return s.length ? [...s] : [n]; })`);
      fresh.forEach((n, i) => (longhands[n] = got[i]));
    };
    const fill = (list, name) => evaluate(dbg, `(() => { const s = document.createElement("i").style; for (const d of ${JSON.stringify(list)}) s.setProperty(d.name, d.value); return s.getPropertyValue(${JSON.stringify(name)}); })()`);

    for (const [i, { page, spec, dir: pageDir, world }] of pages.entries()) {
      onStep?.({ phase: "convert", at: i + 1, total: pages.length });
      const file = readText(from, page);
      bytes[0] += Buffer.byteLength(file);
      const html = dom.get(page) ?? file;
      const els = elementsOf(html);
      const styled = els.map((e) => e.styled);
      const { source } = spec, height = world?.h;
      // A first render at the source reads the @media; then one per interval.
      const first = await collect(from, page, source, styled, { html: dom.get(page), dir: pageDir, height });
      if (first.count !== els.length || first.tags.some((t, i) => t !== els[i].tag)) {
        notes.push(`${page}: the browser's elements are not the file's; skipped`);
        continue;
      }
      const { cuts: cutList, frozen } = cuts(first.medias);
      for (const f of frozen) notes.push(`${page}: @media ${f} frozen at each width`);
      // A design canvas has no breakpoint: drawn at its world's width, as the editor draws it (D10).
      if (!world) for (const c of hiddenCuts(cutList, spec)) notes.push(`${page}: the site's @media at ${c}px falls inside one range of the page's widths; the copy has one value there`);
      const plan = samples(spec.widths);
      const byWidth = new Map([[source, first]]);
      for (const s of plan) if (!byWidth.has(s.width)) byWidth.set(s.width, await collect(from, page, s.width, styled, { html: dom.get(page), dir: pageDir, height }));
      for (const [kind, what, href] of first.losses) lose(kind, what, [where(href)]);
      for (const f of first.fonts) fonts.add(rebase(f.text, dirOf(from, f.href) ?? "", ""));
      for (const m of first.modes) {
        if (!new RegExp(`^${NAME}$`).test(m.name)) {
          lose("mode", `[${m.attr}="${m.name}"]`, [where(m.href)]);
          continue;
        }
        const mode = modes.get(m.name) ?? modes.set(m.name, { name: m.name, attr: m.attr, decls: new Map() }).get(m.name);
        for (const d of m.decls) mode.decls.set(d.name, rebase(d.value, dirOf(from, m.href) ?? "", ""));
      }
      await learn([...byWidth.values()].flatMap((r) => [...r.lists, ...r.pseudos.flatMap((p) => [p?.before, p?.after])].flat().filter(Boolean).map((d) => d.name)));

      const styles = [];
      for (const [i, el] of els.entries()) {
        if (!el.styled) continue;
        const own = new Map(), root = new Map();
        for (const s of plan) {
          const r = byWidth.get(s.width);
          const isRoot = el.tag === "html";
          const all = winners(r.lists[i].map((d) => ({ ...d, value: rebase(d.value, d.dir, isRoot && d.name.startsWith("--") ? "" : pageDir) })), longhands);
          const covered = new Set(all.flatMap((d) => longhands[d.name] ?? [d.name]));
          own.set(s.key, [...lostToReset(r.boxes[i], covered), ...all.filter((d) => !(isRoot && d.name.startsWith("--")))]);
          root.set(s.key, all.filter((d) => isRoot && d.name.startsWith("--")));
        }
        const m = await merge(own, { spec, longhands, fill });
        notes.push(...m.notes.map((n) => `${page} <${el.tag}> #${i}: ${n}`));
        const name = el.el.attrs.find((a) => a.name === "class")?.value.trim().replace(/\s+/g, " ");
        // The element's own CSS in a <style>@scope (D3); style="" only where a <style> cannot go.
        const css = widthRules(m.decls, source);
        if (takesStyle(el.el)) styles[i] = { name, css: css.base.length || css.media.length ? css : null };
        else {
          if (css.media.length) notes.push(`${page} <${el.tag}> #${i}: changes with the width and cannot hold a <style>; kept the source's values`);
          styles[i] = { name, style: styleText(css.base.map(([n, v]) => ({ name: n, value: v }))) };
        }
        // A drawn ::before/::after whose content is text: a <span> first or last in the element, its
        // own CSS by width as an element's; not drawn at a width = display: none there.
        if (takesStyle(el.el) && el.tag !== "html")
          for (const kind of ["before", "after"]) {
            const drawn = (s) => byWidth.get(s.width).pseudo[i][kind];
            const seen = plan.filter(drawn);
            if (!seen.length) continue;
            const label = `${name ? `.${name.split(" ")[0]}` : el.tag}::${kind}`;
            const text = contentText(drawn(seen.find((s) => s.key === source) ?? seen[0]).content);
            if (text === null) {
              lose("pseudo-element", label, [page]);
              continue;
            }
            if (seen.some((s) => contentText(drawn(s).content) !== text)) notes.push(`${page} ${label}: its text changes with the width; kept the source's`);
            const own = new Map();
            for (const s of plan) {
              const p = drawn(s), list = byWidth.get(s.width).pseudos[i]?.[kind] ?? [];
              if (!p) {
                own.set(s.key, [{ name: "display", value: "none" }]);
                continue;
              }
              const all = winners(list.filter((d) => d.name !== "content").map((d) => ({ ...d, value: rebase(d.value, d.dir, pageDir) })), longhands);
              // content-box only matters with a padding or a border: else it is not written.
              const covered = new Set(all.flatMap((d) => longhands[d.name] ?? [d.name]));
              if (![...covered].some((l) => l.startsWith("padding") || /^border-.+-width$/.test(l))) covered.add("box-sizing");
              own.set(s.key, [...lostToReset(p, covered), ...all]);
            }
            const pm = await merge(own, { spec, longhands, fill });
            notes.push(...pm.notes.map((n) => `${page} ${label}: ${n}`));
            const pcss = widthRules(pm.decls, source);
            const has = pcss.base.length || pcss.media.length;
            if (text || has) styles[i][kind] = { name: `${name?.split(" ")[0] ?? el.tag}::${kind}`, text, css: has ? pcss : null };
          }
        if (el.tag === "html" && !world) {
          // Tokens are page-wide (a design canvas reads the pages' tokens.css): ranges as the contract's tokens.css has them (no sense), one source for the sheet.
          const tspec = { ...spec, sense: null };
          tokenSource ??= source;
          for (const d of (await merge(root, { spec: tspec, longhands, fill })).decls) {
            if (tokens.has(d.name) && tokens.get(d.name) !== d.value) notes.push(`${page}: token ${d.name} differs from another page's; kept the first`);
            else if (!tokens.has(d.name)) {
              const clash = tokenClash(tokens, d, tokenSource);
              if (clash) notes.push(`${page}: token ${d.name}: ${clash}; dropped`);
              else tokens.set(d.name, d.value);
            }
          }
        }
      }
      const written = writePage(html, styles, { dir: pageDir, modes: [...modes.values()] });
      for (const t of written.lost) notes.push(`${page}: <${t}> has no tag in the file: its style is lost`);
      write(to, page, written.html);
      bytes[1] += Buffer.byteLength(written.html);
      out.push({ page, samples: plan.map((s) => s.width), keys: plan.map((s) => s.key), elements: styled.filter(Boolean).length });
    }
  });
  const list = (m) => [...m].map(([name, value]) => ({ name, value }));
  write(to, "tokens.css", tokensCss({ root: list(tokens), source: tokenSource, modes: [...modes.values()].map((m) => ({ name: m.name, decls: list(m.decls) })), fonts: [...fonts] }));
  const withSense = new Map(pages.filter((p) => !p.world).map((p) => [p.page, p.spec]));
  for (const { file } of loadCanvases(from)) write(to, file, isolateCanvas(readText(from, file), withSense));
  write(to, "components.css", "/* components */\n");
  write(to, "styles.css", "/* styles */\n");
  return { pages: out, losses: [...losses.values()], notes, lint: lint(to), bytes, dom };
}

// Page × page, at every width the canvases of folder `a` give each page, and frame × frame of its
// design canvases: both rendered off screen as the canvas renders them (`dom`: page → A's page as
// its scripts left it, convert's `dom`), the pixels compared (fuzz 10 %). `maps`: a folder for the map of each pair that differs (A
// faded, what differs in red); `onStep({phase: "compare", at, total})` as each pair starts.
// → [{page, width, exact, fuzzy, heights}].
export async function same(a, b, { maps, dom = new Map(), onStep } = {}) {
  const pairs = [...new Set(loadCanvases(a).flatMap((c) => c.frames.map((f) => `${f.src} ${f.width}`)))].map((k) => k.split(" "));
  const shot = (root, page, width, html) => render(pathToFileURL(join(root, page)).href, width, async (r) => ({ png: await r.capture(), height: r.full }), { html });
  const designs = designFiles(a), total = pairs.length + designs.length;
  if (maps) makeFolder(maps);
  const rows = [];
  for (const [i, [page, w]] of pairs.entries()) {
    onStep?.({ phase: "compare", at: i + 1, total });
    const width = Number(w);
    const [x, y] = [await shot(a, page, width, dom.get(page)), await shot(b, page, width)];
    const h = Math.min(x.height, y.height);
    const crop = (s) => nativeImage.createFromBuffer(s.png).crop({ x: 0, y: 0, width, height: h }).toBitmap();
    const { exact, fuzzy, map } = diffBitmaps(crop(x), crop(y), 0.1);
    rows.push({ page, width, exact, fuzzy, area: width * h, heights: [x.height, y.height] });
    if (maps && (exact || x.height !== y.height)) write(maps, `${page.replace(/\W/g, "-")}-${width}.png`, nativeImage.createFromBitmap(map, { width, height: h }).toPNG());
  }
  // Each design canvas: its world rendered as the editor draws it (worldOf), each frame cut out of
  // both at the place the original's browser gives it; the row's page is `file › frame`.
  for (const [i, file] of designs.entries()) {
    onStep?.({ phase: "compare", at: pairs.length + i + 1, total });
    const { frames } = loadDesign(a, file), world = worldOf(frames);
    const css = `:root, body { background: none } body { translate: ${world.dx}px ${world.dy}px }`;
    const shot = (root) => render(pathToFileURL(join(root, file)).href, world.w, async (r) => {
      const boxes = await evaluate(r.dbg, "[...document.body.children].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); })");
      const height = Math.max(world.h, ...boxes.map((x) => x[1] + x[3]));
      return { png: nativeImage.createFromBuffer(await r.capture({ x: 0, y: 0, width: world.w, height })), boxes };
    }, { height: world.h, css });
    const [x, y] = [await shot(a), await shot(b)];
    for (const f of frames) {
      const [[l, t, width, h], other] = [x.boxes[f.path[1]], y.boxes[f.path[1]]];
      const crop = (s) => s.png.crop({ x: l, y: t, width, height: h }).toBitmap();
      const { exact, fuzzy, map } = diffBitmaps(crop(x), crop(y), 0.1);
      const page = `${file.split("/").pop()} › ${f.name ?? `#${f.path[1] + 1}`}`;
      rows.push({ page, width, exact, fuzzy, area: width * h, heights: [h, other[3]] });
      if (maps && (exact || h !== other[3])) write(maps, `${page.replace(/\W/g, "-")}.png`, nativeImage.createFromBitmap(map, { width, height: h }).toPNG());
    }
  }
  return rows;
}

// `same`'s rows in short: {frames, same: how many without a pixel of difference nor a change of
// height, worst: {page, width, share: % of its pixels} | null}.
export function sameSummary(rows) {
  const off = rows.filter((x) => x.exact || x.heights[0] !== x.heights[1]);
  const worst = off.toSorted((x, y) => y.exact / y.area - x.exact / x.area)[0];
  return { frames: rows.length, same: rows.length - off.length,
    worst: worst ? { page: worst.page, width: worst.width, share: +((100 * worst.exact) / worst.area).toFixed(2) } : null };
}

// One line per pair, as `same` gives them.
export const sameLine = (r) => `${r.page.padEnd(16)} ${String(r.width).padStart(4)}  ${r.exact ? `${r.exact} px differ (${r.fuzzy} beyond 10 %, ${((100 * r.exact) / r.area).toFixed(3)} %)` : "same"}${r.heights[0] === r.heights[1] ? "" : ` · heights ${r.heights.join(" × ")}`}`;
