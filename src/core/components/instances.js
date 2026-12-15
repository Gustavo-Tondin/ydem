import { parse, parseFragment } from "parse5";
import { VOID } from "../format/index.js";
import { takesStyle } from "../document/index.js";

// A component's instances (D9, D16): the class is the mark. The component `c` is the element with
// class `c` (its 1st variation, the main one, in a page of .ydem/components/), each part an element
// inside it with class `c__part`; an instance is any element with class `c` in a page. A part is
// matched by its class, never by its place: what the instance holds is its own (text, `src`,
// `href`, `alt`, its `style=""`, its <style>, its layer name), the rest is the component's.

const kids = (n) => (n.childNodes ?? []).filter((c) => c.tagName);
const classesOf = (el) => (el.attrs?.find((a) => a.name === "class")?.value ?? "").split(/\s+/).filter(Boolean);
// The attributes an instance keeps as its own; class is merged (the part's, then the instance's others).
// `data-*` (the layer name, a mode of a collection, D20) and `aria-*` are the instance's too.
const OWN_NAMES = new Set(["src", "srcset", "href", "alt", "title", "style", "id"]);
const isOwn = (name) => OWN_NAMES.has(name) || name.startsWith("data-") || name.startsWith("aria-");
const ownTag = (el) => (takesStyle(el) && kids(el)[0]?.tagName === "style" ? kids(el)[0] : undefined);

// The key of an element inside component `block`: `block` (the root), `block__part`, or the class
// of another component (a nested instance, `blocks`); null for an element that is no part.
export function keyOf(el, block, blocks = []) {
  const list = classesOf(el);
  return list.find((c) => c === block) ?? list.find((c) => c.startsWith(`${block}__`) && !c.includes("--")) ?? list.find((c) => blocks.includes(c) && c !== block) ?? null;
}
// Another component inside `block` (`card-badge` in `card` too): an instance, not a part.
const nestedKey = (key, block) => !!key && key !== block && !key.startsWith(`${block}__`);
const textIn = (el) => (el.childNodes ?? []).some((c) => c.nodeName === "#text" && c.value.trim());
// A leaf holds content, not parts: text, no element (an <img>), or another component inside.
export const leaf = (el) => textIn(el) || !kids(el).some((k) => k !== ownTag(el));

// The parts of component `block` in the tree under `el` (pre-order, `el` first), each
// {el, key, leaf}: not inside a leaf nor inside a nested instance.
export function partsOf(el, block, blocks = []) {
  const out = [];
  const walk = (n, root) => {
    const key = keyOf(n, block, blocks);
    const nested = !root && nestedKey(key, block);
    const isLeaf = nested || leaf(n);
    out.push({ el: n, key, leaf: isLeaf });
    if (!isLeaf) for (const k of kids(n)) if (k !== ownTag(n)) walk(k, false);
  };
  walk(el, true);
  return out;
}

const at = (doc, path) => path.reduce((n, i) => n && kids(n)[i], kids(doc)[0]);
const indentAt = (html, offset) => html.slice(html.lastIndexOf("\n", offset - 1) + 1, offset).match(/^[ \t]*$/)?.[0] ?? "";
// Lines after the first moved from indentation `from` to `to`; a blank line stays blank, but the
// last one is the indentation of the end tag that follows it.
const reindent = (text, from, to) => text.split("\n").map((l, i, all) => (i && (l.trim() || i === all.length - 1) && l.startsWith(from) ? to + l.slice(from.length) : l)).join("\n");
const unit = (html) => html.match(/\n([ \t]+)</)?.[1].replace(/^\t.*/, "\t") ?? "    ";
const quote = (v) => `"${String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`;

// The main component at `path` of its page, as the text an instance is inserted with: from its
// start tag to its end, the lines after the first without its indentation → {block, text}.
export function extract(html, path, blocks) {
  const el = at(parse(html, { sourceCodeLocationInfo: true }), path);
  const block = el && classesOf(el).find((c) => blocks.includes(c));
  if (!block) throw new Error(`no component at [${path}]`);
  const l = el.sourceCodeLocation;
  return { block, text: reindent(html.slice(l.startOffset, l.endOffset), indentAt(html, l.startOffset), "") };
}

