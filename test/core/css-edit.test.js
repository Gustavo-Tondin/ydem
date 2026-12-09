import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addFontFaces, addRule, blockOf, classList, editStylesheet, hasBlock, hasClass, removeDeclaration, ruleAt, setDeclaration, states } from "../../src/core/sheets/css-edit.js";

const fixture = (name) => readFileSync(new URL(`../fixtures/css-edit/${name}`, import.meta.url), "utf8");
const base = fixture("base.css");
const lines = (s) => s.split("\n");
// Lines of `b` that are not at the same place in `a`, for edits that keep the line count.
const changed = (a, b) => lines(b).map((l, i) => [i + 1, l]).filter(([i, l]) => lines(a)[i - 1] !== l);
// `b` is `a` with exactly the lines `at` (1-based in `b`) inserted.
const inserted = (a, b, at) => assert.deepEqual(lines(b).filter((_, i) => !at.includes(i + 1)), lines(a));

test("changing a value touches only that line, comments and all", () => {
  const out = setDeclaration(base, { selector: ".card", prop: "padding", value: "var(--card-pad) 1rem" });
  assert.deepEqual(changed(base, out), [[16, "    padding: var(--card-pad) 1rem;"]]);
  const root = setDeclaration(base, { selector: ":root", prop: "--radius-l", value: "2rem" });
  assert.deepEqual(changed(base, root), [[5, "    --radius-l: 2rem; /* cards */"]]);
});

test("a new declaration goes at the end of the rule with its indentation", () => {
  const out = setDeclaration(base, { selector: ".card", prop: "gap", value: "1rem" });
  inserted(base, out, [18]);
  assert.equal(lines(out)[17], "    gap: 1rem;");
});

test("selector lists match with any whitespace", () => {
  const out = setDeclaration(base, { selector: ".cards,.cards--wide", prop: "gap", value: "1rem" });
  inserted(base, out, [30]);
});

test("an existing @media for the selector is reused", () => {
  const out = setDeclaration(base, { selector: ".cards, .cards--wide", media: "@media (width <= 768px)", prop: "gap", value: "1rem" });
  inserted(base, out, [36]);
  assert.equal(lines(out)[35], "        gap: 1rem;");
});

test("removing a declaration removes one line and keeps the blank line of its group", () => {
  const out = removeDeclaration(base, { selector: ".card", prop: "display" });
  assert.deepEqual(lines(out), lines(base).toSpliced(14, 1));
});

test("removing the last declaration of an @media removes the block", () => {
  const out = removeDeclaration(base, { selector: ".cards, .cards--wide", media: "(width <= 768px)", prop: "grid-template-columns" });
  assert.deepEqual(lines(out), lines(base).toSpliced(30, 7));
});

test("a removal undone by a set gives the file back", () => {
  const out = removeDeclaration(setDeclaration(base, { selector: ".card", prop: "gap", value: "1rem" }), { selector: ".card", prop: "gap" });
  assert.equal(out, base);
});

test("bad input throws and never creates a selector", () => {
  for (const [fn, args, want] of [
    [setDeclaration, { selector: ".nada", prop: "color", value: "red" }, /no top-level rule/],
    [setDeclaration, { selector: ".card", prop: "color", value: "red; background: blue" }, /bad declaration/],
    [setDeclaration, { selector: ".card", prop: "color", value: "red } .x { color: blue" }, /bad declaration/],
    [setDeclaration, { selector: ".card", prop: "col or", value: "red" }, /bad declaration/],
    [setDeclaration, { selector: ".card", prop: "color", value: "" }, /bad declaration/],
    [setDeclaration, { selector: ".card", media: "(width <= 360px)", prop: "color", value: "red" }, /no "\.card" in @media \(width <= 360px\)/], // no rule is made
    [removeDeclaration, { selector: ".card", prop: "color" }, /no "color" in \.card/],
    [removeDeclaration, { selector: ".card", media: "(width <= 768px)", prop: "padding" }, /no "padding" in \.card @media/],
  ]) assert.throws(() => fn(base, args), want, JSON.stringify(args));
});

