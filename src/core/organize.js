import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { parse } from "parse5";
import { autoBase } from "./layers.js";
import { takesStyle } from "./format.js";
import { readClasses } from "./classes.js";
import { addClass, ownStyle, setOwnStyle } from "./html-edit.js";
import { leaf } from "./instances.js";
import { blocksOf, createComponent } from "./library.js";
import { collections, modeEdit } from "./modes.js";
import { listFiles, resolveInside } from "./paths.js";
import { readStyles, styleEdit } from "./styles.js";
import { KINDS } from "./style-kinds.js";
import { pageSpecs } from "./canvas.js";
import { NONE, parse as parseValue, ranges } from "./width-value.js";

// Organize (session 16; design/ydem-ui/formato-exportar.html › 4): what was written by hand on the
// elements, grouped into proposals the user accepts one by one. Deterministic: it groups and
// names; the AI renames and merges by editing the files. Each proposal:
//   link       a loose value equal to a variable that exists (one value in every mode): var() in its places.
//   token      a color, space, text size, radius or font repeated in 3+ places: a new variable, then var().
//   style      2+ elements with the same 2+ values of one section of the panel at the source: a Style.
//   component  2+ blocks of the same tags and source values (text, src, href may differ): a component.
// Only the elements' own CSS (<style>@scope, style=""); Styles, components and their instances are organized already.

const read = (root, file) => readFileSync(resolveInside(root, file), "utf8");
const kids = (n) => (n.childNodes ?? []).filter((c) => c.tagName);
const classesOf = (el) => (el.attrs?.find((a) => a.name === "class")?.value ?? "").split(/\s+/).filter(Boolean);
const attr = (el, name) => el.attrs?.find((a) => a.name === name)?.value;
const ownTag = (el) => (takesStyle(el) && kids(el)[0]?.tagName === "style" ? kids(el)[0] : null);
const FRAME = new Set(["html", "head", "body"]);
// Top-level words of a value, with where each starts: "1rem clamp(1rem, 2vw, 3rem)" → 2.
const words = (v) => [...v.matchAll(/(?:[^\s(,]+|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))+/g)].map((m) => [m[0], m.index]);

