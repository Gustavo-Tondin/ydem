// The design canvas (docs/formato.md › "Canvas de desenho") read from its text, with no Node import:
// for the editor too.
import { parse } from "parse5";

const kids = (n) => (n.childNodes ?? []).filter((c) => c.tagName);
// A length in px (or a bare 0) → its number; anything else null.
const px = (v) => (/^-?(\d*\.)?\d+px$|^-?0$/.test(v ?? "") ? parseFloat(v) : null);
// The base `:scope { … }` of an element's <style> text → Map(property → value).
const baseOf = (css) => new Map((css.match(/:scope\s*\{([^{}]*)\}/)?.[1] ?? "").split(";")
  .map((d) => d.match(/^\s*([\w-]+)\s*:\s*([\s\S]*?)\s*$/)).filter(Boolean).map(([, p, v]) => [p.toLowerCase(), v]));

// A design canvas's text → {title, frames: [{path, name, x, y, w, h, fit, line}], problems: [{line, text}]}:
// `title` the canvas's name (its <title>).
// Each element of the <body> is a frame (`path` the child indexes from <html>), placed and sized by
// its <style>'s :scope: `position: absolute`, `left`, `top` and `width` in px, `height` in px with
// `container-type: size` (Fixed) or none with `inline-size` (Fit content: `fit`, `h` null), and
// `contain: layout`. A child without them, a <style> of the <body> and text loose in it are
// `problems` (the lint's design-frame), and that child is no frame.
export function framesOf(html) {
  const frames = [], problems = [];
  const top = kids(kids(parse(html, { sourceCodeLocationInfo: true }))[0]);
  const at = top.findIndex((k) => k.tagName === "body"), body = top[at];
  const title = kids(top.find((k) => k.tagName === "head") ?? {}).find((k) => k.tagName === "title")?.childNodes.map((c) => c.value).join("").trim() ?? "";
  for (const t of body?.childNodes ?? [])
    if (t.nodeName === "#text" && t.value.trim()) problems.push({ line: t.sourceCodeLocation.startLine + (t.value.match(/^\s*/)[0].match(/\n/g)?.length ?? 0), text: `"${t.value.trim().slice(0, 24)}" loose in the <body>: a design canvas holds only frames` });
  kids(body ?? {}).forEach((k, i) => {
    const line = k.sourceCodeLocation?.startLine ?? 0;
    if (k.tagName === "style") return problems.push({ line, text: "a <style> of the <body>: a design canvas holds only frames" });
    const own = kids(k)[0]?.tagName === "style" ? kids(k)[0].childNodes.map((c) => c.value ?? "").join("") : "";
    const d = baseOf(own), h = d.get("height");
    const fit = h === undefined;
    const want = [
      d.get("position") !== "absolute" && "position: absolute",
      ...["left", "top", "width"].filter((p) => px(d.get(p)) === null).map((p) => `${p} in px`),
      !fit && px(h) === null && "height in px (or none: Fit content)",
      d.get("container-type") !== (fit ? "inline-size" : "size") && `container-type: ${fit ? "inline-size (Fit content)" : "size (a fixed height)"}`,
      !/(^|\s)layout(\s|$)/.test(d.get("contain") ?? "") && "contain: layout",
    ].filter(Boolean);
    const name = k.attrs.find((a) => a.name === "data-name")?.value ?? null;
    if (want.length) return problems.push({ line, text: `<${k.tagName}${name ? ` data-name="${name}"` : ""}>: a frame's <style> gives it ${want.join(", ")}` });
    frames.push({ path: [at, i], name, x: px(d.get("left")), y: px(d.get("top")), w: px(d.get("width")), h: fit ? null : px(h), fit, line });
  });
  return { title, frames, problems };
}

// The world a design canvas is drawn in (CL, D7): its frames' box and WORLD_PAD around it (an
// empty canvas: 1440 × 900 at 0, 0). → {x, y, w, h, dx, dy}: the world's top left in the file's
// coordinates, its size (a Fit content frame counts no height: it grows with what it shows), and
// how far the <body> moves for the file's 0, 0 to sit there.
export const WORLD_PAD = 200;
export function worldOf(frames) {
  const [l, t] = frames.length ? [Math.min(...frames.map((f) => f.x)), Math.min(...frames.map((f) => f.y))] : [0, 0];
  const [r, b] = frames.length ? [Math.max(...frames.map((f) => f.x + f.w)), Math.max(...frames.map((f) => f.y + (f.h ?? 0)))] : [1440, 900];
  return { x: l - WORLD_PAD, y: t - WORLD_PAD, w: Math.ceil(r - l + 2 * WORLD_PAD), h: Math.ceil(b - t + 2 * WORLD_PAD), dx: WORLD_PAD - l, dy: WORLD_PAD - t };
}
