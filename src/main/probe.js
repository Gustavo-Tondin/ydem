// Runs inside a rendered page (serialized with toString): no imports, no closures.
// `box` returns [x,y,w,h]; `path` {path, tag, classes}; `tree` returns lines `tag.classes (layer name) [x,y,w,h] "text…"`; `check` returns {type, selector, detail}.
export function probe(kind, { selector = null, depth = 6, limit = 300 } = {}) {
  const skip = new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT", "LINK", "META", "BR", "WBR"]);
  const name = (el) => el.tagName.toLowerCase() + [...el.classList].map((c) => `.${CSS.escape(c)}`).join("");
  // Shortest ancestor chain that matches only this element.
  const sel = (el) => {
    let s = "";
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const same = e.parentElement ? [...e.parentElement.children].filter((c) => name(c) === name(e)) : [e];
      const part = name(e) + (same.length > 1 ? `:nth-of-type(${[...e.parentElement.children].filter((c) => c.tagName === e.tagName).indexOf(e) + 1})` : "");
      s = s ? `${part} > ${s}` : part;
      if (document.querySelectorAll(s).length === 1) return s;
    }
    return s;
  };
  const ownText = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(" ").replace(/\s+/g, " ").trim();
  const box = (r) => [r.left + scrollX, r.top + scrollY, r.width, r.height].map(Math.round);
  const elements = (root) => [root, ...root.querySelectorAll("*")].filter((el) => !skip.has(el.tagName));

  const root = selector ? document.querySelector(selector) : document.body;
  if (!root) throw new Error(`no element matches ${selector}`);

  if (kind === "box") return box(root.getBoundingClientRect());

  // The one element `selector` matches as html-edit names it: child indices from <html>, its tag and classes.
  if (kind === "path") {
    const n = document.querySelectorAll(selector).length;
    if (n !== 1) throw new Error(`${selector} matches ${n} elements, not one`);
    const path = [];
    for (let e = root; e !== document.documentElement; e = e.parentElement) path.unshift([...e.parentElement.children].indexOf(e));
    return { path, tag: root.localName, classes: [...root.classList] };
  }

  if (kind === "tree") {
    const lines = [];
    let omitted = 0;
    const walk = (el, level) => {
      if (skip.has(el.tagName)) return;
      if (lines.length >= limit) return void omitted++;
      const hidden = getComputedStyle(el).display === "none";
      const text = ownText(el);
      const layer = el.getAttribute("data-name");
      lines.push(`${"  ".repeat(level)}${name(el)}${layer ? ` (${layer})` : ""} [${box(el.getBoundingClientRect())}]${hidden ? " hidden" : ""}${text ? ` "${text.length > 40 ? `${text.slice(0, 40)}…` : text}"` : ""}`);
      if (hidden) return;
      const kids = [...el.children].filter((c) => !skip.has(c.tagName));
      if (level + 1 > depth) return kids.length && lines.push(`${"  ".repeat(level + 1)}… ${kids.length} children`);
      for (const c of kids) walk(c, level + 1);
    };
    walk(root, 0);
    if (omitted) lines.push(`… ${omitted} more nodes (raise limit or pass a selector)`);
    return lines;
  }

  // kind === "check"
  const issues = [];
  const add = (type, el, detail) => issues.push({ type, selector: sel(el), detail });
  const vw = document.documentElement.clientWidth;
  const scrollsX = document.documentElement.scrollWidth > vw; // something really pushes the page sideways
  for (const el of elements(root)) {
    const cs = getComputedStyle(el);
    // Not rendered (display: none here or above, closed popover…) → nothing to check.
    if (!el.checkVisibility() || cs.display === "contents") continue;
    // Invisible but laid out: it can still push the page sideways, nothing else matters.
    const seen = el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const r = el.getBoundingClientRect();
    const parent = el.parentElement;
    const pr = parent?.getBoundingClientRect();
    const right = Math.round(r.right + scrollX);
    // Crosses the viewport, and is where the overflow starts (its parent does not).
    if (scrollsX && right > vw + 1 && !(pr && pr.right + scrollX > vw + 1)) {
      add("overflow-x", el, `right edge at ${right} px, viewport ${vw} px`);
      continue;
    }
    // Sticks out of its parent on an axis the parent does not clip. Positioned and
    // transformed elements (decoration, parallax, zoom) are left alone.
    const ps = parent && getComputedStyle(parent);
    if (seen && pr && parent !== document.body && !["absolute", "fixed"].includes(cs.position) && [cs.transform, cs.translate, cs.scale, cs.rotate].every((v) => v === "none") &&
      !ps.display.startsWith("inline") && pr.width > 0 && pr.height > 0 &&
      (((r.left < pr.left - 1 || r.right > pr.right + 1) && ps.overflowX === "visible") || (r.bottom > pr.bottom + 1 && ps.overflowY === "visible")))
      add("outside-parent", el, `box [${box(r)}] outside parent ${name(parent)} [${box(pr)}]`);
    const clips = (o) => o === "hidden" || o === "clip";
    if (!seen) continue;
    // A sideways cut that ends in an ellipsis is asked for, not a problem.
    if (ownText(el) && ((clips(cs.overflowX) && cs.textOverflow !== "ellipsis" && el.scrollWidth > el.clientWidth + 1) || (clips(cs.overflowY) && el.scrollHeight > el.clientHeight + 1)))
      add("text-clipped", el, `content ${el.scrollWidth}×${el.scrollHeight} in ${el.clientWidth}×${el.clientHeight}`);
    if ((r.width === 0 || r.height === 0) && (ownText(el) || el.children.length) && !cs.display.startsWith("inline"))
      add("zero-size", el, `size ${Math.round(r.width)}×${Math.round(r.height)} with content`);
    if (el.tagName === "IMG" && el.complete && el.naturalWidth === 0) add("broken-image", el, `src ${el.getAttribute("src")}`);
  }
  // Text too close to the colour behind it (WCAG 2 AA: 4.5:1, 3:1 from 24 px or 18.66 px bold).
  // Colours read through a 1 px canvas (any CSS colour comes out as sRGB). The background is what
  // the browser paints under the text's middle (elementsFromPoint, below the element; its
  // ancestors when it is not hit-testable), background-colors composed up to an opaque one (white
  // below all); an image, video, canvas, svg or background-image there, or opacity, leaves it alone.
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgba = (c) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "#000";
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const over = ([r, g, b, a], [R, G, B]) => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a)];
  const lum = (c) => c.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const media = (e) => /^(IMG|VIDEO|CANVAS|IFRAME|OBJECT|EMBED|PICTURE)$/.test(e.tagName) || e instanceof SVGElement;
  const stack = (el) => {
    let r = el.getClientRects()[0];
    if (r.top < 0 || r.bottom > innerHeight) (el.scrollIntoView({ block: "center", behavior: "instant" }), (r = el.getClientRects()[0]));
    const all = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const i = all.indexOf(el);
    if (i >= 0) return all.slice(i);
    const up = [];
    for (let e = el; e; e = e.parentElement) up.push(e);
    return up;
  };
  const behind = (el) => {
    const layers = [];
    for (const e of stack(el)) {
      const s = getComputedStyle(e);
      if ((e !== el && media(e)) || s.backgroundImage !== "none" || +s.opacity < 1) return null;
      const c = rgba(s.backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] === 1) break;
    }
    return layers.reduceRight((under, c) => over(c, under), [255, 255, 255]);
  };
  for (const el of elements(root)) {
    const s = getComputedStyle(el);
    if (!ownText(el) || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || !el.getClientRects().length) continue;
    const bg = behind(el);
    if (!bg) continue;
    const fg = over(rgba(s.color), bg);
    const [a, b] = [lum(fg), lum(bg)];
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const size = parseFloat(s.fontSize);
    const need = size >= 24 || (size >= 18.66 && +s.fontWeight >= 700) ? 3 : 4.5;
    const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
    if (ratio < need) add("low-contrast", el, `${ratio.toFixed(2)}:1, needs ${need}:1 (${hex(fg)} on ${hex(bg)}, ${Math.round(size)} px)`);
  }
  // A field lower than one line of its own text (`flex: 1` in a column squeezes it): the text is cut.
  const fields = elements(root).filter((e) => e.matches("input:not([type=hidden], [type=checkbox], [type=radio], [type=range], [type=color], [type=file], [type=image]), select, textarea, button") &&
    (e.value || e.placeholder || e.textContent.trim()) && e.checkVisibility());
  for (const c of fields) {
    const s = getComputedStyle(c);
    const line = s.lineHeight === "normal" ? parseFloat(s.fontSize) * 1.15 : parseFloat(s.lineHeight);
    const inner = c.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom);
    if (c.clientHeight > 0 && inner < line - 1)
      add("squashed", c, `${Math.round(c.getBoundingClientRect().height)} px high, a line of its text is ${Math.round(line)} px + padding ${s.paddingTop} ${s.paddingBottom}`);
  }
  // No accessible name: an <img> without alt (alt="" says decorative), a link, button or field
  // with nothing to name it (its text, aria-label(ledby), title, a <label>, an image with alt
  // inside it; a placeholder is not a label). Hidden from assistive tech (aria-hidden) is skipped.
  const named = (e) => e.getAttribute("aria-label")?.trim() || e.getAttribute("aria-labelledby") || e.title.trim() || e.labels?.length ||
    (!e.matches("input, select, textarea") && (e.textContent.trim() || e.querySelector("img[alt]:not([alt='']), [aria-label], svg title")));
  for (const e of elements(root)) {
    if (!e.checkVisibility() || e.closest("[aria-hidden='true']")) continue;
    if (e.tagName === "IMG" && !e.hasAttribute("alt") && !e.matches("[role=presentation], [role=none]")) add("no-alt", e, `src ${e.getAttribute("src")}`);
    else if (e.matches("a[href], button, input:not([type=hidden], [type=submit], [type=reset], [type=button], [type=image]), select, textarea") && !named(e))
      add("no-name", e, `<${e.tagName.toLowerCase()}> with no text, label, aria-label or title`);
  }
  // A positioned element on top of a control: the browser's own hit test at five points of
  // the control (center and quarters), so stacking and pointer-events count as for a click.
  const positioned = (e) => ["absolute", "fixed", "sticky"].includes(getComputedStyle(e).position);
  const controls = elements(root).filter((e) => e.matches("a[href], button, input:not([type=hidden]), select, textarea") &&
    e.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
  for (const c of controls) {
    let r = c.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (r.top < 0 || r.bottom > innerHeight) (c.scrollIntoView({ block: "center", behavior: "instant" }), (r = c.getBoundingClientRect()));
    for (const [fx, fy] of [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
      const hit = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy);
      if (!hit || c.contains(hit) || hit.contains(c)) continue;
      let p = hit;
      while (p && !positioned(p)) p = p.parentElement;
      if (p && !p.contains(c)) {
        add("overlap", c, `covered by ${sel(p)} at [${box(r)}]`);
        break;
      }
    }
  }
  // Targets under 24×24 px (WCAG 2.5.8) with another target within the 24 px circle around their
  // center (two small ones: centers under 24 px apart). A link inside a sentence (inline, with
  // other text in its block) and native checkboxes and radios are exempt.
  const targets = controls.filter((c) => !c.matches("input[type=checkbox], input[type=radio]") &&
    !(getComputedStyle(c).display === "inline" && (c.parentElement.closest("p, li, td, dd, figcaption, blockquote, label") ?? c.parentElement).textContent.trim() !== c.textContent.trim()))
    .map((c) => ({ c, r: c.getBoundingClientRect() })).filter(({ r }) => r.width >= 1 && r.height >= 1);
  const mid = (r) => [r.left + r.width / 2, r.top + r.height / 2];
  const small = (r) => r.width < 23.5 || r.height < 23.5;
  for (const t of targets) {
    if (!small(t.r)) continue;
    const [x, y] = mid(t.r);
    const near = targets.find((o) => o !== t && !o.c.contains(t.c) && !t.c.contains(o.c) && (small(o.r)
      ? Math.hypot(x - mid(o.r)[0], y - mid(o.r)[1]) < 24
      : Math.hypot(Math.max(o.r.left - x, 0, x - o.r.right), Math.max(o.r.top - y, 0, y - o.r.bottom)) < 12));
    if (near) add("small-target", t.c, `${Math.round(t.r.width)}×${Math.round(t.r.height)} px, under 24×24 with ${sel(near.c)} ${Math.round(Math.hypot(x - mid(near.r)[0], y - mid(near.r)[1]))} px away`);
  }
  // Links to nowhere: a #fragment no element here has (#top and # scroll to the top); a link to
  // another file of the site goes out as `link`, for the main to look for it on disk.
  for (const a of root.querySelectorAll("a[href]")) {
    const u = new URL(a.href);
    if (u.origin !== location.origin) continue;
    if (u.pathname !== location.pathname || u.search !== location.search) issues.push({ type: "link", selector: sel(a), detail: u.pathname });
    else if (u.hash.length > 1 && u.hash.toLowerCase() !== "#top") {
      const id = decodeURIComponent(u.hash.slice(1));
      if (!document.getElementById(id) && !document.getElementsByName(id).length) add("broken-link", a, `no element with id "${id}" on the page`);
    }
  }
  // An id twice breaks its #links and <label for>; the page needs a <title> and a lang.
  for (const [id, els] of Map.groupBy(document.querySelectorAll("[id]"), (e) => e.id))
    if (id && els.length > 1) for (const e of els.slice(1)) add("duplicate-id", e, `id "${id}" is also on ${sel(els[0])}`);
  if (!document.title.trim()) issues.push({ type: "no-title", selector: "head", detail: "the page has no <title>" });
  if (!document.documentElement.lang.trim()) issues.push({ type: "no-lang", selector: "html", detail: "<html> has no lang" });
  scrollTo({ top: 0, behavior: "instant" });
  for (const r of performance.getEntriesByType("resource"))
    if (r.responseStatus >= 400) issues.push({ type: "load-error", selector: new URL(r.name).pathname.replace(/^\/project\//, ""), detail: `HTTP ${r.responseStatus}` });
  return issues;
}
