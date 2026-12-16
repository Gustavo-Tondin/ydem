// Lengths as the app writes them (D9 of the P1a): px, to 0.01, "0" for none. It reads px and rem
// (16 px a rem): a folder written in rem opens and edits as it is, the value being text.
export const pxText = (n) => ((n = +(+n).toFixed(2)) ? `${n}px` : "0");
// A length in px or rem → its px; null for anything else (a var(), em, %, a function).
export function pxOf(v) {
  const m = String(v).trim().match(/^(-?\d*\.?\d+)(px|rem)$/);
  return m ? +m[1] * (m[2] === "rem" ? 16 : 1) : null;
}
// A value with each rem length in it as px ("1rem clamp(1rem, 2vw, 3rem)" → "16px clamp(16px, 2vw, 48px)"):
// one spelling, so 1rem and 16px count as the same value.
export const asPx = (v) => String(v).replace(/(?<![\w.-])(-?\d*\.?\d+)rem\b/g, (_, n) => pxText(n * 16));
