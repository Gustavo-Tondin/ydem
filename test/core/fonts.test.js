import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addFontFaces } from "../../src/core/sheets/css-edit.js";
import { faceFile, fontFamilies, parseFcList, parseGoogleCss, parseGoogleList } from "../../src/core/fonts/fonts.js";

const face = { family: "Inter", style: "normal", weight: "100 900", url: "fonts/inter.woff2", range: "U+0000-00FF" };

test("@font-face goes under a fonts comment above a sectioned file, the rest byte for byte", () => {
  const css = readFileSync(new URL("../fixtures/site-exemplo/styles.css", import.meta.url), "utf8");
  const out = addFontFaces(css, [face]);
  assert.equal(out, `/* fonts */

@font-face {
    font-family: "Inter";
    font-style: normal;
    font-weight: 100 900;
    font-display: swap;
    src: url("fonts/inter.woff2") format("woff2");
    unicode-range: U+0000-00FF;
}

${css}`);
  assert.deepEqual(fontFamilies(out), ["Inter"]);
  // A second family goes after the last @font-face.
  const two = addFontFaces(out, [{ ...face, family: "Lobster", weight: "400", range: "" }]);
  assert.equal(two, out.replace("U+0000-00FF;\n}\n", 'U+0000-00FF;\n}\n\n@font-face {\n    font-family: "Lobster";\n    font-style: normal;\n    font-weight: 400;\n    font-display: swap;\n    src: url("fonts/inter.woff2") format("woff2");\n}\n'));
  assert.deepEqual(fontFamilies(two), ["Inter", "Lobster"]);
});

test("@font-face after @import, in an empty file, with the file's indentation", () => {
  assert.equal(addFontFaces('@import "a.css";\n.a {\n  color: red;\n}\n', [{ ...face, range: "" }]),
    '@import "a.css";\n\n@font-face {\n  font-family: "Inter";\n  font-style: normal;\n  font-weight: 100 900;\n  font-display: swap;\n  src: url("fonts/inter.woff2") format("woff2");\n}\n\n.a {\n  color: red;\n}\n');
  assert.match(addFontFaces("", [face]), /^@font-face \{\n    font-family: "Inter";/);
});

test("fc-list: one face per file, the variable entry wins, weights in CSS", () => {
  const text = ["Adwaita Sans\t[0 210]\t0\tTrue\t/f/AdwaitaSans-Regular.ttf", "Adwaita Sans\t80\t0\tFalse\t/f/AdwaitaSans-Regular.ttf",
    "Adwaita Sans\t[0 210]\t100\tTrue\t/f/AdwaitaSans-Italic.ttf", "Noto Sans\t200\t100\tFalse\t/f/NotoSans-BoldItalic.ttf", "Bitmap\t80\t0\tFalse\t/f/x.pcf.gz", "Collection\t80\t0\tFalse\t/f/x.ttc", ""].join("\n");
  assert.deepEqual(parseFcList(text), [
    { family: "Adwaita Sans", faces: [{ file: "/f/AdwaitaSans-Regular.ttf", weight: "100 900", style: "normal" }, { file: "/f/AdwaitaSans-Italic.ttf", weight: "100 900", style: "italic" }] },
    { family: "Noto Sans", faces: [{ file: "/f/NotoSans-BoldItalic.ttf", weight: "700", style: "italic" }] },
  ]);
});

test("Google: list by popularity with the css2 query; the latin faces of an answer", () => {
  const meta = `)]}'\n${JSON.stringify({ familyMetadataList: [
    { family: "Lobster", category: "Display", popularity: 9, fonts: { 400: {} }, axes: [] },
    { family: "Source Serif 4", category: "Serif", popularity: 2, fonts: { 400: {}, "400i": {} }, axes: [{ tag: "opsz", min: 8, max: 60 }, { tag: "wght", min: 200, max: 900 }] },
    { family: "Roboto Mono", category: "Monospace", popularity: 5, fonts: { 400: {}, 700: {}, "700i": {} }, axes: [] },
  ] })}`;
  assert.deepEqual(parseGoogleList(meta), [
    { family: "Source Serif 4", generic: "serif", query: "Source+Serif+4:ital,wght@0,200..900;1,200..900" },
    { family: "Roboto Mono", generic: "monospace", query: "Roboto+Mono:ital,wght@0,400;0,700;1,700" },
    { family: "Lobster", generic: "sans-serif", query: "Lobster:wght@400" },
  ]);
  const css = "/* cyrillic */\n@font-face {\n  font-family: 'Inter';\n  font-style: normal;\n  font-weight: 100 900;\n  src: url(https://x/c.woff2) format('woff2');\n  unicode-range: U+0400;\n}\n/* latin */\n@font-face {\n  font-family: 'Inter';\n  font-style: italic;\n  font-weight: 100 900;\n  font-display: swap;\n  src: url(https://x/l.woff2) format('woff2');\n  unicode-range: U+0000-00FF, U+0131;\n}\n";
  assert.deepEqual(parseGoogleCss(css), [{ subset: "latin", style: "italic", weight: "100 900", url: "https://x/l.woff2", range: "U+0000-00FF, U+0131" }]);
  assert.equal(faceFile("Source Serif 4", { subset: "latin", style: "italic", weight: "200 900" }), "source-serif-4-latin-italic-200-900.woff2");
});