// What a part must look like to be the same as the main's: its tag, key, the attributes that are
// not the instance's own, and, unless a leaf, its parts in order.
function shape(part, block, blocks) {
  const own = part.attrs.filter((a) => !isOwn(a.name) && a.name !== "class").map((a) => `${a.name}=${a.value}`).sort();
  const key = keyOf(part, block, blocks);
  const sub = partsOf(part, block, blocks);
  const head = `${part.tagName}.${key}[${own}]`;
  return sub[0].leaf || nestedKey(key, block) ? head : `${head}(${kids(part).filter((k) => k !== ownTag(part)).map((k) => shape(k, block, blocks)).join(",")})`;
}

// The instance's text (from its start tag to its end, as written, `indent` its first line's
// indentation in the page) made to follow the main's (`main`, as `extract` gives it): its parts
// as the main has them, in its order and with its tags and attributes; each part the instance
// has keeps its own content and attributes (`isOwn`, its classes beyond the component's, its
// <style>); a part new in the main comes with the main's content; a part the main lost goes.
// The same shape → the instance's text unchanged, byte for byte.
// `reset`: none of it stays but the root's layer name, mode, id and classes beyond the
// component's (Reset, D6): its text, its <style>s (the main's, a nested instance's inside it
// too), its style="", its src the main's again.
export function sync(text, main, { block, blocks = [block], indent = "", step, reset = false } = {}) {
  const frag = (t) => kids(parseFragment(t, { sourceCodeLocationInfo: true }))[0];
  // The instance read with its indentation in front, so its lines line up with its first.
  const src = indent + text;
  const [inst, m] = [frag(src), frag(main)];
  if (!inst || !m || keyOf(inst, block, blocks) !== block) throw new Error(`the instance is no .${block}`);
  if (!reset && shape(inst, block, blocks) === shape(m, block, blocks)) return text;
  // One level: the instance's first child line below its start, else the main's.
  step ??= src.match(/\n([ \t]*)</)?.[1].slice(indent.length) || unit(main);
  // The instance's parts by key, in order: each main part takes the first left of its key.
  const pool = new Map();
  for (const p of partsOf(inst, block, blocks)) if (p.key) (pool.get(p.key) ?? pool.set(p.key, []).get(p.key)).push(p);
  const take = (key) => key && (!reset || key === block) && pool.get(key)?.shift();
  const kept = (name) => isOwn(name) && (!reset || (name !== "style" && !OWN_NAMES.has(name)) || name === "id");
  // The element's content as written (without its own <style>, `bare`), at indentation `to`.
  const inner = (src, el, to, bare = false) => {
    const l = el.sourceCodeLocation, s = bare && ownTag(el)?.sourceCodeLocation;
    return l.endTag ? reindent(src.slice(s ? s.endOffset : l.startTag.endOffset, l.endTag.startOffset), indentAt(src, l.startOffset), to) : "";
  };
  const write = (mp, ind) => {
    const key = keyOf(mp, block, blocks);
    const ip = take(key)?.el;
    const extra = ip ? classesOf(ip).filter((c) => c !== block && !c.startsWith(`${block}__`) && !c.startsWith(`${block}--`)) : [];
    // Each attribute as written where it comes from (`alt=""`, `disabled`), the class made anew.
    const raw = (src, el, name) => {
      const l = el.sourceCodeLocation.attrs[name];
      return src.slice(l.startOffset, l.endOffset);
    };
    const attrs = [];
    for (const a of mp.attrs) {
      if (a.name === "class") attrs.push(`class=${quote([...classesOf(mp), ...extra.filter((c) => !classesOf(mp).includes(c))].join(" "))}`);
      else attrs.push(kept(a.name) && ip?.attrs.some((x) => x.name === a.name) ? raw(src, ip, a.name) : raw(main, mp, a.name));
    }
    if (ip) for (const a of ip.attrs) if (kept(a.name) && !mp.attrs.some((x) => x.name === a.name)) attrs.push(raw(src, ip, a.name));
    const open = `<${mp.tagName}${attrs.map((a) => ` ${a}`).join("")}>`;
    if (VOID.has(mp.tagName)) return open;
    const close = `</${mp.tagName}>`;
    const isLeaf = partsOf(mp, block, blocks)[0].leaf || nestedKey(key, block);
    if (isLeaf) {
      return `${open}${ip && !reset ? inner(src, ip, ind) : inner(main, mp, ind, !reset)}${close}`;
    }
    const lines = [];
    const [from, style] = reset ? [main, ownTag(mp)] : [src, ip && ownTag(ip)];
    if (style) {
      const l = style.sourceCodeLocation;
      lines.push(reindent(from.slice(l.startOffset, l.endOffset), indentAt(from, l.startOffset), ind + step));
    }
    for (const k of kids(mp)) if (k !== ownTag(mp)) lines.push(write(k, ind + step));
    return lines.length ? `${open}\n${lines.map((l) => ind + step + l).join("\n")}\n${ind}${close}` : `${open}${close}`;
  };
  return write(m, indent);
}

