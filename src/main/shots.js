import { join, posix } from "node:path";
import { exportPage, exportSelection, namer, rulesCss } from "../core/export/index.js";
import { SHEETS } from "../core/format/index.js";
import { locate } from "../core/document/index.js";
import { cropPdf, exists, existsAt, readText, write } from "../core/kit/index.js";
import { render } from "./render.js";

// Export of the selection (design/ydem-ui/formato-exportar.html, step 2): one file per row
// {format, scale} into `dir`, named <name>-<width>[@Nx].<ext>, never over another file. The
// element at `path` of `page` at `width` (`selector`, as the canvas gives it), or the page when
// it is <html> or <body> (a frame), rendered from `url` (the project server's, which serves only
// files inside the folder: a file:// page could show any file of the machine in the image). PNG, JPG and WebP by the DevTools Protocol's capture at the
// scale; PDF by Electron's printToPDF, text as text: the page at the frame's width, cut to the element's box (cropPdf); HTML the selection
// as Export writes it, with the sheets in one <style> (layers kept); SVG the <svg> as in the file.
const EXT = { png: "png", jpeg: "jpg", webp: "webp", pdf: "pdf", html: "html", svg: "svg" };

// A name in `dir` nothing has (a link counts, as the file it leads to): `base`.ext, else `base`-2.ext… → {name, path}.
const free = (dir, base, ext) => {
  let name = `${base}.${ext}`;
  for (let i = 2; existsAt(join(dir, name)); i++) name = `${base}-${i}.${ext}`;
  return { name, path: join(dir, name) };
};

export async function exportShots(root, { url, page, width, path, el, selector, name, rows, dir }) {
  const whole = path.length <= 1; // <html>, <body>: the page
  const html = readText(root, page);
  const files = [];
  const shots = rows.filter((r) => ["png", "jpeg", "webp", "pdf"].includes(r.format));
  if (shots.length)
    await render(url, width, async ({ dbg, full, capture, pdf }) => {
      const cdp = (m, p) => dbg.sendCommand(m, p);
      const { result } = await cdp("Runtime.evaluate", { returnByValue: true, expression: `(() => { const r = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect();
        return r && { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }; })()` });
      const rect = whole ? { x: 0, y: 0, width, height: full } : result.value;
      if (!rect?.width || !rect.height) throw new Error("the element has no box at this width");
      for (const r of shots) {
        const base = `${name}-${width}${r.format !== "pdf" && r.scale > 1 ? `@${r.scale}x` : ""}`;
        const f = free(dir, base, EXT[r.format]);
        if (r.format !== "pdf") write(dir, f.name, await capture(rect, { format: r.format, scale: r.scale }));
        else {
          // The page printed at the frame's width as one page, then cut to the element's box.
          await cdp("Emulation.setEmulatedMedia", { media: "screen" });
          await cdp("Runtime.evaluate", { expression: 'document.head.append(Object.assign(document.createElement("style"), { textContent: "@page { margin: 0 }" }))' });
          const page = await pdf({ printBackground: true, pageSize: { width: width / 96, height: full / 96 }, margins: { marginType: "none" }, pageRanges: "1" });
          write(dir, f.name, whole ? page : cropPdf(page, rect, full));
        }
        files.push(f.path);
      }
    });
  for (const r of rows.filter((r) => r.format === "html")) {
    const sheets = SHEETS.map((s) => [s, exists(root, s) ? readText(root, s) : ""]);
    const dirOf = posix.dirname(page).replace(/^\.$/, "");
    let body, local;
    if (whole) {
      const out = exportPage(html, namer([]), { dir: dirOf });
      body = out.html.match(/<body[\s\S]*<\/body>/i)?.[0] ?? "";
      local = out.css.map(([c, rules]) => rulesCss(c, rules)).join("\n");
    } else {
      const l = locate(html, path, el).sourceCodeLocation;
      const out = exportSelection(html, [l.startOffset, l.endOffset], { dir: dirOf, sheets: [] });
      const bodyTag = html.match(/<body\b[^>]*>/i)?.[0].replace(/\sdata-name="[^"]*"/, "") ?? "<body>";
      body = `${bodyTag}\n${out.html}\n</body>`;
      local = out.css;
    }
    const lang = html.match(/<html\b[^>]*\blang="([^"]*)"/i)?.[1];
    const doc = `<!DOCTYPE html>\n<html${lang ? ` lang="${lang}"` : ""}>\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${name}</title>\n<style>\n${sheets.map(([, t]) => t).join("\n")}\n${local}</style>\n</head>\n${body}\n</html>\n`;
    const f = free(dir, `${name}-${width}`, "html");
    write(dir, f.name, doc);
    files.push(f.path);
  }
  for (const r of rows.filter((r) => r.format === "svg")) {
    if (el.tag !== "svg") throw new Error("SVG only for an <svg>");
    const l = locate(html, path, el).sourceCodeLocation;
    let svg = html.slice(l.startOffset, l.endOffset);
    if (!/\sxmlns=/.test(svg.slice(0, svg.indexOf(">")))) svg = svg.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    const f = free(dir, `${name}-${width}`, "svg");
    write(dir, f.name, `${svg}\n`);
    files.push(f.path);
  }
  return files;
}
