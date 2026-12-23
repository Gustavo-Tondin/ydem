import { parse, parseFragment } from "parse5";
import postcss from "postcss";
import { movedPath, TEXT, VOID, newStyle, rebreak, scopeStyle, setOwn, valueAt, widthRules, autoBase, nextName, tagsFor } from "../format/index.js";
import { declaration, looseText, scopeDecls, takesStyle } from "./own-style.js";

// Edits a page's HTML by slices of the original text: only the touched element's lines
// change; comments, blank lines and the rest of the formatting come back byte for byte.
// parse5 builds the tree as the browser does (implicit html/head/body/tbody included) and
// gives each element written in the file its offsets; nothing is ever re-serialized.
// A path is the editor's: child-element indices from <html> (`Frame.pick`).

const kids = (n) => (n.childNodes ?? []).filter((c) => c.tagName);
const at = (doc, path) => path.reduce((n, i) => n && kids(n)[i], kids(doc)[0]);
const tree = (html) => parse(html, { sourceCodeLocationInfo: true });
const classesOf = (el) => (el.attrs.find((a) => a.name === "class")?.value ?? "").split(/\s+/).filter(Boolean);
const isPrefix = (a, b) => a.length <= b.length && a.every((v, i) => b[i] === v);

// The page's frame: they never move, and nothing goes straight into <html>.
const FIXED = new Set(["html", "head", "body"]);
// The edit as the browser will read it: the element must be at `path` (a <div> written into a
// <p> ends up after it, a <tr> outside a table is dropped), and leave no loose text (lint's text-loose).
function kept(text, path, tag, parent) {
  const el = at(tree(text), path);
  if (el?.tagName !== tag) throw new Error(`the browser does not keep <${tag}> there, in <${parent}>`);
  if (looseText(el.parentNode).length) throw new Error(`<${parent}> holds text`);
  return { text, path };
}
function get(doc, path) {
  const el = at(doc, path);
  if (!el) throw new Error(`no element at [${path}]`);
  return el;
}
function loc(el) {
  if (!el.sourceCodeLocation) throw new Error(`<${el.tagName}> is implicit: it has no place in the file`);
  return el.sourceCodeLocation;
}
// Where the element's text ends; an end tag left out (`<li>a<li>b`) has no clear end.
function end(el) {
  const l = loc(el);
  if (!l.endTag && !VOID.has(el.tagName)) throw new Error(`<${el.tagName}> has no end tag in the file`);
  return l.endOffset;
}
// The whitespace between the line start and `offset`, or null when something else is there.
function indentAt(html, offset) {
  const pre = html.slice(html.lastIndexOf("\n", offset - 1) + 1, offset);
  return /^[ \t]*$/.test(pre) ? pre : null;
}
// Lines after the first move from indentation `from` to `to`; blank lines, <pre> and <textarea> stay.
const reindent = (text, from, to) =>
  from == null || to == null || /<(pre|textarea)\b/i.test(text) ? text : text.split("\n").map((l, i) => (i && l.trim() && l.startsWith(from) ? to + l.slice(from.length) : l)).join("\n");
// One level of indentation: the first indented tag line's (a tab, if tabs).
const unit = (html) => html.match(/\n([ \t]+)</)?.[1].replace(/^\t.*/, "\t") ?? "  ";
// Edits are [from, to, text] on the original offsets; a removal at the same start goes first.
const splice = (html, edits) => edits.sort((a, b) => b[0] - a[0] || b[1] - a[1]).reduce((t, [a, b, s]) => t.slice(0, a) + s + t.slice(b), html);
const quote = (v) => (v.includes('"') && !v.includes("'") ? `'${v.replace(/&/g, "&amp;")}'` : `"${v.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`);

// The element at `path`, checked against what the live page shows there: same tag, and every
// class of the file on it. What is not given is not checked.
export function locate(html, path, { tag, classes } = {}) {
  const el = at(tree(html), path);
  if (!el || (tag && el.tagName.toLowerCase() !== tag.toLowerCase()) || (classes && !classesOf(el).every((c) => classes.includes(c))))
    throw new Error("the file and the live page differ here");
  return el;
}

