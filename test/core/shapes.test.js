import { after, test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SHAPES, imageShape, textShape, urlFrom } from "../../src/core/format/shapes.js";
import { createPage, duplicatePage, renamePage } from "../../src/core/canvas/page.js";
import { insert, slot } from "../../src/core/document/html-edit.js";
import { lint } from "../../src/core/check/lint.js";
import { parseCanvas } from "../../src/core/canvas/canvas.js";

const fixture = new URL("../fixtures/site-formato", import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), "shapes-"));
after(() => rmSync(tmp, { recursive: true }));
let n = 0;
const copy = () => {
  const dir = join(tmp, String(n++));
  cpSync(fixture, dir, { recursive: true });
  return dir;
};

test("SHAPES: Frame (and the Layers’ + as wide as its parent), Rectangle and Ellipse named, sized in their <style>, no loose text; Text a <p>, fixed width in its <style>", () => {
  assert.match(SHAPES.frame, /^<div data-name="Frame">\n\t<style>@scope \{ :scope \{ width: 160px; height: 160px; \} \}<\/style>\n<\/div>$/);
  assert.match(SHAPES.rectangle, /width: 100px; height: 100px; background-color: #d9d9d9; \}/);
  assert.match(SHAPES.ellipse, /data-name="Ellipse".*border-radius: 50%; \}/s);
  for (const k of ["frame", "fill", "rectangle", "ellipse"]) assert.doesNotMatch(SHAPES[k].replace(/<style>.*<\/style>/, ""), />[^<\s]/);
  assert.match(SHAPES.fill, /^<div data-name="Frame">\n\t<style>@scope \{ :scope \{ width: 100%; height: 160px; \} \}<\/style>\n<\/div>$/);
  assert.equal(textShape("Olá & <tchau>"), "<p>Olá &amp; &lt;tchau></p>");
  assert.equal(textShape("A", 200), "<p>\n\t<style>@scope { :scope { width: 200px; } }</style>\n\tA\n</p>");
  assert.match(imageShape('img/a"b.png', 320, 180), /width: 320px; height: 180px; background-image: url\("img\/ab\.png"\); background-size: cover;/);
});

test("SHAPES inserted after the selection keep the page in the format", () => {
  const dir = copy();
  const file = join(dir, "index.html");
  let html = readFileSync(file, "utf8");
  for (const k of Object.keys(SHAPES)) {
    const { parent, index } = slot(html, [1, 1]); // the <header>: takes children
    html = insert(html, parent, index, SHAPES[k]).text;
  }
  for (const s of [textShape("Texto"), textShape("Largo", 240)]) html = insert(html, ...Object.values(slot(html, [1, 1])), s).text;
  html = insert(html, [1, 1], 0, imageShape("img/foto.png", 64, 32)).text;
  writeFileSync(file, html);
  assert.deepEqual(lint(dir), []);
});

test("createPage: a page in the format at the root and its frame where it was drawn", () => {
  const dir = copy();
  const canvas = { file: ".ydem/canvas/main.html", text: readFileSync(join(dir, ".ydem/canvas/main.html"), "utf8") };
  const [page, frame] = createPage(dir, canvas, { name: "Contato Já", width: 1200, x: 100.4, y: -40 });
  assert.equal(page.file, "contato-ja.html");
  assert.match(page.text, /<html lang="pt-BR">[\s\S]*<title>Contato Já<\/title>[\s\S]*href="tokens\.css">\n.*href="components\.css">\n.*href="styles\.css">[\s\S]*<body class="page">\n<\/body>/);
  assert.equal(frame.file, canvas.file);
  const f = parseCanvas(frame.text).frames.find((x) => x.src === "contato-ja.html");
  assert.deepEqual([f.width, f.x, f.y], [1200, 100, -40]);
  assert.equal(frame.text.replace(/\n[ \t]*<section class="frame" data-src="contato-ja\.html"[^\n]*/, ""), canvas.text);
  writeFileSync(join(dir, page.file), page.text);
  assert.deepEqual(lint(dir), []);
  assert.throws(() => createPage(dir, canvas, { name: "contato já", width: 1200, x: 0, y: 0 }), /exists already/);
  assert.throws(() => createPage(dir, canvas, { name: "x", width: 20, x: 0, y: 0 }), /bad page width/);
});

