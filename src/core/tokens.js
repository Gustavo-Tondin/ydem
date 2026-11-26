import postcss from "postcss";
import { readFileSync } from "node:fs";
import { listFiles, resolveInside } from "./paths.js";
import { inRange } from "./width-value.js";

// The rules of tokens.css that hold variables (D20, src/core/modes.js): `:root`, a collection's
// default `:root, [data-c="m"]`, another of its modes `[data-c="m"]`.
const NAME = "[a-z][a-z0-9]*(?:-[a-z0-9]+)*";
const ATTR = new RegExp(`^\\[data-(${NAME})=(["'])(${NAME})\\2\\]$`);
// data-name is the layer's name (D10), never a collection.
export const RESERVED = new Set(["name"]);

// What a rule of tokens.css is → {collection, mode, base} (`base`: it holds :root; "" for the
// :root alone) or null for any other selector.
export function ruleMode(selector) {
  const parts = selector.split(",").map((s) => s.trim());
  const base = parts[0] === ":root";
  const rest = parts.slice(+base);
  if (rest.length > 1 || (!base && !rest.length)) return null;
  if (!rest.length) return { collection: "", mode: "", base };
  const m = rest[0].match(ATTR);
  return m && !RESERVED.has(m[1]) ? { collection: m[1], mode: m[3], base } : null;
}

// Custom properties declared on :root or on a [data-*] theme selector, in source order.
// Each: {name, value, selector, media, line}; `media` is the enclosing @media, or "".
export function parseTokens(css) {
  const tokens = [];
  postcss.parse(css).walkDecls(/^--/, (decl) => {
    const rule = decl.parent;
    if (rule.type !== "rule" || !/:root|\[data-/.test(rule.selector)) return;
    const at = rule.parent.type === "atrule" && rule.parent.name === "media" ? `@media ${rule.parent.params}` : "";
    tokens.push({ name: decl.prop, value: decl.value, selector: rule.selector, media: at, line: decl.source.start.line });
  });
  return tokens;
}

// The value of token `name` at viewport width `w` on the `selector` rule (default `:root`) of `tokens`
// (parseTokens' list): the @media range that holds `w`, else the rule outside @media.
export function tokenAt(tokens, name, w, selector = ":root") {
  const own = tokens.filter((t) => t.name === name && t.selector === selector);
  const hit = own.findLast((t) => t.media && inRange(t.media.replace(/^@media\s*/, ""), w));
  return (hit ?? own.findLast((t) => !t.media))?.value;
}

// The tokens of every .css of the project, each with its `file`, `kind` and `used` (how many
// var(--name) the project's .css, .html, .js and .svg hold); a file PostCSS cannot parse is a
// warning, not an error.
export function readTokens(root) {
  const tokens = [];
  const warnings = [];
  for (const file of listFiles(root, ".css")) {
    try {
      for (const t of parseTokens(readFileSync(resolveInside(root, file), "utf8"))) tokens.push({ file, ...t });
    } catch (err) {
      warnings.push(`${file}: ${err.reason ?? err.message}${err.line ? ` (line ${err.line})` : ""}`);
    }
  }
  const used = {};
  for (const ext of [".css", ".html", ".js", ".svg"])
    for (const file of listFiles(root, ext))
      for (const [, name] of readFileSync(resolveInside(root, file), "utf8").matchAll(/var\(\s*(--[\w-]+)/g)) used[name] = (used[name] ?? 0) + 1;
  for (const t of tokens) Object.assign(t, { kind: kind(t.value, tokens), used: used[t.name] ?? 0, ...(!t.media && ruleMode(t.selector)) });
  return { tokens, warnings };
}

const NAMED = new Set(`aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown
burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray
darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue
darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite
forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory
khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen
lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime
limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue
mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive
olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum
powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue
slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke
yellow yellowgreen transparent currentcolor`.split(/\s+/));
const COLOR = /^(#[\da-f]{3,4}|#[\da-f]{6}|#[\da-f]{8}|(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(.*\))$/i;
const LENGTH = /^(0|-?\d*\.?\d+(px|r?em|%|ch|ex|r?lh|[sld]?v(w|h|i|b|min|max)|cq(w|h|i|b|min|max)|pt|pc|cm|mm|in|q)|(clamp|min|max|calc)\(.*\))$/i;
const GENERIC = /(^|,)\s*(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[a-z-]+|math|emoji|fangsong)\s*$/i;
// Top-level words of a value: "clamp(1rem, 2vw, 3rem) 2rem" → 2 words.
const words = (v) => v.match(/(?:[^\s(]+|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))+/g) ?? [];

// What a token holds, for the fields that offer it (D8): "color" (hex, a color function,
// light-dark(), a color name), "length" (one or more lengths or math functions: a padding's
// two values), "font" (a family list ending in a generic family, or a quoted name), or
// "other"; var(--x) is what --x is (`tokens` = the list to look it up in).
export function kind(value, tokens = [], seen = new Set()) {
  const v = value.trim();
  const ref = v.match(/^var\(\s*(--[\w-]+)\s*(?:,.*)?\)$/)?.[1];
  if (ref) {
    const t = !seen.has(ref) && tokens.find((t) => t.name === ref);
    return t ? kind(t.value, tokens, seen.add(ref)) : "other";
  }
  if (COLOR.test(v) || NAMED.has(v.toLowerCase())) return "color";
  if (GENERIC.test(v) || /^(["']).+\1(\s*,|$)/.test(v)) return "font";
  const w = words(v);
  return w.length > 1 ? (w.every((x) => kind(x, tokens, new Set(seen)) === "length") ? "length" : "other") : LENGTH.test(v) ? "length" : "other";
}
