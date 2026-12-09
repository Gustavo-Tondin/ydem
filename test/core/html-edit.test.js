import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "parse5";
import { addClass, copy, insert, instance, locate, move, ownStyle, rebreakPage, remove, removeClass, setAttr, setOwnStyle, setStyleProp, setTag, setTitle, slot, source, stylesheets } from "../../src/core/document/html-edit.js";
import { NONE, scopeStyle, valueAt, widthRules } from "../../src/core/format/width-value.js";

const page = readFileSync(new URL("../fixtures/html-edit/page.html", import.meta.url), "utf8");
const lines = (s) => s.split("\n");
// Lines of `b` that are not at the same place in `a`, for edits that keep the line count.
const changed = (a, b) => lines(b).map((l, i) => [i + 1, l]).filter(([i, l]) => lines(a)[i - 1] !== l);
// `b` is `a` with exactly the lines `at` (1-based in `b`) inserted.
const inserted = (a, b, at) => assert.deepEqual(lines(b).filter((_, i) => !at.includes(i + 1)), lines(a));
const tag = (html, path) => locate(html, path).tagName;

// Paths in page.html: body [1] > header [1,0], main [1,1], footer [1,2];
// main > section.cards [1,1,0] (h2, article.card, article.card--wide), section.empty, div.box, table.
const [cards, card, wide, empty, box, footer] = [[1, 1, 0], [1, 1, 0, 1], [1, 1, 0, 2], [1, 1, 1], [1, 1, 2], [1, 2]];

test("locate checks the live DOM against the file", () => {
  assert.equal(locate(page, card, { tag: "ARTICLE", classes: ["card"] }).tagName, "article");
  assert.ok(locate(page, wide, { tag: "article", classes: ["card--wide", "card", "is-visible"] })); // the live page may have more
  assert.equal(tag(page, [1, 1, 3, 0, 0]), "tr"); // through the implicit <tbody>
  for (const [path, want] of [[card, { tag: "div" }], [wide, { tag: "article", classes: ["card"] }], [[1, 9], {}]])
    assert.throws(() => locate(page, path, want), /the file and the live page differ here/, JSON.stringify(path));
});

test("an attribute changes on its tag's line only", () => {
  const h2 = [...cards, 0];
  assert.deepEqual(changed(page, setAttr(page, h2, "class", "title title--big").text), [[19, '      <h2 class="title title--big">Cards</h2>']]);
  assert.deepEqual(changed(page, setAttr(page, h2, "data-x", 'a "b" & c').text), [[19, `      <h2 class="title" data-x='a "b" &amp; c'>Cards</h2>`]]);
  assert.deepEqual(changed(page, setAttr(page, [1, 2, 0], "hidden", "").text), [[41, '    <p hidden="">Rodapé</p>']]);
  assert.deepEqual(changed(page, setAttr(page, [1, 2, 0], "hidden", true).text), [[41, "    <p hidden>Rodapé</p>"]]);
  assert.deepEqual(changed(page, setAttr(page, [1, 0, 0], "class", null).text), [[11, '    <a href="/">Logo</a>']]);
  assert.equal(setAttr(page, h2, "id", null).text, page);
  assert.throws(() => setAttr(page, h2, 'x" onclick="y', "1"), /bad attribute name/);
  assert.throws(() => setAttr(page, [1, 1, 3, 0], "class", "x"), /implicit/); // <tbody> is not in the file
});

test("one style property changes and the others stay as written", () => {
  const style = (v) => [[22, `      <article class="card"${v}>`]];
  assert.deepEqual(changed(page, setStyleProp(page, card, "color", "blue").text), style(' style="--card-pad: 1rem; color: blue"'));
  assert.deepEqual(changed(page, setStyleProp(page, card, "gap", "1rem").text), style(' style="--card-pad: 1rem; color: red; gap: 1rem"'));
  assert.deepEqual(changed(page, setStyleProp(page, card, "--card-pad", null).text), style(' style="color: red"'));
  const none = setStyleProp(setStyleProp(page, card, "color", "").text, card, "--card-pad", null).text;
  assert.deepEqual(changed(page, none), style(""));
  assert.deepEqual(changed(page, setStyleProp(page, wide, "font-family", '"Inter", sans-serif').text), [[26, `      <article class="card card--wide" style='font-family: "Inter", sans-serif'>`]]);
  assert.equal(setStyleProp(page, wide, "color", null).text, page);
  assert.throws(() => setStyleProp(page, card, "color", "red; background: blue"), /bad declaration/);
});

test("a style written by hand keeps its semicolons and spaces; a bare element gets one", () => {
  const h = '<!DOCTYPE html>\n<html>\n<body>\n  <main>\n    <p style="color: red;">a</p>\n    <p style=" margin:0 ">b</p>\n  </main>\n</body>\n</html>\n';
  const line = (path, prop, value) => changed(h, setStyleProp(h, path, prop, value).text);
  assert.deepEqual(line([1, 0], "padding", "0.5rem"), [[4, '  <main style="padding: 0.5rem">']]);
  assert.deepEqual(line([1, 0, 0], "gap", "1rem"), [[5, '    <p style="color: red; gap: 1rem;">a</p>']]);
  assert.throws(() => line([1, 0, 0], "color", "blue !important"), /^Error: color: no !important in the format$/);
  assert.deepEqual(line([1, 0, 0], "color", ""), [[5, "    <p>a</p>"]]);
  assert.deepEqual(line([1, 0, 1], "padding", "1rem"), [[6, '    <p style=" margin:0; padding: 1rem ">b</p>']]);
  assert.deepEqual(line([1, 0, 1], "margin", null), [[6, "    <p>b</p>"]]);
});