test("a new rule goes after the block's rules, as one block of lines", () => {
  const out = addRule(base, { selector: ".card__note", decls: "padding: 1rem; color: var(--color-bg) !important", block: "card" });
  inserted(base, out, [23, 24, 25, 26, 27]);
  assert.deepEqual(lines(out).slice(21, 28), ["}", "", ".card__note {", "    padding: 1rem;", "    color: var(--color-bg) !important;", "}", ""]);
  assert.equal(lines(out)[28], "/* cards */");
});

test("a new rule skips the block's own @media; without the block, it goes at the end", () => {
  const cards = addRule(base, { selector: ".cards__item", decls: "gap: 0", block: "cards" });
  inserted(base, cards, [38, 39, 40, 41]);
  assert.equal(lines(cards)[38], ".cards__item {");
  const none = addRule(base, { selector: ".hero", decls: "", block: "hero" });
  assert.equal(none, `${base.trimEnd()}\n\n.hero {\n}\n`);
  assert.throws(() => addRule(base, { selector: ".x", decls: "a { b: c }", block: "x" }), /not a list of declarations/);
});

test("which classes and blocks a stylesheet already has", () => {
  assert.ok(hasClass(base, "card") && hasClass(base, "cards--wide") && !hasClass(base, "card__note") && !hasClass(base, "car"));
  assert.ok(hasBlock(base, "cards") && hasBlock(base, "card") && !hasBlock(base, "cards--wide") && !hasBlock(base, "foot"));
});

test("the class list: each class of a selector once, with its line and the comment right above", () => {
  assert.deepEqual(classList(base), [
    { name: "card", line: 11, note: "cartão com borda" },
    { name: "cards", line: 26, note: "" },
    { name: "cards--wide", line: 26, note: "" },
    { name: "footer", line: 41, note: "" },
  ]);
  assert.deepEqual(classList('/* x */\n.a[href$=".pdf"] .b:not(.c) {}').map((c) => [c.name, c.note]), [["a", "x"], ["b", "x"], ["c", "x"]]);
});

test("ruleAt gives the rule at a line as in the file, the innermost one", () => {
  const css = "a { color: red; }\n\n@media (width <= 768px) {\n    .b,\n    .c {\n        color: blue; /* why */\n    }\n}\n";
  assert.deepEqual(ruleAt(css, 1), { line: 1, text: "a { color: red; }" });
  assert.deepEqual(ruleAt(css, 5), { line: 4, text: ".b,\n.c {\n    color: blue; /* why */\n}" });
  assert.equal(ruleAt(css, 2), null);
});

test("a token's value: its own rule, a theme's or the one in its @media, one line each", () => {
  const dir = mkdtempSync(join(tmpdir(), "css-edit-"));
  const css = `:root {\n    --a: #fff;\n}\n\n[data-theme="dark"] {\n    --a: #000;\n}\n\n@media (width <= 768px) {\n    :root {\n        --a: #eee;\n    }\n}\n`;
  writeFileSync(join(dir, "t.css"), css);
  const read = () => readFileSync(join(dir, "t.css"), "utf8");
  editStylesheet(dir, { where: "t.css:2", selector: ":root", prop: "--a", value: "#f00" });
  editStylesheet(dir, { where: "t.css:6", selector: '[data-theme="dark"]', prop: "--a", value: "#111" });
  editStylesheet(dir, { where: "t.css:11", selector: ":root", prop: "--a", value: "#ddd", media: "@media (width <= 768px)" });
  assert.equal(read(), css.replace("#fff", "#f00").replace("#000", "#111").replace("#eee", "#ddd"));
  rmSync(dir, { recursive: true });
});

test("a selector's block, and the is-* states its rules use", () => {
  assert.deepEqual([".hero__title:hover", ".btn--ghost", ".btn", ".a-b.is-x", "a.btn", "#x"].map(blockOf), ["hero", "btn", "btn", "a-b", "", ""]);
  const css = `${base}\n.card.is-open,\n.card__x.is-done { color: red; }\n@media (width <= 768px) { .card--wide.is-open, .cards.is-busy { gap: 0; } }\n`;
  assert.deepEqual(states(css, "card"), ["is-open", "is-done"]);
  assert.deepEqual(states(css, "cards"), ["is-busy"]);
  assert.deepEqual(states(css, ""), []);
});