// The element's text in the file (the Code tab): {line, text} from its start tag to its end,
// at `line` (1-based), the lines after the first without the first's indentation. Checked as
// `locate`; an implicit element (no place in the file) throws.
export function source(html, path, el) {
  const l = loc(locate(html, path, el));
  return { line: l.startLine, text: reindent(html.slice(l.startOffset, l.endOffset), indentAt(html, l.startOffset), "") };
}

// Whole lines of blank space and comments (`lead`, each ending in "\n") moved from indentation
// `from` to `to`; `top` drops the blank ones in front (into an empty element).
const leadAt = (lead, from, to, top) =>
  lead.split("\n").slice(0, -1).map((l) => (!l.trim() ? "" : l.startsWith(from) ? to + l.slice(from.length) : l))
    .filter((l, i, all) => !top || all.slice(0, i + 1).some((x) => x)).map((l) => `${l}\n`).join("");
// After `offset`, a line break and then only blank lines and comments up to the end: those lines.
const gap = (html, offset, until) => html.slice(offset, until).match(/^[ \t]*\n((?:[ \t]*(?:<!--[\s\S]*?-->[ \t]*)*\n)*)$/)?.[1];
function endOrNull(el) {
  try {
    return end(el);
  } catch {
    return null;
  }
}

// The edit [from, to, text, leadPlaced] that puts `body` (first line at indentation `from`,
// with the whole lines `lead` above it) at child `index` of `parent`, at the indentation of
// the siblings there: right after the previous sibling or the start tag, so blank lines and
// comments above the element that was there stay with it. Inline siblings get `body` inline.
function place(html, parent, index, body, from, lead = "") {
  if (VOID.has(parent.tagName) || parent.tagName === "html") throw new Error(`<${parent.tagName}> takes no children here`);
  const list = kids(parent);
  if (!Number.isInteger(index) || index < 0 || index > list.length) throw new Error(`no place ${index} in <${parent.tagName}>`);
  // Only its <style>, on the tag's line: empty, the new child going after the <style>.
  const alone = list.length === 1 && ownTag(parent) && indentAt(html, loc(list[0]).startOffset) == null;
  const open = alone ? end(list[0]) : parent.sourceCodeLocation?.startTag?.endOffset;
  const block = (ind, top) => `${leadAt(lead, from, ind, top)}${ind}${reindent(body, from, ind)}`;
  if (index < list.length) {
    const a = loc(list[index]).startOffset;
    const ind = indentAt(html, a);
    if (ind == null) return [a, a, body, false];
    const b = index ? endOrNull(list[index - 1]) : open;
    return b == null ? [a - ind.length, a - ind.length, `${block(ind)}\n`, true] : [b, b, `\n${block(ind)}`, true];
  }
  if (list.length && !alone) {
    const last = list.at(-1);
    const [a, ind] = [end(last), indentAt(html, loc(last).startOffset)];
    return ind == null ? [a, a, body, false] : [a, a, `\n${block(ind)}`, true];
  }
  const l = loc(parent);
  if (!l.endTag) throw new Error(`<${parent.tagName}> has no end tag in the file`);
  const [close, pi] = [l.endTag.startOffset, indentAt(html, l.startOffset)];
  if (pi == null || html.slice(open, close).trim()) return [close, close, body, false];
  return [open, close, `\n${block(pi + unit(html), true)}\n${pi}`, true];
}

// The element's own <style> (its first child element, in an element that holds one), or undefined.
const ownTag = (el) => (takesStyle(el) && kids(el)[0]?.tagName === "style" ? kids(el)[0] : undefined);
// Child index 0 of a parent with its <style> is right after the <style> (decision 3).
const past = (parent, index) => (index === 0 && ownTag(parent) ? 1 : index);

