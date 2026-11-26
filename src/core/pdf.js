// A one-page PDF as Chromium writes it (Skia: page dictionaries in plain text, a classic xref
// table) cut to a box: Export of an element as PDF prints the page at its frame's width and keeps
// the element's box (Chromium shrinks a page wider than its paper, and moves nothing onto it).

// `pdf` (Buffer) with its page's MediaBox set to `box` {x, y, width, height} in CSS px from the
// top left of a page `height` px tall; the xref offsets written again. → Buffer.
export function cropPdf(pdf, box, height) {
  const pt = (n) => +(n * 0.75).toFixed(2);
  const text = pdf.toString("latin1");
  if ((text.match(/\/MediaBox\s*\[/g) ?? []).length !== 1) throw new Error("not a one-page PDF");
  const out = text.replace(/\/MediaBox\s*\[[^\]]*\]/, `/MediaBox [${pt(box.x)} ${pt(height - box.y - box.height)} ${pt(box.x + box.width)} ${pt(height - box.y)}]`);
  const xref = out.lastIndexOf("\nxref\n") + 1;
  if (!xref) throw new Error("no xref table");
  const [, first, count] = out.slice(xref).match(/^xref\n(\d+) (\d+)\n/);
  if (first !== "0") throw new Error("an xref table in parts");
  const at = new Map([...out.slice(0, xref).matchAll(/(?:^|\n)(\d+) 0 obj\b/g)].map((m) => [+m[1], m.index + (m[0].startsWith("\n") ? 1 : 0)]));
  const rows = Array.from({ length: +count }, (_, i) => (i === 0 ? "0000000000 65535 f \n" : at.has(i) ? `${String(at.get(i)).padStart(10, "0")} 00000 n \n` : "0000000000 00000 f \n"));
  const tail = out.slice(xref).replace(/^xref\n0 \d+\n(?:\d{10} \d{5} [nf] ?\r?\n)+/, "");
  return Buffer.from(`${out.slice(0, xref)}xref\n0 ${count}\n${rows.join("")}${tail.replace(/startxref\s+\d+/, `startxref\n${xref}`)}`, "latin1");
}