test("the app writes only tokens: the value of :root or of a theme, and an empty one removes it", () => {
  const dir = mkdtempSync(join(tmpdir(), "css-edit-"));
  mkdirSync(join(dir, "css"));
  const css = `:root {\n    --a: #fff;\n}\n\n[data-theme="escuro"] {\n    --a: #000;\n}\n\n.card {\n    padding: 1rem;\n}\n`;
  writeFileSync(join(dir, "css/t.css"), css);
  const read = () => readFileSync(join(dir, "css/t.css"), "utf8");
  assert.equal(editStylesheet(dir, { where: "css/t.css:2", selector: ":root", prop: "--a", value: "#f00" }).file, "css/t.css");
  assert.deepEqual(changed(css, read()), [[2, "    --a: #f00;"]]);
  assert.equal(editStylesheet(dir, { where: "css/t.css:2", selector: ":root", prop: "--a", value: "#f00" }), null);
  editStylesheet(dir, { where: "css/t.css:6", selector: '[data-theme="escuro"]', prop: "--a", value: "#111" });
  assert.deepEqual(changed(css, read()), [[2, "    --a: #f00;"], [6, "    --a: #111;"]]);
  editStylesheet(dir, { where: "css/t.css:6", selector: '[data-theme="escuro"]', prop: "--a", value: " " });
  assert.equal(read(), css.replace("#fff", "#f00").replace("    --a: #000;\n", ""));
  assert.throws(() => editStylesheet(dir, { where: "css/t.css:10", selector: ".card", prop: "padding", value: "2rem" }), /only tokens/);
  assert.throws(() => editStylesheet(dir, { where: "css/t.css:2", selector: ":root", prop: "color", value: "red" }), /only tokens/); // lint's tokens-decl
  for (const [value, want] of [["red !important", /no !important/], ["if(media(width <= 768px): 1rem; else: 2rem)", /no if\(\)/], ['url("</style>")', /no "<\/"/]])
    assert.throws(() => editStylesheet(dir, { where: "css/t.css:2", selector: ":root", prop: "--a", value }), want, value);
  for (const where of ["../site.css:1", "/etc/x.css:1", "index.html:3", "https://cdn.example/x.css:1"])
    assert.throws(() => editStylesheet(dir, { where, selector: ":root", prop: "--a", value: "1rem" }), /not a stylesheet/);
  rmSync(dir, { recursive: true });
});

test("in a sheet's @layer (D24): tokens, a new rule and a font face go inside it, indented as its rules", () => {
  const css = `@layer tokens {\n    :root {\n        --a: 1rem;\n    }\n\n    @media (width <= 768px) {\n        :root {\n            --a: 2rem;\n        }\n    }\n}\n`;
  assert.deepEqual(changed(css, setDeclaration(css, { selector: ":root", prop: "--a", value: "3rem" })), [[3, "        --a: 3rem;"]]);
  assert.deepEqual(changed(css, setDeclaration(css, { selector: ":root", media: "(width <= 768px)", prop: "--a", value: "4rem" })), [[8, "            --a: 4rem;"]]);
  const styles = `@layer styles {\n    .a {\n        color: red;\n    }\n}\n`;
  assert.equal(addRule(styles, { selector: ".b", decls: "gap: 1rem; color: blue" }), `@layer styles {\n    .a {\n        color: red;\n    }\n\n    .b {\n        gap: 1rem;\n        color: blue;\n    }\n}\n`);
  assert.equal(addRule("/* styles */\n", { selector: ".b", decls: "gap: 1rem", layer: "styles" }), `/* styles */\n\n@layer styles {\n    .b {\n        gap: 1rem;\n    }\n}\n`);
  assert.ok(hasBlock(styles, "a"));
  const face = { family: "X", style: "normal", weight: "400", url: "fonts/x.woff2" };
  assert.equal(addFontFaces(css, [face]).split("\n").slice(0, 9).join("\n"), `@layer tokens {\n    @font-face {\n        font-family: "X";\n        font-style: normal;\n        font-weight: 400;\n        font-display: swap;\n        src: url("fonts/x.woff2") format("woff2");\n    }\n`);
});
