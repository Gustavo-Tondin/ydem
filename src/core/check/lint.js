import postcss from "postcss";
import { parse } from "parse5";
import { posix } from "node:path";
import { exists, listDir, readText } from "../kit/index.js";
import { ruleMode } from "../tokens/index.js";
import { GROUPS, pageSpecs, pagesOf } from "../canvas/index.js";
import { designFiles } from "../design/index.js";
import { SHEETS, TEXT, framesOf, holdsStyle, NONE, crosses, parseRange, ranges, scopeText, serialize, widthRules, parseDevice } from "../format/index.js";

// The app's format (docs/formato.md) as a check. lint(root) → [{file, line, rule, text}], by file
// and line; empty = the folder is in the format.

// The three sheets (format's layout.js), part of this module's contract.
export { SHEETS };
export const layerName = (file) => file.replace(/\.css$/, "");
// A sheet's text from its rules: one `@layer <name> { … }`, the rules indented once.
export const layered = (file, text) => `@layer ${layerName(file)} {\n${text.replace(/^(?=.)/gm, "    ")}}\n`;
// The format's reset, the only rule of tokens.css that is not a token: no box or margin of its own.
export const RESET = { selectors: ["*", "::before", "::after"], decls: ["box-sizing: border-box", "margin: 0"] };

