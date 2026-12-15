import postcss from "postcss";
import { CASCADE, FORMS, IF, NONE, TEXT, crosses, holdsStyle, parseRange, ranges, scopeText, serialize, widthRules } from "../format/index.js";

// An element's own CSS as the format writes it: which element takes a <style>, the text it may hold
// beside elements, the <style>@scope read and checked, one declaration parsed alone. The page edits
// write it; the check reports what is off.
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
  if (IF.test(nodes[0].value)) throw new Error(`${prop}: no if(); a value per width is the frame's`);
  if (nodes[0].value.includes("</")) throw new Error(`${prop}: no "</" in a value`);
  return nodes[0];
}