// The instances of `block` in the page (not inside another of it) that do not follow `main`
// (`sync`; a function of the instance's classes → the main of its variation, or null to leave
// it) → [[start, end, text]]: the offsets of each one and its text made to follow.
export function instanceEdits(html, main, { block, blocks = [block] }) {
  const mainOf = typeof main === "function" ? main : () => main;
  const doc = parse(html, { sourceCodeLocationInfo: true });
  const edits = [];
  const walk = (n, path) => kids(n).forEach((k, i) => {
    const p = [...path, i];
    if (classesOf(k).includes(block) && k.sourceCodeLocation?.endTag) {
      const l = k.sourceCodeLocation;
      const before = html.slice(l.startOffset, l.endOffset);
      const m = mainOf(classesOf(k));
      const after = m ? sync(before, m, { block, blocks, indent: indentAt(html, l.startOffset), step: unit(html) }) : before;
      if (after !== before) edits.push([l.startOffset, l.endOffset, after]);
      return;
    }
    walk(k.tagName === "template" ? k.content : k, p);
  });
  walk(doc, []);
  return edits;
}

// Every instance of `block` in the page made to follow `main` (`instanceEdits`) → the page's
// text; what is the same stays byte for byte.
export const syncPage = (html, main, opts) =>
  instanceEdits(html, main, opts).sort((a, b) => b[0] - a[0]).reduce((t, [a, b, s]) => t.slice(0, a) + s + t.slice(b), html);

// The instance at `path` of the page made to follow `main` (`sync`, `reset` Reset) → the page's text.
export function syncAt(html, path, main, { block, blocks = [block], reset = false }) {
  const el = at(parse(html, { sourceCodeLocationInfo: true }), path);
  const l = el?.sourceCodeLocation;
  if (!l?.endTag) throw new Error(`no instance at [${path}]`);
  const after = sync(html.slice(l.startOffset, l.endOffset), main, { block, blocks, indent: indentAt(html, l.startOffset), step: unit(html), reset });
  return html.slice(0, l.startOffset) + after + html.slice(l.endOffset);
}

// The instance that holds the element at `path` (D6), the outermost one: {path, block} of its
// root, which may be the element itself; null outside any. On a page of the Components canvas
// (`group`) a main is no instance, a component inside it is.
export function instanceOf(html, path, blocks, { group = false } = {}) {
  let n = kids(parse(html))[0], mains = group ? 1 : 0;
  for (let d = 0; n && d <= path.length; n = kids(n)[path[d++]]) {
    const block = classesOf(n).find((c) => blocks.includes(c));
    if (block && mains-- <= 0) return { path: path.slice(0, d), block };
  }
  return null;
}
// Whether the element at `path` may not change place, go nor take children (`inside`: as the
// parent of what comes in): it is inside an instance, or is its root and something goes into it.
// `open` {path}: the instance being made a variation in place, which edits as a main.
export function locked(html, path, blocks, { group = false, inside = false, open = null } = {}) {
  const i = instanceOf(html, path, blocks, { group });
  if (!i || (!inside && i.path.length === path.length)) return null;
  return open && open.path.join() === i.path.join() ? null : i;
}