// Moves the element at `from` to before child `index` of `toParent` (both paths and the index
// as the tree is now). An element alone on its lines takes them along, with the blank lines
// and comments right above it (its `<!-- header -->`): moved and moved back, the file is the same.
export function move(html, from, toParent, index) {
  if (isPrefix(from, toParent)) throw new Error("an element cannot move into itself");
  const doc = tree(html);
  const [el, parent, i] = [get(doc, from), get(doc, toParent), from.at(-1)];
  if (FIXED.has(el.tagName)) throw new Error(`<${el.tagName}> cannot move`);
  index = past(parent, index);
  const same = toParent.length === from.length - 1 && isPrefix(toParent, from);
  if (same && (index === i || index === i + 1)) return { text: html, path: from };
  const [s, e] = [loc(el).startOffset, end(el)];
  const ind = indentAt(html, s);
  const tail = ind != null && html.slice(e).match(/^[ \t]*\n/)?.[0];
  const before = i ? endOrNull(get(doc, [...from.slice(0, -1), i - 1])) : el.parentNode.sourceCodeLocation?.startTag?.endOffset;
  const lead = (tail && before != null && gap(html, before, s - ind.length)) || "";
  const put = place(html, parent, index, html.slice(s, e), ind, lead);
  const cut = tail ? [s - ind.length - (put[3] ? lead.length : 0), e + tail.length, ""] : [s, e, ""];
  const text = splice(html, [cut, put.slice(0, 3)]);
  return kept(text, movedPath(from, from, toParent, index), el.tagName, parent.tagName);
}

// Takes the element at `path` out of the file (Delete on the source). Alone on its lines, its
// lines go with the comments right above it (its `<!-- header -->`), and a blank line left
// doubled goes too; inline, its text and the spaces after it. Returns {text, path} of the parent.
export function remove(html, path) {
  const el = get(tree(html), path);
  if (FIXED.has(el.tagName)) throw new Error(`<${el.tagName}> cannot be deleted`);
  let [s, e] = [loc(el).startOffset, end(el)];
  const ind = indentAt(html, s);
  const tail = ind != null && html.slice(e).match(/^[ \t]*(\n|$)/)?.[0];
  const cut = (a, b) => ({ text: html.slice(0, a) + html.slice(b), path: path.slice(0, -1) });
  if (!tail) {
    const [after, before] = [html.slice(e).match(/^[ \t]*/)[0], ind == null ? html.slice(0, s).match(/[ \t]*$/)[0] : ""];
    return after && /\s|>/.test(html[s - 1] ?? "") ? cut(s, e + after.length) : cut(s - before.length, e);
  }
  [s, e] = [s - ind.length, e + tail.length];
  for (let m; (m = html.slice(0, s).match(/(?:^|\n)([ \t]*<!--(?:(?!-->)[\s\S])*-->[ \t]*\n)$/)); ) s -= m[1].length;
  if (/(^|\n)[ \t]*\n$/.test(html.slice(0, s)) && /^[ \t]*(\n|$)/.test(html.slice(e))) e += html.slice(e).match(/^[ \t]*\n?/)[0].length;
  return cut(s, e);
}

// Copies the element at `path` right after it: its text as in the file, at its indentation. Returns {text, path} of the copy.
export function copy(html, path) {
  const el = get(tree(html), path);
  if (FIXED.has(el.tagName)) throw new Error(`<${el.tagName}> cannot be copied`);
  const [s, e] = [loc(el).startOffset, end(el)];
  const put = place(html, el.parentNode, path.at(-1) + 1, html.slice(s, e), indentAt(html, s));
  return kept(splice(html, [put.slice(0, 3)]), [...path.slice(0, -1), path.at(-1) + 1], el.tagName, el.parentNode.tagName);
}

