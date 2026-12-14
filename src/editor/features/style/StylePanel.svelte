<script>
  import { ExportSection } from "../export/index.js";
  import Icon from "../../ui/Icon.svelte";
  import StyleField from "./StyleField.svelte";
  import StyleGroup from "./StyleGroup.svelte";
  import ModeList from "./ModeList.svelte";
  import FloatList from "../../ui/FloatList.svelte";
  import StyleList from "./StyleList.svelte";
  import { Variants, componentAt, multiEdit } from "../components/index.js";
  import { kind, mark } from "../../ui/breakpoint.js";
  import { tick, untrack } from "svelte";
  import { gradient, layersOf, parseGradient, positions, shiftPath, urlFrom, typeIcon, BLURS, SECTIONS, blurOf, tagsFor, valueAt } from "../../../core/format/index.js";
  import { refusal } from "../../ui/refusal.js";
  import { SIDES, SPREAD, Style, giver, namedOf } from "./style.svelte.js";
  import { clean, hint, modeName, parts, round, shown, summary, variable } from "../../ui/values.js";

  // Style panel of the selection (D7: text size, weight, line height and color; gap, padding
  // and margin), written on the element: its <style>@scope, at the width of the frame it was
  // clicked in (docs/formato.md), through `bridge.editHtml`; a token through `bridge.setStyle`.
  // The reading and writing live in `Style` (style.svelte.js).
  // `selected` = Frame.selectionInfo(), with several selected the one clicked last (`others`: the
  // rest of them, each read by a Style of its own behind the panel's; one write goes to all);
  // `source` = the source width of its frame's page, `spec` its breakpoints {widths, source, sense}.
  // `previewOwn(page, path, {css} | {attr})` shows the element's own CSS in the frames without writing.
  // `onpaths(paths, shifts)`: the selection's paths after a write that moved them (the others, then
  // this one; null when none moved) and the <style>s it gave or took ({page, at, by}).
  // `onmatch()`: Select matching layers. `onrules(rules)`: what the panel read for the selection
  // (null while reading another), for the Code tab. `tokens` = bridge.tokens().
  const props = $props();
  // The other selected elements by page, width and selector: their Styles are made again only when they are other elements.
  const idOf = (o) => `${o.page}|${o.width}|${o.selector}`;
  const ids = $derived((props.others ?? []).map(idOf).join("\n"));
  let rest = $state.raw([]);
  $effect(() => {
    rest = !ids ? [] : ids.split("\n").map((k) => {
      const of = () => props.others.find((o) => idOf(o) === k) ?? null;
      return new Style(() => ({ selected: of(), source: props.source, spec: props.spec, tokens: props.tokens, previewOwn: props.previewOwn, onpaths: props.onpaths, onrules() {} }));
    });
  });
  const s = new Style(() => props, () => rest); // a closure: the props object as it is now
  let chip = $state(null); // the element whose width chip is open (a click; the hover opens it too)
  const selected = $derived(props.selected);
  // The elements selected, each once: the same one in several breakpoints (C4) is one.
  const many = $derived(new Set([selected, ...(props.others ?? [])].filter(Boolean).map((o) => `${o.page}|${o.path.join()}`)).size);

  // A segment pressed by the computed value (another one, as inline or contents, presses none and
  // shows as the hint); a click writes it, on the pressed one declared here takes it away.
  const press = (name, v, on) => s.write(name, on && s.p[name].tag === "here" ? "" : v);
  // Layout as Framer's four (sessão 9): Block, Stack down, Stack right, Grid; Wrap is the row's button.
  const stacks = [["block", "square", "Block", "display: block"], ["column", "rows", "Stack down", "display: flex; flex-direction: column"], ["row", "columns", "Stack right", "display: flex"], ["grid", "grid-four", "Grid", "display: grid"]];
  const row = $derived(!selected?.computed["flex-direction"].startsWith("column"));
  const layout = $derived(!selected ? "" : /grid/.test(selected.computed.display) ? "grid" : /flex/.test(selected.computed.display) ? (row ? "row" : "column") : selected.computed.display);
  function stack(v, on) {
    if (on) return s.p.display.tag === "here" && s.write("display", "");
    const unwrap = direction === "wrap" && v !== "row" ? [["flex-wrap", s.p["flex-wrap"].tag === "here" ? "" : "nowrap"]] : []; // a wrap is a row's
    s.writeAll([["display", v === "row" || v === "column" ? "flex" : v], ...unwrap, ...(v === "column" ? [["flex-direction", "column"]] : v === "row" && !row ? [["flex-direction", "row"]] : [])]);
  }
  // Text align: the computed one pressed (start is left).
  const ALIGNS = [["left", "text-align-left", "Left"], ["center", "text-align-center", "Center"], ["right", "text-align-right", "Right"]];
  const aligned = $derived({ start: "left", end: "right" }[selected?.computed["text-align"]] ?? selected?.computed["text-align"]);
  const direction = $derived(row && selected?.computed["flex-wrap"] === "wrap" ? "wrap" : selected?.computed["flex-direction"]);
  function direct(v, on) {
    const wrapped = direction === "wrap";
    const unwrap = ["flex-wrap", s.p["flex-wrap"].tag === "here" ? "" : "nowrap"];
    if (v === "wrap") return s.writeAll(on ? [unwrap] : [["flex-wrap", "wrap"], ...(row ? [] : [["flex-direction", "row"]])]);
    const turn = !wrapped || v !== selected.computed["flex-direction"];
    s.writeAll([...(wrapped ? [unwrap] : []), ...(turn ? [["flex-direction", on && s.p["flex-direction"].tag === "here" ? "" : v]] : [])]);
  }
  // Align (D3), Figma's pad: its columns are the main axis on a row and the grid's justify-items,
  // its lines the cross one (a column the other way round). Each axis at 0-2 (start, center, end) or
  // -1: spread by Gap's Auto (main) or stretched (cross), drawn across the pad. A click writes only
  // the axis that changes; with a spread the main axis stays.
  const at = (v, main) => ((main ? SPREAD[v] : /^(normal|stretch)$/.test(v)) ? -1 : /center/.test(v) ? 1 : /end|right/.test(v) ? 2 : 0);
  const pad = $derived.by(() => {
    if (!s.flex) return null;
    const c = selected.computed;
    const grid = /grid/.test(c.display);
    const [main, cross] = [grid ? "justify-items" : "justify-content", "align-items"];
    const [m, x] = [at(c[main], !grid), at(c[cross], false)];
    const across = grid || row;
    const tags = [s.p[main].tag, s.p[cross].tag];
    const [col, line] = across ? [m, x] : [x, m];
    const span = (i) => (i === -1 ? [1, 4] : [i + 1, i + 2]); // the bars over the whole line when spread or stretched
    const [[r0, r1], [c0, c1]] = [span(line), span(col)];
    return { grid, main, cross, m, x, across, col, line, area: `${r0} / ${c0} / ${r1} / ${c1}`, words: grid ? ["start", "center", "end"] : ["flex-start", "center", "flex-end"],
      origin: tags.includes("here") ? "here" : tags.includes("inherited") ? "inherited" : "none" };
  });
  const NAMES = ["top left", "top", "top right", "left", "center", "right", "bottom left", "bottom", "bottom right"];
  function align(col, line) {
    const { main, cross, m, x, across, grid, words } = pad;
    const [m1, x1] = across ? [col, line] : [line, col];
    s.writeAll([...(m1 !== m && (grid || m !== -1) ? [[main, words[m1]]] : []), ...(x1 !== x ? [[cross, words[x1]]] : [])]);
  }
  const spread = $derived(pad && !pad.grid ? SPREAD[selected.computed["justify-content"]] : undefined);
  // Gap in a flex: Auto, Around or Evenly is the spread; a number takes the spread away, with the
  // gap in one step: its own one taken out, or flex-start over a spread of a class.
  async function gapTo(e) {
    const input = e.currentTarget;
    const t = input.value.trim();
    const to = Object.keys(SPREAD).find((v) => SPREAD[v].toLowerCase() === t.toLowerCase());
    if (to) return s.write("justify-content", to, input, spread);
    if (spread && !t) return void (input.value = spread);
    if (!spread) return s.write("gap", t, input);
    const below = s.rules.groups.some((g) => !g.inherited && g.origin === "rule" && g.decls.some((d) => d.name === "justify-content" && SPREAD[d.value]));
    await s.writeAll([["justify-content", s.p["justify-content"].tag === "here" && !below ? "" : "flex-start"], ["gap", t]], input);
  }
  // Fill, Border and Effects open with a value (D9): while the target or a winning rule declares one
  // of the section's properties, or after its "+", which writes the first one and focuses its field.
  let added = $state("");
  // The section whose Style list is open (D21); another selection closes it.
  let listOf = $state(null);
  $effect(() => void (s.el, (listOf = null), (modeList = null), (tagList = false), (applyList = false), (tagFailed = ""), (imageList = null), (imageFailed = ""), (effectList = false), (adding = null), (otherFailed = ""), (attrFailed = "")));
  // The rows' buttons (sessão 9): padding, radius and border per side, on for an element while the app is open.
  const sidePads = $state({});
  const corners = $state({});
  const sideBorders = $state({});
  const CORNERS = ["border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius"];
  const perSide = $derived(sidePads[s.el] ?? s.pad.length > 2);
  const perCorner = $derived(corners[s.el] ?? CORNERS.some((n) => s.p[n].tag !== "none"));
  const clip = $derived(/hidden|clip/.test(selected?.computed.overflow ?? ""));
  const FILL = SECTIONS.Fill;
  // Other (K2): `+` opens a row with the name and value to type; Enter on the value writes it.
  let adding = $state(null); // the element whose new row is open
  let otherFailed = $state("");
  async function addOther(input) {
    const name = input.closest(".other-row").querySelector("[data-other-name]").value.trim().toLowerCase();
    if (!/^-?[a-z][a-z0-9-]*$/.test(name)) return void (otherFailed = `"${name}" is not a property name`);
    if (!input.value.trim()) return;
    await s.write(name, input.value);
    otherFailed = s.failed?.prop === name ? s.failed.message : "";
    if (!otherFailed) adding = null;
  }
  // Accessibility (D6), folded until opened: the tag in its group and the aria-label. An attribute
  // of the panel's (ATTRS: Accessibility, Image, Form field) written one element at a time.
  const a11y = $state({ open: false });
  let attrFailed = $state("");
  async function writeAttr(name, value) {
    const r = await window.bridge.editHtml({ page: selected.page, op: "attr", path: [...selected.path], el: { tag: selected.node.tag, classes: [...selected.node.classes] }, name, value, ...namedOf(selected) });
    attrFailed = r.error ? refusal(r.error) : "";
  }
  // Height (H3) of the page's width: Auto, as tall as the page; Fixed, the window an app screen stands
  // for (900 by default), the frame cut there. A bare number is px (the field gives it in rem).
  const heightItems = $derived([
    { label: `Fixed height (${props.page?.fixed ?? 900})`, text: String(props.page?.fixed ?? 900), group: "", mode: "Fixed", icon: "size-fixed", turn: true, title: "the window's height: 100vh is it, the frame cut there" },
    { label: "Auto", text: "", group: "", mode: "Auto", icon: "size-hug", turn: true, title: "as tall as the page" },
  ]);
  function setHeight(v, el) {
    const m = v.trim().match(/^(-?\d*\.?\d+)(px|rem)?$/);
    const h = m ? Math.round(m[2] === "rem" ? m[1] * 16 : +m[1]) : null;
    if ((v.trim() && !/^auto$/i.test(v.trim()) && !m) || (m && !(h >= 100 && h <= 16000)))
      return void ((pageFailed = `${m ? h : `"${v}"`} is not a height: 100 to 16000 px, or Auto`), (el.value = props.page.fixed ?? Math.round(props.pageHeight ?? 0)));
    pageFailed = "";
    props.onwidth("height", props.page.width, h);
  }
  // Page (D6): the page selected (`props.page`, its frame: {key, src, section, spec}) shows its
  // Title (<title>), Language (<html lang>) and Background (the <body>'s), then its breakpoints,
  // each edit the frame's menu's (`props.onwidth(op, width, button)`), instead of the sections.
  let head = $state({ title: "", lang: "" });
  let pageFailed = $state("");
  $effect(() => {
    const src = props.page?.src;
    void selected?.version; // read again once the frame shows a change
    if (src) fetch(new URL(`/project/${src}`, location.href)).then((r) => r.text()).then((t) => {
      const d = new DOMParser().parseFromString(t, "text/html");
      if (props.page?.src === src) head = { title: d.title, lang: d.documentElement.lang };
    }, (e) => console.warn(e.message));
  });
  async function writeHead(name, value) {
    const edit = name === "title" ? { op: "title", value } : { op: "attr", path: [], el: { tag: "html" }, name, value };
    const r = await window.bridge.editHtml({ page: props.page.src, ...edit });
    pageFailed = r.error ? refusal(r.error) : "";
  }
  // Image (D6, only an <img>): Source (its src, from the project's images), Fit, Focus and Alt.
  const FITS = { cover: "Cover", contain: "Contain", fill: "Stretch", none: "None" };
  const FOCI = { center: "Center", top: "Top", bottom: "Bottom", left: "Left", right: "Right", "left top": "Top left", "right top": "Top right", "left bottom": "Bottom left", "right bottom": "Bottom right" };
  const focus = (v) => ({ "50% 50%": "center", "50% 0%": "top", "50% 100%": "bottom", "0% 50%": "left", "100% 50%": "right", "0% 0%": "left top", "100% 0%": "right top", "0% 100%": "left bottom", "100% 100%": "right bottom" })[v] ?? v;
  // Form field (D6: input, textarea, select): Type (an input's), Placeholder, Name, Required.
  const FIELD = ["input", "textarea", "select"];
  const TYPES = { text: "Text", email: "Email", number: "Number", tel: "Phone", url: "URL", password: "Password", search: "Search", date: "Date", time: "Time", checkbox: "Checkbox", radio: "Radio" };
  const typed = $derived(selected?.node.attrs?.type?.toLowerCase() || "text");
  // Modes (D20; formato-modos.html, 3): a row per collection the element sets; + picks a collection,
  // then its mode; − is Auto. `modeList` {collection: name | null, anchor} the list open.
  let modeList = $state(null);
  const modal = $derived((props.vars?.collections ?? []).filter((c) => c.name && c.modes.length > 1));
  const ownModes = $derived(selected ? (selected.version, selected.modes("own")) : {});
  const setModes = $derived(modal.filter((c) => ownModes[c.name]));
  const pickMode = (collection, mode) => (mode === null ? (modeList = { ...modeList, collection }) : s.modeOp(collection, mode).then(() => (modeList = null)));
  async function add(e, title, [prop, value]) {
    const box = e.currentTarget.closest(".style__section");
    added = `${s.el}|${title}`;
    await tick();
    box.querySelector(`[data-prop="${prop}"]`)?.focus();
    s.write(prop, typeof value === "function" ? await value() : value);
  }
  const firstColor = async () => (await s.choices("color")).items[0]?.text ?? "transparent";
  const firstShadow = async () => (await s.choices("shadow")).items[0]?.text ?? "0 0.25rem 1rem rgb(0 0 0 / 15%)";
  // Effects (D6, sessão 9): a row per effect, Drop and Inner shadow the items of box-shadow, Layer
  // and Background blur a filter or backdrop-filter that is one blur(); + opens the list under it.
  const EFFECTS = { drop: "Drop shadow", inner: "Inner shadow", filter: BLURS.filter, "backdrop-filter": BLURS["backdrop-filter"] };
  let effectList = $state(false);
  const shadows = $derived(selected ? layersOf(s.p["box-shadow"].value).filter((x) => x !== "none") : []);
  const blurs = $derived(selected ? Object.keys(BLURS).filter((n) => blurOf(s.p[n]?.value ?? "") !== null) : []);
  const inset = (x) => /(^|\s)inset(\s|$)/.test(x);
  const putShadows = (list, input) => s.write("box-shadow", list.join(", "), input);
  async function addEffect(k) {
    effectList = false;
    added = `${s.el}|Effects`;
    if (k === "drop") return putShadows([...shadows, s.css(await firstShadow())]);
    if (k === "inner") return putShadows([...shadows, "inset 0 0.125rem 0.25rem rgb(0 0 0 / 15%)"]);
    await s.write(k, k === "filter" ? "blur(0.25rem)" : "blur(0.5rem)");
  }
  function setShadow(i, input) {
    const v = s.css(input.value.trim());
    if (!v) return void (input.value = shown(shadows[i]));
    putShadows(shadows.with(i, v), input);
  }
  function setBlur(n, input) {
    const v = input.value.trim();
    if (!v) return void (input.value = blurOf(s.p[n].value));
    s.write(n, `blur(${s.css(v)})`, input);
  }
  // "−" on an open section: each of its declarations in the target taken away, one write.
  function drop(names) {
    added = "";
    s.writeAll(names.map((n) => [n, ""]));
  }
  // Typography open by itself on a text element or an inline one, or one that sets a text property
  // itself; folded on a container (its text inherits it); a click decides for that element while the app is open.
  const TEXT = ["h1", "h2", "h3", "h4", "h5", "h6", "p", "a", "span", "li", "label", "button", "strong", "em", "small", "blockquote", "figcaption"];
  const folds = $state({});
  const spot = $derived(selected && `${selected.page}|${selected.selector}`);
  const typography = $derived(folds[spot] ?? (!!selected && (TEXT.includes(selected.node.tag) || /^inline(-block)?$/.test(selected.computed.display) || SECTIONS.Typography.some((n) => /here|source/.test(s.p[n].tag)))));
  // Tag (D27, D6): Typography's heading level (a Paragraph made a Heading 1 to 6 and back) and
  // Accessibility's tag, another of its group (headings are Typography's); one element at a time, only
  // the tag changes in the file (html-edit's `setTag`), the page reloads with the selection where it was.
  const HEADS = { p: "Paragraph", h1: "Heading 1", h2: "Heading 2", h3: "Heading 3", h4: "Heading 4", h5: "Heading 5", h6: "Heading 6" };
  const tags = $derived(selected ? tagsFor(selected.node.tag).filter((t) => !HEADS[t] || t === "p" || t === selected.node.tag) : []);
  let tagList = $state(false); // "heading" | "a11y" while one is open
  // The chip's Apply to… (C4): its list open, the other breakpoints of the page widest first, then All.
  let applyList = $state(false);
  const applyTo = (w) => ((applyList = false), (chip = null), s.applyTo(w));
  let tagFailed = $state("");
  async function retag(tag) {
    tagList = false;
    if (tag === selected.node.tag) return;
    const r = await window.bridge.editHtml({ page: selected.page, op: "tag", path: [...selected.path], el: { tag: selected.node.tag, classes: [...selected.node.classes] }, tag, ...namedOf(selected) });
    tagFailed = r.error ? refusal(r.error) : "";
  }
  const family = $derived(selected?.computed["font-family"]?.split(",")[0].trim().replace(/^["']|["']$/g, "") ?? "");
  const color = (c) => (c === "rgba(0, 0, 0, 0)" ? "transparent" : c);
  // The background's image (D2): the declaration that holds it (`background-image`, or a `background`
  // with no image longhand), read as a linear gradient's controls (`g`); `g` null = shown as its text.
  const image = $derived.by(() => {
    if (!selected || selected.computed["background-image"] === "none") return null;
    const name = !s.p["background-image"].value && s.p.background.value ? "background" : "background-image";
    const text = s.p[name].value || selected.computed["background-image"];
    return { name, text, g: parseGradient(text) };
  });
  // The image's layers (sessão 9: Fill in layers, the color under them), top first; one picked
  // (`layerPick`) is the one the controls edit. A `background` shorthand is one layer, as written.
  const layers = $derived(!image ? [] : image.name === "background" ? [image.text] : layersOf(image.text));
  let layerPick = $state(null); // {el, i}
  const li = $derived(layerPick?.el === s.el ? Math.min(layerPick.i, layers.length - 1) : 0);
  const layer = $derived(layers[li] ?? "");
  const shownLayers = $derived(selected ? layersOf(selected.computed["background-image"]) : []); // as the frame resolves them (urls whole)
  const withLayer = (text) => (layers.length ? layers.with(li, text) : [text]).join(", ");
  // The write of the picked layer as `text`: a shorthand's image goes to background-image, as before layers.
  const layerWrite = (text) => (image?.name === "background" ? ["background-image", text] : [image?.name ?? "background-image", withLayer(text)]);
  const layerName = (t) => (parseGradient(t) ? "Linear" : t.match(/^url\(\s*["']?([^"')]+)/)?.[1].split("/").at(-1) ?? t.split("(")[0]);
  // + on an open Fill: a layer on top, the color to transparent, picked; − on a row takes it away
  // (with no layer left, the image's declaration goes, or none hides one from elsewhere).
  async function addLayer() {
    const g = gradient({ angle: 180, stops: [{ color: await fromColor(), at: null }, { color: "transparent", at: null }] });
    layerPick = { el: s.el, i: 0 };
    await s.write(image?.name ?? "background-image", [g, ...layers].join(", "));
  }
  function dropLayer(i) {
    layerPick = { el: s.el, i: Math.max(0, i - 1) };
    const rest = layers.toSpliced(i, 1);
    if (rest.length) return s.write(image.name, rest.join(", "));
    const urls = !!image.text.match(/url\(/);
    return s.p[image.name].tag === "here" ? s.writeAll([[image.name, ""], ...(urls ? [["background-size", ""], ["background-position", ""]] : [])]) : s.write("background-image", "none");
  }
  // What the controls show: a drag's or a write's gradient until the file brings the new text.
  let draft = $state(null); // {el, from, g}
  const lin = $derived(draft?.el === s.el && draft.from === image?.text ? draft.g : parseGradient(layer));
  const spots = $derived(lin ? positions(lin.stops) : []);
  let chosen = $state(null); // {el, i}: the stop picked on the bar or in its row
  const picked = $derived(chosen?.el === s.el ? chosen.i : -1);
  // A var() in a stop as the frame resolves it, for the bar and the swatches.
  const paint = (c) => c.replace(/var\((--[\w-]+)\)/g, (m, n) => selected.value(n) || m);
  const bar = $derived(lin && `linear-gradient(90deg, ${lin.stops.map((st, i) => `${paint(st.color)} ${spots[i]}%`).join(", ")})`);
  const live = (g) => ((draft = { el: s.el, from: image.text, g }), s.live(image.name, withLayer(gradient(g))));
  // One write, the declaration that holds the gradient, the other layers as they are.
  async function put(g) {
    draft = { el: s.el, from: image.text, g };
    await s.write(image.name, withLayer(gradient(g)));
    if (s.failed) draft = null;
  }
  // A new gradient's first color: the Fill's, else the first color token.
  async function fromColor() {
    const bg = color(selected.computed["background-color"]);
    return s.p["background-color"].value || (bg === "transparent" ? s.css(await firstColor()) : hex(bg));
  }
  // Linear: the picked layer made a gradient of the color to transparent (the first layer with none).
  async function linear() {
    if (lin) return;
    await s.write(...layerWrite(gradient({ angle: 180, stops: [{ color: await fromColor(), at: null }, { color: "transparent", at: null }] })));
  }
  // An image as Fill (D28): one of the project's, as `url()` from the page (a page of the
  // Components canvas has its <base> at the root), covering the box; Import puts new ones into img/.
  const pic = $derived(image && !lin && layer.match(/^url\(\s*["']?([^"')]+)/)?.[1]);
  let imageList = $state(null); // the project's images while the list is open
  let imageFor = $state("fill"); // which one it picks: the Fill's image or an <img>'s src
  let imageFailed = $state("");
  const projectUrl = (file) => `/project/${file.split("/").map(encodeURIComponent).join("/")}`;
  const fromPage = (file) => urlFrom(selected.page, file);
  const openImages = async (to = "fill") => ((imageFor = to), (imageList = imageList ? null : await window.bridge.images()));
  async function putPic(file) {
    imageList = null;
    if (imageFor === "src") return writeAttr("src", fromPage(file));
    await s.writeAll([layerWrite(`url("${fromPage(file)}")`), ["background-size", s.p["background-size"].value || "cover"], ["background-position", s.p["background-position"].value || "center"]]);
  }
  async function importPics() {
    const r = await window.bridge.importImages();
    imageFailed = r.error ? refusal(r.error) : "";
    if (r.length) await putPic(r[0].file);
  }
  const angled = (a) => ({ ...lin, angle: ((Math.round(a) % 360) + 360) % 360 });
  function angleTo(input) {
    const n = parseFloat(input.value);
    if (isNaN(n)) return void (input.value = `${lin.angle}°`);
    put(angled(n));
  }
  // The angle scrubbed from the dial or the label: 1° per 2 px, Shift 10°; written on release.
  const turnScrub = (handle) => {
    const down = (e) => {
      if (e.button !== 0 || !s.can) return;
      e.preventDefault();
      const [x0, g0] = [e.clientX, lin];
      let g = g0;
      const move = (e) => live((g = angled(g0.angle + Math.trunc((e.clientX - x0) / 2) * (e.shiftKey ? 10 : 1))));
      const up = () => {
        removeEventListener("pointermove", move);
        removeEventListener("pointerup", up);
        if (g !== g0) put(g);
      };
      addEventListener("pointermove", move);
      addEventListener("pointerup", up);
    };
    handle.addEventListener("pointerdown", down);
    return () => handle.removeEventListener("pointerdown", down);
  };
  // A stop: dragged on the bar between its neighbours (written on release, Esc puts it back), a click
  // on the bar adds one with the color before it, Delete or its − takes the picked one away, down to two.
  const stopAt = (stops, i, v) => stops.with(i, { ...stops[i], at: v });
  const percent = (e, box) => Math.round(Math.min(100, Math.max(0, ((e.clientX - box.left) / box.width) * 100)));
  function grab(e, i) {
    if (e.button !== 0 || !s.can) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.focus();
    chosen = { el: s.el, i };
    const [box, g0, x0] = [e.currentTarget.parentElement.getBoundingClientRect(), lin, e.clientX];
    const [lo, hi] = [spots[i - 1] ?? 0, spots[i + 1] ?? 100];
    let g = g0;
    const move = (e) => Math.abs(e.clientX - x0) > 2 && live((g = { ...g0, stops: stopAt(g0.stops, i, Math.min(hi, Math.max(lo, percent(e, box)))) }));
    const stop = (e) => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", stop);
      removeEventListener("keydown", esc, true);
      if (e.type === "keydown") return void ((draft = null), s.live(image.name, s.p[image.name].tag === "here" ? image.text : "")); // the file's again
      if (g !== g0) put(g);
    };
    const esc = (e) => e.key === "Escape" && (e.preventDefault(), e.stopPropagation(), stop(e));
    addEventListener("pointermove", move);
    addEventListener("pointerup", stop);
    addEventListener("keydown", esc, true);
  }
  function addStop(e) {
    if (e.button !== 0 || !s.can) return;
    const p = percent(e, e.currentTarget.getBoundingClientRect());
    const i = spots.findIndex((v) => v > p);
    const k = i === -1 ? lin.stops.length : i;
    chosen = { el: s.el, i: k };
    put({ ...lin, stops: lin.stops.toSpliced(k, 0, { color: lin.stops[Math.max(0, k - 1)].color, at: p }) });
  }
  function dropStop(i) {
    if (lin.stops.length <= 2) return;
    chosen = { el: s.el, i: Math.max(0, i - 1) };
    put({ ...lin, stops: lin.stops.toSpliced(i, 1) });
  }
  function stopKey(e, i) {
    if (e.key !== "Delete" && e.key !== "Backspace") return;
    e.preventDefault();
    e.stopPropagation(); // not the canvas's Delete, which takes the element away
    dropStop(i);
  }
  function placeTo(i, input) {
    const t = input.value.trim();
    const n = parseFloat(t);
    if (t && isNaN(n)) return void (input.value = lin.stops[i].at === null ? "" : `${lin.stops[i].at}%`);
    put({ ...lin, stops: stopAt(lin.stops, i, t ? Math.min(100, Math.max(0, n)) : null) });
  }
  function recolorStop(i, input) {
    const v = s.css(input.value.trim());
    if (!v) return void (input.value = shown(lin.stops[i].color));
    put({ ...lin, stops: lin.stops.with(i, { ...lin.stops[i], color: v }) });
  }
  // `border` in 1-3 words as width, style and color; with more, a word of a kind twice or a side's
  // own border (SIDES), a text field for each declared one.
  const STYLES = ["none", "hidden", "dotted", "dashed", "solid", "double", "groove", "ridge", "inset", "outset"];
  const sides = $derived(SIDES.filter((n) => s.p[n]?.tag !== "none"));
  const border = $derived.by(() => {
    const w = parts(s.p.border.value);
    if (sides.length || w.length > 3) return null;
    const b = { width: "", style: "", color: "" };
    for (const x of w) {
      const k = STYLES.includes(x) ? "style" : /^(-?[\d.]|thin$|medium$|thick$|(calc|clamp|min|max)\()/.test(x) ? "width" : "color";
      if (b[k]) return null;
      b[k] = x;
    }
    return b;
  });
  // One part changed, `border` written whole; a width or color with no style gets solid.
  function setBorder(part, text, input) {
    const b = { ...border, [part]: s.css(text.trim()) };
    if (part !== "width" && b[part] && !b.width) b.width = "1px";
    s.write("border", [b.width, b.style || (b.width || b.color ? "solid" : ""), b.color].filter(Boolean).join(" "), input, shown(border[part]));
  }
  const hex = (c) => c.match(/^rgb\((\d+), (\d+), (\d+)\)$/)?.slice(1).reduce((h, n) => h + (+n).toString(16).padStart(2, "0"), "#") ?? c;
  // Selection colors, as in Figma: each color the selection and its visible children declare in
  // their own CSS, as it holds at this frame's width (a color from a class or from outside is not
  // listed). `uses`: where each declares it, at the width that gives it.
  const NOT = /^(transparent|currentcolor|inherit|initial|unset|revert|revert-layer|none)$/i;
  const isColor = (w) => (w.startsWith("var(") ? (props.tokens ?? []).some((t) => t.kind === "color" && `var(${t.name})` === w) : !NOT.test(w) && CSS.supports("color", w));
  // The colors of a value, each {value, at} (where it starts): a function that is not a color (a
  // gradient, calc()) is walked inside; var(--x) counts when --x is a color token.
  const COLOR_FN = /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)$/i;
  function colorsIn(text, from = 0, to = text.length, out = []) {
    for (let i = from; i < to; ) {
      const m = /^[\w#-]+/.exec(text.slice(i, to));
      if (!m) {
        i++;
        continue;
      }
      let end = i + m[0].length;
      if (text[end] === "(") {
        for (let depth = 0; end < to; end++) if (text[end] === "(") depth++; else if (text[end] === ")" && !--depth) break;
        const whole = text.slice(i, ++end);
        if (m[0] === "var" || COLOR_FN.test(m[0])) isColor(whole) && out.push({ value: whole, at: i });
        else colorsIn(text, i + m[0].length + 1, end - 1, out);
      } else if (isColor(m[0])) out.push({ value: m[0], at: i });
      i = end;
    }
    return out;
  }
  // `text` with each `from` of its colors as `to`, the rest of it as it is.
  const swap = (text, from, to) => colorsIn(text).filter((c) => c.value === from).reduceRight((t, c) => t.slice(0, c.at) + to + t.slice(c.at + from.length), text);
  let palette = $state.raw(null); // {el, list: [{value, uses: [{path, el, prop, width, text}]}]}
  const colorsKey = $derived(s.ready && `${s.el}|${selected.version}`);
  $effect(() => {
    if (!colorsKey) return;
    const [el, page, width, source] = [s.el, selected.page, s.width, props.source];
    const items = untrack(() => selected.within()).map((x) => ({ path: [...x.path], el: { tag: x.el.tag, classes: [...x.el.classes] } }));
    window.bridge.own({ page, paths: items.map((x) => x.path) }).then((owns) => {
      const out = new Map();
      owns.forEach((o, i) => {
        for (const d of o.decls ?? []) {
          const text = valueAt(d.value, width);
          const w = text && giver(d.value, width, source);
          if (w) for (const c of new Set(colorsIn(text).map((c) => c.value)))
            (out.get(c) ?? out.set(c, { value: c, uses: [] }).get(c)).uses.push({ path: items[i].path, el: items[i].el, prop: d.name, width: w, text });
        }
      });
      if (s.el === el) palette = { el, list: [...out.values()] };
    }, (e) => console.warn(e.message));
  });
  const colors = $derived(palette?.el === s.el ? palette.list : []);
  // A color picked (D4): swapped where the selection and its children declare it, each at the width
  // that gives it, one batch (one undo step).
  let recoloring = $state(false);
  let recolored = $state(null); // {el, message}
  async function recolor(c, input) {
    const value = s.css(input.value.trim());
    if (!value || value === c.value) return void (input.value = shown(c.value));
    const el = s.el;
    recoloring = true;
    try {
      const edits = c.uses.map((u) => ({ op: "style", path: u.path, el: u.el, prop: u.prop, width: u.width, source: props.source,
        value: swap(u.text, c.value, value) }));
      const r = await window.bridge.editHtml({ page: selected.page, op: "batch", edits });
      if (r.error) throw new Error(r.error);
      recolored = null;
      // A use that gained or lost its <style> moves the paths under it, as the panel's writes.
      const shifts = (r.all ?? [r]).flatMap((a) => (a.shift ? [{ page: selected.page, at: a.path, by: a.shift }] : []));
      const all = [...(props.others ?? []), selected];
      const paths = all.map((o) => shifts.reduce((p, x) => (o.page === x.page ? shiftPath(p, x.at, x.by) : p), [...o.path]));
      if (shifts.length) props.onpaths(paths.some((p, i) => p.join() !== all[i].path.join()) ? paths : null, shifts);
    } catch (e) {
      recolored = { el, message: refusal(clean(e.message)) };
      input.value = shown(c.value);
    } finally {
      recoloring = false;
    }
  }
  // The canvas's handles of gap, padding, width and height and its move of an absolute element write through the panel's own `Style`.
  export const grip = (name, i) => (name === "move" ? s.move() : name === "width" || name === "height" ? s.size(name) : s.grip(name, i));
  // W and H as Figma's (D6): Fill when it fills its parent (or 100%), Hug with no declaration, Fixed a length.
  const size = (name) => ((name === "width" && selected.fill) || s.p[name].value === "100%" ? "Fill" : s.p[name].tag === "none" ? "Hug" : /^-?[\d.]+(rem|px|em)$/.test(s.p[name].value) ? "Fixed" : "");
  // Their list also adds a minimum or a maximum, from the size it has now; a row each, with its remove.
  const LIMITS = ["min-width", "max-width", "min-height", "max-height"];
  const rem = (n) => `${+(parseFloat(selected.computed[n]) / 16).toFixed(4) || 0}rem`;
  const limits = (n) => [`min-${n}`, `max-${n}`].filter((l) => s.p[l].tag === "none").map((l) => ({ label: `Add ${l.replace("-", " ")}…`, text: "", group: "", icon: l.startsWith("min") ? "arrows-in-line-horizontal" : "size-max", turn: n === "height", run: () => s.write(l, rem(n)) }));
</script>

{#snippet choice(name, list, now, pick = (v, on) => press(name, v, on))}
  <div class="style__segments style__segments--icons" data-prop={name} title={list.some(([v]) => v === now) ? s.p[name].note : `${now} · ${s.p[name].note}`}>
    {#each list as [v, icon, label, css] (v)}
      <button class="style__segment" aria-pressed={v === now} aria-label={label} title={css ?? `${name}: ${v}`} data-value={v} disabled={!s.can} onclick={() => pick(v, v === now)}><Icon name={icon} /></button>
    {/each}
    {#if !list.some(([v]) => v === now)}<span class="style__hint">{now}</span>{/if}
  </div>
{/snippet}

{#snippet styleButton(kind)}
  <button class="style__add style__styles" aria-label="{kind} Styles" title="Apply or create a {kind === 'Typography' ? 'text' : kind.toLowerCase()} Style" data-styles={kind}
    style:anchor-name="--styles-{kind}" disabled={!s.can} onclick={() => (listOf = listOf === kind ? null : kind)}><Icon name="grid-four" /></button>
{/snippet}
<!-- The section's Style (D17): its name on top, Detach copies its values onto the element and takes it off. -->
{#snippet applied(kind)}
  {@const st = s.applied[kind]}
  {#if st}
    <div class="style__applied" data-applied={st.name} title="{st.name}: {summary(st)}">
      <span class="style__applied-name">{st.name}</span>
      <button class="style__action style__action--panel" data-detach aria-label="Detach Style" title="Detach Style" disabled={!s.can} onclick={() => s.styleOp("detach", { name: st.name })}><Icon name="link-break" /></button>
    </div>
  {/if}
{/snippet}
<!-- a list's section (Fill, Effects): open with a value or after its +; `plus` {label, title, run(e, open)} keeps the + on the open one -->
{#snippet section(title, names, first, body, plus = null)}
  {@const open = added === `${s.el}|${title}` || names.some((n) => s.p[n].tag !== "none")}
  <div class="style__section" data-section={title} data-open={open}>
    <h2 class="style__title">{title}<span class="style__tools">{@render styleButton(title)}{#if !open || plus}<button class="style__add" style:anchor-name="--add-{title}" aria-label={plus?.label ?? `Add ${title.toLowerCase()}`} title={plus?.title ?? `${first[0]}: ${typeof first[1] === "string" ? first[1] : "the first color token"}`}
      data-add={title} disabled={!s.can} onclick={(e) => (plus ? plus.run(e, open) : add(e, title, first))}><Icon name="plus" /></button>{/if}</span></h2>
    {#if open}{@render applied(title)}{@render body()}{/if}
  </div>
{/snippet}
<!-- the row's button that takes a list's item away: its declarations here, one write -->
{#snippet removeTool(label, names)}
  {@const own = names.filter((n) => s.p[n].tag === "here")}
  <button class="style__action style__action--panel prop-row__tool" aria-label={label} title={own.length ? `${label}: ${own.join(", ")}` : "nothing set here"} data-remove={label} disabled={!own.length || !s.can} onclick={() => drop(own)}><Icon name="minus" /></button>
{/snippet}
<!-- a row of fields over the first two columns: [[name, StyleField's props]] -->
{#snippet fields(list)}
  <div class="prop-row prop-row--fields">
    <div class="prop-row__controls">
      {#each list as [n, o] (n)}<div class="prop-row__cell"><StyleField {s} name={n} {...o} /></div>{/each}
    </div>
  </div>
{/snippet}
<!-- a select in a field (Position, Border's style): the value pressed, capitalized -->
{#snippet pick(name, list, now, onpick)}
  <label class="style__field style__field--pick" data-origin={s.p[name].tag} title="{name} · {s.p[name].note}">
    <select class="style__select" data-prop={name} aria-label={name} disabled={!s.can} value={now} onchange={(e) => onpick(e.currentTarget.value)}>
      {#each [...new Set([...list, now])] as v (v)}<option value={v}>{v[0].toUpperCase() + v.slice(1)}</option>{/each}
    </select>
    <Icon name="caret-down" />
  </label>
{/snippet}
{#snippet padField(i, icon)}
  <div class="prop-row__cell"><StyleField {s} name="padding" tokens="length" {icon} side={i} value={s.sideOf(i)} placeholder={`${selected.padding[+i]}`} onchange={(e) => s.writePad(i, e.currentTarget.value, e.currentTarget)} /></div>
{/snippet}
<!-- an attribute of the element (ATTRS): Enter writes it, Escape gives it back -->
{#snippet attrField(name, prefix, none)}
  {@const v = selected.node.attrs[name] ?? ""}
  <label class="style__field" data-origin={selected.node.attrs[name] != null ? "here" : "none"} title={name}>
    {#if prefix}<span class="style__prefix">{prefix}</span>{/if}
    <input class="style__input" data-attr={name} value={v} placeholder={none} spellcheck="false" disabled={!s.can || many > 1}
      onkeydown={(e) => (e.key === "Enter" ? e.currentTarget.blur() : e.key === "Escape" && ((e.currentTarget.value = v), e.currentTarget.blur()))} onchange={(e) => writeAttr(name, e.currentTarget.value.trim())} />
  </label>
{/snippet}
<!-- a select of a few values with their names (Image's Fit and Focus, Form field's Type); one not listed shows as it is -->
{#snippet named(prop, names, now, onpick, origin = s.p[prop]?.tag ?? "none")}
  <label class="style__field style__field--pick" data-origin={origin} title={prop}>
    <select class="style__select" data-prop={prop} aria-label={prop} disabled={!s.can || many > 1} value={now} onchange={(e) => onpick(e.currentTarget.value)}>
      {#each [...new Set([...Object.keys(names), now])] as v (v)}<option value={v}>{names[v] ?? v}</option>{/each}
    </select>
    <Icon name="caret-down" />
  </label>
{/snippet}

<!-- Page (D6): Title, Language and Background, then the breakpoints with the frame menu's edits -->
{#snippet headField(name, value)}
  <label class="style__field" data-origin={value ? "here" : "none"} title={name === "title" ? "<title>" : "<html lang>"}>
    <input class="style__input" data-head={name} {value} placeholder="None" spellcheck="false" disabled={!s.can}
      onkeydown={(e) => (e.key === "Enter" ? e.currentTarget.blur() : e.key === "Escape" && ((e.currentTarget.value = value), e.currentTarget.blur()))}
      onchange={(e) => writeHead(name, e.currentTarget.value.trim())} />
  </label>
{/snippet}
{#snippet pageSection()}
  {@const spec = props.page.spec}
  <div class="style__section" data-section="Page">
    <h2 class="style__title">Page</h2>
    <div class="prop-row prop-row--default" data-page="title">
      <span class="prop-row__label">Title</span>
      <div class="prop-row__controls">{@render headField("title", head.title)}</div>
    </div>
    <div class="prop-row prop-row--default" data-page="lang">
      <span class="prop-row__label">Language</span>
      <div class="prop-row__controls">{@render headField("lang", head.lang)}</div>
    </div>
    <div class="prop-row prop-row--default" data-page="background">
      <span class="prop-row__label">Background</span>
      <div class="prop-row__controls"><div class="prop-row__cell"><StyleField {s} name="background-color" tokens="color" swatch={color(selected.computed["background-color"])} placeholder={color(selected.computed["background-color"])} /></div></div>
    </div>
    <div class="prop-row prop-row--default" data-page="height">
      <span class="prop-row__label" title="Height at {props.page.width}">Height</span>
      <div class="prop-row__controls"><div class="prop-row__cell">
        <StyleField {s} name="height" tokens="height" menu items={heightItems} value={props.page.fixed ? String(props.page.fixed) : ""} origin={props.page.fixed ? "here" : "none"}
          placeholder={String(Math.round(props.pageHeight ?? 0) || "")} extra={props.page.fixed ? "Fixed" : "Auto"} onchange={(e) => setHeight(e.currentTarget.value, e.currentTarget)} />
      </div></div>
    </div>
    {#if pageFailed}<p class="style__note style__note--failed">{pageFailed}</p>{/if}
  </div>
  <div class="style__section" data-section="Breakpoints">
    <h2 class="style__title">Breakpoints<span class="style__tools">
      <button class="style__action style__action--panel" data-add-breakpoint aria-label="Add breakpoint" title="Add breakpoint" disabled={!s.can} onclick={(e) => props.onwidth("add", null, e.currentTarget)}><Icon name="plus" /></button>
    </span></h2>
    {#each [...spec.widths].sort((a, b) => b - a) as w (w)}
      {@const primary = w === spec.source}
      <div class="prop-row prop-row--default" data-breakpoint={w}>
        <span class="prop-row__label style__breakpoint"><Icon name={kind(w)[1]} />{kind(w)[0]}</span>
        <div class="prop-row__controls"><span class="style__breakpoint-width">{mark(w, spec)}
          <button class="style__action style__action--panel" class:is-on={primary} data-primary={w} aria-pressed={primary} aria-label={primary ? "The primary" : "Make primary"} title={primary ? "The primary" : "Make primary"}
            disabled={!s.can} onclick={() => primary || props.onwidth("source", w)}><Icon name="star" /></button>
        </span></div>
        <button class="style__action style__action--panel prop-row__tool" data-remove="Remove breakpoint" aria-label="Remove breakpoint" title={primary ? "The primary stays: make another width primary first" : "Remove breakpoint"}
          disabled={!s.can || primary} onclick={() => props.onwidth("remove", w)}><Icon name="minus" /></button>
      </div>
    {/each}
  </div>
{/snippet}

<!-- the color under the Fill's image or gradient, with the row's − that takes the whole Fill away -->
{#snippet fillColor()}
  <div class="prop-row prop-row--fields">
    <div class="prop-row__controls"><div class="prop-row__cell"><StyleField {s} name="background-color" tokens="color" swatch={color(selected.computed["background-color"])} placeholder={color(selected.computed["background-color"])} /></div></div>
    {@render removeTool("Remove fill", FILL)}
  </div>
{/snippet}
{#snippet fill()}
  <!-- the layers, top first (sessão 9), the picked one's controls under them, the color at the bottom -->
  {#each layers as t, i (i)}
    <div class="prop-row prop-row--fields fill-layer" class:is-active={i === li && layers.length > 1} data-layer={i}>
      <div class="prop-row__controls">
        <button class="style__field style__tag-pick" aria-pressed={i === li} title={t} onclick={() => (layerPick = { el: s.el, i })}>
          <span class="style__thumb" style:background-image={shownLayers[i] ?? paint(t)}></span><span class="style__mode-name">{decodeURIComponent(layerName(t))}</span>
        </button>
      </div>
      <button class="style__action style__action--panel prop-row__tool" aria-label="Remove layer" title="Remove layer" data-remove-layer={i} disabled={!s.can} onclick={() => dropLayer(i)}><Icon name="minus" /></button>
    </div>
  {/each}
  <!-- the picked layer: Linear (D2) · Image (D28); none lit for one the controls do not read, shown as its text -->
  <div class="style__segments" data-fill={lin ? "linear" : pic ? "image" : image ? "text" : "solid"}>
    <button class="style__segment" aria-pressed={!!lin} title="background-image: linear-gradient(…)" disabled={!s.can} onclick={linear}>Linear</button>
    <button class="style__segment" aria-pressed={!!pic} style:anchor-name="--fill-image" title="background-image: url(…), one of the project's images" data-fill-image disabled={!s.can} onclick={() => openImages()}>Image</button>
  </div>
  {#if imageFailed}<p class="style__note style__note--failed">{imageFailed}</p>{/if}
  {#if lin}
    {@const tag = s.p[image.name].tag}
    {@const can = s.can}
    <!-- svelte-ignore a11y_no_static_element_interactions (a click adds a stop; the stops are the buttons) -->
    <div class="style__grad" data-grad style:--grad={bar} title="click to add a stop" onpointerdown={addStop}>
      {#each lin.stops as st, i (i)}
        <button class="style__stop" class:is-active={i === picked} style:left="{spots[i]}%" style:--stop={paint(st.color)} aria-label="Stop {i + 1}, {shown(st.color)} {spots[i]}%" data-stop={i} disabled={!can}
          onpointerdown={(e) => grab(e, i)} onfocus={() => (chosen = { el: s.el, i })} onkeydown={(e) => stopKey(e, i)}></button>
      {/each}
    </div>
    <div class="style__group">
      <span class="style__tag style__scrub" title="{image.name} · {s.p[image.name].note}" {@attach turnScrub}>Angle</span>
      <div class="style__row style__row--panel">
        <label class="style__field" data-origin={tag} title="0° up, 90° right, as CSS measures">
          <span class="style__dial style__scrub" style:--angle="{lin.angle}deg" {@attach turnScrub}></span>
          <input class="style__input" data-prop="angle" value="{lin.angle}°" disabled={!can} spellcheck="false" onchange={(e) => angleTo(e.currentTarget)}
            onkeydown={(e) => (e.key === "Enter" ? e.currentTarget.blur() : e.key === "Escape" && ((e.currentTarget.value = `${lin.angle}°`), e.currentTarget.blur()))} />
        </label>
        <div class="style__segments style__segments--fit">
          <button class="style__segment" aria-label="Rotate 90°" title="+90°" data-prop="rotate" disabled={!can} onclick={() => put(angled(lin.angle + 90))}><Icon name="arrow-clockwise" /></button>
        </div>
      </div>
    </div>
    <div class="style__group">
      <span class="style__tag">Stops</span>
      {#each lin.stops as st, i (i)}
        <div class="style__row style__row--panel style__stop-row" class:is-active={i === picked} data-stop={i}>
          <label class="style__field style__field--pos" data-origin={tag}>
            <input class="style__input" data-prop="stop-at" value={st.at === null ? "" : `${st.at}%`} placeholder="{spots[i]}%" disabled={!can} spellcheck="false" onfocus={() => (chosen = { el: s.el, i })}
              onchange={(e) => placeTo(i, e.currentTarget)} onkeydown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
          </label>
          <StyleField {s} name={image.name} tokens="color" value={st.color} swatch={paint(st.color)} placeholder="" origin={tag} {can} title="stop {i + 1}: {st.color}" onchange={(e) => recolorStop(i, e.currentTarget)} />
          <button class="style__add style__remove" aria-label="Remove stop {i + 1}" title="remove the stop" disabled={!can || lin.stops.length <= 2} onclick={() => dropStop(i)}><Icon name="minus" /></button>
        </div>
      {/each}
    </div>
    {@render fillColor()}
  {:else if pic}
    <div class="style__group">
      <span class="style__tag">Image</span>
      <button class="style__field style__tag-pick" data-image-pick={pic} title={pic} disabled={!s.can} onclick={() => openImages()}>
        <span class="style__thumb" style:background-image={selected.computed["background-image"]}></span><span class="style__mode-name">{decodeURIComponent(pic.split("/").at(-1))}</span><Icon name="caret-down" />
      </button>
    </div>
    <div class="style__segments" data-fit={s.p["background-size"].value || selected.computed["background-size"]}>
      {#each [["cover", "Fill", "covers the box, cut to fit"], ["contain", "Fit", "all of it inside the box"]] as [v, name, note] (v)}
        <button class="style__segment" aria-pressed={selected.computed["background-size"] === v} title="background-size: {v}: {note}" disabled={!s.can} onclick={() => s.write("background-size", v)}>{name}</button>
      {/each}
    </div>
    {@render fillColor()}
  {:else}
    {#if image}<p class="style__note style__note--mono" data-image title="background image or gradient: edit it in the code">{layer}</p>{/if}
    {@render fillColor()}
  {/if}
{/snippet}

{#snippet stroke()}
  {#if border}
    {@const none = selected.computed["border-top-style"] === "none"}
    <div class="prop-row prop-row--fields"><div class="prop-row__controls"><div class="prop-row__cell">
      <StyleField {s} name="border" side="color" tokens="color" value={border.color} swatch={none ? "" : selected.computed["border-top-color"]} placeholder={none ? "None" : selected.computed["border-top-color"]} onchange={(e) => setBorder("color", e.currentTarget.value, e.currentTarget)} />
    </div></div></div>
    <div class="prop-row prop-row--fields">
      <div class="prop-row__controls">
        <div class="prop-row__cell"><StyleField {s} name="border" side="width" icon="line-vertical" tokens="length" value={border.width} placeholder={round(selected.computed["border-top-width"])} onchange={(e) => setBorder("width", e.currentTarget.value, e.currentTarget)} /></div>
        <label class="style__field style__field--pick" data-origin={s.p.border.tag} title="border style · {s.p.border.note}">
          <select class="style__select" data-prop="border" data-side="style" disabled={!s.can} value={border.style || selected.computed["border-top-style"]} onchange={(e) => setBorder("style", e.currentTarget.value)}>
            {#each [...new Set(["solid", "dashed", "dotted", "double", "none", border.style || selected.computed["border-top-style"]])] as v (v)}<option value={v}>{v[0].toUpperCase() + v.slice(1)}</option>{/each}
          </select>
          <Icon name="caret-down" />
        </label>
      </div>
      <button class="style__action style__action--panel prop-row__tool" class:is-on={sideBorders[s.el]} data-sides="border" aria-pressed={!!sideBorders[s.el]} aria-label="Border per side" title="Border per side" onclick={() => (sideBorders[s.el] = !sideBorders[s.el])}><Icon name="frame-corners" /></button>
    </div>
  {/if}
  {#if !border || sideBorders[s.el]}
    {#each border ? SIDES.slice(0, 4) : [...(s.p.border.tag === "none" ? [] : ["border"]), ...sides] as n (n)}
      <div class="prop-row" data-border={n}>
        <span class="prop-row__label">{n}</span>
        <div class="prop-row__controls"><div class="prop-row__cell"><StyleField {s} name={n} placeholder="" /></div></div>
      </div>
    {/each}
  {/if}
{/snippet}

{#snippet effects()}
  {#each shadows as x, i (i)}
    <div class="prop-row prop-row--default" data-effect={inset(x) ? "inner" : "drop"}>
      <span class="prop-row__label">{inset(x) ? EFFECTS.inner : EFFECTS.drop}</span>
      <div class="prop-row__controls"><div class="prop-row__cell"><StyleField {s} name="box-shadow" tokens="shadow" value={x} placeholder="" title="box-shadow · {s.p['box-shadow'].note}" onchange={(e) => setShadow(i, e.currentTarget)} /></div></div>
      <button class="style__action style__action--panel prop-row__tool" aria-label="Remove effect" title="Remove effect" data-remove="Remove effect" disabled={!s.can || s.p["box-shadow"].tag !== "here"} onclick={() => ((added = ""), putShadows(shadows.toSpliced(i, 1)))}><Icon name="minus" /></button>
    </div>
  {/each}
  {#each blurs as n (n)}
    <div class="prop-row prop-row--default" data-effect={n}>
      <span class="prop-row__label">{BLURS[n]}</span>
      <div class="prop-row__controls"><div class="prop-row__cell"><StyleField {s} name={n} icon="drop-half" tokens="length" value={blurOf(s.p[n].value)} placeholder="" title="{n} · {s.p[n].note}" onchange={(e) => setBlur(n, e.currentTarget)} /></div></div>
      <button class="style__action style__action--panel prop-row__tool" aria-label="Remove effect" title="Remove effect" data-remove="Remove effect" disabled={!s.can || s.p[n].tag !== "here"} onclick={() => ((added = ""), s.write(n, ""))}><Icon name="minus" /></button>
    </div>
  {/each}
{/snippet}

{#if selected && s.ready}
  <section class="style" aria-label="Design" data-for={s.rules.for} data-width={s.width} data-source={props.source}>
    <div class="style__section" data-section="Selection">
      <!-- the layer: its type's icon, name and breakpoint; off the source, the chip counts this width's own values and opens in place -->
      {#if props.page}
      <h2 class="style__title style__title--selection" title="the page"><span class="style__type"><Icon name="file" /></span><span class="style__name">{props.page.src}</span></h2>
      {:else}
      <h2 class="style__title style__title--selection" title={selected.node.type ?? selected.node.tag}><span class="style__type"><Icon name={typeIcon(selected.node.type, row)} /></span>
        <span class="style__name">{many > 1 ? `${many} selected` : selected.label}</span><span class="style__weak" title={s.mark}>{kind(s.width)[0]}</span>
        {#if s.overrides.length}
          {@const n = s.overrides.length}
          <span class="style__chip" class:is-open={chip === s.el || applyList} data-chip={n} role="group" aria-label="{n} {n > 1 ? 'values' : 'value'} at {s.mark}" onpointerleave={() => (chip = null)}>
            <button class="style__chip-count" title="{n} {n > 1 ? 'values' : 'value'} at {s.mark}" onclick={() => (chip = s.el)}>{s.mark} · {n}</button>
            <span class="style__chip-open">{n} {n > 1 ? "values" : "value"} at <b>{s.mark}</b>
              <button class="style__apply" data-apply style:anchor-name="--apply-to" aria-haspopup="dialog" aria-expanded={applyList} onclick={() => (applyList = !applyList)}>Apply to…</button>
              <button class="style__action style__action--panel" data-reset-width aria-label="Reset this width" title="Reset this width" onclick={() => s.resetWidth()}><Icon name="arrow-counter-clockwise" /></button>
            </span>
          </span>
        {/if}
        <span class="style__tools">
          {#if componentAt(selected) && !componentAt(selected).instance && componentAt(selected).c.variants.length > 1}
            <button class="style__action style__action--panel" class:is-on={multiEdit.on} data-multi aria-pressed={multiEdit.on} aria-label="Multi-edit variants"
              title="Multi-edit variants: the same part in every variant" onclick={() => (multiEdit.on = !multiEdit.on)}><Icon name="stack" /></button>
          {/if}
          <button class="style__action style__action--panel" data-match aria-label="Select matching layers" title="Select matching layers" onclick={() => props.onmatch()}><Icon name="selection-all" /></button>
        </span>
      </h2>
      {/if}
      {#if s.failed?.prop === ""}<p class="style__note style__note--failed">{s.failed.message}</p>{/if}
      {#if s.own.error}<p class="style__note style__note--failed">{s.own.error}</p>{/if}
    </div>
    {#if props.page}{@render pageSection()}{:else}
    <Variants {selected} onpick={props.onpick} onhold={props.onhold} own={s.own} source={props.source} />

    {#if s.vars.list.length}
      <div class="style__section style__section--vars">
        <h2 class="style__title">Component<span class="style__where">{s.vars.blocks.join(" ")}</span></h2>
        {#each s.vars.list as v (v.name)}
          <StyleGroup {s} name={v.name} label={v.name} scrubs={v.number}><StyleField {s} name={v.name} placeholder="" swatch={v.swatch} tokens={v.swatch ? "color" : v.number ? "length" : ""} /></StyleGroup>
        {/each}
      </div>
    {/if}

    <div class="style__section" data-section="Position">
      <h2 class="style__title">Position</h2>
      <div class="prop-row">
        <span class="prop-row__label">Position</span>
        <div class="prop-row__controls">{@render pick("position", ["static", "relative", "absolute", "fixed", "sticky"], selected.computed.position, (v) => s.write("position", v))}</div>
      </div>
      {@render fields([["left", { label: "X", tokens: "length" }], ["top", { label: "Y", tokens: "length" }]])}
      {@render fields([["rotate", { icon: "arrow-clockwise" }], ["z-index", { label: "Z" }]])}
    </div>

    <div class="style__section" data-section="Layout">
      <h2 class="style__title">Layout</h2>
      <div class="prop-row prop-row--fields">
        <div class="prop-row__controls">{@render choice("display", stacks, layout, stack)}</div>
        {#if pad && !pad.grid}
          <button class="style__action style__action--panel prop-row__tool" class:is-on={direction === "wrap"} data-prop="flex-wrap" aria-pressed={direction === "wrap"} aria-label="Wrap" title="flex-wrap: wrap · {s.p['flex-wrap'].note}"
            disabled={!s.can} onclick={() => direct("wrap", direction === "wrap")}><Icon name="arrow-u-down-left" /></button>
        {/if}
      </div>
      <div class="prop-row prop-row--fields">
        <div class="prop-row__controls">
          {#each ["width", "height"] as n (n)}
            <div class="prop-row__cell"><StyleField {s} name={n} label={n === "width" ? "W" : "H"} tokens="size" menu extra={size(n)} more={limits(n)} /></div>
          {/each}
        </div>
      </div>
      {#each LIMITS.filter((n) => s.p[n].tag !== "none") as n (n)}
        <div class="prop-row" data-limit={n}>
          <span class="prop-row__label">{n[0].toUpperCase() + n.slice(1).replace("-", " ")}</span>
          <div class="prop-row__controls"><div class="prop-row__cell"><StyleField {s} name={n} tokens="length" /></div></div>
          {@render removeTool(`Remove ${n.replace("-", " ")}`, [n])}
        </div>
      {/each}
      {#if pad}
        <!-- the pad at the left; Gap and Stretch at the right (D3) -->
        <div class="prop-row prop-row--fields">
          <div class="prop-row__controls">
            <div class="style__pad" class:style__pad--column={!pad.across} data-prop="align" data-origin={pad.origin} role="group" aria-label="Align" title="{pad.main} · {pad.cross}">
              {#each NAMES as label, i (label)}
                {@const [col, line] = [i % 3, Math.floor(i / 3)]}
                {@const [m, x] = pad.across ? [col, line] : [line, col]}
                <button class="style__cell" style:grid-area="{line + 1} / {col + 1}" aria-label={label} aria-pressed={(pad.col === -1 || pad.col === col) && (pad.line === -1 || pad.line === line)} data-value="{col},{line}"
                  title="{pad.grid || pad.m !== -1 ? `${pad.main}: ${pad.words[m]} · ` : ""}{pad.cross}: {pad.words[x]}" disabled={!s.can} onclick={() => align(col, line)}></button>
              {/each}
              <span class="style__bars" class:is-stretch={pad.x === -1} aria-hidden="true" style:grid-area={pad.area}
                style:justify-content={pad.m === -1 && !pad.grid ? selected.computed["justify-content"] : "center"} style:align-items={["flex-start", "center", "flex-end"][pad.x] ?? "stretch"}><i></i><i></i><i></i></span>
            </div>
            <div class="prop-row__cell">
              {#if pad.grid}<StyleField {s} name="gap" icon="gap-vertical" tokens="length" extra={hint(selected.computed.gap, s.p.gap.value)} />
              {:else}<StyleField {s} name="gap" icon="gap-vertical" tokens="gap" menu value={spread} origin={spread && s.p["justify-content"].tag} extra={spread ? "" : hint(selected.computed.gap, s.p.gap.value)} onchange={gapTo} />{/if}
              <div class="style__segments">
                <button class="style__segment" class:is-computed={s.p["align-items"].tag === "none"} aria-pressed={pad.x === -1} title="align-items: stretch" data-prop="align-items" data-value="stretch"
                  disabled={!s.can} onclick={() => s.write("align-items", pad.x === -1 ? pad.words[0] : "stretch")}><Icon name={pad.across ? "arrows-out-line-vertical" : "arrows-out-line-horizontal"} />Stretch</button>
              </div>
            </div>
          </div>
        </div>
      {/if}
      <div class="prop-row prop-row--fields" data-padding={perSide ? "sides" : s.split ? "pair" : "one"}>
        <div class="prop-row__controls">
          {#if perSide}
            {#each [["0", "padding-top"], ["1", "padding-right"]] as [i, icon] (i)}{@render padField(i, icon)}{/each}
          {:else if s.split}
            <div class="prop-row__cell"><StyleField {s} name="padding" tokens="length" icon="padding-y" side="v" value={s.sideOf("v")} placeholder={`${selected.padding[0]}`} onchange={(e) => s.writePad("v", e.currentTarget.value, e.currentTarget)} /></div>
            <div class="prop-row__cell"><StyleField {s} name="padding" tokens="length" icon="padding-x" side="h" value={s.sideOf("h")} placeholder={`${selected.padding[3]}`} onchange={(e) => s.writePad("h", e.currentTarget.value, e.currentTarget)} /></div>
          {:else}
            <div class="prop-row__cell"><StyleField {s} name="padding" icon="padding-x" tokens="length" /></div>
          {/if}
        </div>
        <button class="style__action style__action--panel prop-row__tool" class:is-on={perSide} data-sides="padding" aria-pressed={perSide} aria-label="Padding per side" title="Padding per side" onclick={() => (sidePads[s.el] = !perSide)}><Icon name="frame-corners" /></button>
      </div>
      {#if perSide}
        <div class="prop-row prop-row--fields"><div class="prop-row__controls">{#each [["2", "padding-bottom"], ["3", "padding-left"]] as [i, icon] (i)}{@render padField(i, icon)}{/each}</div></div>
      {/if}
      <div class="prop-row prop-row--fields">
        <div class="prop-row__controls">
          <button class="check" role="checkbox" aria-checked={clip} data-prop="overflow" title="overflow: hidden · {s.p.overflow.note}" disabled={!s.can}
            onclick={() => s.write("overflow", clip && s.p.overflow.tag === "here" ? "" : clip ? "visible" : "hidden")}><span class="check__box"><Icon name="check" /></span>Clip content</button>
        </div>
      </div>
    </div>

    <div class="style__section" data-section="Appearance">
      <h2 class="style__title">Appearance<span class="style__tools">
        <button class="style__action style__action--panel" data-hide aria-pressed={selected.computed.display === "none"} aria-label={selected.computed.display === "none" ? "Show" : "Hide"} title="{selected.computed.display === 'none' ? 'Hidden at this width: show' : 'Hide at this width'}" disabled={!s.can || !props.onhide} onclick={() => props.onhide()}><Icon name={selected.computed.display === "none" ? "eye-slash" : "eye"} /></button>
      </span></h2>
      <div class="prop-row prop-row--fields">
        <div class="prop-row__controls">
          <div class="prop-row__cell"><StyleField {s} name="opacity" icon="drop-half" /></div>
          <div class="prop-row__cell"><StyleField {s} name="border-radius" icon="radius" tokens="radius" /></div>
        </div>
        <button class="style__action style__action--panel prop-row__tool" class:is-on={perCorner} data-sides="radius" aria-pressed={perCorner} aria-label="Radius per corner" title="Radius per corner" onclick={() => (corners[s.el] = !perCorner)}><Icon name="corners-out" /></button>
      </div>
      {#if perCorner}
        {#each [CORNERS.slice(0, 2), CORNERS.slice(2)] as pair, j (j)}
          <div class="prop-row prop-row--fields"><div class="prop-row__controls">
            {#each pair as n, i (n)}<div class="prop-row__cell"><StyleField {s} name={n} label={["↖", "↗", "↘", "↙"][j * 2 + i]} tokens="radius" title="{n} · {s.p[n].note}" /></div>{/each}
          </div></div>
        {/each}
      {/if}
      {#if modal.length}
        <div class="style__modes" data-modes>
          <span class="style__tag style__modes-label">Modes<button class="style__add" aria-label="Set a mode" title="Set a mode" data-mode-add style:anchor-name="--modes-add"
            disabled={!s.can || setModes.length === modal.length} onclick={() => (modeList = modeList ? null : { collection: null, anchor: "--modes-add" })}><Icon name="plus" /></button></span>
          {#each setModes as c (c.name)}
            <div class="style__mode" data-mode-row={c.name}>
              <span class="style__mode-coll">{c.name}</span>
              <button class="style__field style__mode-pick" style:anchor-name="--modes-{c.name}" disabled={!s.can} onclick={() => (modeList = { collection: c.name, anchor: `--modes-${c.name}` })}>
                <Icon name="circle-half" /><span class="style__mode-name">{modeName(ownModes[c.name])}</span><Icon name="caret-down" />
              </button>
              <button class="style__add" aria-label="Back to Auto" title="Back to Auto" data-mode-auto={c.name} disabled={!s.can} onclick={() => s.modeOp(c.name, "")}><Icon name="minus" /></button>
            </div>
          {/each}
        </div>
      {/if}
    </div>

    {#if FIELD.includes(selected.node.tag)}
      <div class="style__section" data-section="Form field">
        <h2 class="style__title">Form field</h2>
        {#if selected.node.tag === "input"}
          <div class="prop-row prop-row--default" data-field="type">
            <span class="prop-row__label">Type</span>
            <div class="prop-row__controls">{@render named("type", TYPES, typed, (v) => writeAttr("type", v === "text" && !selected.node.attrs.type ? "" : v), selected.node.attrs.type ? "here" : "none")}</div>
          </div>
        {/if}
        {#if selected.node.tag !== "select"}
          <div class="prop-row prop-row--default" data-field="placeholder">
            <span class="prop-row__label">Placeholder</span>
            <div class="prop-row__controls">{@render attrField("placeholder", "", "None")}</div>
          </div>
        {/if}
        <div class="prop-row prop-row--default" data-field="name">
          <span class="prop-row__label">Name</span>
          <div class="prop-row__controls">{@render attrField("name", "", "None")}</div>
        </div>
        <div class="prop-row prop-row--fields" data-field="required">
          <div class="prop-row__controls">
            <button class="check" role="checkbox" aria-checked={selected.node.attrs.required != null} data-attr="required" title="required" disabled={!s.can || many > 1}
              onclick={() => writeAttr("required", selected.node.attrs.required == null)}><span class="check__box"><Icon name="check" /></span>Required</button>
          </div>
        </div>
        {#if attrFailed}<p class="style__note style__note--failed">{attrFailed}</p>{/if}
      </div>
    {/if}

    {#if selected.node.tag === "img"}
      {@const src = selected.node.attrs.src ?? ""}
      <div class="style__section" data-section="Image">
        <h2 class="style__title">Image</h2>
        <div class="prop-row prop-row--default" data-image-row="src">
          <span class="prop-row__label">Source</span>
          <div class="prop-row__controls">
            <button class="style__field style__tag-pick" style:anchor-name="--image-src" data-image-src={src} title={src} disabled={!s.can || many > 1} onclick={() => openImages("src")}>
              <span class="style__thumb" style:background-image={src && `url("${new URL(src, location.origin + projectUrl(selected.page)).href}")`}></span><span class="style__mode-name">{decodeURIComponent(src.split("/").at(-1)) || "None"}</span><Icon name="caret-down" />
            </button>
          </div>
        </div>
        <div class="prop-row prop-row--default" data-image-row="fit">
          <span class="prop-row__label">Fit</span>
          <div class="prop-row__controls">{@render named("object-fit", FITS, s.p["object-fit"].value || selected.computed["object-fit"], (v) => s.write("object-fit", v))}</div>
        </div>
        <div class="prop-row prop-row--default" data-image-row="focus">
          <span class="prop-row__label">Focus</span>
          <div class="prop-row__controls">{@render named("object-position", FOCI, focus(s.p["object-position"].value || selected.computed["object-position"]), (v) => s.write("object-position", v))}</div>
        </div>
        <div class="prop-row prop-row--stacked" data-image-row="alt">
          <span class="prop-row__label">Alt</span>
          <div class="prop-row__controls">{@render attrField("alt", "Aa", "Decorative")}</div>
        </div>
        {#if attrFailed}<p class="style__note style__note--failed">{attrFailed}</p>{/if}
      </div>
    {:else}
    <div class="style__section" data-section="Typography" data-typography={typography ? "open" : "closed"}>
      <h2 class="style__title"><button class="style__fold" aria-expanded={typography} onclick={() => (folds[spot] = !typography)}><Icon name={typography ? "caret-down" : "caret-right"} />Typography</button>
        <span class="style__tools">{@render styleButton("Typography")}</span></h2>
      {#if typography}
        {@render applied("Typography")}
        {@render fields([["font-family", { tokens: "font" }]])}
        {@render fields([["font-weight", {}], ["font-size", { icon: "text-aa", tokens: "length", extra: hint(selected.computed["font-size"], s.p["font-size"].value) }]])}
        {@render fields([["line-height", { icon: "arrows-vertical", tokens: "length", extra: hint(selected.computed["line-height"], s.p["line-height"].value) }], ["letter-spacing", { icon: "arrows-horizontal", tokens: "length" }]])}
        <div class="prop-row prop-row--fields" data-tag-row>
          <div class="prop-row__controls">
            {@render choice("text-align", ALIGNS, aligned)}
            {#if HEADS[selected.node.tag]}
              <button class="style__field style__tag-pick" style:anchor-name="--tag-pick" title="heading level" disabled={!s.can || many > 1} data-tag={selected.node.tag} onclick={() => (tagList = tagList === "heading" ? false : "heading")}>
                <span class="style__mode-name">{HEADS[selected.node.tag]}</span><Icon name="caret-down" />
              </button>
            {/if}
          </div>
        </div>
        {#if tagFailed}<p class="style__note style__note--failed">{tagFailed}</p>{/if}
        {@render fields([["color", { tokens: "color" }]])}
      {/if}
    </div>
    {/if}
    {@render section("Fill", FILL.slice(0, 3), ["background-color", firstColor], fill, { label: "Add layer", title: "a layer on top: the color to transparent", run: (e, open) => (open ? addLayer() : add(e, "Fill", ["background-color", firstColor])) })}
    <div class="style__section" data-section="Border" data-open="true">
      <h2 class="style__title">Border<span class="style__tools">{@render styleButton("Border")}</span></h2>
      {@render applied("Border")}
      {@render stroke()}
    </div>
    {@render section("Effects", ["box-shadow", ...blurs], ["box-shadow", firstShadow], effects, { label: "Add effect", title: "Add effect", run: () => (effectList = !effectList) })}
    {#if effectList}
      <FloatList name="effect-list" anchor="--add-Effects" label="Effects" below onclose={() => (effectList = false)}>
        {#each Object.entries(EFFECTS) as [k, name] (k)}
          <button class="style__option style__option--pick" data-add-effect={k} disabled={(k === "filter" || k === "backdrop-filter") && !!s.p[k]?.value} title={k === "drop" || k === "inner" ? "box-shadow" : `${k}: blur()`} onclick={() => addEffect(k)}><span class="style__option-name">{name}</span></button>
        {/each}
      </FloatList>
    {/if}
    {#if colors.length}
      <div class="style__section" data-colors>
        <h2 class="style__title">Selection colors</h2>
        {#each colors as c (c.value)}
          {@const resolved = paint(c.value)}
          <div data-color={c.value}>
            <StyleField {s} name="color" tokens="color" pick value={c.value} swatch={resolved} placeholder="" extra={variable(c.value) ? hex(resolved) : ""} origin="here" can={!recoloring && s.can}
              title="{shown(c.value)}{variable(c.value) ? ` · ${hex(resolved)}` : ''} · {c.uses.length} {c.uses.length > 1 ? 'uses' : 'use'}" onchange={(e) => recolor(c, e.currentTarget)} />
          </div>
        {/each}
        {#if recolored?.el === s.el}<p class="style__note style__note--failed">{recolored.message}</p>{/if}
      </div>
    {/if}

    <div class="style__section" data-section="Other">
      <h2 class="style__title">Other<span class="style__tools">
        <button class="style__add" aria-label="Add property" title="Add property: a declaration with no field" data-other-add disabled={!s.can} onclick={() => (adding = s.el)}><Icon name="plus" /></button>
      </span></h2>
      {#each s.other as d (d.name)}
        {@const ignored = !CSS.supports(d.name, d.value)}
        <div class="other-row" class:is-ignored={ignored} data-other={d.name} title={ignored ? "the browser ignores this" : null}>
          <span class="other-row__name" title="{d.name} · {d.note}">{d.name}</span>
          <StyleField {s} name={d.name} placeholder="" />
          <button class="style__action style__action--panel other-row__remove" aria-label="Remove {d.name}" title="Remove" data-other-remove={d.name} disabled={!s.can} onclick={() => s.write(d.name, "")}><Icon name="minus" /></button>
        </div>
      {/each}
      {#if adding === s.el}
        <div class="other-row other-row--new" data-other-new>
          <label class="style__field"><input class="style__input" data-other-name placeholder="property" spellcheck="false" aria-label="Property" {@attach (el) => el.focus()}
            onkeydown={(e) => (e.key === "Enter" || e.key === "Tab") && e.currentTarget.value.trim() && (e.preventDefault(), e.currentTarget.closest(".other-row").querySelector("[data-other-value]").focus())} /></label>
          <label class="style__field"><input class="style__input" data-other-value placeholder="value" spellcheck="false" aria-label="Value" onkeydown={(e) => e.key === "Enter" && addOther(e.currentTarget)} /></label>
          <button class="style__action style__action--panel other-row__remove" aria-label="Cancel" title="Cancel" onclick={() => (adding = null)}><Icon name="x" /></button>
        </div>
        {#if otherFailed}<p class="style__note style__note--failed">{otherFailed}</p>{/if}
      {/if}
    </div>

    <div class="style__section" data-section="Accessibility" data-open={a11y.open}>
      <h2 class="style__title"><button class="style__fold" aria-expanded={a11y.open} onclick={() => (a11y.open = !a11y.open)}><Icon name={a11y.open ? "caret-down" : "caret-right"} />Accessibility</button></h2>
      {#if a11y.open}
        {@const tags = tagsFor(selected.node.tag).filter((t) => !HEADS[t] || t === "p" || t === selected.node.tag)}
        <div class="prop-row" data-a11y="tag">
          <span class="prop-row__label">Tag</span>
          <div class="prop-row__controls">
            <button class="style__field style__tag-pick" style:anchor-name="--a11y-tag" title="the element" disabled={!s.can || many > 1 || tags.length < 2} data-a11y-tag={selected.node.tag} onclick={() => (tagList = tagList === "a11y" ? false : "a11y")}>
              <span class="style__mode-name">{selected.node.tag}</span>{#if tags.length > 1}<Icon name="caret-down" />{/if}
            </button>
          </div>
        </div>
        <div class="prop-row" data-a11y="name">
          <span class="prop-row__label">Name</span>
          <div class="prop-row__controls">{@render attrField("aria-label", "", "None")}</div>
        </div>
        {#if attrFailed}<p class="style__note style__note--failed">{attrFailed}</p>{/if}
      {/if}
    </div>
    {/if}
    <datalist id="style-weights">{#each [100, 200, 300, 400, 500, 600, 700, 800, 900] as w (w)}<option value={w}></option>{/each}</datalist>
    {#if modeList}
      {@const c = modal.find((x) => x.name === modeList.collection)}
      <ModeList collection={c} collections={modal.filter((x) => !ownModes[x.name])} own={c ? ownModes[c.name] : ""} auto={c ? (selected.modes("parent")[c.name] ?? c.modes[0].name) : ""}
        anchor={modeList.anchor} onpick={pickMode} onclose={() => (modeList = null)} />
    {/if}
    <ExportSection {selected} />
    {#if imageList}
      <FloatList name="image-list" anchor={imageFor === "src" ? "--image-src" : "--fill-image"} label="Images" onclose={() => (imageList = null)}>
        <button class="style__option style__option--pick" data-import onclick={importPics}><Icon name="plus" /><span class="style__option-name">Import…</span></button>
        {#if !imageList.length}<p class="style__note image-list__none">No images in the folder yet</p>{/if}
        <div class="image-list__grid">
          {#each imageList as f (f)}
            <button class="image-list__item" class:is-active={imageFor === "src" ? fromPage(f) === selected.node.attrs.src : pic && fromPage(f) === pic} data-pick-image={f} title={f} onclick={() => putPic(f)}>
              <img class="image-list__img" src={projectUrl(f)} alt="" loading="lazy" draggable="false" />
            </button>
          {/each}
        </div>
      </FloatList>
    {/if}
    {#if applyList && s.overrides.length}
      <FloatList name="apply-list" anchor="--apply-to" label="Apply to" onclose={() => (applyList = false)}>
        {#each (props.spec?.widths ?? []).filter((w) => w !== s.width).toSorted((a, b) => b - a) as w (w)}
          <button class="style__option style__option--pick" data-apply-to={w} onclick={() => applyTo(w)}><span class="style__option-name">{mark(w, props.spec)}</span></button>
        {/each}
        <button class="style__option style__option--pick" data-apply-to="all" title="The source's value; no breakpoint keeps its own" onclick={() => applyTo(0)}><span class="style__option-name">All</span></button>
      </FloatList>
    {/if}
    {#if tagList}
      <FloatList name="tag-list" anchor={tagList === "a11y" ? "--a11y-tag" : "--tag-pick"} label="Tag" onclose={() => (tagList = false)}>
        {#each tagList === "a11y" ? tags.map((t) => [t, t]) : Object.entries(HEADS) as [t, name] (t)}
          <button class="style__option style__option--pick" class:is-active={selected.node.tag === t} data-pick-tag={t} onclick={() => retag(t)}>
            <span class="style__option-name">{name}</span>{#if selected.node.tag === t}<Icon name="check" />{/if}
          </button>
        {/each}
      </FloatList>
    {/if}
    {#if listOf}<StyleList {s} kind={listOf} styles={props.styles ?? []} anchor="--styles-{listOf}" onclose={() => (listOf = null)} />{/if}
  </section>
{/if}

<style>
  /* style panel: sections split by a line; a group = its label over its field(s) */
  /* "+": opens a section with nothing declared */
  /* Modes: the label with its +, then a row per collection: name, the mode's field, − */
  .style__modes {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .style__modes-label {
    display: flex;
    align-items: center;
  }

  .style__mode {
    display: grid;
    grid-template-columns: 4.5rem 1fr 1.5rem;
    align-items: center;
    gap: 0.25rem;
  }

  .style__mode-coll {
    overflow: hidden;
    font-size: 0.6875rem;
    text-overflow: ellipsis;
  }

  .style__mode-pick {
    --icon-size: 0.75rem;
    border: none;
    font: inherit;
    text-align: left;
  }

  /* Image (D28): the picture small in its field; the list of the project's images, three across */
  .style__thumb {
    flex: none;
    width: 1rem;
    height: 1rem;
    border-radius: 0.25rem;
    background: center / cover no-repeat;
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .image-list__grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.25rem;
    padding: 0.25rem;
  }

  .image-list__item {
    aspect-ratio: 1;
    overflow: hidden;
    border-radius: var(--radius-group);
    background: var(--chrome);
    box-shadow: inset 0 0 0 1px var(--line);
  }

  .image-list__item:hover,
  .image-list__item.is-active {
    box-shadow: inset 0 0 0 1.5px var(--accent);
  }

  .image-list__img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .image-list__none {
    padding: 0.25rem 0.5rem;
  }

  /* Tag (D27): a field that opens its list; the field's own size of text */
  .style__tag-pick {
    --icon-size: 0.75rem;
    border: none;
    font-family: inherit;
    text-align: left;
  }

  /* Fill's layer rows (sessão 9): the picked one ringed while there are several */
  .fill-layer.is-active .style__tag-pick {
    box-shadow: inset 0 0 0 1px var(--accent);
  }

  /* a breakpoint of the page (Page, D6): its kind with the icon, its mark and the primary's star */
  .style__breakpoint,
  .style__breakpoint-width {
    display: flex;
    align-items: center;
    gap: 0.375rem;
  }

  .style__breakpoint-width {
    justify-content: space-between;
    color: var(--on-chrome);
    font-size: 0.75rem;
    font-variant-numeric: tabular-nums;
  }

  .style__breakpoint-width .style__action:not(.is-on) {
    opacity: 0%;
  }

  .prop-row:is(:hover, :focus-within) .style__breakpoint-width .style__action {
    opacity: 100%;
  }

  .style__mode-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--on-chrome);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .style__add {
    --icon-size: 0.875rem;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 1.5rem;
    height: 1.5rem;
    margin-left: auto;
    border-radius: var(--radius-field);
    color: var(--on-chrome-weak);
  }

  /* a title's buttons at its end (Styles, +, the eye, the Selection's) */
  .style__tools {
    display: flex;
    flex: none;
    align-items: center;
    margin-left: auto;
  }

  .style__tools .style__add {
    margin-left: 0;
  }

  /* the Selection's title (section-head--selection): the type's icon, the name, the breakpoint in grey */
  .style__title--selection {
    height: 2rem;
  }

  .style__type {
    display: flex;
    color: var(--on-chrome-weak);
  }

  .style__weak {
    flex: none;
    color: var(--on-chrome-weak);
    font-weight: 400;
  }

  /* the section's Style: its name, Detach at the right */
  .style__applied {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    height: 1.75rem;
    padding: 0 0.25rem 0 0.5rem;
    border-radius: var(--radius-field);
    background: var(--control);
    font-size: 0.75rem;
  }

  .style__applied-name {
    flex: 1;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .style__add:hover:enabled {
    background: var(--control);
    color: var(--on-chrome);
  }

  .style__add:disabled {
    opacity: 50%;
  }

  /* Accessibility's title: folds the section */
  .style__fold {
    --icon-size: 0.625rem;
    display: flex;
    flex: 1;
    align-items: center;
    gap: 0.375rem;
    min-width: 0;
    height: 100%;
    font-weight: inherit;
    text-align: left;
  }

  .style__fold > :global(.icon) {
    margin-left: -0.125rem;
    color: var(--on-chrome-weak);
  }

  .style__where {
    overflow: hidden;
    margin-left: auto;
    color: var(--on-chrome-weak);
    font-size: 0.6875rem;
    font-weight: 400;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  /* the panel's own rows (--panel): Export's and the fluid rows size their fields themselves */
  .style__row--panel > :global(.style__field) {
    flex: 1;
  }

  /* in the panel only: a Style's edit has a pick of its own */
  :where(.style) .style__field--pick :global(.icon) {
    --icon-size: 0.625rem;
  }

  /* segments: Display, Direction, Solid · Linear; the value pressed */
  .style__segments {
    display: flex;
    gap: 0.125rem;
    width: 100%;
    padding: 0.125rem;
    border-radius: var(--radius-field);
    background: var(--control);
  }

  .style__segment {
    --icon-size: 0.625rem;
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    gap: 0.1875rem;
    height: 1.5rem;
    border-radius: var(--radius-group);
    color: var(--on-chrome-weak);
    font-size: 0.75rem;
    font-weight: 500;
    text-align: center;
  }

  /* --icons: Display and Direction, a glyph each; another value as the hint at the end */
  .style__segments--icons {
    align-items: center;
  }

  .style__segments--icons .style__segment {
    --icon-size: 0.875rem;
  }

  .style__segments--icons .style__hint {
    padding: 0 0.375rem;
  }

  .style__segment:disabled {
    opacity: 50%;
  }

  .style__segment:hover {
    color: var(--on-chrome);
  }

  .style__segment[aria-pressed="true"] {
    background: var(--control-strong);
    box-shadow: var(--float);
    color: var(--on-chrome);
  }

  /* Stretch's segment while the cross axis stretches with nothing declared: the computed one, a hairline */
  .style__segment.is-computed[aria-pressed="true"] {
    background: none;
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--on-chrome-weak);
  }

  /* alignment pad, as Figma's: 3 × 3 cells, a dot each; the bars draw the children where they sit
     (--column: a column, the bars lie across); grey with nothing declared here */
  .style__pad {
    align-self: stretch;
    display: grid;
    grid-template: repeat(3, 1fr) / repeat(3, 1fr);
    width: 100%;
    height: 5rem;
    padding: 0.25rem;
    border-radius: var(--radius-field);
    background: var(--control);
  }

  .style__cell {
    display: grid;
    place-items: center;
    border-radius: var(--radius-group);
  }

  .style__cell::before {
    content: "";
    width: 0.1875rem;
    height: 0.1875rem;
    border-radius: var(--radius-pill);
    background: var(--on-chrome-weak);
    opacity: 50%;
  }

  .style__cell:hover:enabled::before {
    opacity: 100%;
  }

  .style__cell[aria-pressed="true"]::before {
    visibility: hidden;
  }

  .style__cell:focus-visible {
    outline: 1px solid var(--accent);
  }

  .style__bars {
    display: flex;
    gap: 0.125rem;
    padding: 0.25rem 0.375rem;
    color: var(--on-chrome-weak);
    pointer-events: none;
  }

  .style__pad[data-origin="here"] .style__bars {
    color: var(--accent);
  }

  .style__bars i {
    width: 0.1875rem;
    height: 0.625rem;
    border-radius: var(--radius-pill);
    background: currentColor;
  }

  .style__pad--column .style__bars {
    flex-direction: column;
  }

  .style__pad--column .style__bars i {
    width: 0.625rem;
    height: 0.1875rem;
  }

  .style__bars.is-stretch i {
    height: auto;
  }

  .style__pad--column .style__bars.is-stretch i {
    width: auto;
    height: 0.1875rem;
  }

  /* the Fill's gradient (D2): the bar draws it left to right, a stop each; vars: --grad, --stop */
  .style__grad {
    position: relative;
    height: 1.5rem;
    margin: 0.25rem 0.375rem;
    border-radius: var(--radius-group);
    background: var(--grad), repeating-conic-gradient(var(--control) 0 25%, var(--chrome) 0 50%) 0 0 / 0.5rem 0.5rem;
    box-shadow: inset 0 0 0 1px var(--line);
    cursor: copy;
  }

  .style__stop {
    position: absolute;
    top: 50%;
    width: 0.75rem;
    height: 1.875rem;
    border-radius: var(--radius-group);
    background: var(--stop);
    box-shadow: 0 0 0 2px var(--chrome), 0 0 0 3px var(--line), var(--float);
    cursor: ew-resize;
    transform: translate(-50%, -50%);
  }

  .style__stop.is-active,
  .style__stop:focus-visible {
    outline: none;
    box-shadow: 0 0 0 2px var(--chrome), 0 0 0 3.5px var(--accent), var(--float);
  }

  /* the angle as a small dial: a line from the centre toward where the gradient goes; vars: --angle */
  .style__dial {
    position: relative;
    flex: none;
    width: 0.875rem;
    height: 0.875rem;
    border-radius: var(--radius-pill);
    box-shadow: inset 0 0 0 1px currentColor;
  }

  .style__dial::after {
    content: "";
    position: absolute;
    bottom: 50%;
    left: calc(50% - 0.5px);
    width: 1px;
    height: 45%;
    background: currentColor;
    transform: rotate(var(--angle));
    transform-origin: bottom;
  }

  /* --fit: a segment as wide as its icon (↻ beside the angle) */
  .style__segments--fit {
    width: auto;
  }

  .style__segments--fit .style__segment {
    width: 1.75rem;
  }

  /* a stop's row: position, color, −; the picked one outlined */
  .style__stop-row {
    align-items: center;
  }

  .style__row > .style__field--pos {
    flex: 0 0 3.75rem;
  }

  .style__stop-row.is-active .style__field--pos {
    box-shadow: inset 0 0 0 1px var(--accent);
  }

  .style__remove {
    flex: none;
    margin-left: 0;
  }

  .style__note--mono {
    font-family: var(--font-mono);
  }

  /* the width chip (D15): "≤ 768 · 2", small and grey; on hover or a click it opens in place:
     "2 values at ≤ 768", Apply to all and ↺ */
  .style__chip {
    display: flex;
    flex: none;
    align-items: center;
    gap: 0.25rem;
    min-height: 1.25rem;
    border-radius: var(--radius-pill);
    background: var(--control);
    color: var(--on-chrome-weak);
    font-size: 0.6875rem;
    font-weight: 400;
    white-space: nowrap;
  }

  .style__chip-count {
    padding: 0 0.4375rem;
    font: 500 0.625rem / 1.25rem var(--font-mono);
  }

  .style__chip-open {
    display: none;
    align-items: center;
    gap: 0.25rem;
    padding-left: 0.625rem;
  }

  .style__chip:is(:hover, :focus-within, .is-open) .style__chip-count {
    display: none;
  }

  .style__chip:is(:hover, :focus-within, .is-open) .style__chip-open {
    display: flex;
  }

  .style__chip b {
    color: var(--on-chrome);
    font-weight: 500;
  }

  .style__name {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  /* Multi-edit variants, lit while on */
  .style__action.is-on {
    background: var(--control);
    color: var(--component);
  }

  /* the panel's own actions (--panel): Variants', Export's and a Style's edit keep the page's ring */
  .style__action--panel:focus-visible,
  .style__chip-count:focus-visible,
  .style__apply:focus-visible {
    outline: 1px solid var(--accent);
  }

  /* the origin in a field of the panel's own (selects, the gradient's): grey unless set here */
  .style__field:is([data-origin="source"], [data-origin="class"]) :is(.style__input, .style__select) {
    color: var(--on-chrome-weak);
  }

  .style__apply {
    height: 1.5rem;
    padding: 0 0.5rem;
    border-radius: var(--radius-field);
    background: var(--control);
    font-size: 0.6875rem;
    font-weight: 500;
  }

  .style__apply:hover {
    background: var(--control-strong);
  }
</style>
