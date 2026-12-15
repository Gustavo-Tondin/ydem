// `node test/isolate.js <folder> --out <copy> [--probe <dir>]`: a folder in the format of today
// (each width an @media cascade) → a new folder <copy> with isolated breakpoints (each one a range
// that inherits only from the source; docs/arquivo/uxui-1-isolado-contrato.md): the canvases
// get data-source and data-range, each element's <style>@scope, components.css and tokens.css their
// ranges. The folder itself is never written. --probe <dir> writes into <dir> (a copy of the
// original, not <copy>) one more canvas with every page at each breakpoint and one pixel to either
// side, the group pages included, for `electron test/format/same.cjs <dir> <copy>`.
import postcss from "postcss";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { CANVAS_DIR, COMPONENTS, loadCanvases, pageSpecs as specsOf, pagesOf } from "../src/core/canvas/index.js";
import { elementsOf } from "../src/core/convert/index.js";
import { componentDevices } from "../src/core/check/index.js";
import { takesStyle } from "../src/core/document/index.js";
import { GROUPS } from "../src/core/canvas/index.js";
import { isGroup } from "../src/core/components/index.js";
import { NONE, parseRange, ranges, scopeStyle, serialize, split, widthRules } from "../src/core/format/index.js";

const read = (root, f) => readFileSync(join(root, f), "utf8");
const attrsOf = (tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)\s*=\s*"([^"]*)"/g)].map((m) => [m[1], m[2]]));
const isFrame = (a) => a.class?.split(/\s+/).includes("frame") && a["data-src"];