test("a value with if(), !important or </ is refused; a quoted `;` is one declaration", () => {
  const h = '<!DOCTYPE html>\n<html>\n<body>\n  <p style="color: red; gap: 1px">a</p>\n</body>\n</html>\n';
  const line = (prop, value) => changed(h, setStyleProp(h, [1, 0], prop, value).text);
  assert.deepEqual(line("font-family", '"A;B", serif'), [[4, `  <p style='color: red; gap: 1px; font-family: "A;B", serif'>a</p>`]]);
  assert.throws(() => line("padding", "if(media(max-width: 768px): 1rem; else: 2rem)"), /^Error: padding: no if\(\); a value per width is the frame's$/);
  assert.throws(() => line("color", "red !important"), /no !important/);
  assert.throws(() => line("background", 'url("x</style><b>")'), /^Error: background: no "<\/" in a value$/);
  assert.throws(() => setStyleProp(h, [1, 0], "padding", "1rem; color: blue"), /bad declaration/);
});

test("moving among siblings carries the element's lines", () => {
  const { text, path } = move(page, wide, cards, 1);
  assert.deepEqual(path, card);
  // Right after the <h2>: the blank line and the comment above .card stay with it.
  assert.deepEqual(lines(text), lines(page).toSpliced(25, 3).toSpliced(19, 0, ...lines(page).slice(25, 28)));
  assert.equal(move(text, path, cards, 3).text, page); // and back
  assert.equal(move(page, card, cards, 2).text, page); // already there
});

test("a moved element takes the indentation of its new siblings", () => {
  const { text, path } = move(page, [...cards, 0], footer, 1);
  assert.deepEqual(path, [1, 2, 1]);
  assert.deepEqual(lines(text), lines(page).toSpliced(41, 0, '    <h2 class="title">Cards</h2>').toSpliced(18, 1));
  assert.equal(tag(text, path), "h2");
});

test("into an empty element, one level in", () => {
  const into = (target) => move(page, wide, target, 0);
  const article = ["      <article class=\"card card--wide\">", "        <h3>Dois</h3>", "      </article>"];
  const a = into(empty);
  assert.deepEqual(a.path, [...empty, 0]);
  assert.deepEqual(lines(a.text).slice(27, 32), ['    <section class="empty">', ...article, "    </section>"]);
  const b = into(box);
  assert.deepEqual(lines(b.text).slice(28, 33), ['    <div class="box">', ...article, "    </div>"]);
});

test("a removal shifts the destination path when it comes before it", () => {
  const { text, path } = move(page, [1, 0], [1, 1], 4); // header to the end of main, main becomes [1,0]
  assert.deepEqual(path, [1, 0, 4]);
  assert.equal(locate(text, path, { tag: "header", classes: ["header"] }).tagName, "header");
  // Its comment goes along; the blank line below it is the one above <main>, and stays.
  assert.ok(text.includes('    </table>\n    <!-- header -->\n    <header class="header">\n      <a class="header__logo" href="/">Logo</a>\n      <nav class="header__nav">\n        <a href="#a">A</a> <a href="#b">B</a>\n      </nav>\n    </header>\n  </main>'));
  assert.ok(text.includes("<body>\n\n  <main>"));
  assert.equal(move(text, path, [1], 0).text, page);
});

test("moves that cannot be done throw", () => {
  for (const [args, want] of [
    [[cards, card, 0], /into itself/],
    [[[1], [1, 1], 0], /into itself/],
    [[[0], [], 2], /<head> cannot move/],
    [[[1, 1, 2], [1, 2, 0], 0], /does not keep <div> there, in <p>/], // the parser would close the <p>
    [[[1, 1, 3, 0], [1, 2], 0], /implicit/],
    [[card, [0, 0], 0], /takes no children/],
    [[card, cards, 9], /no place 9/],
  ]) assert.throws(() => move(page, ...args), want, JSON.stringify(args));
  assert.throws(() => move("<ul>\n  <li>a\n  <li>b\n</ul>", [1, 0, 0], [1, 0], 2), /no end tag/);
});

test("inserting one element at its siblings' indentation", () => {
  const a = insert(page, cards, 3, "<p>novo</p>");
  assert.deepEqual(a.path, [...cards, 3]);
  inserted(page, a.text, [29]);
  assert.equal(lines(a.text)[28], "      <p>novo</p>");
  const b = insert(page, [1, 1, 3, 0], 1, "<tr><td>3</td></tr>"); // into the implicit <tbody>, after its row
  inserted(page, b.text, [37]);
  assert.equal(lines(b.text)[36], "      <tr><td>3</td></tr>");
  const c = insert(page, cards, 1, "\n    <div>\n      <p>x</p>\n    </div>\n");
  inserted(page, c.text, [20, 21, 22]); // after the <h2>, above the blank line and the comment of .card
  assert.deepEqual(lines(c.text).slice(19, 22), ["      <div>", "        <p>x</p>", "      </div>"]);
  assert.deepEqual(lines(insert(page, footer, 0, "<h2>Fim</h2>").text).slice(39, 42), ['  <footer class="footer">', "    <h2>Fim</h2>", "    <p>Rodapé</p>"]);
  assert.ok(insert(page, [1, 0, 1], 1, "<a>C</a>").text.includes('<a href="#a">A</a> <a>C</a><a href="#b">B</a>')); // inline stays inline
  for (const s of ["<p>a</p><p>b</p>", "texto", "<p>a</p> texto"]) assert.throws(() => insert(page, cards, 0, s), /one element/, s);
  assert.throws(() => insert(page, [0, 0], 0, "<b>x</b>"), /takes no children/); // <meta>
  assert.throws(() => insert(page, [], 1, "<div></div>"), /takes no children/);
  assert.throws(() => insert(page, box, 0, "<tr><td>x</td></tr>"), /does not keep <tr>/);
});

test("what is inserted beside the selection goes inside it, or after it when it holds text", () => {
  assert.deepEqual(slot(page, cards), { parent: cards, index: 3 }); // at its end
  assert.deepEqual(slot(page, empty), { parent: empty, index: 0 });
  assert.deepEqual(slot(page, [1]), { parent: [1], index: 3 }); // <body>: after <footer>
  assert.deepEqual(slot(page, [...cards, 0]), { parent: cards, index: 1 }); // <h2>: text, so after it
  assert.deepEqual(slot(page, [...card, 1]), { parent: card, index: 2 }); // <p> with <strong>
  assert.deepEqual(slot(page, [1, 0, 1]), { parent: [1, 0, 1], index: 2 }); // <nav>: only spaces between its links
  assert.deepEqual(slot(page, [0, 0]), { parent: [0], index: 1 }); // <meta> takes no children
  assert.throws(() => slot(page, [1, 9]), /no element/);
});

test("an instance is the element's text in the file, with its indentation; tabs follow the file", () => {
  assert.equal(instance(page, "card"), '      <article class="card" style="--card-pad: 1rem; color: red">\n        <h3>Um</h3>\n        <p>Texto <strong>forte</strong>.</p>\n      </article>');
  assert.equal(instance(page, "card--wide"), '      <article class="card card--wide">\n        <h3>Dois</h3>\n      </article>');
  assert.equal(instance(page, "header__logo"), '    <a class="header__logo" href="/">Logo</a>');
  assert.equal(instance(page, "nope"), null);
  // An instance goes back in at another indentation, as the file wrote it.
  const r = insert(page, [1, 2], 1, instance(page, "card--wide"));
  assert.deepEqual(r.path, [1, 2, 1]);
  inserted(page, r.text, [42, 43, 44]);
  assert.deepEqual(lines(r.text).slice(41, 44), ['    <article class="card card--wide">', "      <h3>Dois</h3>", "    </article>"]);
  // Tabs in a snippet are levels of the file's indentation (two spaces here).
  const t = insert(page, empty, 0, "<ul>\n\t<li>Item</li>\n</ul>");
  assert.deepEqual(lines(t.text).slice(30, 35), ['    <section class="empty">', "      <ul>", "        <li>Item</li>", "      </ul>", "    </section>"]);
});

test("naming adds the class last and takes the style out, on the element's line only", () => {
  const r = addClass(page, card, "card__first", true);
  assert.equal(r.style, "--card-pad: 1rem; color: red");
  assert.deepEqual(changed(page, r.text), [[22, '      <article class="card card__first">']]);
  const kept = addClass(page, card, "card__first", false);
  assert.deepEqual(changed(page, kept.text), [[22, '      <article class="card card__first" style="--card-pad: 1rem; color: red">']]);
  assert.deepEqual(changed(page, addClass(page, box, "box__x", true).text), [[32, '    <div class="box box__x">']]);
  assert.match(addClass(page, [1, 1], "content", true).text, /\n  <main class="content">\n/);
  assert.throws(() => addClass(page, card, "card", true), /already has \.card/);
  assert.throws(() => addClass(page, card, "1x", true), /bad class name/);
  assert.deepEqual(stylesheets(page), ["css/site.css"]);
});

test("taking a class off changes the element's line only; the last one takes the attribute", () => {
  assert.deepEqual(changed(page, removeClass(page, wide, "card").text), [[26, '      <article class="card--wide">']]);
  assert.deepEqual(changed(page, removeClass(page, box, "box").text), [[32, "    <div>"]]);
  const named = addClass(page, card, "card__first", false).text;
  assert.equal(removeClass(named, card, "card__first").text, page);
  assert.throws(() => removeClass(page, box, "card"), /<div> has no \.card/);
});

test("source gives the element's lines as in the file, with the line it starts at", () => {
  assert.deepEqual(source(page, card, { tag: "article", classes: ["card"] }), {
    line: 22,
    text: '<article class="card" style="--card-pad: 1rem; color: red">\n  <h3>Um</h3>\n  <p>Texto <strong>forte</strong>.</p>\n</article>',
  });
  assert.throws(() => source(page, card, { tag: "section" }), /differ/);
  assert.throws(() => source("<p>a</p>", [1], { tag: "body" }), /implicit/);
});

test("removing an element takes its lines and the comment right above it, nothing else", () => {
  const a = remove(page, card);
  assert.deepEqual(a.path, cards);
  // The comment of .card goes with it; the blank line above stays, once.
  assert.deepEqual(lines(a.text), lines(page).toSpliced(20, 5));
  const b = remove(page, [1, 0]); // header and its comment; the blank line below it stays
  assert.deepEqual(lines(b.text), lines(page).toSpliced(8, 7));
  assert.ok(b.text.includes("<body>\n\n  <main>"));
  assert.deepEqual(lines(remove(page, [1, 2, 0]).text), lines(page).toSpliced(40, 1)); // the footer's <p>
  assert.equal(locate(a.text, card, { tag: "article", classes: ["card", "card--wide"] }).tagName, "article");
  const spaced = "<body>\n  <p>a</p>\n\n  <p>b</p>\n\n  <p>c</p>\n</body>";
  assert.equal(remove(spaced, [1, 1]).text, "<body>\n  <p>a</p>\n\n  <p>c</p>\n</body>"); // between blank lines: one stays
});

test("an inline element goes with the space after it, or before it at the end", () => {
  const nav = [1, 0, 1];
  assert.equal(lines(remove(page, [...nav, 0]).text)[12], '      <a href="#b">B</a>');
  assert.equal(lines(remove(page, [...nav, 1]).text)[12], '      <a href="#a">A</a>');
  assert.equal(lines(remove(page, [...card, 1, 0]).text)[23], "        <p>Texto.</p>");
});

test("what cannot be removed throws", () => {
  assert.throws(() => remove(page, [1]), /<body> cannot be deleted/);
  assert.throws(() => remove(page, [1, 1, 3, 0]), /implicit/);
  assert.throws(() => remove(page, [1, 9]), /no element/);
});

test("a copy goes right after the element, its lines as in the file", () => {
  const a = copy(page, card);
  assert.deepEqual(a.path, [...cards, 2]);
  inserted(page, a.text, [26, 27, 28, 29]);
  assert.deepEqual(lines(a.text).slice(25, 29), lines(page).slice(21, 25));
  const b = copy(page, wide);
  assert.deepEqual(b.path, [...cards, 3]);
  inserted(page, b.text, [29, 30, 31]);
  assert.equal(tag(b.text, b.path), "article");
  assert.throws(() => copy(page, [1]), /<body> cannot be copied/);
});

// own.html: body [1] > section.cards [1,0] (its <style>, article.card), div.box with style="" [1,1],
// p.lead with a one-line <style> [1,2], p [1,3], div.empty [1,4], img [1,5], div.only [1,6]
// (only its <style>, on its own line), div.inline [1,7] (only its <style>, on the tag's line).
const own = readFileSync(new URL("../fixtures/html-edit/own.html", import.meta.url), "utf8");
const [grid, article, styled, lead, bare, emptyDiv, img, only, inline] = [[1, 0], [1, 0, 1], [1, 1], [1, 2], [1, 3], [1, 4], [1, 5], [1, 6], [1, 7]];
// own.html's page: 1440 (the source) 768 360, ≤.
const spec = { widths: [1440, 768, 360], source: 1440, sense: "max" };
const at = (width) => ({ width, ...spec });
const desk = at(1440);
const set = (html, path, prop, value, opts = desk) => setOwnStyle(html, path, prop, value, opts);

test("ownStyle reads the <style>@scope as one value per property, or the style=\"\"", () => {
  assert.deepEqual(ownStyle(own, grid), { form: "scope", decls: [{ name: "display", value: "grid" }, { name: "gap", value: "if(media(360px < width <= 768px): 1rem; else: 1.5rem)" }] });
  assert.deepEqual(ownStyle(own, lead), { form: "scope", decls: [{ name: "color", value: "red" }] });
  assert.deepEqual(ownStyle(own, styled), { form: "attr", decls: [{ name: "color", value: "red" }, { name: "gap", value: "1rem" }] });
  assert.deepEqual(ownStyle(own, img), { form: "attr", decls: [{ name: "width", value: "2rem" }] });
  assert.deepEqual(ownStyle(own, bare), { form: "none", decls: [] });
  // a property only some widths have: revert-layer at the source, in the order of the rules
  const h = "<div><style>@scope { :scope { b: 1; } @media (width <= 768px) { :scope { a: 2; b: 3; } } @media (width >= 1920px) { :scope { c: 4; } } }</style></div>";
  assert.deepEqual(ownStyle(h, [1, 0]).decls, [
    { name: "a", value: "if(media(width <= 768px): 2; else: revert-layer)" },
    { name: "b", value: "if(media(width <= 768px): 3; else: 1)" },
    { name: "c", value: "if(media(width >= 1920px): 4; else: revert-layer)" },
  ]);
  for (const css of [".x { color: red; }", ":scope:hover { color: red; }", "@media (max-width: 768px) { :scope { color: red; } }", "@media (width <= 768px) { :scope { color: red; } } @media (width <= 360px) { :scope { color: blue; } }"])
    assert.throws(() => ownStyle(`<div><style>@scope { ${css} }</style></div>`, [1, 0]), /out of the format/, css);
});

test("the canonical form comes back byte for byte, one line or several", () => {
  for (const path of [grid, lead, only, inline]) {
    const { name, value } = ownStyle(own, path).decls[0];
    assert.equal(set(own, path, name, value.replace(/^if\(.*else: (.*)\)$/, "$1")).text, own, JSON.stringify(path));
  }
  // what scopeStyle writes, ownStyle reads back to the same text
  const css = widthRules([{ name: "gap", value: "if(media(width <= 360px): 0; media(360px < width <= 768px): 1rem; else: 2rem)" }, { name: "color", value: "red" }], 1440);
  for (const indent of [null, ["  ", "  "]]) {
    const h = `<body>\n  <div>\n  ${scopeStyle(css, indent)}\n  </div>\n</body>`;
    assert.equal(set(h, [1, 0], "color", "red").text, h);
  }
});

test("several lines: a base value = one line changed; a new width = one line more; ↺ = one line less; no other width moves", () => {
  const r = set(own, grid, "gap", "2rem");
  assert.deepEqual(changed(own, r.text), [[10, "      :scope { display: grid; gap: 2rem; }"]]);
  assert.equal(r.shift, 0);
  assert.deepEqual(changed(own, set(own, grid, "gap", "0.75rem", at(768)).text), [[11, "      @media (360px < width <= 768px) { :scope { gap: 0.75rem; } }"]]);
  const narrow = set(own, grid, "gap", "0.5rem", at(360)).text;
  inserted(own, narrow, [12]);
  assert.equal(lines(narrow)[11], "      @media (width <= 360px) { :scope { gap: 0.5rem; } }");
  // ↺ at 768: its line goes; 360 never followed it
  assert.deepEqual(lines(set(own, grid, "gap", "", at(768)).text), lines(own).toSpliced(10, 1));
  assert.equal(set(narrow, grid, "gap", "", at(768)).text.includes("@media (width <= 360px) { :scope { gap: 0.5rem; } }"), true);
  // a width with no value of its own: nothing to drop
  assert.equal(set(own, grid, "gap", "", at(360)).text, own);
  // a value equal to the source's stays written (no pruning)
  assert.deepEqual(changed(own, set(own, grid, "gap", "1.5rem", at(768)).text), [[11, "      @media (360px < width <= 768px) { :scope { gap: 1.5rem; } }"]]);
  assert.throws(() => set(own, grid, "gap", "1rem", { width: 768, source: 1440 }), /a breakpoint needs the page's widths/);
  // site-formato's own <style>, four spaces a step: 1024 is the nearest below the source, first
  const site = readFileSync(new URL("../fixtures/site-formato/index.html", import.meta.url), "utf8");
  const page = { widths: [1440, 1024, 768, 540, 360], source: 1440, sense: "max" };
  assert.deepEqual(changed(site, set(site, [1, 1, 1], "gap", "2rem", { source: 1440 }).text), [[27, "                :scope { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2rem; }"]]);
  const wide = set(site, [1, 1, 1], "gap", "1rem", { width: 1024, ...page }).text;
  inserted(site, wide, [28]);
  assert.equal(lines(wide)[27], "                @media (768px < width <= 1024px) { :scope { gap: 1rem; } }");
  assert.deepEqual(changed(site, set(site, [1, 1, 1], "gap", "0", { width: 360, ...page }).text), [[30, "                @media (width <= 360px) { :scope { grid-template-columns: 1fr; gap: 0; } }"]]);
});

test("Apply to all: one plain value; empty takes the declaration out", () => {
  const all = set(own, grid, "gap", "1rem", { ...at(768), all: true }).text;
  assert.deepEqual(lines(all), lines(own).toSpliced(9, 2, "      :scope { display: grid; gap: 1rem; }"));
  assert.deepEqual(lines(set(own, grid, "gap", "", { all: true, source: 1440 }).text), lines(own).toSpliced(9, 2, "      :scope { display: grid; }"));
});

test("source 360 with data-range min: the wider widths go as ≥ ranges, nearest first", () => {
  const h = "<body>\n  <div>\n    <p>a</p>\n  </div>\n</body>\n";
  const phone = (width) => ({ width, widths: [360, 768, 1440], source: 360, sense: "min" });
  let r = set(h, [1, 0], "gap", "1rem", phone(360));
  r = set(r.text, [1, 0], "gap", "3rem", phone(1440));
  r = set(r.text, [1, 0], "gap", "2rem", phone(768));
  assert.equal(r.text, "<body>\n  <div>\n    <style>@scope {\n      :scope { gap: 1rem; }\n      @media (768px <= width < 1440px) { :scope { gap: 2rem; } }\n      @media (width >= 1440px) { :scope { gap: 3rem; } }\n    }</style>\n    <p>a</p>\n  </div>\n</body>\n");
  assert.equal(ownStyle(r.text, [1, 0]).decls[0].value, "if(media(768px <= width < 1440px): 2rem; media(width >= 1440px): 3rem; else: 1rem)");
  // a width with a value of its own and no base: revert-layer at the source
  assert.equal(set(h, [1, 0], "gap", "2rem", phone(768)).text, "<body>\n  <div>\n    <style>@scope {\n      @media (768px <= width < 1440px) { :scope { gap: 2rem; } }\n    }</style>\n    <p>a</p>\n  </div>\n</body>\n");
});

test("a new <style>: on its own line when the content starts on the next one, else on the tag's line; the last value out takes it", () => {
  const a = set(own, article, "color", "blue");
  assert.deepEqual([a.path, a.shift], [article, 1]);
  inserted(own, a.text, [14, 15, 16]);
  assert.deepEqual(lines(a.text).slice(13, 16), ["      <style>@scope {", "        :scope { color: blue; }", "      }</style>"]);
  const back = set(a.text, article, "color", "");
  assert.deepEqual([back.text, back.shift], [own, -1]);
  const b = set(own, bare, "color", "blue");
  assert.deepEqual(changed(own, b.text), [[21, "  <p><style>@scope { :scope { color: blue; } }</style>Solto</p>"]]);
  assert.equal(b.shift, 1);
  assert.equal(set(b.text, bare, "color", null).text, own);
  assert.deepEqual(changed(own, set(own, emptyDiv, "width", "2rem").text), [[22, '  <div class="empty"><style>@scope { :scope { width: 2rem; } }</style></div>']]);
  assert.deepEqual(changed(own, set(own, lead, "color", "").text), [[20, '  <p class="lead">Olá</p>']]);
  // alone on its line, the line goes too
  assert.deepEqual(lines(set(own, only, "padding", "").text), lines(own).toSpliced(24, 1));
  // nothing to take out: the file stays
  assert.deepEqual([set(own, bare, "color", "").text, set(own, bare, "color", "").shift], [own, 0]);
});

test("a style=\"\" moves into the <style> in the same edit, its values winning the base", () => {
  const r = set(own, styled, "padding", "1rem");
  assert.equal(r.shift, 1);
  assert.deepEqual(lines(r.text), lines(own).toSpliced(16, 1, '  <div class="box">', "    <style>@scope {", "      :scope { color: red; gap: 1rem; padding: 1rem; }", "    }</style>"));
  // a value at another width goes into its @media; the attribute's values are the source's
  const w = set(own, styled, "gap", "0", at(768)).text;
  assert.deepEqual(lines(w).slice(16, 21), ['  <div class="box">', "    <style>@scope {", "      :scope { color: red; gap: 1rem; }", "      @media (360px < width <= 768px) { :scope { gap: 0; } }", "    }</style>"]);
  // both (out of the format): the attribute wins over the base of the same name
  const both = '<body>\n  <p style="color: blue"><style>@scope { :scope { color: red; padding: 0; } }</style>a</p>\n</body>';
  assert.deepEqual(set(both, [1, 0], "gap", "1rem"), { text: "<body>\n  <p><style>@scope { :scope { color: blue; padding: 0; gap: 1rem; } }</style>a</p>\n</body>", path: [1, 0], shift: 0 });
  // the attribute's only value taken out: no <style>, no attribute
  assert.deepEqual(changed(own, set(set(own, styled, "color", "").text, styled, "gap", "").text), [[17, '  <div class="box">']]);
});

test("an element that takes no <style> keeps its style=\"\", with no value per width", () => {
  const r = set(own, img, "width", "3rem");
  assert.deepEqual([changed(own, r.text), r.shift], [[[23, '  <img src="a.png" alt="" style="width: 3rem">']], 0]);
  assert.deepEqual(changed(own, set(own, img, "height", "1rem", {}).text), [[23, '  <img src="a.png" alt="" style="width: 2rem; height: 1rem">']]);
  assert.throws(() => set(own, img, "width", "1rem", at(768)), /<img> takes no value per width/);
  const svg = "<body>\n  <svg><circle r=\"1\"></circle></svg>\n</body>";
  assert.equal(set(svg, [1, 0, 0], "fill", "red").text, '<body>\n  <svg><circle r="1" style="fill: red"></circle></svg>\n</body>');
});

test("what setOwnStyle refuses", () => {
  assert.throws(() => set(own, grid, "gap", "1rem", { width: 768 }), /needs its source/);
  assert.throws(() => set(own, grid, "gap", "1rem; color: red"), /bad declaration/);
  assert.throws(() => set("<div><style>@scope { .x { gap: 0; } }</style></div>", [1, 0], "gap", "1rem"), /out of the format/);
});

test("index 0 in a parent with its <style> is right after the <style>", () => {
  const a = insert(own, grid, 0, "<p>novo</p>");
  assert.deepEqual(a.path, [...grid, 1]);
  inserted(own, a.text, [13]);
  assert.equal(lines(a.text)[12], "    <p>novo</p>");
  assert.deepEqual(insert(own, grid, 1, "<p>novo</p>"), a);
  // only its <style>: after it, on its own line or (on the tag's line) as into an empty element
  const b = insert(own, only, 0, "<p>x</p>");
  assert.deepEqual([b.path, lines(b.text).slice(23, 27)], [[...only, 1], ['  <div class="only">', "    <style>@scope { :scope { padding: 1rem; } }</style>", "    <p>x</p>", "  </div>"]]);
  const c = insert(own, inline, 0, "<p>x</p>");
  assert.deepEqual([c.path, lines(c.text).slice(26, 29)], [[...inline, 1], ['  <div class="inline"><style>@scope { :scope { padding: 1rem; } }</style>', "    <p>x</p>", "  </div>"]]);
  // a move to index 0 (the <p> before it leaves: div.only is [1,5] then), and a move in place
  const m = move(own, bare, only, 0);
  assert.deepEqual([m.path, lines(m.text).slice(22, 26)], [[1, 5, 1], ['  <div class="only">', "    <style>@scope { :scope { padding: 1rem; } }</style>", "    <p>Solto</p>", "  </div>"]]);
  assert.equal(move(own, article, grid, 0).text, own);
  assert.deepEqual(slot(own, only), { parent: only, index: 0 });
});

test("a <style> out of the format: ownStyle and setOwnStyle throw an Error that says why, never a TypeError", () => {
  for (const css of ["/* x */@scope { :scope { padding: 1rem; } }", "@scope;", "@scope { :scope { color: red; } @media (max-width: 768px); }", "@scope { :scope { a: 1; a: 2; } }", "@scope { :scope { color: red; } @media (max-width: 768px) { :scope { gap: 1rem; } } @media (min-width: 360px) { :scope { gap: 3rem; } } }", "@scope { :scope { b: 1 }"]) {
    const h = `<body>\n  <div><style>${css}</style><b>x</b></div>\n  <i>y</i>\n</body>`;
    for (const f of [() => ownStyle(h, [1, 0]), () => setOwnStyle(h, [1, 0], "width", "1rem")])
      assert.throws(f, (e) => e.constructor === Error && /the element's <style> is (out of the format|not CSS)/.test(e.message), css);
    assert.equal(move(h, [1, 1], [1, 0], 0).path.join(), "1,0,1", css); // move reads no CSS
  }
});

test("the app never writes if(), !important or </ into an element's style", () => {
  const h = "<body>\n  <div><style>@scope { :scope { padding: 1rem; } }</style><b>x</b></div>\n  <img src=\"a.png\" alt=\"\">\n</body>";
  for (const [value, want] of [["red</style><script>alert(1)</script>", /^Error: color: no "<\/" in a value$/], ["red !important", /^Error: color: no !important in the format$/],
    ["if(media(max-width: 768px): red; else: blue)", /^Error: color: no if\(\); a value per width is the frame's$/], ["if(style(--x: 1): red; else: blue)", /no if\(\)/]]) {
    assert.throws(() => setOwnStyle(h, [1, 0], "color", value, { width: 1440, source: 1440 }), want, value);
    assert.throws(() => setOwnStyle(h, [1, 1], "color", value), want, value);
  }
  // a branch the model cannot read is never copied into :scope: the write is refused
  assert.throws(() => widthRules([{ name: "gap", value: "if(media(width <= 768px): 0; media(width <= 768px): 1rem; else: 2rem)" }], 1440), /^Error: gap: not a value the app writes/);
});

test("move and insert put nothing beside loose text: <div> holds text", () => {
  const h = "<body>\n  <div>Oi</div>\n  <p>Texto</p>\n  <ul><li>Item</li></ul>\n  <i>y</i>\n</body>";
  assert.throws(() => move(h, [1, 3], [1, 0], 0), /^Error: <div> holds text$/);
  assert.throws(() => insert(h, [1, 0], 0, "<b>x</b>"), /^Error: <div> holds text$/);
  assert.equal(insert(h, [1, 0], 0, "<br>").text, h.replace("Oi</div>", "Oi<br></div>")); // <br> leaves no loose text
  assert.ok(move(h, [1, 3], [1, 1], 0).text.includes("<p>Texto<i>y</i></p>")); // a text element takes it
  assert.ok(insert(h, [1, 2, 0], 0, "<a href=\"#\">x</a>").text.includes("<li>Item<a href=\"#\">x</a></li>"));
});

// Every element with a <style> in a page → its path (child-element indices from <html>).
const withStyle = (html) => {
  const out = [];
  const walk = (n, path) => (n.childNodes ?? []).filter((c) => c.tagName).forEach((c, i) => {
    if (path && c.childNodes.find((k) => k.tagName)?.tagName === "style") out.push([...path, i]);
    walk(c, path ? [...path, i] : []);
  });
  walk(parse(html), null);
  return out;
};
test("the invariant: each <style> of site-formato and site-formato-mobile is read, and a write elsewhere changes no other value at any width", () => {
  let n = 0;
  for (const [site, source] of [["site-formato", 1440], ["site-formato-mobile", 360]])
    for (const file of ["index.html", "sobre.html"]) {
      const url = new URL(`../fixtures/${site}/${file}`, import.meta.url);
      let html;
      try { html = readFileSync(url, "utf8"); } catch { continue; }
      for (const path of withStyle(html)) {
        const before = ownStyle(html, path).decls;
        const probe = setOwnStyle(html, path, "--probe", "1", { source });
        const byName = (list) => list.toSorted((a, b) => a.name.localeCompare(b.name));
        assert.deepEqual(byName(ownStyle(probe.text, path).decls), byName([...before, { name: "--probe", value: "1" }]), `${site}/${file} [${path}]`);
        const back = setOwnStyle(probe.text, path, "--probe", "", { source }).text;
        assert.equal(back.replace(/\s+/g, " "), html.replace(/\s+/g, " "), `${site}/${file} [${path}]`);
        n++;
      }
    }
  assert.ok(n >= 13, `${n} <style>s`);
});

test("rebreakPage move (C2): the ranges re-derived around the new value, each width keeps its values; back byte for byte", () => {
  const site = readFileSync(new URL("../fixtures/site-formato/index.html", import.meta.url), "utf8");
  const spec = { widths: [1440, 1024, 768, 540, 360], source: 1440, sense: "max" };
  const r = rebreakPage(site, { move: [768, 800] }, spec);
  assert.equal(r.changed, 1);
  assert.deepEqual(lines(r.text), lines(site).toSpliced(27, 2, "                @media (540px < width <= 800px) { :scope { grid-template-columns: 1fr; } }", "                @media (360px < width <= 540px) { :scope { grid-template-columns: 1fr; } }"));
  assert.equal(rebreakPage(r.text, { move: [800, 768] }, { ...spec, widths: [1440, 1024, 800, 540, 360] }).text, site);
  // 1024 has no value of its own here: nothing to write; the source moves its mark, not its values
  assert.deepEqual(rebreakPage(site, { move: [1024, 1080] }, spec), { text: site, changed: 0 });
  assert.deepEqual(rebreakPage(site, { move: [1440, 1600] }, spec), { text: site, changed: 0 });
  assert.throws(() => rebreakPage(site, { move: [768, 1024] }, spec), /crosses/);
  assert.throws(() => rebreakPage(site, { move: [768, 540] }, spec), /crosses/);
});

test("setTag: Paragraph ↔ Heading, only the names in the tags; what the browser would not keep is refused", () => {
  const html = '<!DOCTYPE html>\n<html>\n<body>\n    <p class="lead" data-name="Intro"><style>@scope { :scope { color: red; } }</style>Olá <em>mundo</em></p>\n    <h2>Título</h2>\n</body>\n</html>\n';
  const r = setTag(html, [1, 0], "h1");
  assert.equal(r.text, html.replace('<p class="lead"', '<h1 class="lead"').replace("</em></p>", "</em></h1>"));
  assert.deepEqual(r.path, [1, 0]);
  assert.equal(setTag(r.text, [1, 0], "p").text, html);
  assert.equal(setTag(html, [1, 1], "h6").text, html.replace("<h2>Título</h2>", "<h6>Título</h6>"));
  assert.throws(() => setTag(html, [1, 0], "div"), /cannot become <div>/);
  // Another of its group (D6): a text's (span, blockquote…), a frame's (section, nav…).
  assert.equal(setTag(html, [1, 1], "blockquote").text, html.replace("<h2>Título</h2>", "<blockquote>Título</blockquote>"));
  const frame = html.replace("<h2>Título</h2>", '<div class="x"><p>a</p></div>');
  assert.equal(setTag(frame, [1, 1], "section").text, frame.replace('<div class="x"><p>a</p></div>', '<section class="x"><p>a</p></section>'));
  assert.throws(() => setTag(frame, [1, 1], "p"), /cannot become <p>/);
  assert.throws(() => setTag(html, [1], "h1"), /<body> cannot become/);
  const block = html.replace("<h2>Título</h2>", "<h2><span>a</span><div>b</div></h2>");
  assert.throws(() => setTag(block, [1, 1], "p"), /does not keep/);
  const deep = html.replace("<h2>Título</h2>", '<h2><a href="#"><ul><li>x</li></ul></a></h2>');
  assert.throws(() => setTag(deep, [1, 1], "p"), /does not keep/);
});

// The <style>s of a page, in order.
const stylesOf = (html) => [...html.matchAll(/<style>@scope[\s\S]*?<\/style>/g)].map((m) => m[0]);
test("rebreakPage: every <style> of the page to the new list; only those whose rules change, the rest byte for byte", () => {
  const site = readFileSync(new URL("../fixtures/site-formato/index.html", import.meta.url), "utf8");
  const spec = { widths: [1440, 1024, 768, 540, 360], source: 1440, sense: "max" };
  const outside = (a, b) => assert.equal(a.replace(/<style>@scope[\s\S]*?<\/style>/g, "<style>"), b.replace(/<style>@scope[\s\S]*?<\/style>/g, "<style>"));
  // remove 540: 768's range reaches down to 360; one line less in the one <style> with breakpoints
  const r = rebreakPage(site, { remove: 540 }, spec);
  assert.equal(r.changed, 1);
  assert.deepEqual(lines(r.text), lines(site).toSpliced(27, 2, "                @media (360px < width <= 768px) { :scope { grid-template-columns: 1fr; } }"));
  outside(site, r.text);
  assert.deepEqual(stylesOf(r.text).filter((t, i) => t !== stylesOf(site)[i]).length, 1);
  // add 600 inside 768's range: a copy, the same at every width
  const a = rebreakPage(site, { add: 600 }, spec), next = { ...spec, widths: [...spec.widths, 600] };
  assert.equal(a.changed, 1);
  outside(site, a.text);
  const gtc = (html) => ownStyle(html, [1, 1, 1]).decls.find((d) => d.name === "grid-template-columns").value;
  assert.equal(gtc(a.text), "if(media(width <= 360px): 1fr; media(360px < width <= 540px): 1fr; media(540px < width <= 600px): 1fr; media(600px < width <= 768px): 1fr; else: repeat(3, 1fr))");
  for (let x = 200; x <= 1600; x += 0.5) assert.equal(valueAt(gtc(a.text), x), valueAt(gtc(site), x), `at ${x}`);
  assert.equal(setOwnStyle(a.text, [1, 1, 1], "gap", "0", { width: 600, ...next }).text.includes("@media (540px < width <= 600px) { :scope { grid-template-columns: 1fr; gap: 0; } }"), true);
  // born in the source's range, or a sense change on a page with no branch there: nothing written
  assert.deepEqual(rebreakPage(site, { add: 1200 }, spec), { text: site, changed: 0 });
  assert.throws(() => rebreakPage(site, { remove: 1440 }, spec), /source/);
  // an element whose only value was at the width removed loses its <style>, and its line
  const h = "<body>\n  <div>\n    <style>@scope { @media (width <= 360px) { :scope { gap: 0; } } }</style>\n    <p><style>@scope { :scope { color: red; } }</style>a</p>\n  </div>\n</body>\n";
  const gone = rebreakPage(h, { remove: 360 }, { widths: [1440, 360], source: 1440, sense: "max" });
  assert.deepEqual(gone, { text: "<body>\n  <div>\n    <p><style>@scope { :scope { color: red; } }</style>a</p>\n  </div>\n</body>\n", changed: 1 });
  // a new source (case 7) on the mobile fixture: every frame shows the same
  const mob = readFileSync(new URL("../fixtures/site-formato-mobile/index.html", import.meta.url), "utf8");
  const ms = { widths: [360, 768, 1440], source: 360, sense: "min" };
  const s = rebreakPage(mob, { source: 768 }, ms);
  outside(mob, s.text);
  for (const path of withStyle(mob)) for (const d of ownStyle(mob, path).decls) for (const w of ms.widths)
    assert.equal(valueAt(ownStyle(s.text, path).decls.find((x) => x.name === d.name)?.value ?? NONE, w), valueAt(d.value, w), `[${path}] ${d.name} at ${w}`);
});

test("rebreakPage, sense switched (Switch to ≥ / ≤): each frame shows the same, there and back byte for byte", () => {
  for (const [file, spec, to] of [["site-formato", { widths: [1440, 1024, 768, 540, 360], source: 1440, sense: "max" }, "min"],
    ["site-formato-mobile", { widths: [360, 768, 1440], source: 360, sense: "min" }, "max"]]) {
    const page = readFileSync(new URL(`../fixtures/${file}/index.html`, import.meta.url), "utf8");
    const there = rebreakPage(page, { sense: to }, spec), next = { ...spec, sense: to };
    assert.ok(there.changed > 0, file);
    assert.notEqual(there.text, page, file);
    for (const path of withStyle(page)) for (const d of ownStyle(page, path).decls) for (const w of spec.widths)
      assert.equal(valueAt(ownStyle(there.text, path).decls.find((x) => x.name === d.name)?.value ?? NONE, w), valueAt(d.value, w), `${file} [${path}] ${d.name} at ${w}`);
    assert.equal(rebreakPage(there.text, { sense: spec.sense }, next).text, page, `${file}: back`);
  }
  // a page with its source alone: the first breakpoint's sense writes nothing
  const one = "<body>\n  <div><style>@scope { :scope { gap: 0; } }</style>a</div>\n</body>\n";
  assert.deepEqual(rebreakPage(one, { sense: "min" }, { widths: [1440], source: 1440, sense: null }), { text: one, changed: 0 });
});

test("setTitle: the <title>'s text alone, or a <title> last in <head>", () => {
  const page = `<!DOCTYPE html>\n<html lang="en">\n<head>\n    <meta charset="utf-8">\n    <title>Old</title>\n</head>\n<body>\n</body>\n</html>\n`;
  assert.equal(setTitle(page, "  A & <b>  ").text, page.replace("Old", "A &amp; &lt;b>"));
  const none = page.replace("    <title>Old</title>\n", "");
  assert.equal(setTitle(none, "New").text, page.replace("Old", "New"));
  assert.equal(setTitle(page, "").text, page.replace("Old", ""));
});
