import postcss from "postcss";
import { parse } from "parse5";
import { existsSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { resolveInside } from "./paths.js";
import { ruleMode } from "./tokens.js";
import { pagesOf } from "./canvas.js";
import { TEXT, holdsStyle } from "./layout.js";
import { NONE, scopeText, serialize, widthRules } from "./width-value.js";

// The app's format (docs/formato.md) as a check. lint(root) → [{file, line, rule, text}], by file
// and line; empty = the folder is in the format.

// The three sheets every page links, in this order (D14), each one cascade layer named as the file
// (D24): later wins at equal specificity, so an applied Style beats the component's own
// declaration; the element's <style>@scope, unlayered, beats both whatever their specificity, and
// its `revert-layer` at a width goes back to them.
export const SHEETS = ["tokens.css", "components.css", "styles.css"];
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
const WIDTH = /^\((max|min)-width: (\d+)px\)$/;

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
    const m = cond.match(WIDTH), list = decls(r);
    list.forEach((d, i) => {
      if (IF.test(d.value)) throw new Error(`${d.prop}: if() in the element's <style>`);
      if (!values.has(d.prop)) {
        values.set(d.prop, { base: NONE, below: [], above: [] });
        const [before, after] = [list.slice(0, i).findLast((x) => order.includes(x.prop)), list.slice(i + 1).find((x) => order.includes(x.prop))];
        order.splice(before ? order.indexOf(before.prop) + 1 : after ? order.indexOf(after.prop) : order.length, 0, d.prop);
      }
      const v = values.get(d.prop);
      if (!m) v.base = valueOf(d);
      else (m[1] === "max" ? v.below : v.above).push([+m[2], valueOf(d)]);
    });
  }
  for (const v of values.values()) v.below.sort((a, b) => a[0] - b[0]), v.above.sort((a, b) => b[0] - a[0]);
  return order.map((name) => ({ name, value: serialize(values.get(name)) }));
}

// An element's own CSS (D3): one @scope with no selector; in it `:scope { … }` first, then one
// @media (max-width: Npx) { :scope { … } } per narrower width, widest first, then one
// (min-width: Npx) per wider one, narrowest first; no comment, one declaration per property and
// rule, no revert-layer in the base, every max-width below every min-width; and read and written
// back by the app (readScope, widthRules) it comes back rule by rule the same. → {problems, decls}.
const COMMENT = "a comment: an element's <style> holds none";
function scope(tree) {
  const out = [], rules = [];
  const bare = (list) => (list ?? []).filter((n) => n.type !== "comment");
  tree.walkComments(() => void (out.includes(COMMENT) || out.push(COMMENT)));
  const nodes = bare(tree.nodes);
  if (nodes.length !== 1 || nodes[0].type !== "atrule" || nodes[0].name !== "scope" || nodes[0].params.trim() || !nodes[0].nodes) return { problems: [...out, "one @scope { … } with no selector"] };
  const own = (r) => r?.type === "rule" && r.selector === ":scope" && bare(r.nodes).every((d) => d.type === "decl");
  let last = null, max = -Infinity, min = Infinity;
  for (const [i, n] of bare(nodes[0].nodes).entries()) {
    if (i === 0 && own(n)) {
      rules.push(["", n]);
      continue;
    }
    const m = n.type === "atrule" && n.name === "media" && n.params.trim().match(WIDTH);
    const inner = bare(n.nodes);
    if (!m || !n.nodes || inner.length !== 1 || !own(inner[0])) {
      out.push(`${n.type === "atrule" ? `@${n.name} ${n.params}` : n.selector ?? n.prop}: only :scope { … } first, then @media (max-width: Npx) or (min-width: Npx) { :scope { … } }`);
      continue;
    }
    rules.push([n.params.trim(), inner[0]]);
    const key = m[1] === "max" ? -m[2] : +m[2];
    if (last !== null && key <= last) out.push(`@media ${n.params}: out of order (max-width widest first, then min-width narrowest first)`);
    last = key;
    if (m[1] === "max") max = Math.max(max, +m[2]);
    else min = Math.min(min, +m[2]);
  }
  if (max >= min) out.push(`@media (max-width: ${max}px) and (min-width: ${min}px) overlap: every max-width goes below every min-width`);
  for (const [cond, r] of rules) {
    const names = decls(r).map((d) => d.prop);
    for (const p of new Set(names.filter((p, i) => names.indexOf(p) !== i))) out.push(`${p} twice in ${cond ? `@media ${cond}` : ":scope"}: one declaration per property`);
    if (!cond) for (const d of decls(r)) if (d.value.trim().toLowerCase() === NONE) out.push(`${d.prop}: revert-layer in the base :scope: leave the declaration out`);
  }
  if (out.length) return { problems: out };
  try {
    const list = readScope(rules), back = widthRules(list);
    const got = [...(back.base.length ? [["", back.base]] : []), ...back.media];
    if (JSON.stringify(got) !== JSON.stringify(rules.map(([c, r]) => [c, decls(r).map((d) => [d.prop, valueOf(d)])]))) return { problems: [`not as the app writes it, which is: ${scopeText(list) || "no <style>"}`] };
    return { problems: [], decls: list };
  } catch (err) {
    return { problems: [err.message] };
  }
}
export const scopeProblems = (tree) => scope(tree).problems;

