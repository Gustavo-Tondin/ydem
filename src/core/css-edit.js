import postcss from "postcss";
import { readFileSync, writeFileSync } from "node:fs";
import { describe } from "./components.js";
import { resolveInside } from "./paths.js";
import { ruleMode } from "./tokens.js";

// Edits one declaration of a stylesheet and returns the new text. Everything else
// (comments, blank lines, indentation, order) comes back byte for byte: PostCSS keeps
// each node's formatting in `raws`, and only the touched node changes.
//   selector: a top-level rule, matched with whitespace normalized; it is never created.
//   media:    the params of a top-level @media, e.g. "(width <= 768px)": the rule must be in it.
// "Top level" is inside the sheet's @layer block when it has one (the format's sheets, D24).

const norm = (s) => s.replace(/\s+/g, " ").replace(/\s*,\s*/g, ", ").replace(/^@media /, "").trim();
// Where a sheet's rules sit: its one @layer block, else the root.
const bodyOf = (root) => root.nodes.find((n) => n.type === "atrule" && n.name === "layer" && n.nodes) ?? root;
// The indentation of a rule in `body`: an existing one's, else one step inside a @layer.
const ruleIndent = (body) => body.nodes.find((n) => n.type !== "comment")?.raws.before.match(/[^\S\n]*$/)[0] ?? (body.type === "root" ? "" : "    ");
const decls = (rules, prop) => rules.flatMap((r) => r.nodes.filter((n) => n.type === "decl" && n.prop === prop));

// `prop: value` parsed alone: a value smuggling `;`, `{` or `}` gives more than one node. The
// format takes no `!important`, no if() (a width is a @media) and no `</` (it would close a <style>).
export function declaration(prop, value) {
  let nodes;
  try {
    const root = /^-{0,2}[a-zA-Z][\w-]*$/.test(prop) && postcss.parse(`a{${prop}:${value}}`);
    nodes = root?.nodes.length === 1 ? root.first.nodes : null;
  } catch {}
  if (nodes?.length !== 1 || nodes[0].type !== "decl" || nodes[0].prop !== prop || !nodes[0].value) throw new Error(`bad declaration "${prop}: ${value}"`);
  if (nodes[0].important) throw new Error(`${prop}: no !important in the format`);
  if (/(^|[^\w-])if\(/i.test(nodes[0].value)) throw new Error(`${prop}: no if(); a value per width is the frame's`);
  if (nodes[0].value.includes("</")) throw new Error(`${prop}: no "</" in a value`);
  return nodes[0];
}

function find(sheet, selector, media) {
  const root = bodyOf(sheet);
  const want = norm(selector);
  const ruleIn = (parent) => parent.nodes.filter((n) => n.type === "rule" && norm(n.selector) === want);
  const base = ruleIn(root);
  if (!base.length) throw new Error(`no top-level rule "${selector}"`);
  return media ? root.nodes.filter((n) => n.type === "atrule" && n.name === "media" && norm(n.params) === norm(media)).flatMap(ruleIn) : base;
}

// Sets `prop` to `value`. An existing declaration keeps its place (the last one, which
// wins); a new one goes at the end of the rule (with `media`, the rule in that @media).
export function setDeclaration(css, { selector, media, prop, value }) {
  const { value: v } = declaration(prop, value);
  const root = postcss.parse(css);
  const rules = find(root, selector, media);
  if (!rules.length) throw new Error(`no "${selector}" in @media ${norm(media)}`);
  const old = decls(rules, prop).at(-1);
  if (old) old.value = v;
  else rules.at(-1).append({ prop, value: v });
  return root.toString();
}

// Removes every `prop` of the rule (or of its rules inside `media`). A rule left empty
// inside @media goes, and so does the @media left empty; the base rule always stays.
export function removeDeclaration(css, { selector, media, prop }) {
  const root = postcss.parse(css);
  const found = decls(find(root, selector, media), prop);
  if (!found.length) throw new Error(`no "${prop}" in ${selector}${media ? ` @media ${norm(media)}` : ""}`);
  for (const d of found) {
    const rule = d.parent;
    // Keep the blank line that opened a group of declarations.
    const next = d.next();
    if (next && d.raws.before.split("\n").length > next.raws.before.split("\n").length) next.raws.before = d.raws.before;
    d.remove();
    if (media && !rule.nodes.length) {
      const block = rule.parent;
      if (!rule.prev() && rule.next()) rule.next().raws.before = rule.raws.before; // no blank line after the "{"
      rule.remove();
      if (!block.nodes.length) block.remove();
    }
  }
  return root.toString();
}

// Class names come from html-edit's checks (/^[a-z][\w-]*$/i): nothing to escape.
const family = (block) => new RegExp(`^\\.${block}(?:__|--|(?![\\w-]))`); // .block, .block__x, .block--y, .block:hover
const uses = (cls) => new RegExp(`\\.${cls}(?![\\w-])`);
// Whether some rule (@media included) names class `cls`.
export function hasClass(css, cls) {
  let hit = false;
  postcss.parse(css).walkRules((r) => void (hit ||= uses(cls).test(r.selector)));
  return hit;
}
const blockRules = (root, block) => bodyOf(root).nodes.filter((n) => n.type === "rule" && family(block).test(n.selector));
// Whether a top-level rule starts with `.block` (the block or one of its elements).
export const hasBlock = (css, block) => blockRules(postcss.parse(css), block).length > 0;
// The block of a selector that starts with a class: ".hero__title:hover" → "hero"; else "".
export const blockOf = (selector) => selector.match(/^\.(-?[a-z_][\w-]*?)(?=__|--|[^\w-]|$)/i)?.[1] ?? "";

// The `is-*` classes that some selector of `block` uses (@media included), once, in order.
export function states(css, block) {
  const out = new Set();
  if (block) postcss.parse(css).walkRules((r) => r.selectors.forEach((s) => family(block).test(s) && s.match(/\.is-[\w-]+/g)?.forEach((c) => out.add(c.slice(1)))));
  return [...out];
}

// Every class some rule's selector names (@media included), once, in order: {name, line, note}.
// `line` is its first rule's; `note`, a one-line comment right above that rule (no blank line
// between), as the components have.
export function classList(css) {
  const out = new Map();
  postcss.parse(css).walkRules((r) => {
    const prev = r.prev();
    const text = prev?.type === "comment" && !prev.text.includes("\n") && !/\n.*\n/.test(r.raws.before) ? prev.text.trim() : "";
    for (const [, name] of r.selector.replace(/\[[^\]]*\]/g, "").matchAll(/\.(-?[a-z_][\w-]*)/gi))
      if (!out.has(name)) out.set(name, { name, line: r.source.start.line, note: text && describe(text, name).note });
  });
  return [...out.values()];
}