// The element at `path` as Ctrl+C takes it, each text what `insert` takes: {raw} as written; {flat}
// what frame `width` shows, with no @media (for a page of other breakpoints, or a design canvas);
// {loose} the same without its own place (position, sides), for a new parent. A <body> comes as a
// <div>; `name`: its layer's when it has none.
const PLACE = new Set(["position", "inset", "left", "top", "right", "bottom"]);
export function clip(html, path, { width, name }) {
  const el = get(tree(html), path);
  if (el.tagName !== "body" && FIXED.has(el.tagName)) throw new Error(`<${el.tagName}> cannot be copied`);
  const l = loc(el), s = l.startOffset, e = end(el), edits = [];
  if (el.tagName === "body") edits.push([s + 1, s + 5, "div"], [l.endTag.startOffset + 2, l.endTag.startOffset + 6, "div"]);
  if (name && !el.attrs.some((a) => a.name === "data-name")) edits.push([l.startTag.endOffset - 1, l.startTag.endOffset - 1, ` data-name=${quote(name)}`]);
  const at = (drop) => {
    const out = [];
    const walk = (n) => {
      const style = ownTag(n);
      if (style) {
        const decls = scopeDecls(styleCss(html, style)).map((d) => ({ name: d.name, value: valueAt(d.value, width) }));
        out.push(restyle(html, style, widthRules(decls.filter((d) => d.value != null && !(drop && n === el && PLACE.has(d.name))))));
      }
      kids(n).forEach(walk);
    };
    walk(el);
    return out;
  };
  const text = (more) => {
    const cut = splice(html.slice(0, e), [...edits, ...more]);
    return (indentAt(html, s) ?? "") + cut.slice(s);
  };
  return { raw: text([]), flat: text(at(false)), loose: text(at(true)) };
}

// The siblings at `paths` put into a new element `snippet` (insert's) at the place of the first, in
// the file's order (Ctrl+Alt+G). Returns {text, path} of the new element.
export function wrap(html, paths, snippet) {
  const parent = paths[0].slice(0, -1);
  if (!paths.every((p) => p.length === paths[0].length && isPrefix(parent, p))) throw new Error("only siblings go into one frame");
  const at = paths.map((p) => p.at(-1)).toSorted((a, b) => a - b);
  let { text, path } = insert(html, parent, at[0], snippet);
  const s = ownTag(get(tree(text), path)) ? 1 : 0;
  at.forEach((i, n) => ({ text } = move(text, [...parent, i + 1 - n], path, n + s)));
  return { text, path };
}

// The element at `path` taken out and its children put in its place, in their order (Ctrl+Backspace);
// its own <style> and classes go with it (`lost`). Returns {text, path: the first child's, paths,
// from: the index its first child had in it}.
export function unwrap(html, path) {
  const el = get(tree(html), path);
  if (FIXED.has(el.tagName)) throw new Error(`<${el.tagName}> cannot be taken out`);
  if (el.childNodes.some((n) => n.nodeName === "#text" && n.value.trim())) throw new Error(`<${el.tagName}> is text: it has no layers to keep`);
  const [parent, i, s] = [path.slice(0, -1), path.at(-1), ownTag(el) ? 1 : 0];
  const n = kids(el).length - s;
  if (!n) throw new Error(`<${el.tagName}> holds no layer: Delete takes it out`);
  let text = html;
  for (let k = 0; k < n; k++) ({ text } = move(text, [...parent, i + k, s], parent, i + k));
  const paths = Array.from({ length: n }, (_, k) => [...parent, i + k]);
  return { text: remove(text, [...parent, i + n]).text, path: paths[0], paths, from: s, lost: !!s || classesOf(el).length > 0 };
}

// Inserts one element written as HTML (`snippet`) at child `index` of `parent`. Leading tabs
// of its lines are levels of the file's own indentation.
export function insert(html, parent, index, snippet) {
  snippet = snippet.replace(/^\t+/gm, (t) => unit(html).repeat(t.length));
  const frag = parseFragment(snippet);
  if (kids(frag).length !== 1 || frag.childNodes.some((n) => n.nodeName === "#text" && n.value.trim())) throw new Error("the snippet must be one element");
  const from = snippet.replace(/^\s*\n/, "").match(/^[ \t]*/)[0];
  const p = get(tree(html), parent);
  index = past(p, index);
  return kept(splice(html, [place(html, p, index, snippet.trim(), from).slice(0, 3)]), [...parent, index], kids(frag)[0].tagName, p.tagName);
}

// Where something inserted beside the element at `path` goes (D6): at the end of it when it takes
// children and holds no text (before the scripts that close it); else, or `after` (Ctrl+V), right
// after it, but never beside <body> or <head>.
const TAIL = new Set(["script", "template", "noscript", "style", "link", "meta"]);
export function slot(html, path, after = false) {
  if (after && path.length > 1) return { parent: path.slice(0, -1), index: path.at(-1) + 1 };
  const el = get(tree(html), path);
  const text = TEXT.has(el.tagName) || el.childNodes.some((n) => n.nodeName === "#text" && n.value.trim());
  if (VOID.has(el.tagName) || el.tagName === "html" || text) {
    if (FIXED.has(el.tagName)) throw new Error(`nothing goes beside <${el.tagName}>`);
    return { parent: path.slice(0, -1), index: path.at(-1) + 1 };
  }
  const list = kids(el);
  let index = list.length;
  while (index && TAIL.has(list[index - 1].tagName)) index--;
  return { parent: path, index };
}

