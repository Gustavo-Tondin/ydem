import { after, test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lint } from "../../src/core/check/lint.js";
import { KINDS, SECTIONS, fluid, fluidAt, kindOf, sectionOf } from "../../src/core/format/style-kinds.js";
import { readStyles, styleEdit } from "../../src/core/sheets/styles.js";

const fixture = new URL("../fixtures/site-formato", import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), "styles-"));
after(() => rmSync(tmp, { recursive: true }));
let n = 0;
const page = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>t</title>
<link rel="stylesheet" href="tokens.css">
<link rel="stylesheet" href="components.css">
<link rel="stylesheet" href="styles.css">
</head>
<body class="page">
    <p>
        <style>@scope {
            :scope { font-size: 2rem; line-height: 1.2; color: red; }
            @media (width <= 768px) { :scope { font-size: 1.5rem; } }
        }</style>
        Um
    </p>
    <p>Dois</p>
</body>
</html>
`;
// A copy of site-formato with t.html; `go(op)` runs one edit and writes what it gives.
const project = () => {
  const root = join(tmp, String(n++));
  cpSync(fixture, root, { recursive: true });
  writeFileSync(join(root, "t.html"), page);
  const canvas = join(root, ".ydem/canvas/main.html");
  writeFileSync(canvas, readFileSync(canvas, "utf8").replace("</body>", `    <section class="frame" data-src="t.html" data-widths="1440 768" data-source="1440" data-x="0" data-y="2200"></section>
