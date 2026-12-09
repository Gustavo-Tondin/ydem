import { test } from "node:test";
import assert from "node:assert/strict";
import { cropPdf } from "../../src/core/kit/pdf.js";

// A minimal one-page PDF, its xref offsets right.
function onePage() {
  const objs = ["<</Type /Catalog /Pages 2 0 R>>", "<</Type /Pages /Kids [3 0 R] /Count 1>>", "<</Type /Page\n/Parent 2 0 R\n/MediaBox [0 0 1080 675]>>"];
  let s = "%PDF-1.4\n";
  const at = objs.map((o, i) => { const a = s.length; s += `${i + 1} 0 obj\n${o}\nendobj\n`; return a; });
  const x = s.length;
  s += `xref\n0 4\n0000000000 65535 f \n${at.map((a) => `${String(a).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<</Size 4 /Root 1 0 R>>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(s, "latin1");
}

test("cropPdf: the page's box from the element's, in pt from the bottom; every xref offset still points at its object", () => {
  const out = cropPdf(onePage(), { x: 100, y: 200, width: 400, height: 100 }, 900).toString("latin1");
  assert.match(out, /\/MediaBox \[75 450 375 525\]/);
  const x = +out.match(/startxref\n(\d+)/)[1];
  assert.equal(out.slice(x, x + 4), "xref");
  for (const [i, off] of [...out.slice(x).matchAll(/^(\d{10}) 00000 n $/gm)].map((m, i) => [i + 1, +m[1]])) assert.ok(out.startsWith(`${i} 0 obj`, off), `object ${i}`);
});

test("cropPdf: refuses a PDF of more pages", () => {
  assert.throws(() => cropPdf(Buffer.from(onePage().toString("latin1").replace("/MediaBox [0 0 1080 675]", "/MediaBox [0 0 1 1] /MediaBox [0 0 1 1]"), "latin1"), { x: 0, y: 0, width: 1, height: 1 }, 1), /one-page/);
});