// The first element with class `cls` written in the page, as its text in the file with the
// indentation of its first line (what `insert` takes), or null.
export function instance(html, cls) {
  const find = (n) => {
    for (const k of kids(n)) {
      if (k.sourceCodeLocation && classesOf(k).includes(cls) && endOrNull(k) != null) return k;
      const hit = find(k.tagName === "template" ? k.content : k);
      if (hit) return hit;
    }
  };
  const el = find(tree(html));
  if (!el) return null;
  const s = loc(el).startOffset;
  return (indentAt(html, s) ?? "") + html.slice(s, end(el));
}

// Sets an attribute (null removes it, true writes it bare: `required`); an existing one keeps its place, a new one goes last.
export function setAttr(html, path, name, value) {
  if (!/^[a-zA-Z_:][\w:.-]*$/.test(name)) throw new Error(`bad attribute name "${name}"`);
  const l = loc(get(tree(html), path));
  const old = l.attrs?.[name.toLowerCase()];
  if (!old && value == null) return { text: html, path };
  const str = value == null ? "" : value === true ? name : `${name}=${quote(String(value))}`;
  let edit;
  if (old && value == null) edit = [old.startOffset - html.slice(0, old.startOffset).match(/\s*$/)[0].length, old.endOffset, ""];
  else if (old) edit = [old.startOffset, old.endOffset, str];
  else {
    const a = Math.max(l.startTag.startOffset + 1 + html.slice(l.startTag.startOffset + 1).match(/^[^\s/>]+/)[0].length, ...Object.values(l.attrs ?? {}).map((x) => x.endOffset));
    edit = [a, a, ` ${str}`];
  }
  return { text: splice(html, [edit]), path };
}

// The data-name of every element of the page, in its order.
export function layerNames(html) {
  const out = [];
  const walk = (n) => (n.attrs?.forEach((a) => a.name === "data-name" && out.push(a.value)), n.childNodes?.forEach(walk), n.content && walk(n.content));
  walk(tree(html));
  return out;
}

// The element at `path` named "<base> <n>" (nextName) if it has no name (D5: an old layer is named
// when first touched); `force`: even if it has one (what the dock and Ctrl+V put in, named by type).
export function nameLayer(html, path, base, force = false) {
  if (!autoBase(`${base} 1`)) throw new Error(`"${base}" is not a layer type`);
  if (!force && get(tree(html), path).attrs.some((a) => a.name === "data-name")) return { text: html, path };
  return setAttr(html, path, "data-name", nextName(base, layerNames(html)));
}

// A layer renamed (F2, Enter in the Layers, MCP `rename`): its data-name, never empty.
export function rename(html, path, name) {
  const v = String(name ?? "").trim().replace(/\s+/g, " ");
  if (!v) throw new Error("a layer's name cannot be empty");
  const { tagName } = get(tree(html), path);
  if (FIXED.has(tagName)) throw new Error(`<${tagName}> is not a layer`);
  return setAttr(html, path, "data-name", v);
}

// The page's <title> (Page in the panel, D6): its text replaced, or a <title> put last in <head>.
export function setTitle(html, value) {
  const v = String(value ?? "").replace(/\s+/g, " ").trim().replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const head = at(tree(html), [0]);
  const title = kids(head).find((k) => k.tagName === "title");
  if (title) return end(title), { text: splice(html, [[loc(title).startTag.endOffset, loc(title).endTag.startOffset, v]]), path: [] };
  const close = loc(head).endTag?.startOffset;
  if (close == null) throw new Error("<head> has no end tag in the file");
  const pad = indentAt(html, close) ?? "";
  return { text: splice(html, [[close - pad.length, close - pad.length, `${pad}${unit(html)}<title>${v}</title>\n`]]), path: [] };
}