// Class `from` named `to` in every selector (@media included): only that exact name, so `.a`
// changes and `.a-x`, `.a__b` do not. Nothing else of the text moves.
export function renameClass(css, from, to) {
  const root = postcss.parse(css);
  root.walkRules((r) => void (uses(from).test(r.selector) && (r.selector = r.selector.replace(new RegExp(uses(from), "g"), `.${to}`))));
  return root.toString();
}

// The rules of class `cls` gone: from a selector list only the selectors that name it (the rule
// stays for the others), a rule left with none goes, and so does an @media left empty. The next
// node takes the place (the spacing) of a rule removed at the top of its parent.
export function dropClass(css, cls) {
  const root = postcss.parse(css);
  root.walkRules((r) => {
    if (!uses(cls).test(r.selector)) return;
    const keep = r.selectors.filter((s) => !uses(cls).test(s));
    if (keep.length) return void (r.selectors = keep);
    const parent = r.parent;
    if (!r.prev() && r.next()) r.next().raws.before = r.raws.before;
    r.remove();
    if (parent.type === "atrule" && !parent.nodes.length) parent.remove();
  });
  return root.toString();
}

// Adds `selector { decls }` (a list of declarations) as a new top-level rule: after the last
// top-level rule of `block` and the @media right below it that hold only rules of the block,
// else at the end of the file. A blank line before it; indentation and `: ` as the file's rules.
export function addRule(css, { selector, decls, block, layer }) {
  const sheet = postcss.parse(css);
  // A sheet with no rule yet gets its @layer (`layer`, the format's) with the first.
  if (layer && bodyOf(sheet) === sheet && !sheet.nodes.some((n) => n.type !== "comment"))
    sheet.append(postcss.atRule({ name: "layer", params: layer, nodes: [], raws: { before: sheet.nodes.length ? "\n\n" : "", between: " ", after: "\n", afterName: " " } }));
  const root = bodyOf(sheet);
  const parsed = postcss.parse(`a{${decls}}`);
  const list = parsed.nodes.length === 1 ? parsed.first.nodes.filter((n) => n.type !== "comment") : null;
  if (!list || list.some((n) => n.type !== "decl")) throw new Error(`"${decls}" is not a list of declarations`);
  const ref = root.nodes.flatMap((n) => (n.type === "rule" ? n.nodes : [])).find((n) => n.type === "decl");
  const at = ruleIndent(root);
  const indent = ref?.raws.before.replace(/^[^\S\n]*\n*/, "") || `${at}    `;
  const rule = postcss.rule({ selector, raws: { before: root.nodes.length || root !== sheet ? `${root.nodes.length ? "\n" : ""}\n${at}` : "", between: " ", after: `\n${at}`, semicolon: true } });
  for (const { prop, value, important } of list) rule.append(postcss.decl({ prop, value, important, raws: { before: `\n${indent}`, between: ref?.raws.between ?? ": " } }));
  let last = blockRules(root, block).at(-1);
  while (last?.next()?.type === "atrule" && last.next().name === "media" && last.next().nodes.every((n) => n.type === "rule" && family(block).test(n.selector))) last = last.next();
  last ? root.insertAfter(last, rule) : root.append(rule);
  return sheet.toString();
}