// A value as one spelling: lowercase, #abc → #aabbcc, rgb() of whole numbers → hex, .5rem → 0.5rem.
const hex = (n) => (+n).toString(16).padStart(2, "0");
export function norm(word) {
  const w = word.trim().toLowerCase();
  let m = w.match(/^#([\da-f])([\da-f])([\da-f])([\da-f])?$/);
  if (m) return `#${m.slice(1).filter(Boolean).map((c) => c + c).join("")}`.replace(/^(#[\da-f]{6})ff$/, "$1");
  m = w.match(/^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*(?:[,/]\s*(1|100%)\s*)?\)$/);
  if (m) return `#${hex(m[1])}${hex(m[2])}${hex(m[3])}`;
  m = w.match(/^(-?)(\d*\.?\d+)([a-z%]*)$/);
  if (m) return `${m[1]}${+m[2]}${m[3]}`;
  return w.replace(/\s+/g, " ").replace(/\s*,\s*/g, ", ").replace(/'/g, '"');
}
const COLOR = /^(#[\da-f]{3,8}|(rgba?|hsla?|hwb|oklch|oklab|lab|lch)\(.*\))$/i;
const LENGTH = /^-?\d*\.?\d+(px|r?em)$|^(clamp|min|max)\(.*\)$/i;
// What a word is for a new token (its name's prefix), or null: a zero, a %, auto, a keyword are no token.
function family(prop, word) {
  if (prop.startsWith("--") || /^var\(/.test(word)) return null;
  if (prop === "font-family") return "font";
  if (COLOR.test(word)) return "color";
  if (!LENGTH.test(word) || +parseFloat(word) === 0) return null;
  if (prop === "font-size") return "text";
  if (/radius/.test(prop)) return "radius";
  if (/^(padding|margin|gap|row-gap|column-gap)/.test(prop)) return "space";
  return null;
}
// A value that may stand for variable `v` in `prop`: a color, a whole font-family, or a length that is
// not zero where the variable's name says it fits (--radius-l in a radius, --space-m in a gap, --max-width in max-width).
const FITS = { radius: /radius/, space: /space|pad|gap|gutter|margin|inset/, text: /text|font|size|fs/ };
const linkable = (prop, word, v) =>
  prop === "font-family" || COLOR.test(word) || (LENGTH.test(word) && +parseFloat(word) !== 0 && (v.includes(prop) || !!FITS[family(prop, word)]?.test(v)));

// A value that is no value per width: what each width writes (base and branches), to map one by one.
const branches = (text) => {
  const v = parseValue(text);
  return v.foreign ? [] : [["", v.base], ...v.at].filter(([, x]) => x !== NONE);
};
// The page's {widths, source, sense} for a write at its breakpoints (the canvases' list; a page
// on no canvas has only its source).
const specIn = (specs, file) => specs.get(file) ?? { widths: [1440], source: 1440, sense: null };
// The element's own base values {prop: value} (the source's), NONE left out.
const baseOf = (decls) => Object.fromEntries(decls.flatMap((d) => ((v) => (v.foreign || v.base === NONE ? [] : [[d.name, v.base]]))(parseValue(d.value))));

// Every element of the site's pages with its own CSS → [{file, path, el, html, line, layer, decls,
// form, frozen}]: `frozen` inside a component's instance (the component holds its shape).
// The name a layer was given, for a class (not one the app gave by type, "Text 12": F2).
const given = (el) => { const v = attr(el, "data-name"); return v && !autoBase(v) ? v.split(/\s+/)[0] : undefined; };
function elements(root, blocks) {
  const out = [];
  const name = (el) => attr(el, "data-name") ?? classesOf(el)[0] ?? el.tagName;
  for (const file of listFiles(root, ".html")) {
    const html = read(root, file);
    const doc = parse(html, { sourceCodeLocationInfo: true });
    const walk = (el, path, frozen, parent) => {
      const own = classesOf(el).some((c) => blocks.some((b) => c === b || c.startsWith(`${b}__`)));
      const inside = frozen || own;
      if (!FRAME.has(el.tagName) && el.tagName !== "style") {
        let decls = [], form = "none";
        try {
          ({ decls, form } = ownStyle(html, path, doc));
        } catch {
          // a <style> out of the format: the lint names it; nothing to organize there
        }
        const layer = parent && !FRAME.has(parent.tagName) ? `${name(parent)} / ${name(el)}` : name(el);
        out.push({ file, path, el, html, line: el.sourceCodeLocation?.startLine, layer, decls, form, frozen: inside });
      }
      kids(el).forEach((k, i) => walk(k, [...path, i], inside, el));
    };
    walk(kids(doc)[0], [], false, null);
  }
  return out;
}

// Page order of two paths.
const cmp = (a, b) => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
};
const place = (e, prop) => ({ file: e.file, path: e.path, line: e.line, layer: e.layer, ...(prop ? { prop } : {}) });
const slug = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").replace(/^(\d)/, "x-$1");
// A free name: `want` if no class nor variable has it, else want-2…; `fallback-1`… with no want.
function namer(taken) {
  return (want, fallback) => {
    const base = slug(want) || fallback;
    let n = want && slug(want) ? base : `${base}-1`;
    for (let i = 2; taken.has(n); i++) n = `${base}-${i}`;
    taken.add(n);
    return n;
  };
}

// The proposals of the project → [{id, kind, icon, value, name, token?, places: [{file, path, line, layer, prop?}]}],
// links first, then new tokens, Styles and components, each group with the most places first.
export function proposals(root) {
  const css = read(root, "tokens.css");
  const vars = collections(css).flatMap((c) => c.vars);
  const ccss = (() => { try { return read(root, "components.css"); } catch { return ""; } })();
  const blocks = blocksOf(ccss);
  const { classes, unruled } = readClasses(root);
  const taken = new Set([...classes, ...unruled].map((c) => c.name).concat(vars.map((v) => v.name.slice(2))));
  const free = namer(taken);
  const els = elements(root, blocks);
  const out = [];

  // Variables with one value in every mode, by that value, in the file's order (a var() alias is not one).
  const one = new Map();
  for (const v of vars) {
    const values = [...new Set(Object.values(v.values).map((x) => norm(x.value)))];
    if (values.length === 1 && !values[0].startsWith("var(")) (one.get(values[0]) ?? one.set(values[0], []).get(values[0])).push(v.name);
  }
  // Every loose value: one per element × property × spelling.
  const seen = new Map(); // norm → {fam, link, places, keys}
  for (const e of els)
    for (const d of e.decls) {
      if (d.name.startsWith("--")) continue;
      const units = d.name === "font-family" ? branches(d.value).map(([, x]) => x) : branches(d.value).flatMap(([, x]) => words(x).map(([w]) => w));
      for (const raw of units) {
        const u = norm(raw);
        // The first variable of that value that fits the property (0.5rem: --radius-s in a radius, --gap in a margin).
        const link = one.get(u)?.find((v) => linkable(d.name, u, v));
        const fam = !link && family(d.name, u);
        if (!link && !fam) continue;
        // A link by variable; a new token by value and family (1.5rem of a padding and of a font-size are two).
        const key = link ? `link:${link}:${u}` : `token:${fam}:${u}`;
        const s = seen.get(key) ?? seen.set(key, { link, fam, value: u, raw: raw.trim(), places: [] }).get(key);
        if (!s.places.some((x) => x.file === e.file && x.path === e.path && x.prop === d.name)) s.places.push(place(e, d.name));
      }
    }
  const ICON = { color: "color", text: "text", font: "text", space: "space", radius: "space" };
  for (const [id, s] of seen) {
    if (s.link) out.push({ id, kind: "link", icon: COLOR.test(s.value) ? "color" : s.places[0].prop === "font-family" ? "text" : "space", value: s.value, name: s.link.slice(2), token: s.link, places: s.places });
    else if (s.places.length >= 3) out.push({ id, kind: "token", icon: ICON[s.fam], value: s.value, raw: s.raw, fam: s.fam, places: s.places });
  }

  // Styles: same values of one section, 2+ of them, on elements with no Style of that section.
  const styles = readStyles(root);
  for (const [kind, props] of Object.entries(KINDS)) {
    const groups = new Map();
    for (const e of els) {
      if (e.frozen || e.form !== "scope") continue;
      if (styles.some((st) => st.kind === kind && classesOf(e.el).includes(st.name))) continue;
      const base = baseOf(e.decls);
      const picks = props.filter((p) => p in base);
      if (picks.length < 2) continue;
      const key = picks.map((p) => `${p}: ${base[p]}`).join("; ");
      (groups.get(key) ?? groups.set(key, []).get(key)).push(e);
    }
    for (const [key, list] of groups)
      if (list.length >= 2) out.push({ id: `style:${kind}:${createHash("sha1").update(key).digest("hex").slice(0, 12)}`, kind: "style", icon: "style", section: kind, value: key, want: given(list[0].el), places: list.map((e) => place(e)) });
  }

  // Components: the same tree of tags and source values (and no class: a Style would lose to the
  // component's layer) in 2+ places of the root pages; the biggest first, none inside another.
  const shape = (e, byPath) => {
    // A variable set on it would become the component's (--icon): the check's component-var elsewhere.
    if (e.frozen || classesOf(e.el).length || e.decls.some((d) => d.name.startsWith("--"))) return null;
    const parts = leaf(e.el) ? [] : kids(e.el).filter((k) => k !== ownTag(e.el));
    const inner = [];
    for (const k of parts) {
      const x = byPath.get(`${e.file}|${[...e.path, kids(e.el).indexOf(k)]}`);
      const s = x && shape(x, byPath);
      if (!s) return null;
      inner.push(s);
    }
    return `${e.el.tagName}{${JSON.stringify(baseOf(e.decls))}}[${inner.join(",")}]`;
  };
  const byPath = new Map(els.map((e) => [`${e.file}|${e.path}`, e]));
  const trees = new Map();
  for (const e of els) {
    if (e.file.includes("/") || !takesStyle(e.el) || leaf(e.el)) continue;
    const s = shape(e, byPath);
    if (s) (trees.get(s) ?? trees.set(s, []).get(s)).push(e);
  }
  const within = (a, b) => a.file === b.file && a.path.length > b.path.length && b.path.every((x, i) => a.path[i] === x);
  const chosen = [];
  for (const [s, list] of [...trees].sort((a, b) => b[0].length - a[0].length)) {
    const ok = list.filter((e) => !chosen.some((c) => within(e, c) || within(c, e)));
    if (ok.length < 2) continue;
    chosen.push(...ok);
    const count = s.match(/\}\[/g).length; // one `}[` per element: tag{values}[children]
    out.push({ id: `component:${createHash("sha1").update(s).digest("hex").slice(0, 12)}`, kind: "component", icon: "component", value: `${list[0].el.tagName} · ${count} layers`, want: given(ok[0].el), places: ok.map((e) => place(e)) });
  }

  const order = ["link", "token", "style", "component"];
  out.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || b.places.length - a.places.length);
  // Names: new variables first, each family numbered by size (space-1 the smallest; a color or a
  // clamp() after the lengths), then Styles and components; the list keeps its order.
  const size = (v) => ((m) => (m ? +m[1] / (m[2] === "px" ? 16 : 1) : Infinity))(v.match(/^(-?\d*\.?\d+)(px|r?em)$/));
  const named = [...out.filter((p) => p.kind === "token").sort((a, b) => size(a.value) - size(b.value) || 0), ...out.filter((p) => p.kind === "style" || p.kind === "component")];
  for (const p of named) p.name = free(p.want, p.kind === "token" ? p.fam : p.kind === "style" ? { Typography: "text", Fill: "fill", Border: "border", Effects: "effect" }[p.section] : "component");
  return out.map(({ want, fam, raw, ...p }) => ({ ...p, ...(raw ? { raw } : {}) }));
}

// `prop` of the element at `path` with `fn` on what each width writes (its base and its branches).
function rewrite(text, path, prop, fn, spec) {
  const d = ownStyle(text, path).decls.find((x) => x.name === prop);
  if (!d) return text;
  const wide = new Map(ranges(spec.widths, spec).map(([w, c]) => [c, w]));
  for (const [c, x] of branches(d.value)) {
    const y = fn(x), width = c === "" ? spec.source : wide.get(c);
    if (y !== x && width != null) text = setOwnStyle(text, path, prop, y, { ...spec, width }).text;
  }
  return text;
}
// `value` (one spelling, norm) made var(--name) in a value; a font-family whole.
const swap = (prop, value, name) => (x) =>
  prop === "font-family" ? (norm(x) === value ? `var(--${name})` : x) : words(x).reverse().reduce((t, [w, at]) => (norm(w) === value ? t.slice(0, at) + `var(--${name})` + t.slice(at + w.length) : t), x);

// One proposal accepted → {writes: [{file, text}]} (one undo step). `id` of a proposal of now
// (proposals(root) again); `name` the user's for a new token, Style or component (its proposed one if none).
export function organizeEdit(root, { id, name }) {
  const p = proposals(root).find((x) => x.id === id);
  if (!p) throw new Error("that proposal is gone: the files changed");
  const files = new Map(), { specs } = pageSpecs(root);
  const text = (file) => files.get(file) ?? read(root, file);
  const put = (w) => files.set(w.file, w.text);
  const to = String(name ?? p.name).trim().replace(/^--/, "");
  if (p.kind === "link" || p.kind === "token") {
    if (p.kind === "token") {
      const list = collections(read(root, "tokens.css"));
      if (!list.length) throw new Error("tokens.css has no :root to hold a variable");
      modeEdit(root, { op: "variable", collection: list[0].name, name: `--${to}`, value: p.raw }).writes.forEach(put);
    }
    for (const x of p.places) put({ file: x.file, text: rewrite(text(x.file), x.path, x.prop, swap(x.prop, p.value, p.kind === "link" ? p.name : to), specIn(specs, x.file)) });
  } else if (p.kind === "style") {
    // The last in the files' order first, then backwards: a <style> that goes shifts only what is inside.
    const [first, ...rest] = [...p.places].sort((a, b) => b.file.localeCompare(a.file) || cmp(b.path, a.path));
    const { source } = specIn(specs, first.file);
    styleEdit(root, { op: "create", page: first.file, path: first.path, kind: p.section, name: to, source }).writes.forEach(put);
    const props = p.value.split("; ").map((x) => x.split(": ")[0]);
    for (const x of rest) {
      let t = text(x.file);
      const { source: src } = specIn(specs, x.file);
      for (const prop of props) t = setOwnStyle(t, x.path, prop, "", { width: src, source: src }).text;
      put({ file: x.file, text: addClass(t, x.path, to).text });
    }
  } else {
    const [first, ...rest] = p.places;
    const { source } = specIn(specs, first.file);
    const made = createComponent(root, { page: first.file, path: first.path, name: to, source });
    made.writes.forEach(put);
    // The first's parts in order, the others' elements in the same order: same tree (the proposal's key).
    const order = (doc, path) => {
      const at = path.reduce((n, i) => kids(n)[i], kids(doc)[0]);
      const list = [];
      const walk = (el, p) => {
        list.push({ el, path: p });
        if (leaf(el)) return;
        kids(el).forEach((k, i) => (k === ownTag(el) ? null : walk(k, [...p, i])));
      };
      walk(at, path);
      return list;
    };
    const parts = order(parse(text(first.file)), first.path).map((x) => classesOf(x.el).find((c) => c === to || c.startsWith(`${to}__`)));
    for (const x of rest) {
      let t = text(x.file);
      // The last first: a <style> that goes shifts only what is inside the element.
      for (const [i, y] of [...order(parse(t), x.path).entries()].reverse()) {
        const decls = ownStyle(t, y.path).decls;
        const { source: src } = specIn(specs, x.file);
        for (const prop of Object.keys(baseOf(decls))) t = setOwnStyle(t, y.path, prop, "", { width: src, source: src }).text;
        t = addClass(t, y.path, parts[i]).text;
      }
      put({ file: x.file, text: t });
    }
  }
  return { writes: [...files].map(([file, text]) => ({ file, text })) };
}