// The text of the element at `path` (the Text tool, P1a 9) made `value`, its whitespace collapsed as
// the page shows it: only what follows its own <style> changes, the blanks around the old text stay;
// an element that holds other elements is refused (rich text is not edited here). The same text: unchanged.
export function setText(html, path, value) {
  const el = get(tree(html), path);
  if (FIXED.has(el.tagName) || VOID.has(el.tagName)) throw new Error(`<${el.tagName}> takes no text`);
  const own = ownTag(el);
  if (kids(el).some((k) => k !== own)) throw new Error(`<${el.tagName}> holds layers: only a text alone is edited`);
  const texts = el.childNodes.filter((n) => n.nodeName === "#text").map((n) => n.value).join("");
  if (!TEXT.has(el.tagName) && !texts.trim()) throw new Error(`<${el.tagName}> holds no text`);
  end(el);
  const v = String(value ?? "").replace(/\s+/g, " ").trim();
  const [s, e] = [own ? end(own) : loc(el).startTag.endOffset, loc(el).endTag.startOffset];
  if (texts.replace(/\s+/g, " ").trim() === v) return { text: html, path };
  const [old, t] = [html.slice(s, e), v.replace(/&/g, "&amp;").replace(/</g, "&lt;")];
  const [, lead, , tail] = old.match(/^(\s*)([\s\S]*?)(\s*)$/);
  // Empty, its <style> on a line of its own: the text on the next line, at the <style>'s indentation.
  const put = own && !old.trim() && old.includes("\n") ? `\n${indentAt(html, loc(own).startOffset) ?? ""}${t}${old}` : `${lead}${t}${tail}`;
  return { text: splice(html, [[s, e, put]]), path };
}

// The tag of a text element (D27, Tag in Typography): Paragraph or Heading 1 to 6 to another; only
// the name in its start and end tags changes, its attributes, its <style> and its content stay.
// Another tag of the element's group (`tagsFor`, D27).
export function setTag(html, path, tag) {
  const el = get(tree(html), path);
  if (!tagsFor(el.tagName).includes(tag)) throw new Error(`<${el.tagName}> cannot become <${tag}>`);
  end(el);
  const [s, e] = [loc(el).startTag.startOffset + 1, loc(el).endTag.startOffset + 2];
  const r = kept(splice(html, [[s, s + el.tagName.length, tag], [e, e + el.tagName.length, tag]]), path, tag, el.parentNode.tagName);
  const count = (n) => kids(n).reduce((c, k) => c + 1 + count(k), 0);
  if (count(tree(r.text)) !== count(tree(html))) throw new Error(`the browser does not keep what <${el.tagName}> holds inside <${tag}>`);
  return r;
}

// Every `name="from"` attribute of the page made `name="to"` (null takes it off) → {text, count};
// the rest of the file stays byte for byte.
export function setAttrAll(html, name, from, to) {
  const edits = [];
  const walk = (n) => {
    const at = n.attrs?.find((a) => a.name === name)?.value === from && n.sourceCodeLocation?.attrs?.[name];
    if (at) {
      const cut = at.startOffset - html.slice(0, at.startOffset).match(/\s*$/)[0].length;
      edits.push(to == null ? [cut, at.endOffset, ""] : [at.startOffset, at.endOffset, `${name}=${quote(String(to))}`]);
    }
    for (const c of [...(n.childNodes ?? []), ...(n.content?.childNodes ?? [])]) walk(c);
  };
  walk(tree(html));
  return { text: splice(html, edits), count: edits.length };
}

// Names the element at `path`: class `cls` goes last in its class list and, with `takeStyle`,
// its `style=""` leaves (it becomes the rule of `cls`). Returns {text, path, style}, `style`
// being what the attribute held ("" without one).
export function addClass(html, path, cls, takeStyle) {
  if (!/^[a-z][\w-]*$/i.test(cls)) throw new Error(`bad class name "${cls}"`);
  const el = get(tree(html), path);
  if (classesOf(el).includes(cls)) throw new Error(`<${el.tagName}> already has .${cls}`);
  const value = (name) => el.attrs.find((a) => a.name === name)?.value ?? "";
  const style = value("style");
  let { text } = setAttr(html, path, "class", value("class").trim() ? `${value("class").trimEnd()} ${cls}` : cls);
  if (takeStyle && style) text = setAttr(text, path, "style", null).text;
  return { text, path, style };
}

