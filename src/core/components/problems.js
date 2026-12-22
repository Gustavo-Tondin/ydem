import { parse } from "parse5";
import postcss from "postcss";
import { pagesOf } from "../canvas/index.js";
import { designFiles } from "../design/index.js";
import { instanceEdits } from "./instances.js";
import { SECTIONS } from "../format/index.js";
import { SHEET, blocksOf, classesOf, groupFiles, isGroup, kids, mainBlocks, mainsOf, read, variantsOf } from "./group.js";

// A variation's name that says a device.
const DEVICE = /(^|-)(mobile|tablet|desktop|laptop|phone|smartphone|iphone|ipad|celular)(-|$)/;

// What the lint leaves to the components, written by hand or by the AI (the app keeps editing;
// the MCP's `check` lists them) → [{file, line, rule, text}] by file and line:
//   instance-shape: an instance not as its variation's main (parts, tags, attributes, order): the
//     app rewrites it at the next change of the main (`syncPages`);
//   part-outside: a part's class (.c__p) on an element inside no .c;
//   component-var: a component's variable (declared on a .c rule) set outside every .c;
//   duplicate-variant: two mains of a component on its group page with the same variation (the
//     second one, as `.c--x.is-on`, is a state: held on the canvas, not drawn as a main);
//   variant-device: a variation named after a device (a width is the Device property's, D30);
//   variant-layout: a variation with the parts of the 1st one and only Layout values of its own
//     (a layout per width is a breakpoint, never a variation).
export function componentProblems(root) {
  const css = read(root, SHEET) ?? "";
  const blocks = blocksOf(css);
  const out = [];
  const add = (file, line, rule, text) => out.push({ file, line, rule, text });
  const lineOf = (html, offset) => html.slice(0, offset).split("\n").length;
  const vars = new Map(); // --name → its component
  try {
    postcss.parse(css).walkDecls(/^--/, (d) => {
      const base = d.parent.selector?.match(/^\.([a-z][a-z0-9-]*?)(?=__|--|[^a-z0-9-]|$)/)?.[1];
      if (blocks.includes(base) && !vars.has(d.prop)) vars.set(d.prop, base);
    });
  } catch {} // a components.css PostCSS cannot read is the lint's
  // What the rules of class `cls` declare, on it or on a part inside it → {line: the first rule's, props}.
  const ownOf = (cls) => {
    const own = { line: 0, props: [] };
    try {
      postcss.parse(css).walkRules(new RegExp(`\\.${cls}(?![\\w-])`), (r) => ((own.line ||= r.source.start.line), r.walkDecls((d) => void own.props.push(d.prop))));
    } catch {}
    return own;
  };
  // The pages and the design canvases (an instance in a frame follows its main too).
  const pages = [...pagesOf(root).filter((f) => !isGroup(f)), ...designFiles(root)].map((file) => ({ file, html: read(root, file) }));
  for (const { file, html } of pages) {
    const walk = (n, inside) => kids(n).forEach((k) => {
      const cl = classesOf(k);
      const here = new Set([...inside, ...cl.filter((c) => !c.includes("__")).map((c) => c.split("--")[0]).filter((b) => blocks.includes(b))]);
      const line = k.sourceCodeLocation?.startLine ?? 0;
      for (const c of cl) {
        const [b, p] = c.split("__");
        if (p !== undefined && blocks.includes(b) && !here.has(b)) add(file, line, "part-outside", `.${c} is a part of .${b}, on an element inside no .${b}`);
      }
      const own = [kids(k)[0]?.tagName === "style" ? kids(k)[0].childNodes.map((t) => t.value ?? "").join("") : "", k.attrs.find((a) => a.name === "style")?.value ?? ""].join(";");
      for (const [, name] of own.matchAll(/(--[\w-]+)\s*:/g))
        if (vars.has(name) && !here.has(vars.get(name))) add(file, line, "component-var", `${name} is a variable of .${vars.get(name)}, set outside one: set it on the instance's root`);
      walk(k.tagName === "template" ? k.content : k, here);
    });
    walk(parse(html, { sourceCodeLocationInfo: true }), new Set());
  }
  for (const block of mainBlocks(root)) {
    const { file, html, variants } = variantsOf(root, block), names = variants.map((v) => v.name);
    for (const v of variants.filter((v, i) => v.name && names.indexOf(v.name) === i)) {
      const { line, props } = ownOf(`${block}--${v.name}`);
      if (DEVICE.test(v.name)) add(SHEET, line, "variant-device", `.${block}--${v.name} is named after a device: a look per width is the component's Device property (@media in ${SHEET}), not a variation`);
      else if (v !== variants[0] && props.length && props.every((p) => SECTIONS.Layout.includes(p)) && v.parts.join() === variants[0].parts.join())
        add(SHEET, line, "variant-layout", `.${block}--${v.name} changes only layout (${[...new Set(props)].join(", ")}): if it is for a width, make it a Device breakpoint; a size of its own stays`);
    }
    const twice = variants.find((v, j) => names.indexOf(v.name) !== j);
    if (!twice) continue;
    const el = twice.path.reduce((n, i) => kids(n)[i], kids(parse(html, { sourceCodeLocationInfo: true }))[0]);
    add(file, el.sourceCodeLocation?.startLine ?? 0, "duplicate-variant", `.${block}: ${names.filter((x) => x === twice.name).length} mains are the variation "${twice.name || "(no name)"}", instances follow the last; a state (.is-x, :hover) is not a main, another look is a new variant`);
  }
  for (const group of groupFiles(root))
    for (const [block, mainOf] of mainsOf(read(root, group), blocks))
      for (const { file, html } of pages)
        if (html.includes(block))
          for (const [start] of instanceEdits(html, mainOf, { block, blocks }))
            add(file, lineOf(html, start), "instance-shape", `.${block}: not as its main in ${group} (parts, tags, attributes, order); change the shape there, the app rewrites the instance to it`);
  return out.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}

// The layers with no name (F1, D5: a warning, not the format's), on every page, group page and
// design canvas (a frame is a layer) →
// [{file, line, rule: "layer-unnamed", text}] by file and line. A layer is an element of <body> that
// draws and is written in the file (not an implicit <tbody>); an instance and what is inside it,
// and a part, take the component's names; inside an <svg> only the <svg> is a layer.
const SKIP = new Set(["style", "script", "template", "noscript", "link", "meta", "br", "wbr", "source", "track", "param"]);
export function unnamedLayers(root) {
  const blocks = blocksOf(read(root, SHEET) ?? "");
  const out = [];
  for (const file of [...pagesOf(root), ...groupFiles(root), ...designFiles(root)]) {
    const html = read(root, file);
    if (html == null) continue;
    const walk = (n) => kids(n).forEach((k) => {
      if (SKIP.has(k.tagName)) return;
      const named = k.attrs.some((a) => a.name === "data-name");
      if (classesOf(k).some((c) => blocks.includes(c.split("__")[0].split("--")[0]))) return; // the component names it and what is inside
      if (!named && k.sourceCodeLocation) out.push({ file, line: k.sourceCodeLocation.startLine, rule: "layer-unnamed", text: `<${k.tagName}${classesOf(k).length ? ` class="${classesOf(k).join(" ")}"` : ""}> has no data-name` });
      if (k.tagName !== "svg") walk(k);
    });
    const body = kids(kids(parse(html, { sourceCodeLocationInfo: true }))[0]).find((k) => k.tagName === "body");
    if (body) walk(body);
  }
  return out.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}