export const NAME = "[a-z][a-z0-9]*(?:-[a-z0-9]+)*";
const STYLE = new RegExp(`^\\.(${NAME})$`);
const STATE = `(?::(?:hover|focus|focus-visible|focus-within|active|disabled|checked)|\\.is-${NAME})`;
// .c, .c--v, with states (.c:hover, .c.is-open), optionally then one of its parts: `.c--v .c__p`;
// or a part alone, .c__p, .c__p--v.
const COMPONENT = [
  new RegExp(`^\\.(${NAME})(?:--${NAME})?${STATE}*(?:\\s+\\.\\1__${NAME}(?:--${NAME})?)?$`),
  new RegExp(`^\\.(${NAME})__${NAME}(?:--${NAME})?${STATE}*$`),
];
const IF = /(^|[^\w-])if\(/i;
// The one value a collection's `color` takes in tokens.css (D8).
const TOKEN_VALUE = /^var\(--[\w-]+\)$/;
// A width of the cascade of before (each breakpoint inheriting from the next): width-cascade.
const CASCADE = /\((?:max|min)-width\s*:/i;
const FORMS = "(width <= Bpx), (Apx < width <= Bpx), (width > Apx), (Apx <= width < Bpx), (width >= Apx) or (width < Bpx)";

const NS = "http://www.w3.org/1999/xhtml";
// A parse5 element: holdsStyle by its tag and namespace.
export const takesStyle = (el) => holdsStyle(el.tagName, el.namespaceURI === NS);

// The loose text nodes of a parse5 element (text-loose): not blank, in an HTML element that is not
// one that takes text beside elements (MIXED) and holds an element besides its own <style>, <br> and
// <wbr> (or will: `more`, the converter's ::before).
const MIXED = new Set([...TEXT, ..."li td th dt dd figcaption blockquote caption summary".split(" ")]);
const BESIDE = new Set(["br", "wbr"]);
export function looseText(el, more = false) {
  const list = el.childNodes ?? [];
  const first = list.find((c) => c.tagName);
  const mixed = more || list.some((c) => c.tagName && !BESIDE.has(c.tagName) && !(c === first && c.tagName === "style"));
  return mixed && !MIXED.has(el.tagName) && el.namespaceURI === NS ? list.filter((c) => c.nodeName === "#text" && c.value.trim()) : [];
}

const valueOf = (d) => `${d.value}${d.important ? " !important" : ""}`;
const decls = (rule) => rule.nodes.filter((d) => d.type === "decl");
// The width-value text of each property of an element's <style>, `rules` [[condition, rule]] (""
// = the :scope base): the base, and each @media a branch. Names in the order of every rule.
function readScope(rules) {
  const values = new Map(), order = [];
  for (const [cond, r] of rules) {
    const list = decls(r);
    list.forEach((d, i) => {
      if (IF.test(d.value)) throw new Error(`${d.prop}: if() in the element's <style>`);
      if (!values.has(d.prop)) {
        values.set(d.prop, { base: NONE, at: [] });
        const [before, after] = [list.slice(0, i).findLast((x) => order.includes(x.prop)), list.slice(i + 1).find((x) => order.includes(x.prop))];
        order.splice(before ? order.indexOf(before.prop) + 1 : after ? order.indexOf(after.prop) : order.length, 0, d.prop);
      }
      const v = values.get(d.prop);
      if (!cond) v.base = valueOf(d);
      else v.at.push([cond, valueOf(d)]);
    });
  }
  return order.map((name) => ({ name, value: serialize(values.get(name)) }));
}

// An element's own CSS (contract, docs/arquivo/uxui-1-isolado-contrato.md): one @scope with no
// selector; in it `:scope { … }` first, then one @media <range> { :scope { … } } per breakpoint,
// ranges that never cross; no comment, one declaration per property and rule, no revert-layer in
// the base. With the page's `page` {widths, source, sense} (null: a page with no breakpoint), each
// condition one of its ranges (scope-range), and read and written back by the app (readScope,
// widthRules) it comes back rule by rule the same; `page` undefined checks the form alone.
// → {problems: [{rule, text}], decls}.
const COMMENT = "a comment: an element's <style> holds none";
function scope(tree, page) {
  const out = [], rules = [];
  const bad = (text, rule = "scope-style") => out.some((p) => p.text === text) || out.push({ rule, text });
  const bare = (list) => (list ?? []).filter((n) => n.type !== "comment");
  tree.walkComments(() => bad(COMMENT));
  const nodes = bare(tree.nodes);
  if (nodes.length !== 1 || nodes[0].type !== "atrule" || nodes[0].name !== "scope" || nodes[0].params.trim() || !nodes[0].nodes) return bad("one @scope { … } with no selector"), { problems: out };
  const own = (r) => r?.type === "rule" && r.selector === ":scope" && bare(r.nodes).every((d) => d.type === "decl");
  for (const [i, n] of bare(nodes[0].nodes).entries()) {
    if (i === 0 && own(n)) {
      rules.push(["", n]);
      continue;
    }
    const cond = n.type === "atrule" && n.name === "media" ? n.params.trim() : null;
    const inner = bare(n.nodes);
    if (cond === null || !n.nodes || inner.length !== 1 || !own(inner[0])) {
      bad(`${n.type === "atrule" ? `@${n.name} ${n.params}` : n.selector ?? n.prop}: only :scope { … } first, then @media <range> { :scope { … } }`);
      continue;
    }
    if (CASCADE.test(cond)) bad(`@media ${cond}: a width of the cascade; a breakpoint is a range, ${FORMS}`, "width-cascade");
    else if (!parseRange(cond)) bad(`@media ${cond}: not a range; a breakpoint is ${FORMS}`);
    else {
      const hit = rules.find(([c]) => c && crosses(c, cond))?.[0];
      if (hit) bad(hit === cond ? `@media ${cond} twice: one per breakpoint` : `@media ${cond} crosses @media ${hit}: the ranges of a <style> never cross`);
      else rules.push([cond, inner[0]]);
    }
  }
  for (const [cond, r] of rules) {
    const names = decls(r).map((d) => d.prop);
    for (const p of new Set(names.filter((p, i) => names.indexOf(p) !== i))) bad(`${p} twice in ${cond ? `@media ${cond}` : ":scope"}: one declaration per property`);
    if (!cond) for (const d of decls(r)) if (d.value.trim().toLowerCase() === NONE) bad(`${d.prop}: revert-layer in the base :scope: leave the declaration out`);
  }
  if (out.length || page === undefined) return out.length ? { problems: out } : { problems: [], decls: readScope(rules) };
  const media = rules.filter(([c]) => c).map(([c]) => c);
  const list = page && page.widths.length > 1 ? ranges(page.widths, page) : [];
  for (const c of media.filter((c) => !list.some(([, x]) => x === c)))
    bad(list.length ? `@media ${c}: not a range of this page's breakpoints, ${list.map(([w, x]) => `${w} ${x}`).join(", ")}` : `@media ${c}: a page on no canvas or with one width has no breakpoint`, "scope-range");
  if (out.length) return { problems: out };
  try {
    const got = readScope(rules), back = widthRules(got, page?.source);
    const now = [...(back.base.length ? [["", back.base]] : []), ...back.media];
    if (JSON.stringify(now) !== JSON.stringify(rules.map(([c, r]) => [c, decls(r).map((d) => [d.prop, valueOf(d)])]))) bad(`not as the app writes it, which is: ${scopeText(got, page?.source) || "no <style>"}`);
    return { problems: out, decls: got };
  } catch (err) {
    return bad(err.message), { problems: out };
  }
}
// The problems of an element's <style> on a page whose breakpoints are `page` (pageSpecs's; null
// for a page with none) → [{rule, text}].
export const scopeProblems = (tree, page = null) => scope(tree, page).problems;

// The text of an element's <style> → its declarations [{name, value}], each value the width-value
// text; out of the format → an error that says why. No page list is needed: the form, each
// condition a range, none crossing.
export function scopeDecls(css) {
  let tree;
  try {
    tree = postcss.parse(css);
  } catch (err) {
    throw new Error(`the element's <style> is not CSS: ${err.reason ?? err.message}`);
  }
  const got = scope(tree);
  if (got.problems.length) throw new Error(`the element's <style> is out of the format: ${got.problems[0].text}`);
  return got.decls;
}

const norm = (s) => s.replace(/\s+/g, " ").trim();
const classesIn = (selector) => [...selector.matchAll(/\.(-?[a-z_][\w-]*)/gi)].map((m) => m[1]);

// The component a selector belongs to: its first class, without __part, --variant or a state.
const blockOf = (sel) => sel.trim().match(/^\.([a-z0-9]+(?:-[a-z0-9]+)*)/)?.[1] ?? sel;

// Each component's Device widths (D30): the data-device of the row that holds its main on a page
// of the Components canvas (parseDevice). → Map(component → widths); one out of the form is left out.
export function componentDevices(root) {
  const out = new Map();
  const walk = (n) => (n.childNodes ?? []).filter((k) => k.tagName).forEach((k) => {
    const text = k.attrs.find((a) => a.name === "data-device")?.value;
    let widths = null;
    try {
      widths = text && parseDevice(text)?.values.map((v) => v.width).filter(Boolean);
    } catch {} // written by hand out of the form: no Device
    if (widths) for (const c of (k.childNodes ?? []).filter((x) => x.tagName).flatMap((x) => (x.attrs.find((a) => a.name === "class")?.value ?? "").split(/\s+/))) if (c && !/__|--/.test(c) && !out.has(c)) out.set(c, widths);
    walk(k);
  });
  for (const f of listDir(root, GROUPS).map((e) => `${GROUPS}/${e.name}`).filter((f) => f.endsWith(".html") && exists(root, f)).sort()) walk(parse(readText(root, f)));
  return out;
}

export function lint(root) {
  const out = [];
  const add = (file, line, rule, text) => out.push({ file, line, rule, text });
  const read = (file) => (exists(root, file) ? readText(root, file) : null);
  // A declaration's value: no !important, no if() (a width is a @media of the element's <style>).
  const value = (file, line, prop, text, important) => {
    if (important) add(file, line, "important", `${prop}: !important`);
    if (IF.test(text)) add(file, line, "width-if", `${prop}: if(); a value per width goes in a @media of the element's <style>`);
  };

  // The sheets.
  const defined = new Set();
  const styles = new Set();
  const modes = new Map(); // collection → its modes (D20)
  const components = new Set(); // the names with a rule of their own (.c)
  const parts = []; // every components.css selector: {classes, line}
  const seen = new Map(); // `@media|selector` → its first line: the app reads only the last rule
  const componentSelector = (s, line, media) => {
    if (!COMPONENT.some((r) => r.test(s))) return add("components.css", line, "component-selector", `${s}: not a component, variation, state or part selector`);
    const key = `${media}|${norm(s)}`;
    if (seen.has(key)) add("components.css", line, "component-repeat", `${s}${media ? ` in @media ${media}` : ""}: already at line ${seen.get(key)}; one rule per selector`);
    else seen.set(key, line);
    const classes = classesIn(s);
    classes.forEach((c) => defined.add(c));
    if (!/__|--/.test(classes[0])) components.add(classes[0]);
    parts.push({ classes, line });
  };
  const componentRule = (r, line, media = "") => r.selectors.forEach((s) => componentSelector(s, line, media));
  const tokenMedia = [], deviceMedia = []; // [{cond, line, rules}] of tokens.css and components.css
  for (const file of SHEETS) {
    const css = read(file);
    if (css === null) {
      add(file, 0, "sheet-missing", `${file} is missing`);
      continue;
    }
    let tree;
    try {
      tree = postcss.parse(css, { from: file });
    } catch (err) {
      add(file, err.line ?? 0, "css-parse", err.reason ?? err.message);
      continue;
    }
    let reset = false;
    tree.walkDecls((d) => value(file, d.source.start.line, d.prop, d.value, d.important));
    // Every rule in one @layer named as the file (D24); a sheet with no rule needs none.
    const top = tree.nodes.filter((n) => n.type !== "comment");
    const layer = top.length === 1 && top[0].type === "atrule" && top[0].name === "layer" && top[0].params.trim() === layerName(file) && top[0].nodes ? top[0] : null;
    if (top.length && !layer) add(file, top[0].source.start.line, "sheet-layer", `every rule of ${file} goes in one @layer ${layerName(file)} { … }`);
    for (const n of (layer ?? tree).nodes) {
      const line = n.source.start.line;
      if (n.type === "comment") continue;
      if (n.type === "atrule") {
        const cond = n.name === "media" ? n.params.trim() : "";
        const inner = (n.nodes ?? []).filter((r) => r.type !== "comment");
        // tokens.css: @font-face, and a token's value per breakpoint as @media <range> { :root { … } }.
        const roots = n.nodes && inner.every((r) => r.type === "rule" && r.selector === ":root" && r.nodes.every((d) => d.type === "decl" && d.prop.startsWith("--")));
        // components.css: a Device value of a component (D30), @media <range> { its rules }.
        const rules = file === "components.css" && n.name === "media" && n.nodes && inner.every((r) => r.type === "rule");
        if (rules) for (const r of inner) componentRule(r, r.source.start.line, norm(cond));
        if (cond && CASCADE.test(cond) && (roots || rules)) add(file, line, "width-cascade", `@media ${cond}: a width of the cascade; a breakpoint is a range, ${FORMS}`);
        else if (cond && parseRange(cond) && (file === "tokens.css" ? roots : rules)) (file === "tokens.css" ? tokenMedia : deviceMedia).push({ cond, line, rules: inner });
        else if (!(file === "tokens.css" && n.name === "font-face")) add(file, line, "at-rule", `@${n.name} ${n.params}`.trim());
        continue;
      }
      const decls = n.nodes.filter((d) => d.type === "decl");
      if (file === "tokens.css") {
        const mode = ruleMode(n.selector);
        if (mode) {
          if (mode.collection) {
            const known = modes.get(mode.collection) ?? modes.set(mode.collection, new Set()).get(mode.collection);
            if (known.has(mode.mode)) add(file, line, "tokens-rule", `${n.selector}: ${mode.collection} has the mode "${mode.mode}" twice`);
            // The default first, once: a later rule of the same weight would win where both match.
            else if (mode.base && known.size) add(file, line, "tokens-rule", `${n.selector}: the default of ${mode.collection} goes once, before its other modes`);
            known.add(mode.mode);
          }
          // A collection's rule also gives the text colour children inherit (D8): an inherited
          // `color` arrives computed, so a container in a mode would keep its ancestor's.
          for (const d of decls)
            if (!d.prop.startsWith("--") && !(mode.collection && d.prop === "color" && TOKEN_VALUE.test(d.value))) add(file, d.source.start.line, "tokens-decl", `${d.prop} on ${n.selector}: only tokens (--name), and a collection's color: var(--token)`);
        } else if (norm(n.selectors.join(", ")) === RESET.selectors.join(", ")) {
          if (reset || decls.map((d) => `${d.prop}: ${norm(d.value)}`).join("; ") !== RESET.decls.join("; ")) add(file, line, "reset", `the reset is ${RESET.selectors.join(", ")} { ${RESET.decls.join("; ")} }`);
          reset = true;
        } else add(file, line, "tokens-rule", `${n.selector}: tokens.css holds :root, a collection's :root, [data-c="m"], its modes [data-c="m"], @font-face and the reset`);
        continue;
      }
      for (const s of n.selectors) {
        if (file === "styles.css") {
          const m = n.selectors.length === 1 && s.match(STYLE);
          if (m) styles.add(m[1]), defined.add(m[1]);
          else add(file, line, "style-selector", `${s}: a Style is one plain class (.name)`);
          continue;
        }
        componentSelector(s, line, "");
      }
    }
    if (file === "tokens.css" && !reset) add(file, 1, "reset", `the reset is missing: ${RESET.selectors.join(", ")} { ${RESET.decls.join("; ")} }`);
  }
  // Every variation and part has its component; no name is both a Style and a component.
  for (const { classes, line } of parts)
    for (const base of new Set(classes.filter((c) => !c.startsWith("is-")).map((c) => c.split(/__|--/)[0]))) {
      if (!components.has(base)) add("components.css", line, "component-orphan", `.${base}__… or .${base}--… without a .${base} rule`);
      if (styles.has(base)) add("components.css", line, "class-clash", `.${base} is a Style and a component`);
    }

  // tokens.css: the ranges of the "no data-range" sense around a source between them (≤ below,
  // ≥ above), as ranges gives them for the widths of the conditions; none crossing.
  const side = ({ lo, hi }) => (hi?.[1] && !lo?.[1] ? ["max", hi[0]] : lo?.[1] && !(hi?.[1] ?? false) ? ["min", lo[0]] : null);
  if (tokenMedia.length) {
    const kinds = tokenMedia.map((m) => side(parseRange(m.cond)));
    const [max, min] = ["max", "min"].map((k) => kinds.filter((x) => x?.[0] === k).map((x) => x[1]));
    const source = !min.length ? Infinity : !max.length ? -Infinity : (Math.max(...max) + Math.min(...min)) / 2;
    const want = Math.max(...max) < Math.min(...min) ? ranges([...max, ...min, source], { source }).map(([, c]) => c) : [];
    tokenMedia.forEach((m, i) => {
      if (!want.includes(m.cond) || tokenMedia.findIndex((x) => x.cond === m.cond) !== i) add("tokens.css", m.line, "at-rule", `@media ${m.cond}: the tokens' ranges are ${want.join(", ") || `≤ ones below ≥ ones`}, one each`);
    });
  }
  // components.css: each component's list = its main's Device widths and the tops of the ranges
  // that hold its rules; each range ≤, its floor the width before its top in that list.
  const devices = componentDevices(root), lists = new Map();
  for (const m of deviceMedia) for (const r of m.rules) for (const c of new Set(r.selectors.map(blockOf))) (lists.get(c) ?? lists.set(c, []).get(c)).push(m);
  for (const [c, media] of lists) {
    const tops = media.map((m) => parseRange(m.cond)).filter((r) => r.hi?.[1] && !r.lo?.[1]).map((r) => r.hi[0]);
    const list = [...new Set([...(devices.get(c) ?? []), ...tops])].sort((a, b) => a - b);
    for (const m of new Set(media)) {
      const r = parseRange(m.cond), prev = r.hi && list.filter((w) => w < r.hi[0]).at(-1);
      const want = r.hi?.[1] && !r.lo?.[1] && (prev ? `(${prev}px < width <= ${r.hi[0]}px)` : `(width <= ${r.hi[0]}px)`);
      if (m.cond !== want) add("components.css", m.line, "component-range", want ? `@media ${m.cond}: .${c}'s range up to ${r.hi[0]} is ${want} (its widths ${list.join(" ")})` : `@media ${m.cond}: a component's range is (width <= Bpx) or (Apx < width <= Bpx)`);
    }
  }

  // The pages, with their breakpoints from the canvases.
  const { specs, problems } = pageSpecs(root);
  for (const p of problems) add(p.file, p.line, p.rule, p.text);
  // The design canvases too (docs/formato.md › "Canvas de desenho"): a page's rules, no @media
  // (design-media) and each child of the <body> a frame (design-frame).
  const designs = designFiles(root);
  for (const file of [...pagesOf(root), ...designs]) {
    const html = read(file);
    const design = designs.includes(file);
    if (design) for (const p of framesOf(html).problems) add(file, p.line, "design-frame", p.text);
    const sheets = [];
    let base = posix.dirname(file); // where a link resolves: the file's folder, or its <base href>
    const walk = (n) => {
      const first = n.childNodes?.find((c) => c.tagName);
      for (const k of n.childNodes ?? []) {
        if (!k.tagName) continue;
        const loc = k.sourceCodeLocation;
        const line = (name) => loc?.attrs?.[name]?.startLine ?? loc?.startLine ?? 0;
        const attr = (name) => k.attrs.find((a) => a.name === name)?.value;
        if (k.tagName === "script") add(file, line(), "html-script", "<script>: the format has no JavaScript");
        if (k.tagName === "style") {
          // Only as an element's own CSS: its first child, holding one @scope.
          if (k !== first || !n.tagName || !takesStyle(n)) add(file, line(), "html-style", "<style>: only as an element's first child, with its @scope");
          else {
            let tree;
            try {
              tree = postcss.parse(k.childNodes.map((c) => c.value ?? "").join(""));
            } catch (err) {
              add(file, line(), "css-parse", err.reason ?? err.message);
            }
            if (tree) {
              for (const p of scopeProblems(tree, specs.get(file) ?? null))
                if (design && p.rule === "scope-range") add(file, line(), "design-media", `${p.text.split(":")[0]}: a design canvas has no breakpoint; another width is another frame`);
                else add(file, line(), p.rule, p.text);
              tree.walkDecls((d) => value(file, line(), d.prop, d.value, d.important));
            }
          }
        }
        if (k.attrs.some((a) => a.name === "style") && k.childNodes?.find((c) => c.tagName)?.tagName === "style") add(file, line("style"), "style-both", "style=\"\" and a <style>: the <style> holds the element's CSS");
        if (k.tagName === "base" && attr("href")) base = posix.join(posix.dirname(file), attr("href"));
        if (k.tagName === "link" && /(^|\s)stylesheet(\s|$)/i.test(attr("rel") ?? "")) sheets.push(posix.normalize(posix.join(base, (attr("href") ?? "").split(/[?#]/)[0])));
        for (const { name, value: v } of k.attrs) {
          if (/^on/i.test(name)) add(file, line(name), "html-handler", `${name}=: the format has no JavaScript`);
          if (/^\s*javascript:/i.test(v)) add(file, line(name), "html-js-url", `${name}="javascript:…": the format has no JavaScript`);
        }
        for (const t of looseText(k)) add(file, t.sourceCodeLocation.startLine + (t.value.match(/^\s*/)[0].match(/\n/g)?.length ?? 0), "text-loose", `"${t.value.trim().replace(/\s+/g, " ").slice(0, 24)}" in <${k.tagName}>: loose text goes in a <span>`);
        for (const c of (attr("class") ?? "").split(/\s+/).filter(Boolean)) if (!defined.has(c)) add(file, line("class"), "class-unknown", `.${c}: no Style or component has it`);
        for (const { name, value: m } of k.attrs) {
          const c = name.match(/^data-(.+)$/)?.[1];
          if ((modes.has(c) || c === "mode") && !modes.get(c)?.has(m)) add(file, line(name), "mode-unknown", `${name}="${m}": tokens.css has no [${name}="${m}"]`);
        }
        const style = attr("style");
        if (style !== undefined) {
          let decls;
          try {
            const r = postcss.parse(`a{${style}}`);
            decls = r.nodes.length === 1 && r.first.nodes.every((d) => d.type === "decl") ? r.first.nodes : null;
          } catch {}
          if (!decls) add(file, line("style"), "style-attr", "style=\"\" is not a list of declarations");
          else for (const d of decls) value(file, line("style"), d.prop, d.value, d.important);
        }
        walk(k);
        if (k.content) walk(k.content);
      }
    };
    walk(parse(html, { sourceCodeLocationInfo: true }));
    if (sheets.join(" ") !== SHEETS.join(" ")) add(file, 1, "html-sheets", `links ${sheets.join(", ") || "no stylesheet"}; the format links ${SHEETS.join(", ")}, in this order`);
  }
  return out.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}
