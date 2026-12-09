import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { classEdit, readClasses } from "../../src/core/sheets/classes.js";

test("readClasses: rules from .css and <style>, use in class=\"\", scripts, classes with no rule", () => {
  const root = mkdtempSync(join(tmpdir(), "classes-"));
  try {
    mkdirSync(join(root, "js"));
    writeFileSync(join(root, "a.css"), ".card { color: red; }\n\n.card__title, .is-open .card { margin: 0; }\n.old { color: blue; }\n");
    writeFileSync(join(root, "b.css"), ".card { padding: 0; }\n.menu.is-shut {}\n");
    writeFileSync(join(root, "bad.css"), ".x {");
    writeFileSync(join(root, "js", "menu.js"), 'menu.classList.add("is-open");\nconst cardish = 1, o = document.old, m = document.querySelector(".menu > .x");\n');
    writeFileSync(join(root, "index.html"), '<!DOCTYPE html>\n<style>\n  .hero { }\n</style>\n<!-- <p class="old"> -->\n<div class="card  hero card">\n<h2 class=\'card__title\'>t</h2></div>\n<p class="bare">x</p>\n<script>el.classList.toggle("is-shut")</script>\n');
    writeFileSync(join(root, "sobre.html"), '<div class="card">\n<span class="bare other"></span></div>\n');
    writeFileSync(join(root, ".canvas.html"), '<section class="frame" data-src="index.html"></section>\n');
    const { classes, unruled, warnings } = readClasses(root);
    const by = Object.fromEntries(classes.map((c) => [c.name, c]));
    assert.deepEqual(Object.keys(by), ["card", "card__title", "is-open", "old", "menu", "is-shut", "hero"]);
    assert.deepEqual(by.card, { name: "card", file: "a.css", line: 1, note: "", files: ["a.css", "b.css"], used: 2, pages: 2, js: false }, "first file wins; one element with the class twice counts once");
    assert.deepEqual(by.hero, { name: "hero", file: "index.html", line: 3, note: "", files: ["index.html"], used: 1, pages: 1, js: false }, "a page's <style>, at its line");
    assert.equal(by.old.used, 0, "a commented-out element does not count");
    assert.deepEqual([by["is-open"].js, by["is-shut"].js, by.menu.js, by.card.js, by.old.js], ["js/menu.js", "index.html", "js/menu.js", false, false], "the first script that names it: strings of .js and <script>, a .class in a selector; `cardish` is not `card`, `document.old` is no string");
    assert.deepEqual(unruled, [{ name: "bare", used: 2, pages: 2 }, { name: "other", used: 1, pages: 1 }], ".canvas.html is not a page");
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /^bad\.css: /);
  } finally {
    rmSync(root, { recursive: true });
  }
});

test("classEdit: rename in every .css and class=\"\", drop an unused one, refusals", () => {
  const root = mkdtempSync(join(tmpdir(), "classes-"));
  try {
    const css = "/* hero */\n.hero__text { color: red; }\n.hero__text-x, .hero__text__b { margin: 0; }\n\n@media (width <= 768px) {\n    .hero__text { color: blue; }\n}\n\n.old, .card { gap: 0; }\n\n.old:hover { color: red; }\n";
    writeFileSync(join(root, "a.css"), css);
    writeFileSync(join(root, "b.css"), ".x { }\n");
    writeFileSync(join(root, "index.html"), '<!-- <p class="hero__text"> -->\n<p class="hero__text hero__text-x">a</p>\n<p  class = \'b hero__text\' >b</p>\n<template><i class="hero__text"></i></template>\n<p class="card">c</p>\n');
    writeFileSync(join(root, "sobre.html"), '<p class="other">x</p>\n');
    writeFileSync(join(root, "app.js"), 'el.classList.add("is-open");\n');
    writeFileSync(join(root, "c.css"), ".is-open { }\n");
    const by = Object.fromEntries(classEdit(root, { op: "rename", name: "hero__text", to: "hero__lead" }).map((w) => [w.file, w.text]));
    assert.deepEqual(Object.keys(by), ["a.css", "index.html"], "files that do not change are not written");
    assert.equal(by["a.css"], css.replaceAll(".hero__text {", ".hero__lead {"), "only the exact name, in @media too");
    assert.equal(by["index.html"], '<!-- <p class="hero__text"> -->\n<p class="hero__lead hero__text-x">a</p>\n<p  class = \'b hero__lead\' >b</p>\n<template><i class="hero__lead"></i></template>\n<p class="card">c</p>\n', "class attributes only, byte for byte; comments stay");
    assert.deepEqual(classEdit(root, { op: "drop", name: "old" }), [{ file: "a.css", text: "/* hero */\n.hero__text { color: red; }\n.hero__text-x, .hero__text__b { margin: 0; }\n\n@media (width <= 768px) {\n    .hero__text { color: blue; }\n}\n\n.card { gap: 0; }\n" }], "a list keeps its other selectors; a rule of it alone goes");
    assert.throws(() => classEdit(root, { op: "drop", name: "card" }), /used on 1 element/);
    assert.throws(() => classEdit(root, { op: "rename", name: "is-open", to: "is-shut" }), /script of app\.js/);
    assert.throws(() => classEdit(root, { op: "drop", name: "is-open" }), /script of app\.js/);
    assert.throws(() => classEdit(root, { op: "rename", name: "hero__text", to: "other" }), /in the project already/, "a class of the pages with no rule");
    assert.throws(() => classEdit(root, { op: "rename", name: "hero__text", to: "card" }), /in the project already/);
    assert.throws(() => classEdit(root, { op: "rename", name: "hero__text", to: "2x" }), /bad class name/);
    assert.throws(() => classEdit(root, { op: "rename", name: "nada", to: "x2" }), /no rule names/);
  } finally {
    rmSync(root, { recursive: true });
  }
});

test("dropClass: a rule first in its @media gives its spacing to the next; an empty @media goes", async () => {
  const { dropClass } = await import("../../src/core/sheets/css-edit.js");
  assert.equal(dropClass(".a { }\n\n@media (x) {\n    .old { }\n\n    .b { }\n}\n\n@media (y) {\n    .old { }\n}\n", "old"), ".a { }\n\n@media (x) {\n    .b { }\n}\n");
});