</body>`));
  const read = (f) => readFileSync(join(root, f), "utf8");
  const go = (op) => {
    const r = styleEdit(root, op);
    for (const w of r.writes) writeFileSync(join(root, w.file), w.text);
    return r;
  };
  return { root, read, go };
};
const one = { page: "t.html", path: [1, 0], el: { tag: "p", classes: [] }, source: 1440 };

test("kinds and Fluid", () => {
  assert.equal(kindOf(["font-size", "line-height"]), "Typography");
  assert.equal(kindOf(["font-size", "color"]), null); // a text Style takes no color (D19)
  // One table (K2): the Styles' Fill, Border and Effects are the panel's; margin has no field, so Other.
  for (const k of ["Fill", "Border", "Effects"]) assert.deepEqual(KINDS[k], SECTIONS[k]);
  assert.deepEqual([sectionOf("gap"), sectionOf("rotate"), sectionOf("margin"), sectionOf("aspect-ratio"), sectionOf("--card-pad")], ["Layout", "Position", "Other", "Other", "Component"]);
  assert.deepEqual([sectionOf("object-fit"), sectionOf("filter", "blur(4px)"), sectionOf("backdrop-filter", " blur(0.5rem) "), sectionOf("filter", "grayscale(1)"), sectionOf("filter", "blur(2px) contrast(1.1)")], ["Image", "Effects", "Effects", "Other", "Other"]);
  assert.equal(kindOf(["box-shadow"]), "Effects");
  const v = fluid([1440, "56px"], [360, "32px"]);
  assert.equal(v, "clamp(32px, 24px + 2.2222cqw, 56px)"); // in px (D9 of the P1a); cqw: the frame's width in a design canvas (D13 of the CL)
  const old = "clamp(2rem, 1.5rem + 2.2222cqw, 3.5rem)"; // as the app wrote it before the px
  for (const x of [v, v.replace("cqw", "vw"), old]) assert.deepEqual([1440, 360, 900, 2000, 100].map((w) => fluidAt(x, w)), ["56px", "32px", "44px", "56px", "32px"]); // the vw and the rem of before read the same
  assert.equal(fluid([360, "2rem"], [1440, "3.5rem"]), v);
  assert.equal(fluid([360, "0px"], [1440, "20px"]), "clamp(0px, -6.67px + 1.8519cqw, 20px)"); // a 0 with its unit: a bare one is a number in a clamp()
  assert.throws(() => fluid([360, "2em"], [1440, "3rem"]), /px or rem/);
  assert.equal(fluidAt("32px", 360), null);
  assert.equal(fluidAt(fluid([1440, "24px"], [360, "16px"]), 1440), "24px"); // 13.33px + 0.7407cqw = 23.9998px, read back as typed
});

test("create from the selection: the section's own values at the source go into the Style; the class goes on; the rest stays", () => {
  const { root, read, go } = project();
  const r = go({ op: "create", ...one, kind: "Typography", name: "big" });
  assert.deepEqual(r.writes.map((w) => w.file), ["styles.css", "t.html"]);
  assert.match(read("styles.css"), /\n    \.big \{\n        font-size: 2rem;\n        line-height: 1\.2;\n    \}\n\}\n$/);
  const t = read("t.html");
  assert.match(t, /<p class="big">\n        <style>@scope \{\n            :scope \{ color: red; \}\n            @media \(width <= 768px\) \{ :scope \{ font-size: 1\.5rem; \} \}\n        \}<\/style>/);
  assert.deepEqual(lint(root), []);
  assert.deepEqual(readStyles(root).find((s) => s.name === "big"), { name: "big", kind: "Typography", decls: [{ name: "font-size", value: "2rem" }, { name: "line-height", value: "1.2" }], line: 30, used: 1, pages: 1 });
  assert.throws(() => go({ op: "create", ...one, el: { tag: "p", classes: ["big"] }, kind: "Fill", name: "x" }), /no Fill value/);
  assert.throws(() => go({ op: "create", ...one, el: { tag: "p", classes: ["big"] }, kind: "Typography", name: "lead" }), /in the project already/);
  assert.throws(() => go({ op: "create", ...one, el: { tag: "p", classes: ["big"] }, kind: "Typography", name: "Big_1" }), /not a Style name/);
});

test("apply, edit, detach, rename and drop", () => {
  const { root, read, go } = project();
  go({ op: "create", ...one, kind: "Typography", name: "big" });
  const two = { page: "t.html", path: [1, 1], el: { tag: "p", classes: [] }, source: 1440 };
  go({ op: "apply", ...two, name: "big" });
  assert.match(read("t.html"), /<p class="big">Dois<\/p>/);
  assert.throws(() => go({ op: "apply", ...two, el: { tag: "p", classes: ["big"] }, name: "big" }), /has \.big already/);
  go({ op: "set", name: "big", prop: "font-size", value: "3rem" });
  assert.match(read("styles.css"), /\.big \{\n        font-size: 3rem;/);
  assert.throws(() => go({ op: "set", name: "big", prop: "color", value: "red" }), /not of Typography/);
  writeFileSync(join(root, "styles.css"), read("styles.css").replace(/\}\n$/, "\n    .small {\n        font-size: 0.75rem;\n    }\n}\n"));
  // A second text Style takes the first one's place: one per section.
  go({ op: "apply", ...two, el: { tag: "p", classes: ["big"] }, name: "small" });
  assert.match(read("t.html"), /<p class="small">Dois<\/p>/);
  // Detach: the Style's values become the element's own where it has none; the class goes.
  go({ op: "detach", ...one, el: { tag: "p", classes: ["big"] }, name: "big" });
  assert.match(read("t.html"), /<p>\n        <style>@scope \{\n            :scope \{ color: red; font-size: 3rem; line-height: 1\.2; \}/);
  assert.throws(() => go({ op: "drop", name: "small" }), /used on 1 element/);
  go({ op: "rename", name: "small", to: "tiny" });
  assert.match(read("t.html"), /<p class="tiny">Dois<\/p>/);
  assert.match(read("styles.css"), /\.tiny \{/);
  go({ op: "drop", name: "big" });
  assert.doesNotMatch(read("styles.css"), /\.big/);
  assert.deepEqual(lint(root), []);
  assert.throws(() => go({ op: "set", name: "btn", prop: "color", value: "red" }), /not a Style/);
});

test("a value of its own at the source over the Style, none at 768: revert-layer there, in the format (D24)", async () => {
  const { setOwnStyle } = await import("../../src/core/document/html-edit.js");
  const { root, read, go } = project();
  go({ op: "create", ...one, kind: "Typography", name: "big" });
  let t = setOwnStyle(read("t.html"), [1, 0], "font-size", "3rem", { width: 1440, source: 1440 }).text;
  t = setOwnStyle(t, [1, 0], "font-size", "revert-layer", { width: 768, source: 1440, widths: [1440, 768] }).text;
  writeFileSync(join(root, "t.html"), t);
  assert.match(t, /:scope \{ color: red; font-size: 3rem; \}\n            @media \(width <= 768px\) \{ :scope \{ font-size: revert-layer; \} \}/);
  assert.deepEqual(lint(root), []);
});
