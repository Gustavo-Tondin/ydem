// The Fill's linear gradient as controls (D2), with no Node import: the editor uses it.
// One layer of `linear-gradient()`: its angle in CSS degrees (0 up, 90 right) and its stops as a
// color and an optional position in %. What it does not read (radial, conic, several layers, a
// diagonal like `to top right`, `calc()`, a color hint, a stop with two positions or in px) → null.

const SIDES = { top: 0, right: 90, bottom: 180, left: 270 };
const WORDS = Object.fromEntries(Object.entries(SIDES).map(([w, a]) => [a, `to ${w}`]));
const UNITS = { deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 };
const turn = (a) => +(((a % 360) + 360) % 360).toFixed(2);
const pos = /^-?\d*\.?\d+%$/;

// Top-level pieces of `text`, cut where `cut` matches outside parentheses.
function split(text, cut) {
  const out = [""];
  let depth = 0;
  for (const ch of text) {
    depth += ch === "(" ? 1 : ch === ")" ? -1 : 0;
    if (!depth && cut.test(ch)) out.push("");
    else out[out.length - 1] += ch;
  }
  return out.map((s) => s.trim());
}

// The layers of a background-image or the shadows of a box-shadow: its top-level comma pieces.
export const layersOf = (text) => split(String(text), /,/).filter(Boolean);

// An angle as written → degrees in [0, 360), or null: `135deg`, `0.25turn`, `to right`, `0`.
export function angleOf(text) {
  const side = text.match(/^to (top|right|bottom|left)$/);
  if (side) return SIDES[side[1]];
  const m = text.match(/^(-?\d*\.?\d+)(deg|grad|rad|turn)$/);
  return m ? turn(+m[1] * UNITS[m[2]]) : text === "0" ? 0 : null;
}

function stopOf(text) {
  const [color, at, ...more] = split(text, /\s/).filter(Boolean);
  if (more.length || !color || /^(-?[\d.]|(calc|min|max|clamp)\()/.test(color) || (at && !pos.test(at))) return null;
  return { color, at: at ? parseFloat(at) : null, src: text };
}

// → {angle, src, stops: [{color, at, src}]} or null. `src` keeps the angle as the file has it ("" =
// none written, which is 180°) and each stop's text, so `gradient` writes back what did not change.
export function parseGradient(text) {
  const m = text.trim().match(/^linear-gradient\((.*)\)$/s);
  if (!m || split(text.trim(), /,/).length !== 1) return null;
  const args = split(m[1], /,/);
  let [angle, src] = [angleOf(args[0]), args[0]];
  if (angle === null) {
    if (/^(to|in)\s|\sin\s|^(-?[\d.]|(calc|min|max|clamp)\()/.test(args[0])) return null;
    [angle, src] = [180, ""];
  } else args.shift();
  const stops = args.map(stopOf);
  return stops.length >= 2 && stops.every(Boolean) ? { angle, src, stops } : null;
}

// The text of a gradient: the angle as the file wrote it while it still comes to the same, else the
// side's word at 0/90/180/270° and `Ndeg` at any other; a stop as written while its color and
// position stay. `parseGradient(t)` written back gives `t`, separators as ", ".
export function gradient({ angle, src, stops }) {
  const a = turn(angle);
  const head = src !== undefined && (src === "" ? 180 : angleOf(src)) === a ? src : (WORDS[a] ?? `${a}deg`);
  const same = (s) => s.src && ((o) => o && o.color === s.color && o.at === s.at)(stopOf(s.src));
  const list = stops.map((s) => (same(s) ? s.src : `${s.color}${s.at === null || s.at === undefined ? "" : ` ${+(+s.at).toFixed(2)}%`}`));
  return `linear-gradient(${[head, ...list].filter(Boolean).join(", ")})`;
}

// Where each stop sits, a missing position filled as CSS does: the first at 0, the last at 100,
// the ones between spread evenly between their neighbours with one.
export function positions(stops) {
  const at = stops.map((s) => s.at);
  at[0] ??= 0;
  at[at.length - 1] ??= 100;
  for (let i = 1; i < at.length; i++) {
    if (at[i] !== null) continue;
    const j = at.findIndex((v, k) => k > i && v !== null);
    for (let k = i; k < j; k++) at[k] = at[i - 1] + ((at[j] - at[i - 1]) * (k - i + 1)) / (j - i + 1);
    i = j;
  }
  return at.map((v) => +v.toFixed(2));
}