test("urlFrom: from the page's folder; a Components page reaches from the root", () => {
  assert.equal(urlFrom("index.html", "img/a.png"), "img/a.png");
  assert.equal(urlFrom("blog/post/a.html", "img/a.png"), "../../img/a.png");
  assert.equal(urlFrom(".ydem/components/cards.html", "img/a.png"), "img/a.png");
  assert.equal(urlFrom("index.html", 'img/a#1 "b".png'), "img/a%231%20%22b%22.png");
});

test("duplicatePage: <name>-copy.html byte for byte but its title, its section beside the original's", () => {
  const dir = copy();
  const canvas = { file: ".ydem/canvas/main.html", text: readFileSync(join(dir, ".ydem/canvas/main.html"), "utf8") };
  const src = readFileSync(join(dir, "sobre.html"), "utf8");
  const [page, frame] = duplicatePage(dir, canvas, "sobre.html");
  assert.equal(page.file, "sobre-copy.html");
  const title = src.match(/<title>(.*)<\/title>/)[1];
  assert.equal(page.text, src.replace(`<title>${title}</title>`, `<title>${title} copy</title>`));
  const [a, c] = ["sobre.html", "sobre-copy.html"].map((s) => parseCanvas(frame.text).frames.filter((f) => f.src === s));
  assert.deepEqual(c.map((f) => f.width), a.map((f) => f.width));
  writeFileSync(join(dir, page.file), page.text);
  writeFileSync(join(dir, frame.file), frame.text);
  assert.deepEqual(lint(dir), []);
  assert.equal(duplicatePage(dir, frame, "sobre.html")[0].file, "sobre-copy-2.html");
  assert.throws(() => duplicatePage(dir, canvas, ".ydem/components/x.html"), /is not a page/);
});

test("renamePage: the file, its frames' data-src and every href to it; the rest byte for byte", () => {
  const dir = copy();
  const read = (f) => readFileSync(join(dir, f), "utf8");
  const page = (file, html) => ({ file, html });
  const pages = [
    page("index.html", '<a href="sobre.html">a</a><a href=\'./sobre.html#time\'>b</a><a href="/sobre.html?x=1&amp;y=2">c</a><a href="https://x.com/sobre.html">d</a><a href="blog/sobre.html">e</a><!-- href="sobre.html" --><p>sobre.html</p>'),
    page("blog/post.html", '<a href="../sobre.html">a</a><a href="sobre.html">b</a>'),
    page(".ydem/design/tela.html", '<base href="../../"><a href="sobre.html">a</a>'),
    page("outra.html", '<a href="index.html">a</a>'),
    page("sobre.html", read("sobre.html")),
  ];
  const canvases = [".ydem/canvas/main.html", ".ydem/canvas/fluxo.html"].map((f) => page(f, read(f)));
  const r = renamePage(dir, { pages, canvases }, "sobre.html", "Quem Somos");
  const w = new Map(r.writes);
  assert.equal(r.file, "quem-somos.html");
  assert.equal(w.get("index.html"), '<a href="quem-somos.html">a</a><a href="./quem-somos.html#time">b</a><a href="/quem-somos.html?x=1&amp;y=2">c</a><a href="https://x.com/sobre.html">d</a><a href="blog/sobre.html">e</a><!-- href="sobre.html" --><p>sobre.html</p>');
  assert.equal(w.get("blog/post.html"), '<a href="../quem-somos.html">a</a><a href="sobre.html">b</a>');
  assert.equal(w.get(".ydem/design/tela.html"), '<base href="../../"><a href="quem-somos.html">a</a>');
  assert.ok(!w.has("outra.html") && w.has("sobre.html") && w.get("sobre.html") === undefined);
  assert.equal(w.get("quem-somos.html"), read("sobre.html").replaceAll('href="sobre.html"', 'href="quem-somos.html"'));
  for (const c of canvases) assert.equal(w.get(c.file), c.html.replaceAll('data-src="sobre.html"', 'data-src="quem-somos.html"'));
  assert.throws(() => renamePage(dir, { pages, canvases }, "index.html", "x"), /keeps its name/);
  assert.throws(() => renamePage(dir, { pages, canvases }, "sobre.html", "Sobre"), /exists already/);
});