// The text of an element's <style> → its declarations [{name, value}], each value the width-value
// text; out of the format → an error that says why.
export function scopeDecls(css) {
  let tree;
  try {
    tree = postcss.parse(css);
  } catch (err) {
    throw new Error(`the element's <style> is not CSS: ${err.reason ?? err.message}`);
  }
  const got = scope(tree);
  if (got.problems.length) throw new Error(`the element's <style> is out of the format: ${got.problems[0]}`);
  return got.decls;
}

const norm = (s) => s.replace(/\s+/g, " ").trim();
const classesIn = (selector) => [...selector.matchAll(/\.(-?[a-z_][\w-]*)/gi)].map((m) => m[1]);

export function lint(root) {
  const out = [];
  const add = (file, line, rule, text) => out.push({ file, line, rule, text });
  const read = (file) => {
    const abs = resolveInside(root, file);
    return abs && existsSync(abs) ? readFileSync(abs, "utf8") : null;
  };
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
        // tokens.css: @font-face, and a token's value per width as @media (…-width: Npx) { :root { … } }.
        const widths = n.name === "media" && WIDTH.test(n.params.trim()) && n.nodes.every((r) => r.type === "comment" || (r.type === "rule" && r.selector === ":root" && r.nodes.every((d) => d.type === "decl" && d.prop.startsWith("--"))));
        // components.css: a Device value of a component (D30), @media (max-width: Npx) { its rules }.
        const device = file === "components.css" && n.name === "media" && /^\(max-width: \d+px\)$/.test(n.params.trim()) && n.nodes.every((r) => r.type === "comment" || r.type === "rule");
        if (device) for (const r of n.nodes.filter((r) => r.type === "rule")) componentRule(r, r.source.start.line, norm(n.params));
        else if (!(file === "tokens.css" && (n.name === "font-face" || widths))) add(file, line, "at-rule", `@${n.name} ${n.params}`.trim());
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
          for (const d of decls) if (!d.prop.startsWith("--")) add(file, d.source.start.line, "tokens-decl", `${d.prop} on ${n.selector}: only tokens (--name)`);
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

  // The pages.
  for (const file of pagesOf(root)) {
    const html = read(file);
    const sheets = [];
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
              for (const p of scopeProblems(tree)) add(file, line(), "scope-style", p);
              tree.walkDecls((d) => value(file, line(), d.prop, d.value, d.important));
            }
          }
        }
        if (k.attrs.some((a) => a.name === "style") && k.childNodes?.find((c) => c.tagName)?.tagName === "style") add(file, line("style"), "style-both", "style=\"\" and a <style>: the <style> holds the element's CSS");
        if (k.tagName === "link" && /(^|\s)stylesheet(\s|$)/i.test(attr("rel") ?? "")) sheets.push(posix.normalize(posix.join(posix.dirname(file), (attr("href") ?? "").split(/[?#]/)[0])));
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