// The rule written at `line` (1-based; a line of its selector, as `matchedRules` gives it), as
// the Code tab shows it: {line, text} with the file's text from the selector to the `}`, its
// lines after the first without the first's indentation; null when no rule is there.
export function ruleAt(css, line) {
  let hit = null;
  postcss.parse(css).walkRules((r) => void (r.source.start.line <= line && line <= r.source.end.line && (hit = r))); // innermost wins
  if (!hit) return null;
  const { start, end } = hit.source;
  const indent = css.slice(start.offset - start.column + 1, start.offset);
  const text = css.slice(start.offset, end.offset).split("\n").map((l, i) => (i && l.startsWith(indent) ? l.slice(indent.length) : l)).join("\n");
  return { line: start.line, text };
}

// Adds an @font-face per face ({family, style, weight, url, range?}; `url` relative to the
// stylesheet): after the file's last @font-face, else above everything but @charset/@import,
// under a `/* fonts */` comment when the file opens with a section comment. Indentation and `: `
// as the file's rules.
export function addFontFaces(css, faces) {
  const sheet = postcss.parse(css), root = bodyOf(sheet), at = ruleIndent(root);
  const ref = root.nodes.flatMap((n) => (n.type === "rule" ? n.nodes : [])).find((n) => n.type === "decl");
  const [indent, between] = [ref?.raws.before.replace(/^[^\S\n]*\n*/, "") || "    ", ref?.raws.between ?? ": "];
  const q = JSON.stringify;
  const nodes = postcss.parse(faces.map((f) => `@font-face {\n${[["font-family", q(f.family)], ["font-style", f.style], ["font-weight", f.weight], ["font-display", "swap"],
    ["src", `url(${q(f.url)}) format("woff2")`], ...(f.range ? [["unicode-range", f.range]] : [])].map(([p, v]) => `${indent}${p}${between}${v};`).join("\n")}\n}`).join("\n\n")).nodes;
  for (const n of nodes) (n.raws.before = `\n\n${at}`), (n.raws.after = `\n${at}`);
  const last = root.nodes.findLast((n) => n.type === "atrule" && /^font-face$/i.test(n.name));
  const first = root.nodes.find((n) => !(n.type === "atrule" && /^(charset|import)$/i.test(n.name)));
  if (last) root.insertAfter(last, nodes);
  else if (!first) (nodes[0].raws.before = root.nodes.length ? `\n\n${at}` : root === sheet ? "" : `\n${at}`), root.append(nodes);
  else {
    const head = first.type === "comment" ? [postcss.comment({ text: "fonts" }), ...nodes] : nodes;
    [head[0].raws.before, first.raws.before] = [first.raws.before, `\n\n${at}`];
    root.insertBefore(first, head);
  }
  return sheet.toString();
}

// The family field's write of new faces into stylesheet `rel` (a .css inside `root`): returns
// {file, text} written.
export function addFonts(root, rel, faces) {
  const file = rel.endsWith(".css") && resolveInside(root, rel);
  if (!file) throw new Error(`"${rel}" is not a stylesheet of the project`);
  const text = addFontFaces(readFileSync(file, "utf8"), faces);
  writeFileSync(file, text);
  return { file: rel, text };
}

// The app's only write into a stylesheet: a token (a rule of variables, `ruleMode`: `:root`, a collection's default or one of its modes). `where` is
// "file:line" of the rule; the file must be a .css inside `root`. An empty `value` removes the
// declaration; `media` is the @media the rule sits in. Writes only when the text changes;
// returns {file (relative), text} written, or null.
export function editStylesheet(root, { where, selector, prop, value, media }) {
  if (!ruleMode(String(selector)) || !String(prop).startsWith("--")) throw new Error("the app writes only tokens into a stylesheet");
  const rel = String(where).replace(/:\d+$/, "");
  const file = rel.endsWith(".css") && !/^[a-z]+:/i.test(rel) && resolveInside(root, rel);
  if (!file) throw new Error(`"${rel}" is not a stylesheet of the project`);
  const css = readFileSync(file, "utf8");
  const edit = { selector, media, prop, value };
  const next = value.trim() ? setDeclaration(css, edit) : removeDeclaration(css, edit);
  if (next === css) return null;
  writeFileSync(file, next);
  return { file: rel, text: next };
}