// Takes class `cls` off the element at `path` (the rule stays); a class left empty goes.
export function removeClass(html, path, cls) {
  const el = get(tree(html), path);
  const list = classesOf(el);
  if (!list.includes(cls)) throw new Error(`<${el.tagName}> has no .${cls}`);
  const rest = list.filter((c) => c !== cls).join(" ");
  return setAttr(html, path, "class", rest || null);
}

// Class `from` named `to` in every class="" of the page (<template>s included), only that exact
// name; the rest of each attribute and of the file stays byte for byte.
export function renameClassIn(html, from, to) {
  if (!/^[a-z][\w-]*$/i.test(to)) throw new Error(`bad class name "${to}"`);
  const edits = [];
  const walk = (n) => {
    const at = n.sourceCodeLocation?.attrs?.class;
    if (at && classesOf(n).includes(from)) {
      const s = html.slice(at.startOffset, at.endOffset), i = s.indexOf("=") + 1;
      edits.push([at.startOffset, at.endOffset, s.slice(0, i) + s.slice(i).replace(new RegExp(`(^|[\\s"'])${from}(?=[\\s"']|$)`, "g"), `$1${to}`)]);
    }
    for (const c of [...(n.childNodes ?? []), ...(n.content?.childNodes ?? [])]) walk(c);
  };
  walk(tree(html));
  return splice(html, edits);
}

// The hrefs of the page's <link rel="stylesheet">, in order.
export function stylesheets(html) {
  const out = [];
  const walk = (n) => kids(n).forEach((k) => {
    const attr = (name) => k.attrs.find((a) => a.name === name)?.value ?? "";
    if (k.tagName === "link" && /(^|\s)stylesheet(\s|$)/i.test(attr("rel")) && attr("href")) out.push(attr("href"));
    walk(k);
  });
  walk(tree(html));
  return out;
}

// Sets one property of the `style` attribute (null or empty removes it), leaving the others
// as written; a style left empty goes.
export function setStyleProp(html, path, prop, value) {
  const style = get(tree(html), path).attrs.find((a) => a.name === "style")?.value ?? "";
  const root = postcss.parse(`a{${style}}`);
  if (root.nodes.length !== 1) throw new Error(`the style of [${path}] is not a list of declarations`);
  const rule = root.first;
  const old = rule.nodes.filter((n) => n.type === "decl" && n.prop === prop);
  if (value == null || !String(value).trim()) {
    for (const d of old) {
      if (d === rule.first && d.next()) d.next().raws.before = d.raws.before;
      d.remove();
    }
  } else {
    const { value: v } = declaration(prop, value);
    if (old.length) old.at(-1).value = v;
    else rule.append(postcss.decl({ prop, value: v, raws: { before: rule.nodes.length ? " " : "", between: ": " } }));
  }
  const next = root.toString().slice(2, -1);
  return next === style ? { text: html, path } : setAttr(html, path, "style", next.trim() ? next : null);
}

// ---- the element's own style (docs/formato.md, D3)

const valueOf = (d) => `${d.value}${d.important ? " !important" : ""}`;
// A style="" → [{name, value}].
function attrDecls(style) {
  const root = postcss.parse(`a{${style}}`);
  if (root.nodes.length !== 1 || root.first.nodes.some((n) => n.type !== "decl")) throw new Error("the style=\"\" is not a list of declarations");
  return root.first.nodes.map((d) => ({ name: d.prop, value: valueOf(d) }));
}
const styleCss = (html, style) => html.slice(loc(style).startTag.endOffset, loc(style).endTag?.startOffset ?? loc(style).endOffset);