// ---- the cascade of before: a value per width as an if() whose first true branch wins:
//   if(media(max-width: 360px): a; media(max-width: 768px): b; media(min-width: 1440px): c; else: base)
// max-width branches narrowest first, min-width ones widest first; a width without a branch
// follows the nearest one beyond it toward the source.
const COND = /^media\(\s*(max|min)-width\s*:\s*(\d+)px\s*\)$/i;
const IF = /(^|[^\w-])if\(/i;
// Cascade text → {base, below: [[width, value]], above: [[width, value]]} or {foreign: text}.
export function parseCascade(text) {
  const t = String(text ?? "").trim();
  if (!IF.test(t)) return { base: t || NONE, below: [], above: [] };
  const inner = /^if\(/i.test(t) && t.endsWith(")") && split(t.slice(3, -1), ";");
  const v = { base: null, below: [], above: [] };
  for (const [i, piece] of (inner || [null]).entries()) {
    const [cond, ...rest] = piece ? split(piece, ":") : [];
    const value = rest.join(":").trim();
    if (!value || IF.test(value)) return { foreign: t };
    if (cond.trim() === "else" && i === inner.length - 1) v.base = value;
    else if (cond.trim().match(COND)) (cond.trim().match(COND)[1].toLowerCase() === "max" ? v.below : v.above).push([+cond.trim().match(COND)[2], value]);
    else return { foreign: t };
  }
  return v.base === null ? { foreign: t } : v;
}
// A cascade value at viewport width `w`, NONE kept.
export const cascadeAt = (v, w) => v.below.find(([b]) => w <= b)?.[1] ?? v.above.find(([a]) => w >= a)?.[1] ?? v.base;

// The cascade <style>@scope of an element → [{name, value}], each a cascade text; names in the
// order of every rule.
export function cascadeDecls(css) {
  const at = postcss.parse(css).nodes.find((n) => n.type === "atrule" && n.name === "scope");
  if (!at) throw new Error("not an element's <style>@scope");
  const values = new Map(), order = [];
  for (const n of at.nodes.filter((n) => n.type !== "comment")) {
    const m = n.type === "atrule" && n.params.trim().match(/^\((max|min)-width: (\d+)px\)$/);
    const rule = m ? n.nodes.find((r) => r.type === "rule") : n;
    if ((n.type === "atrule" && !m) || rule?.selector !== ":scope") throw new Error(`not a rule of the cascade: ${n.toString().slice(0, 60)}`);
    const list = rule.nodes.filter((d) => d.type === "decl");
    for (const [i, d] of list.entries()) {
      if (!values.has(d.prop)) {
        // A name first seen here goes after the one before it in this rule (else before the one after it).
        const [before, after] = [list.slice(0, i).findLast((x) => order.includes(x.prop)), list.slice(i + 1).find((x) => order.includes(x.prop))];
        order.splice(before ? order.indexOf(before.prop) + 1 : after ? order.indexOf(after.prop) : order.length, 0, d.prop);
      }
      const v = values.get(d.prop) ?? values.set(d.prop, { base: NONE, below: [], above: [] }).get(d.prop);
      if (!m) v.base = d.value;
      else (m[1] === "max" ? v.below : v.above).push([+m[2], d.value]);
    }
  }
  const text = (v) => {
    const b = [...v.below.sort((x, y) => x[0] - y[0]).map(([w, x]) => `media(max-width: ${w}px): ${x}`), ...v.above.sort((x, y) => y[0] - x[0]).map(([w, x]) => `media(min-width: ${w}px): ${x}`)];
    return b.length ? `if(${b.join("; ")}; else: ${v.base})` : v.base;
  };
  return order.map((name) => ({ name, value: text(values.get(name)) }));
}

// Cascade declarations → isolated ones on the page's `spec` {widths, source, sense}: each
// breakpoint gets what the cascade gave there, written where it differs from the source or was
// its own there.
export function isolate(decls, spec) {
  const conds = new Map(ranges(spec.widths, spec));
  return decls.flatMap(({ name, value }) => {
    const v = parseCascade(value);
    if (v.foreign) throw new Error(`${name}: not a value of the cascade: ${v.foreign}`);
    const own = new Set([...v.below, ...v.above].map(([w]) => w));
    for (const w of own) if (!spec.widths.includes(w)) throw new Error(`${name}: a value at ${w}, a width no frame has`);
    if (v.below.some(([w]) => w >= spec.source) || v.above.some(([w]) => w <= spec.source)) throw new Error(`${name}: the branches of "${value}" do not fit source ${spec.source}`);
    const at = [...conds].map(([w, c]) => [w, c, cascadeAt(v, w)]).filter(([w, , x]) => own.has(w) || x !== v.base).map(([, c, x]) => [c, x]);
    const text = serialize({ base: v.base, at });
    return text == null ? [] : [{ name, value: text }];
  });
}

// Each page on a canvas (the Components one included) → {widths, source, sense}: the canvas's
// list and source, and the sense the cascade had: max with every breakpoint below the source,
// min with every one above, null with both.
export function pageSpecs(root) {
  const { specs, problems } = specsOf(root);
  if (problems.length) throw new Error(problems.map((p) => `${p.file}:${p.line} ${p.text}`).join("; "));
  return new Map([...specs].map(([page, s]) => {
    const [below, above] = [s.widths.some((w) => w < s.source), s.widths.some((w) => w > s.source)];
    return [page, { ...s, sense: below && above ? null : below ? "max" : above ? "min" : null }];
  }));
}

// A <section> tag with `name` set to `value`: replaced where it is, else after data-widths/data-source.
const withAttr = (tag, name, value) =>
  new RegExp(`\\s${name}="`).test(tag) ? tag.replace(new RegExp(`(\\s${name}=")[^"]*"`), `$1${value}"`) : tag.replace(/(\sdata-(?:widths|source)="[^"]*")(?![\s\S]*\sdata-(?:widths|source)=")/, `$1 ${name}="${value}"`);

function isolateCanvas(html, specs) {
  return html.replace(/<section\b[^>]*>/gi, (tag) => {
    const a = attrsOf(tag), spec = isFrame(a) && specs.get(a["data-src"]);
    if (!spec || spec.widths.length < 2) return tag;
    let out = (a["data-widths"] ?? "1440").trim().split(/\s+/).map(Number).includes(spec.source) ? withAttr(tag, "data-source", spec.source) : tag;
    return spec.sense ? withAttr(out, "data-range", spec.sense) : out;
  });
}

// Each element's <style>@scope with a value per width → its ranges, the <style> keeping its form
// (one line or several) and indentation. → {html, elements}.
function isolatePage(html, spec, page) {
  const edits = [];
  for (const { el } of elementsOf(html)) {
    const first = (el.childNodes ?? []).find((c) => c.tagName);
    if (!takesStyle(el) || first?.tagName !== "style") continue;
    const l = first.sourceCodeLocation;
    const decls = cascadeDecls(html.slice(l.startTag.endOffset, l.endTag?.startOffset ?? l.endOffset));
    if (!decls.some((d) => IF.test(d.value))) continue;
    if (!spec || spec.widths.length < 2) throw new Error(`${page}: an element with a value per width on a page with no breakpoint`);
    const css = widthRules(isolate(decls, spec), spec.source);
    const now = html.slice(l.startOffset, l.endOffset).split("\n");
    const [own, pad] = [now.at(-1).match(/^[ \t]*/)[0], now[1]?.match(/^[ \t]*/)[0]];
    edits.push([l.startOffset, l.endOffset, now.length < 2 ? scopeStyle(css) : scopeStyle(css, [own, pad.slice(own.length)])]);
  }
  let out = html;
  for (const [a, b, t] of edits.sort((x, y) => y[0] - x[0])) out = out.slice(0, a) + t + out.slice(b);
  return { html: out, elements: edits.length };
}

const CASCADE = /^\((max|min)-width: (\d+)px\)$/;
// A sheet's @media (inside its one @layer) from the cascade to ranges: `keyOf(selector)` groups the
// selectors that share a list, `specOf(key, conds)` gives the group's {widths, source, sense}. In
// each range, each selector's declarations that differ there from its rules outside @media (or
// that were its own at that width). `byTop`: blocks by top, widest first (components); else in
// the ranges' order. The blocks take the place of the first @media. → {text, blocks}.
function isolateSheet(text, keyOf, specOf, byTop) {
  const root = postcss.parse(text);
  const layer = root.nodes.find((n) => n.type === "atrule" && n.name === "layer");
  const medias = layer?.nodes?.filter((n) => n.type === "atrule" && n.name === "media") ?? [];
  if (!medias.length) return { text, blocks: 0 };
  const entries = [];
  layer.walkRules((r) => {
    const m = r.parent === layer ? null : r.parent.params.trim().match(CASCADE);
    if (r.parent !== layer && !m) throw new Error(`@media ${r.parent.params}: not a width of the cascade`);
    entries.push({ sel: r.selector, cond: m && [m[1], Number(m[2])], decls: r.nodes.filter((d) => d.type === "decl").map((d) => [d.prop, d.value]), i: entries.length });
  });
  const holds = ([kind, n], w) => (kind === "max" ? w <= n : w >= n);
  const groups = new Map();
  for (const e of entries) if (e.cond) (groups.get(keyOf(e.sel)) ?? groups.set(keyOf(e.sel), []).get(keyOf(e.sel))).push(e.cond);
  const blocks = new Map();
  for (const [key, conds] of groups) {
    const spec = specOf(key, conds);
    const list = ranges(spec.widths, spec).filter(([w]) => Number.isFinite(w));
    for (const sel of new Set(entries.filter((e) => keyOf(e.sel) === key).map((e) => e.sel))) {
      const mine = entries.filter((e) => e.sel === sel);
      const base = new Map(mine.filter((e) => !e.cond).flatMap((e) => e.decls));
      const last = Math.max(...mine.filter((e) => e.cond).map((e) => e.i));
      for (const [w, cond] of list) {
        // Each property's winner there, kept in the order the cascade set them (a shorthand and
        // its longhand stay in the order that gave the value).
        const here = new Map();
        for (const e of mine) if (!e.cond || holds(e.cond, w)) e.decls.forEach(([p, v], j) => (here.delete(p), here.set(p, [v, e.i, j])));
        const own = new Set(mine.filter((e) => e.cond?.[1] === w).flatMap((e) => e.decls.map(([p]) => p)));
        const decls = [...here].filter(([p, [v]]) => own.has(p) || base.get(p) !== v).map(([p, [v]]) => [p, v]);
        if (decls.length) (blocks.get(cond) ?? blocks.set(cond, []).get(cond)).push({ sel, decls, i: last });
      }
    }
  }
  const top = (c) => parseRange(c).hi?.[0] ?? Infinity, floor = (c) => parseRange(c).lo?.[0] ?? -Infinity;
  const order = byTop ? [...blocks.keys()].sort((a, b) => top(b) - top(a) || floor(b) - floor(a)) : [...blocks.keys()];
  const line = text.split("\n")[medias[0].source.start.line - 1], pad = line.match(/^[ \t]*/)[0];
  const rule = (r, p) => `${p}${r.sel} {\n${r.decls.map(([n, v]) => `${p}${pad}${n}: ${v};\n`).join("")}${p}}\n`;
  const fresh = postcss.parse(order.map((c) => `${pad}@media ${c} {\n${blocks.get(c).sort((a, b) => a.i - b.i).map((r) => rule(r, pad + pad)).join("\n")}${pad}}`).join("\n\n"));
  const before = medias[0].raws.before;
  fresh.nodes.forEach((n) => (n.raws.before = before));
  layer.insertBefore(medias[0], fresh.nodes);
  medias.forEach((m) => m.remove());
  return { text: root.toString(), blocks: order.length };
}

// The canvas files: loadCanvases's and the Components one, those that exist.
const canvasFiles = (root) => [...new Set([...loadCanvases(root).map((c) => c.file), COMPONENTS])].filter((f) => existsSync(join(root, f)));

// The component a selector belongs to: its first class, without __part, --variant or a state.
const blockOf = (sel) => sel.match(/^\.([a-z0-9]+(?:-[a-z0-9]+)*)/)?.[1] ?? sel;

// `from` → `to` (a new folder), isolated. → {pages, elements, canvases, sheets: {file: blocks}}.
export function isolateFolder(from, to) {
  if (statSync(to, { throwIfNoEntry: false })) throw new Error(`${to} exists: the copy goes into a new folder`);
  const specs = pageSpecs(from);
  const devices = componentDevices(from);
  const groups = existsSync(join(from, GROUPS)) ? readdirSync(join(from, GROUPS)).map((f) => `${GROUPS}/${f}`).filter(isGroup) : [];
  const out = { pages: [], elements: 0, canvases: 0, sheets: {} };
  const writes = [];
  for (const file of canvasFiles(from)) {
    const [was, now] = [read(from, file), isolateCanvas(read(from, file), specs)];
    if (now !== was) writes.push([file, now]), out.canvases++;
  }
  for (const page of [...pagesOf(from), ...groups]) {
    const r = isolatePage(read(from, page), specs.get(page), page);
    if (r.elements) writes.push([page, r.html]), out.pages.push(page), (out.elements += r.elements);
  }
  const sheets = {
    "components.css": [blockOf, (key, conds) => {
      if (conds.some(([k]) => k === "min")) throw new Error(`components.css: a min-width rule of .${key}`);
      return { widths: [...new Set([...conds.map(([, w]) => w), ...(devices.get(key) ?? []), Infinity])], source: Infinity, sense: "max" };
    }, true],
    "tokens.css": [() => "tokens", (key, conds) => {
      const [max, min] = ["max", "min"].map((k) => conds.filter(([x]) => x === k).map(([, w]) => w));
      if (max.length && min.length && Math.max(...max) >= Math.min(...min)) throw new Error("tokens.css: a max-width at or above a min-width");
      const source = !min.length ? Infinity : !max.length ? -Infinity : (Math.max(...max) + Math.min(...min)) / 2;
      return { widths: [...new Set([...max, ...min]), source], source, sense: null };
    }, false],
  };
  for (const [file, [keyOf, specOf, byTop]] of Object.entries(sheets)) {
    if (!existsSync(join(from, file))) continue;
    const r = isolateSheet(read(from, file), keyOf, specOf, byTop);
    if (r.blocks) writes.push([file, r.text]), (out.sheets[file] = r.blocks);
  }
  // Every file read and changed in memory first: an error leaves no copy behind.
  cpSync(from, to, { recursive: true, verbatimSymlinks: true });
  for (const [file, text] of writes) writeFileSync(join(to, file), text);
  return out;
}

// The probe canvas: every page of a canvas (the group pages too: the sheets' ranges reach them at
// one width as well) at each width of its list and one pixel to either side (200 to 3840), one
// section per page; `sheets` the widths of the sheets' @media, at which every page is probed too.
export function probeCanvas(specs, sheets = []) {
  const rows = [...specs].map(([page, s], i) => {
    const widths = [...new Set([...s.widths, ...sheets].flatMap((w) => [w - 1, w, w + 1]))].filter((w) => w >= 200 && w <= 3840).sort((a, b) => b - a);
    return `<section class="frame" data-src="${page}" data-widths="${widths.join(" ")}" data-x="0" data-y="${i * 6000}"></section>`;
  });
  return `<!DOCTYPE html>\n<title>isolate probe</title>\n${rows.join("\n")}\n`;
}

if (import.meta.url === `file://${resolve(process.argv[1] ?? "")}`) {
  const args = process.argv.slice(2);
  const opt = (name) => (args.includes(name) ? resolve(args.splice(args.indexOf(name), 2)[1]) : null);
  const [to, probe] = [opt("--out"), opt("--probe")];
  const from = args[0] && resolve(args[0]);
  if (!from || !to || probe === from || probe === to) {
    console.log("usage: node test/isolate.js <folder> --out <copy> [--probe <a copy of the folder>]");
    process.exit(2);
  }
  try {
    const r = isolateFolder(from, to);
    console.log(`isolated: ${r.elements} <style> in ${r.pages.length} pages, ${r.canvases} canvases, sheets ${JSON.stringify(r.sheets)}`);
    for (const [page, s] of pageSpecs(to)) if (s.widths.length > 1) console.log(`  ${page}: ${s.widths.join(" ")} · source ${s.source} · ${s.sense ?? "both sides"}`);
    if (probe) {
      const file = join(probe, CANVAS_DIR, "zz-isolate-probe.html");
      if (existsSync(file)) throw new Error(`${file} exists`);
      mkdirSync(join(probe, CANVAS_DIR), { recursive: true });
      const sheets = ["components.css", "tokens.css"].filter((f) => existsSync(join(from, f))).flatMap((f) => [...read(from, f).matchAll(/\((?:max|min)-width: (\d+)px\)/g)].map((m) => Number(m[1])));
      writeFileSync(file, probeCanvas(pageSpecs(from), sheets));
      console.log(`probe: ${file}`);
    }
  } catch (e) {
    console.log("ERROR", e.message);
    process.exit(1);
  }
}