// The element's own CSS as written: {form, decls}, form "scope" (its <style>@scope first child),
// "attr" (its style="") or "none"; decls [{name, value}] with the width-value text of each.
// `doc`: the page already parsed (with locations), for a caller that reads many elements of it.
export function ownStyle(html, path, doc = tree(html)) {
  const el = get(doc, path);
  const style = ownTag(el);
  if (style) return { form: "scope", decls: scopeDecls(styleCss(html, style)) };
  const attr = el.attrs.find((a) => a.name === "style")?.value;
  return attr === undefined ? { form: "none", decls: [] } : { form: "attr", decls: attrDecls(attr) };
}

// The edit [from, to, text] that rewrites the element's <style> with `css` (widthRules's): it keeps
// its form (one line or several) and indentation; with nothing left it goes, and its line when it
// was alone on it.
function restyle(html, style, css) {
  const [s, e] = [loc(style).startOffset, loc(style).endOffset];
  if (!css.base.length && !css.media.length) {
    const ind = indentAt(html, s), tail = html.slice(e).match(/^[ \t]*\n/)?.[0];
    return ind != null && tail ? [s - ind.length, e + tail.length, ""] : [s, e, ""];
  }
  const now = html.slice(s, e).split("\n");
  const own = now.at(-1).match(/^[ \t]*/)[0], pad = now[1]?.match(/^[ \t]*/)[0];
  return [s, e, now.length < 2 ? scopeStyle(css) : scopeStyle(css, [own, pad.startsWith(own) && pad.length > own.length ? pad.slice(own.length) : unit(html)])];
}

// Sets `prop` of the element's own CSS at `width` (setOwn, with the page's {source, widths,
// sense}), rewriting only its <style> (restyle); a new one goes as newStyle puts it. A style="" on
// an element that holds a <style> moves into the base, in the same edit. An element that takes no
// <style> (<img>, SVG) keeps the attribute, with no value per width.
// → {text, path, shift}: shift +1 the element gained its <style>, −1 lost it, 0.
export function setOwnStyle(html, path, prop, value, { width, source, widths, sense, all } = {}) {
  if (width != null && source == null) throw new Error("a width needs its source");
  const x = String(value ?? "").trim();
  if (x) declaration(prop, x);
  const el = get(tree(html), path);
  if (!takesStyle(el)) {
    if (width != null && width !== source) throw new Error(`<${el.tagName}> takes no value per width`);
    return { ...setStyleProp(html, path, prop, x), shift: 0 };
  }
  const style = ownTag(el), l = loc(el), edits = [];
  let decls = style ? scopeDecls(styleCss(html, style)) : [];
  const attr = l.startTag.attrs?.style;
  if (attr) {
    for (const d of attrDecls(el.attrs.find((a) => a.name === "style").value)) decls = setOwn(decls, d.name, d.value, {});
    edits.push([attr.startOffset - html.slice(0, attr.startOffset).match(/\s*$/)[0].length, attr.endOffset, ""]);
  }
  const css = widthRules(setOwn(decls, prop, x, { width, source, widths, sense, all }), source);
  const empty = !css.base.length && !css.media.length;
  let shift = 0;
  if (style) {
    edits.push(restyle(html, style, css));
    shift = empty ? -1 : 0;
  } else if (!empty) {
    edits.push([l.startTag.endOffset, l.startTag.endOffset, newStyle(html, l.startOffset, l.startTag.endOffset, css, unit(html))]);
    shift = 1;
  }
  return { text: splice(html, edits), path, shift };
}

// Every element's <style>@scope of the page through `rebreak` (Add/Remove breakpoint, a new
// source or sense: the page's list `spec` {widths, source, sense} before), each one whose rules
// change rewritten as setOwnStyle does (restyle); the rest of the file byte for byte.
// → {text, changed: how many <style>s were rewritten}.
export function rebreakPage(html, op, spec) {
  const next = rebreak([], op, spec).spec, edits = [];
  const walk = (n) => kids(n).forEach((k) => {
    const style = ownTag(k);
    if (style) {
      const decls = scopeDecls(styleCss(html, style));
      const [was, now] = [widthRules(decls, spec.source), widthRules(rebreak(decls, op, spec).decls, next.source)];
      if (JSON.stringify(was) !== JSON.stringify(now)) edits.push(restyle(html, style, now));
    }
    walk(k.tagName === "template" ? k.content : k);
  });
  walk(tree(html));
  return { text: splice(html, edits), changed: edits.length };
}
