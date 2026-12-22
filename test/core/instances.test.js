import { after, test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pageSpecs, parseCanvas } from "../../src/core/canvas/canvas.js";
import { lint } from "../../src/core/check/lint.js";
import { insert, setOwnStyle } from "../../src/core/document/html-edit.js";
import { extract, instanceOf, locked, sync, syncAt, syncPage } from "../../src/core/components/instances.js";
import { componentOwn, componentProblems, componentStyle, createComponent, instanceEdit, mainBlocks, partify, readComponents, syncPages, variantEdit } from "../../src/core/components/index.js";
import { variantsOf } from "../../src/core/components/group.js";
import { COMPONENTS } from "../../src/core/canvas/index.js";
import { readVariant, selectorOf, slotOf, writeVariants } from "../../src/core/components/variants.js";

const main = `<article class="card">
    <h2 class="card__title">Título</h2>
    <p class="card__text">Texto</p>
</article>`;
// An instance with its own text, a Style on a part, a layer name and its <style> (overrides).
const inst = `<article class="card" data-name="Meu">
            <style>@scope { :scope { padding: 1rem; } }</style>
            <h2 class="card__title h4">Tokens</h2>
            <p class="card__text">Cor <b>e</b> fonte.</p>
        </article>`;
const go = (m) => sync(inst, m, { block: "card", indent: "        " });

test("sync: the same shape gives the instance back byte for byte (there and back)", () => {
  assert.equal(go(main), inst);
  // The instance's own text, attributes and <style> are no difference of shape.
  assert.equal(sync(`<article class="card" style="--x: 1"><h2 class="card__title">A</h2><p class="card__text">B</p></article>`, main, { block: "card" }),
    `<article class="card" style="--x: 1"><h2 class="card__title">A</h2><p class="card__text">B</p></article>`);
});

test("sync: a part new in the main arrives with the main's content; the instance's stay theirs", () => {
  const m = main.replace("    <p", `    <img class="card__icon" src="a.svg" alt="">\n    <p`);
  assert.equal(go(m), `<article class="card" data-name="Meu">
            <style>@scope { :scope { padding: 1rem; } }</style>
            <h2 class="card__title h4">Tokens</h2>
            <img class="card__icon" src="a.svg" alt="">
            <p class="card__text">Cor <b>e</b> fonte.</p>
        </article>`);
});

test("sync: a part the main lost goes; the order and the tags are the main's", () => {
  const m = `<article class="card">\n    <p class="card__text">Texto</p>\n    <h3 class="card__title">Título</h3>\n</article>`;
  assert.equal(go(m), `<article class="card" data-name="Meu">
            <style>@scope { :scope { padding: 1rem; } }</style>
            <p class="card__text">Cor <b>e</b> fonte.</p>
            <h3 class="card__title h4">Tokens</h3>
        </article>`);
  assert.equal(go(`<article class="card">\n    <p class="card__text">Texto</p>\n</article>`).includes("card__title"), false);
});

test("sync: the instance's overrides stay (style=\"\", src, href, alt) and the main's attributes win the rest", () => {
  const m = `<a class="tag" href="#" title="x"><img class="tag__icon" src="a.svg" alt=""><span class="tag__label">Tag</span></a>`;
  const i = `<a class="tag" href="/minha"><img class="tag__icon" src="b.svg" alt="B" style="width: 2rem"><span class="tag__label">Minha</span></a>`;
  const m2 = m.replace(`title="x"`, `title="x" rel="next"`);
  assert.equal(sync(i, m2, { block: "tag" }), `<a class="tag" href="/minha" title="x" rel="next">
    <img class="tag__icon" src="b.svg" alt="B" style="width: 2rem">
    <span class="tag__label">Minha</span>
</a>`);
});

test("syncPage: every instance of the page follows the main, the rest byte for byte", () => {
  const page = `<body>\n    <main>\n        ${inst}\n        <p>Fora</p>\n        ${inst.replace("Meu", "Outro")}\n    </main>\n</body>\n`;
  const m = main.replace(`    <p class="card__text">Texto</p>\n`, "");
  const out = syncPage(page, m, { block: "card" });
  assert.equal(out.match(/card__text/g), null);
  assert.equal(out.match(/card__title h4/g).length, 2);
  assert.ok(out.includes("        <p>Fora</p>\n"));
  assert.equal(syncPage(page, main, { block: "card" }), page);
});

test("sync: a component whose name starts with the other's is nested, not a part; data-* and aria-* are the instance's", () => {
  const m = `<div class="card"><span class="card-badge"><b class="card-badge__label">New</b></span><p class="card__text">T</p></div>`;
  const i = `<div class="card" data-theme="dark" aria-label="Promo"><span class="card-badge"><b class="card-badge__label">Sale</b></span><p class="card__text">Mine</p></div>`;
  assert.equal(sync(i, m, { block: "card", blocks: ["card", "card-badge"] }), i);
  const out = sync(i, m.replace(`<p class="card__text">T</p>`, `<p class="card__text">T</p><i class="card__icon">*</i>`), { block: "card", blocks: ["card", "card-badge"] });
  assert.ok(out.includes(`data-theme="dark"`) && out.includes(`aria-label="Promo"`) && out.includes(">Sale</b>") && out.includes(`<i class="card__icon">*</i>`), out);
});

// ---- creating one, on a copy of site-formato

const fixture = new URL("../fixtures/site-formato", import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), "instances-"));
after(() => rmSync(tmp, { recursive: true }));
let n = 0;
const project = () => {
  const root = join(tmp, String(n++));
  cpSync(fixture, root, { recursive: true });
  const read = (f) => readFileSync(join(root, f), "utf8");
  const apply = (r) => {
    for (const w of r.writes) mkdirSync(dirname(join(root, w.file)), { recursive: true }), writeFileSync(join(root, w.file), w.text);
    return r;
  };
  return { root, read, apply };
};
// The "Bloco alto" section of index.html: style="" on the section, its h2 (a Style), a <p> with style="".
const BLOCK = [1, 1, 2];
const el = { tag: "section", classes: ["section"] };

test("createComponent: the classes, the rules, the main in its group, the canvas; the page stays in the format", () => {
  const { root, read, apply } = project();
  const before = read("index.html");
  const r = apply(createComponent(root, { page: "index.html", path: BLOCK, el, name: "alto", group: "Blocos", source: 1440 }));
  const page = read("index.html");
  assert.ok(page.includes(`<section class="section alto" data-name="Bloco alto">`), "the instance keeps its place and its Style");
  assert.ok(page.includes(`<h2 class="h4 alto__title">Bloco alto</h2>`));
  assert.ok(page.includes(`<p class="alto__text">Altura de sobra`), "the <p>'s style=\"\" went into its class");
  assert.equal(page.split("\n").length, before.split("\n").length, "only those lines changed");
  const css = read("components.css");
  assert.match(css, /\n    \.alto \{\n        min-height: 120vh;\n        background: var\(--color-surface\);\n    \}\n/);
  assert.match(css, /\.alto__title \{\n    \}/);
  assert.match(css, /\.alto__text \{\n        margin: 1rem 0;\n    \}/);
  assert.deepEqual(lint(root), []);
  // The group's page: the row with the main, without overrides; one 320 frame on the canvas.
  const group = read(".ydem/components/blocos.html");
  assert.ok(group.includes(`<title>Blocos</title>`) && group.includes(`<body class="page">`) && group.includes(`<base href="../../">`) && group.includes(`href="tokens.css"`));
  assert.ok(group.includes(`    <div data-name="alto">\n        <section class="section alto" data-name="Bloco alto">\n            <h2 class="h4 alto__title">Bloco alto</h2>`), group);
  assert.deepEqual(parseCanvas(read(COMPONENTS)).frames.map((f) => [f.src, f.width]), [[".ydem/components/blocos.html", 320]]);
  assert.deepEqual(r.main, { file: ".ydem/components/blocos.html", path: [1, 1, 0] });
  // Read back: the group and its component with the text an instance is inserted with.
  const { groups, loose } = readComponents(root);
  assert.deepEqual(groups.map((g) => [g.name, g.file, g.components.map((c) => [c.name, c.instances])]), [["Blocos", ".ydem/components/blocos.html", [["alto", 1]]]]);
  assert.deepEqual(loose.map((c) => c.name), ["btn", "card", "header", "footer"]);
  assert.equal(groups[0].components[0].text, extract(group, [1, 1, 0], ["alto"]).text);
  assert.ok(groups[0].components[0].text.startsWith(`<section class="section alto" data-name="Bloco alto">\n    <h2`));
});

test("createComponent: the widths' values stay on the instance; the second goes to the same group", () => {
  const { root, read, apply } = project();
  // #cards: a grid at 1440 and one column at 768.
  apply(createComponent(root, { page: "index.html", path: [1, 1, 1], el: { tag: "section" }, name: "grade", group: "Blocos", source: 1440 }));
  const page = read("index.html");
  assert.ok(page.includes(`@media (540px < width <= 768px) { :scope { grid-template-columns: 1fr; } }`), "the 768 value stays as the instance's");
  assert.match(read("components.css"), /\.grade \{\n        display: grid;\n        grid-template-columns: repeat\(3, 1fr\);\n        gap: 1\.5rem;\n    \}/);
  // The cards inside are instances of .card: nested, no part of .grade, their classes as they were.
  assert.ok(page.includes(`<article class="card">`) && !page.includes("grade__article"));
  const group = read(".ydem/components/blocos.html");
  assert.ok(!group.includes("@media") && !group.includes(`id="cards"`), "the main has no override nor id");
  apply(createComponent(root, { page: "index.html", path: [1, 1, 0, 1], el: { tag: "p" }, name: "chamada", group: "Blocos", source: 1440 }));
  assert.deepEqual(readComponents(root).groups[0].components.map((c) => c.name), ["grade", "chamada"]);
  assert.equal(parseCanvas(read(COMPONENTS)).frames.length, 1);
  assert.deepEqual(lint(root), []);
});

test("createComponent: refusals", () => {
  const { root } = project();
  const make = (o) => () => createComponent(root, { page: "index.html", path: BLOCK, el, name: "alto", source: 1440, ...o });
  assert.throws(make({ name: "card" }), /\.card is in the project already/);
  assert.throws(make({ name: "Alto" }), /not a component name/);
  assert.throws(make({ name: "is-open" }), /state's name/);
  assert.throws(make({ path: [1, 1, 1, 1], el: { tag: "article" } }), /inside a component already/);
  assert.throws(make({ path: [1], el: { tag: "body" } }), /cannot be a component/);
});

test("componentStyle and componentOwn: the main's panel writes its class, one value at every width", () => {
  const { root, read, apply } = project();
  const r = apply(createComponent(root, { page: "index.html", path: BLOCK, el, name: "alto", group: "Blocos", source: 1440 }));
  const page = r.main.file;
  const title = { page, path: [...r.main.path, 0], el: { tag: "h2" } };
  const own = componentOwn(root, { page, path: r.main.path, el: { tag: "section" } });
  assert.deepEqual([own.form, own.cls, own.variant, own.variants], ["class", "alto", "", [""]]);
  assert.deepEqual(own.decls.map((d) => [d.name, d.value]), [["min-height", "120vh"], ["background", "var(--color-surface)"]]);
  assert.deepEqual(componentOwn(root, title).decls, []);
  apply({ writes: [componentStyle(root, { ...title, prop: "color", value: "var(--color-accent)", width: 320, source: 320 })] });
  assert.match(read("components.css"), /\.alto__title \{\n        color: var\(--color-accent\);\n    \}/);
  assert.deepEqual(componentOwn(root, title).decls.map((d) => [d.name, d.value]), [["color", "var(--color-accent)"]]);
  apply({ writes: [componentStyle(root, { ...title, prop: "color", value: "" })] });
  assert.deepEqual(componentOwn(root, title).decls, []);
  assert.throws(() => componentStyle(root, { ...title, prop: "color", value: "red", width: 768, source: 320 }), /one value at every width/);
  assert.throws(() => componentStyle(root, { page: "index.html", path: BLOCK, el, prop: "color", value: "red" }), /not a page of the Components canvas/);
  assert.deepEqual(lint(root), []);
});

test("createComponent: what is inside a leaf keeps its own <style> in the main; lang escaped; the empty value of a property it lacks writes nothing", () => {
  const { root, read, apply } = project();
  const page = read("index.html").replace(`<html lang="pt-BR">`, `<html lang='pt" onload="x'>`)
    .replace(`<p style="margin: 1rem 0">Altura de sobra`, `<p style="margin: 1rem 0">Altura <a href="sobre.html"><style>@scope { :scope { color: red; } }</style>de</a> sobra`);
  writeFileSync(join(root, "index.html"), page);
  const r = apply(createComponent(root, { page: "index.html", path: BLOCK, el, name: "alto", group: "Blocos", source: 1440 }));
  const group = read(r.main.file);
  assert.ok(group.includes(`<a href="sobre.html"><style>@scope { :scope { color: red; } }</style>de</a>`), group);
  assert.ok(group.includes(`<html lang="pt&quot; onload=&quot;x">`), group.slice(0, 80));
  const title = { page: r.main.file, path: [...r.main.path, 0], el: { tag: "h2" } };
  assert.equal(componentStyle(root, { ...title, prop: "color", value: "" }).text, read("components.css"));
  assert.throws(() => createComponent(root, { page: r.main.file, path: r.main.path, el, name: "outro", source: 320 }), /a main is a component already/);
});

// ---- variations (D16, sessão 12)

test("selectorOf and slotOf: there and back", () => {
  for (const [slot, sel] of [[{}, ".c"], [{ variant: "a" }, ".c--a"], [{ part: "c__t" }, ".c__t"], [{ variant: "a", part: "c__t" }, ".c--a .c__t"],
    [{ state: ":hover" }, ".c:hover"], [{ variant: "a", state: ".is-open", part: "c__t" }, ".c--a.is-open .c__t"], [{ state: ":hover", part: "c__t" }, ".c:hover .c__t"]]) {
    assert.equal(selectorOf("c", slot), sel);
    assert.deepEqual(slotOf("c", sel), { variant: "", state: "", part: "c", ...slot });
  }
  assert.equal(slotOf("c", ".card"), null);
  assert.equal(slotOf("c", ".c__t:hover"), null);
});

const VCSS = `@layer components {
    .b {
        padding: 1rem;
        color: black;
    }

    .b--one {
    }

    .b--two {
    }

    .b--three {
    }

    .b__t {
    }
}
`;

test("writeVariants: the same in all goes to the base, what differs to each variation; Multi-edit writes once", () => {
  const variants = [{ name: "one", parts: ["b", "b__t"] }, { name: "two", parts: ["b", "b__t"] }, { name: "three", parts: ["b"] }];
  const w = (t, o) => writeVariants(t, { block: "b", variants, ...o });
  // color in one only → out of the base, each its own.
  let t = w(VCSS, { targets: ["one"], prop: "color", value: "red" });
  assert.match(t, /\.b \{\n        padding: 1rem;\n    \}/);
  assert.match(t, /\.b--one \{\n        color: red;\n    \}/);
  assert.match(t, /\.b--two \{\n        color: black;\n    \}/);
  assert.match(t, /\.b--three \{\n        color: black;\n    \}/);
  // Back to black → the same in all: the base again, the variations' rules empty (they stay).
  assert.equal(w(t, { targets: ["one"], prop: "color", value: "black" }), VCSS);
  // Multi-edit: one write for all → the base.
  assert.equal(w(t, { targets: ["one", "two", "three"], prop: "color", value: "blue" }).match(/blue/g).length, 1);
  // A part two of three have: only those count; one value in both → its base rule.
  t = w(VCSS, { part: "b__t", targets: ["one"], prop: "font-size", value: "2rem" });
  assert.match(t, /\.b--one \.b__t \{\n        font-size: 2rem;\n    \}/);
  assert.doesNotMatch(t, /\.b--three \.b__t/);
  t = w(t, { part: "b__t", targets: ["two"], prop: "font-size", value: "2rem" });
  assert.match(t, /\.b__t \{\n        font-size: 2rem;\n    \}/);
  assert.doesNotMatch(t, /\.b--one \.b__t/, "an emptied part rule of a variation goes");
  // Read: the variation's own is `mine`; `all` per variation.
  t = w(VCSS, { targets: ["two"], prop: "color", value: "red" });
  const r = readVariant(t, { block: "b", variants, variant: "two" });
  assert.deepEqual(r.decls.map((d) => [d.name, d.value, d.mine]), [["padding", "1rem", false], ["color", "red", true]]);
  assert.deepEqual(r.all.color.map((x) => x.value), ["black", "red", "black"]);
  assert.throws(() => w(VCSS, { targets: ["one"], prop: "color", value: "red !important" }), /important/);
});

test("variantEdit: New variant names the first default, copies the last; Multi-edit and one variation; set swaps an instance; rename; delete", () => {
  const { root, read, apply } = project();
  const r = apply(createComponent(root, { page: "index.html", path: BLOCK, el, name: "alto", group: "Blocos", source: 1440 }));
  const page = r.main.file;
  const before = read("index.html");
  // New variant on a component with one unnamed main: it becomes default (main and instance).
  const n = apply(variantEdit(root, "new", { block: "alto" }));
  assert.equal(n.name, "variant-2");
  const group = read(page);
  assert.ok(group.includes(`<section class="section alto alto--default" data-name="Bloco alto">`), group);
  assert.ok(group.includes(`<section class="section alto alto--variant-2" data-name="Bloco alto">`), group);
  assert.ok(read("index.html").includes(`<section class="section alto alto--default" data-name="Bloco alto">`));
  assert.equal(read("index.html").split("\n").length, before.split("\n").length);
  assert.match(read("components.css"), /\.alto--default \{\n    \}\n\n    \.alto--variant-2 \{\n    \}/);
  assert.deepEqual(variantsOf(root, "alto").variants.map((v) => v.name), ["default", "variant-2"]);
  assert.deepEqual(lint(root), []);
  // The 2nd variation's Fill: its own; the 1st keeps the common one.
  const v2 = { page, path: n.path, el: { tag: "section" } };
  apply({ writes: [componentStyle(root, { ...v2, prop: "background", value: "var(--color-accent)" })] });
  const css = read("components.css");
  assert.match(css, /\.alto \{\n        min-height: 120vh;\n    \}/);
  assert.match(css, /\.alto--default \{\n        background: var\(--color-surface\);\n    \}/);
  assert.match(css, /\.alto--variant-2 \{\n        background: var\(--color-accent\);\n    \}/);
  const own = componentOwn(root, v2);
  assert.equal(own.variant, "variant-2");
  assert.deepEqual(own.decls.map((d) => [d.name, d.mine]), [["min-height", false], ["background", true]]);
  // Multi-edit on the title: one write in the base.
  const t2 = { page, path: [...n.path, 0], el: { tag: "h2" } };
  apply({ writes: [componentStyle(root, { ...t2, prop: "color", value: "red", multi: true })] });
  assert.match(read("components.css"), /\.alto__title \{\n        color: red;\n    \}/);
  // The instance made variant-2: one line.
  const inst = apply(variantEdit(root, "set", { page: "index.html", path: BLOCK, el: { tag: "section" }, variant: "variant-2" }));
  const after = read("index.html");
  const was = read("index.html").split("\n");
  assert.deepEqual(inst.path, BLOCK);
  assert.equal(after.split("\n").filter((l, i) => l !== before.split("\n")[i]).length, 1, was.length);
  assert.ok(after.includes(`<section class="section alto alto--variant-2" data-name="Bloco alto">`));
  // Delete refuses a variation in use; rename follows everywhere.
  assert.throws(() => variantEdit(root, "delete", { block: "alto", name: "variant-2" }), /1 instance uses/);
  apply(variantEdit(root, "rename", { block: "alto", from: "variant-2", to: "dark" }));
  assert.ok(read("index.html").includes("alto--dark") && read(page).includes("alto--dark") && read("components.css").includes(".alto--dark {"));
  assert.throws(() => variantEdit(root, "rename", { block: "alto", from: "dark", to: "default" }), /already/);
  apply(variantEdit(root, "delete", { block: "alto", name: "default" }));
  assert.ok(!read("components.css").includes("alto--default") && !read(page).includes("alto--default"));
  assert.deepEqual(lint(root), []);
  // readComponents lists the variations with their instances.
  assert.deepEqual(readComponents(root).groups[0].components[0].variants.map((v) => [v.name, v.instances]), [["dark", 1]]);
});

test("variantEdit: a variation of structure (a part only it has) and an instance taking it and leaving it", () => {
  const { root, read, apply } = project();
  const r = apply(createComponent(root, { page: "index.html", path: BLOCK, el, name: "alto", group: "Blocos", source: 1440 }));
  const n = apply(variantEdit(root, "new", { block: "alto", name: "icone" }));
  // A part added by hand in the new variation (what the canvas will do): <span class="alto__icon">.
  writeFileSync(join(root, r.main.file), read(r.main.file).replace(/(<section class="section alto alto--icone" data-name="Bloco alto">\n)(\s*)/, `$1$2<span class="alto__icon">★</span>\n$2`));
  apply({ writes: [{ file: "components.css", text: read("components.css").replace(".alto__text {", ".alto__icon {\n    }\n\n    .alto__text {") }] });
  assert.deepEqual(variantsOf(root, "alto").variants.map((v) => [v.name, v.parts]), [["default", ["alto", "alto__title", "alto__text"]], ["icone", ["alto", "alto__icon", "alto__title", "alto__text"]]]);
  // The icon's color in icone only is common (the only one with the part) → its base rule.
  apply({ writes: [componentStyle(root, { page: r.main.file, path: [...n.path, 0], el: { tag: "span" }, prop: "color", value: "gold" })] });
  assert.match(read("components.css"), /\.alto__icon \{\n        color: gold;\n    \}/);
  apply(variantEdit(root, "set", { page: "index.html", path: BLOCK, el: { tag: "section" }, variant: "icone" }));
  const page = read("index.html");
  const at = page.indexOf("alto--icone");
  assert.ok(/<section class="section alto alto--icone" data-name="Bloco alto">\n(\s*)<span class="alto__icon">★<\/span>\n\1<h2 class="h4 alto__title">Bloco alto<\/h2>/.test(page), page.slice(at - 40, at + 400));
  assert.deepEqual(lint(root), []);
  // And back: the icon goes, the text stays.
  apply(variantEdit(root, "set", { page: "index.html", path: BLOCK, el: { tag: "section" }, variant: "default" }));
  assert.ok(!read("index.html").includes("alto__icon") && read("index.html").includes("Altura de sobra"));
});

test("partify: what came into a main becomes a part, its own values in the new rule; nothing to do = null", () => {
  const { root, read, apply } = project();
  const r = apply(createComponent(root, { page: "index.html", path: BLOCK, el, name: "alto", group: "Blocos", source: 1440 }));
  const g = read(r.main.file).replace(/(<h2 class="h4 alto__title">Bloco alto<\/h2>)/, `<span data-name="Ícone"><style>@scope { :scope { color: gold; } }</style>★</span>\n            $1`);
  const p = partify(root, r.main.file, g);
  assert.ok(p.html.includes(`<span data-name="Ícone" class="alto__icone">★</span>`), p.html);
  assert.match(p.css, /\.alto__icone \{\n        color: gold;\n    \}/);
  writeFileSync(join(root, r.main.file), p.html), writeFileSync(join(root, "components.css"), p.css);
  assert.equal(partify(root, r.main.file), null);
  assert.deepEqual(lint(root), []);
});

test("partify and bake on a group page with a narrow range: the page's own source, not 320", () => {
  const { root, read, apply, at } = alto();
  apply(variantEdit(root, "device", { block: "alto", text: "Device: Desktop, Mobile 360" }));
  const file = ".ydem/components/blocos.html";
  const own = "<style>@scope { :scope { color: gold; } @media (width <= 360px) { :scope { color: red; } } }</style>";
  const p = partify(root, file, read(file).replace(/(<h2 class="h4 alto__title">Bloco alto<\/h2>)/, `<span data-name="Ícone">${own}★</span>\n$1`));
  assert.ok(p.html.includes(`class="alto__icone"`), p.html);
  assert.match(p.css, /\.alto__icone \{\n\s+color: gold;/);
  apply(variantEdit(root, "new", { block: "alto", name: "novo" }));
  apply(variantEdit(root, "set", { page: "index.html", path: BLOCK, el: { tag: "section" }, variant: "novo" }));
  let page = read("index.html").replace(">Bloco alto</h2>", ">Novo</h2>");
  page = setOwnStyle(page, at(0), "color", "gold", { width: 1440, source: 1440 }).text;
  page = setOwnStyle(page, at(0), "color", "red", { widths: [360, 1440], source: 1440, sense: "max", width: 360 }).text;
  writeFileSync(join(root, "index.html"), page);
  apply(instanceEdit(root, "bake", { page: "index.html", path: BLOCK, el: { tag: "section" }, source: 1440 }));
  assert.deepEqual(lint(root), []);
});

// The index page's {widths, source, sense} from the canvases.
const pageSpec = (root) => pageSpecs(root).specs.get("index.html");

test("Device (D30): the property on the row, a frame per width, a write at 768 (or 320) in its @media, read back per width, Apply to all", () => {
  const { root, read, apply } = project();
  const r = apply(createComponent(root, { page: "index.html", path: BLOCK, el, name: "alto", group: "Blocos", source: 1440 }));
  const main = { page: r.main.file, path: r.main.path, el: { tag: "section" } };
  assert.throws(() => componentStyle(root, { ...main, prop: "padding", value: "1rem", width: 768, source: 1440 }), /Device property/);
  apply(variantEdit(root, "device", { block: "alto", text: "Device: Desktop, Mobile 768" }));
  assert.ok(read(r.main.file).includes(`<div data-name="alto" data-device="Device: Desktop, Mobile 768">`));
  assert.deepEqual(parseCanvas(read(COMPONENTS)).frames.map((f) => f.width), [1440, 768, 320]);
  apply({ writes: [componentStyle(root, { ...main, prop: "padding", value: "1rem", width: 768, source: 1440 })] });
  assert.match(read("components.css"), /\n    @media \(width <= 768px\) \{\n        \.alto \{\n            padding: 1rem;\n        \}\n    \}\n\}/);
  apply({ writes: [componentStyle(root, { ...main, prop: "min-height", value: "60vh", width: 320, source: 1440 })] });
  assert.deepEqual(componentOwn(root, main).decls.map((d) => [d.name, d.value]), [
    ["min-height", "if(media(width <= 768px): 60vh; else: 120vh)"], ["background", "var(--color-surface)"], ["padding", "if(media(width <= 768px): 1rem; else: revert-layer)"]]);
  assert.deepEqual(lint(root), []);
  apply({ writes: [componentStyle(root, { ...main, prop: "min-height", value: "80vh", width: 768, source: 1440, all: true })] });
  assert.ok(read("components.css").includes("min-height: 80vh") && !read("components.css").includes("60vh"));
  assert.throws(() => variantEdit(root, "device", { block: "alto", text: "Device: Desktop 900, Mobile" }), /not a property/);
});

test("Device with three values: a value added re-derives the ranges", () => {
  const { root, read, apply } = project();
  const r = apply(createComponent(root, { page: "index.html", path: BLOCK, el, name: "alto", group: "Blocos", source: 1440 }));
  const main = { page: r.main.file, path: r.main.path, el: { tag: "section" } };
  apply(variantEdit(root, "device", { block: "alto", text: "Device: Desktop, Mobile 768" }));
  apply({ writes: [componentStyle(root, { ...main, prop: "padding", value: "1rem", width: 768, source: 1440 })] });
  assert.match(read("components.css"), /@media \(width <= 768px\) \{\n        \.alto \{\n            padding: 1rem;/);
  // A 412 value arrives: the 768 range has a floor and the narrowest takes a copy of it (nothing changes on screen).
  apply(variantEdit(root, "device", { block: "alto", text: "Device: Desktop, Tablet 768, Mobile 412" }));
  assert.match(read("components.css"), /@media \(412px < width <= 768px\) \{\n        \.alto \{\n            padding: 1rem;/);
  apply({ writes: [componentStyle(root, { ...main, prop: "min-height", value: "60vh", width: 412, source: 1440 })] });
  const css = read("components.css");
  assert.ok(css.indexOf("(412px < width <= 768px)") < css.indexOf("(width <= 412px)"), "widest top first");
  assert.match(css, /@media \(width <= 412px\) \{\n        \.alto \{\n            padding: 1rem;\n            min-height: 60vh;\n        \}\n    \}/);
  assert.deepEqual(componentOwn(root, main).decls.map((d) => [d.name, d.value]), [
    ["min-height", "if(media(width <= 412px): 60vh; else: 120vh)"], ["background", "var(--color-surface)"], ["padding", "if(media(width <= 412px): 1rem; media(412px < width <= 768px): 1rem; else: revert-layer)"]]);
  assert.deepEqual(lint(root), []);
});

test("Device: a value added copies the rules of the range that held it; a value taken off drops its rules", () => {
  const { root, read, apply } = project();
  const r = apply(createComponent(root, { page: "index.html", path: BLOCK, el, name: "alto", group: "Blocos", source: 1440 }));
  const main = { page: r.main.file, path: r.main.path, el: { tag: "section" } };
  apply(variantEdit(root, "device", { block: "alto", text: "Device: Desktop, Tablet 768, Mobile 412" }));
  apply({ writes: [componentStyle(root, { ...main, prop: "padding", value: "1rem", width: 768, source: 1440 })] });
  apply(variantEdit(root, "device", { block: "alto", text: "Device: Desktop, Tablet 768, Phone 600, Mobile 412" }));
  const css = read("components.css");
  assert.match(css, /@media \(600px < width <= 768px\) \{\n        \.alto \{\n            padding: 1rem;/);
  assert.match(css, /@media \(412px < width <= 600px\) \{\n        \.alto \{\n            padding: 1rem;/);
  assert.deepEqual(lint(root), []);
  apply(variantEdit(root, "device", { block: "alto", text: "Device: Desktop, Tablet 768" }));
  const after = read("components.css");
  assert.ok(!after.includes("(width <= 412px)") && !after.includes("(412px <") && !after.includes("(600px <"), after);
  assert.match(after, /@media \(width <= 768px\) \{\n        \.alto \{\n            padding: 1rem;/);
  assert.deepEqual(lint(root), []);
});

test("writeVariants: components with the same range share one @media, the widest top first", () => {
  let t = ".a {\n    color: red;\n}\n\n.b {\n    color: blue;\n}\n";
  const w = (block, media, value) => (t = writeVariants(t, { block, variants: [{ name: "", parts: [block] }], targets: [""], prop: "color", value, media }));
  w("a", "(width <= 412px)", "gold");
  w("b", "(width <= 412px)", "gray");
  w("a", "(412px < width <= 768px)", "pink");
  assert.match(t, /\n\n@media \(412px < width <= 768px\) \{\n\s+\.a \{[^}]*pink[^}]*\}\s+\}\n\n@media \(width <= 412px\) \{\n\s+\.a \{[^}]*gold[^}]*\}\n\s+\.b \{[^}]*gray/);
  w("b", "(width <= 412px)", "");
  assert.ok(!/\.b \{[^}]*gray/.test(t) && t.includes("gold"));
});

test("states (D23): added to every variation, written per variation in the state, read back, taken off", () => {
  const { root, read, apply } = project();
  const r = apply(createComponent(root, { page: "index.html", path: BLOCK, el, name: "alto", group: "Blocos", source: 1440 }));
  const n = apply(variantEdit(root, "new", { block: "alto", name: "escuro" }));
  apply(variantEdit(root, "state", { block: "alto", state: ":hover" }));
  assert.match(read("components.css"), /\.alto:hover \{\n    \}/);
  assert.deepEqual(readComponents(root).groups[0].components[0].states, [":hover"]);
  assert.throws(() => variantEdit(root, "state", { block: "alto", state: ":hover" }), /already/);
  assert.throws(() => variantEdit(root, "state", { block: "alto", state: ":nth-child(2)" }), /not a state/);
  // escuro's hover alone; then the default's the same → .alto:hover.
  const dark = { page: r.main.file, path: n.path, el: { tag: "section" } };
  const def = { page: r.main.file, path: variantsOf(root, "alto").variants[0].path, el: { tag: "section" } };
  apply({ writes: [componentStyle(root, { ...dark, prop: "opacity", value: "0.8", state: ":hover" })] });
  assert.match(read("components.css"), /\.alto--escuro:hover \{\n        opacity: 0\.8;\n    \}/);
  assert.match(read("components.css"), /\.alto:hover \{\n    \}/, "the mark stays");
  assert.deepEqual(componentOwn(root, { ...dark, state: ":hover" }).decls.map((d) => [d.name, d.value]), [["opacity", "0.8"]]);
  apply({ writes: [componentStyle(root, { ...def, prop: "opacity", value: "0.8", state: ":hover" })] });
  assert.match(read("components.css"), /\.alto:hover \{\n        opacity: 0\.8;\n    \}/);
  assert.ok(!read("components.css").includes(".alto--escuro:hover"));
  assert.deepEqual(lint(root), []);
  apply(variantEdit(root, "state", { block: "alto", state: ":hover", on: false }));
  assert.ok(!/\.alto[^{]*:hover/.test(read("components.css")) && read("components.css").includes(".btn:hover"), "only alto's go");
});

test("Reset: the instance as the main again, its layer name, id and other classes kept", () => {
  const i = `<article class="card card--red mark" data-name="Meu" id="a" data-tema="escuro">
            <style>@scope { :scope { padding: 1rem; } }</style>
            <h2 class="card__title" style="color: red">Tokens</h2>
            <p class="card__text">Cor</p>
        </article>`;
  assert.equal(sync(i, main, { block: "card", indent: "        ", reset: true }), `<article class="card mark" data-name="Meu" id="a" data-tema="escuro">
            <h2 class="card__title">Título</h2>
            <p class="card__text">Texto</p>
        </article>`);
  // A leaf component: its text the main's again; nothing to reset = the same text.
  assert.equal(sync(`<button class="btn" data-name="Ok">Comprar</button>`, `<button class="btn">Botão</button>`, { block: "btn", reset: true }), `<button class="btn" data-name="Ok">Botão</button>`);
  const page = `<!DOCTYPE html>\n<html>\n<body>\n    <button class="btn">Botão</button>\n</body>\n</html>\n`;
  assert.equal(syncAt(page, [1, 0], `<button class="btn">Botão</button>`, { block: "btn", reset: true }), page);
});

test("Reset: a part's and a nested instance's <style> the main's again, the end tags in line", () => {
  const bar = `<header class="bar">
    <h2 class="bar__title">Título</h2>
    <div class="bar__actions">
        <style>@scope { :scope { gap: 1rem; } }</style>
        <button class="icon-btn">
            <style>@scope { :scope { --icon-btn-size: 2rem; } }</style>
            <span class="icon"><style>@scope { :scope { --icon-image: url(more.svg); } }</style></span>
        </button>
    </div>
</header>`;
  const i = `<header class="bar">
            <h2 class="bar__title">Outro</h2>
            <div class="bar__actions">
                <button class="icon-btn">
                    <span class="icon"></span>
                </button>
            </div>
        </header>`;
  assert.equal(sync(i, bar, { block: "bar", blocks: ["bar", "icon-btn", "icon"], indent: "        ", reset: true }), `<header class="bar">
            <h2 class="bar__title">Título</h2>
            <div class="bar__actions">
                <style>@scope { :scope { gap: 1rem; } }</style>
                <button class="icon-btn">
                    <style>@scope { :scope { --icon-btn-size: 2rem; } }</style>
                    <span class="icon"><style>@scope { :scope { --icon-image: url(more.svg); } }</style></span>
                </button>
            </div>
        </header>`);
});

test("syncPage: each instance follows the main of its variation; null leaves it", () => {
  const page = `<!DOCTYPE html>\n<html>\n<body>\n    <p class="tag tag--a">A</p>\n    <p class="tag tag--b">B</p>\n</body>\n</html>\n`;
  const mains = { "tag--a": `<p class="tag tag--a"><b class="tag__x">x</b></p>` };
  const out = syncPage(page, (cl) => mains[cl.find((c) => c.startsWith("tag--"))] ?? null, { block: "tag" });
  assert.match(out, /<p class="tag tag--a">\n        <b class="tag__x">x<\/b>\n    <\/p>/);
  assert.match(out, /<p class="tag tag--b">B<\/p>/);
});

test("instanceOf and locked: inside an instance nothing moves nor comes in; its root moves", () => {
  const page = `<!DOCTYPE html>\n<html>\n<body>\n    <main>\n        ${inst}\n    </main>\n</body>\n</html>\n`;
  const blocks = ["card"];
  // body [1], main [1,0], the card [1,0,0], its <style> [..,0], the title [..,1]
  assert.deepEqual(instanceOf(page, [1, 0, 0, 1], blocks), { path: [1, 0, 0], block: "card" });
  assert.equal(instanceOf(page, [1, 0], blocks), null);
  assert.deepEqual(locked(page, [1, 0, 0, 1], blocks)?.path, [1, 0, 0]);
  assert.equal(locked(page, [1, 0, 0], blocks), null); // the root itself moves, goes
  assert.deepEqual(locked(page, [1, 0, 0], blocks, { inside: true })?.block, "card"); // nothing goes into it
  assert.equal(locked(page, [1, 0, 0, 1], blocks, { open: { path: [1, 0, 0] } }), null); // made a variation in place
  // A page of the Components canvas: the main is no instance, a component inside it is.
  const group = `<!DOCTYPE html>\n<html>\n<body>\n    <div data-name="card">\n        <article class="card"><h2 class="card__title">T</h2><span class="tag">x</span></article>\n    </div>\n</body>\n</html>\n`;
  const both = ["card", "tag"];
  assert.equal(locked(group, [1, 0, 0, 0], both, { group: true }), null);
  assert.equal(locked(group, [1, 0, 0, 1], both, { group: true }), null);
  assert.deepEqual(locked(group, [1, 0, 0, 1], both, { group: true, inside: true })?.block, "tag");
});

// "Bloco alto" made component alto (Blocos), its 1st instance at BLOCK: h2 [..0], p [..1].
const alto = () => {
  const t = project();
  const r = t.apply(createComponent(t.root, { page: "index.html", path: BLOCK, el, name: "alto", group: "Blocos", source: 1440 }));
  return { ...t, r, at: (i) => [...BLOCK, i] };
};

test("instanceEdit reset: texts, own CSS and attributes the main's again; the layer name stays", () => {
  const { root, read, apply, at } = alto();
  const before = read("index.html");
  let page = before.replace(">Bloco alto</h2>", ">Outro</h2>");
  page = setOwnStyle(page, at(1), "color", "red", { width: 1440, source: 1440 }).text;
  page = setOwnStyle(page, BLOCK, "padding", "2rem", { ...pageSpec(root), width: 768 }).text;
  writeFileSync(join(root, "index.html"), page);
  apply(instanceEdit(root, "reset", { page: "index.html", path: at(1), el: { tag: "p" } }));
  assert.equal(read("index.html"), before);
  assert.throws(() => instanceEdit(root, "reset", { page: "index.html", path: [1, 1, 0], el: { tag: "section" } }), /not inside an instance/);
});

test("instanceEdit variable: an override made a variable of the component, its value on the instance's root", () => {
  const { root, read, apply, at } = alto();
  writeFileSync(join(root, "index.html"), setOwnStyle(read("index.html"), at(1), "margin", "2rem", { width: 1440, source: 1440 }).text);
  const r = apply(instanceEdit(root, "variable", { page: "index.html", path: at(1), el: { tag: "p" }, source: 1440 }));
  assert.deepEqual(r.names, ["--alto-text-margin"]);
  const css = read("components.css").replace(/\s+/g, " ");
  assert.ok(css.includes(".alto { min-height: 120vh; background: var(--color-surface); --alto-text-margin: 1rem 0; }"), css);
  assert.ok(css.includes(".alto__text { margin: var(--alto-text-margin); }"), css);
  const page = read("index.html");
  assert.ok(/<section class="section alto" data-name="Bloco alto">\n\s*<style>@scope \{\n\s*:scope \{ --alto-text-margin: 2rem; \}\n\s*\}<\/style>/.test(page), page.slice(page.indexOf("alto"), page.indexOf("alto") + 300));
  assert.ok(page.includes(`<p class="alto__text">Altura`));
  assert.deepEqual(lint(root), []);
  assert.throws(() => instanceEdit(root, "variable", { page: "index.html", path: [...BLOCK, 2], el: { tag: "p" }, source: 1440 }), /no override/);
});

test("syncPages: a part new in the main reaches the instances of every page, their text kept", () => {
  const { root, read, apply, r } = alto();
  // A 2nd instance on sobre.html, its text its own.
  const sobre = insert(read("sobre.html"), [1, 1], 0, readComponents(root).groups[0].components[0].text.replace(">Bloco alto<", ">Na sobre<")).text;
  writeFileSync(join(root, "sobre.html"), sobre);
  const g = read(r.main.file).replace(/(\n(\s*)<h2 class="h4 alto__title">)/, `\n$2<span class="alto__icon">★</span>$1`);
  writeFileSync(join(root, r.main.file), g);
  apply({ writes: [{ file: "components.css", text: read("components.css").replace(".alto__title {", ".alto__icon {\n    }\n\n    .alto__title {") }] });
  const w = syncPages(root, r.main.file);
  assert.deepEqual(w.map((x) => x.file).sort(), ["index.html", "sobre.html"]);
  apply({ writes: w });
  assert.ok(/<span class="alto__icon">★<\/span>\n\s*<h2 class="h4 alto__title">Bloco alto<\/h2>/.test(read("index.html")));
  assert.ok(/<span class="alto__icon">★<\/span>\n\s*<h2 class="h4 alto__title">Na sobre<\/h2>/.test(read("sobre.html")));
  assert.deepEqual(syncPages(root, r.main.file), []);
  assert.deepEqual(lint(root), []);
});

test("instanceEdit bake: the variation made in place takes what the instance has; the instance goes back to it, clean", () => {
  const { root, read, apply, at } = alto();
  apply(variantEdit(root, "new", { block: "alto", name: "novo" }));
  apply(variantEdit(root, "set", { page: "index.html", path: BLOCK, el: { tag: "section" }, variant: "novo" }));
  // Edited in place: a text, a color on the title, an icon that came in.
  let page = read("index.html").replace(">Bloco alto</h2>", ">Novo</h2>");
  page = setOwnStyle(page, at(0), "color", "gold", { width: 1440, source: 1440 }).text;
  page = setOwnStyle(page, at(0), "color", "red", { ...pageSpec(root), width: 768 }).text;
  page = insert(page, BLOCK, 0, `<span data-name="Ícone">★</span>`).text;
  writeFileSync(join(root, "index.html"), page);
  const r = apply(instanceEdit(root, "bake", { page: "index.html", path: BLOCK, el: { tag: "section" }, source: 1440 }));
  assert.deepEqual(r.lost, ["alto__title color at 768"]);
  const css = read("components.css").replace(/\s+/g, " ");
  assert.ok(css.includes(".alto--novo .alto__title { color: gold; }"), css);
  assert.ok(/\.alto__icone \{ \}/.test(css), css);
  const g = read(".ydem/components/blocos.html");
  assert.ok(/<section class="section alto alto--novo" data-name="Bloco alto">\n\s*<span data-name="Ícone" class="alto__icone">★<\/span>\n\s*<h2 class="h4 alto__title">Novo<\/h2>/.test(g), g);
  const now = read("index.html");
  assert.ok(/<section class="section alto alto--novo" data-name="Bloco alto">\n\s*<span data-name="Ícone" class="alto__icone">★<\/span>\n\s*<h2 class="h4 alto__title">Novo<\/h2>\n/.test(now), now);
  assert.ok(!now.slice(now.indexOf("alto--novo"), now.indexOf("</section>", now.indexOf("alto--novo"))).includes("<style>"));
  assert.deepEqual(lint(root), []);
});

test("mainBlocks: only a component with a main locks its instances; one only in the sheet is free", () => {
  const { root } = alto();
  assert.deepEqual(mainBlocks(root), ["alto"]); // btn, card, header and footer of the fixture have no main
});

test("componentProblems: an instance out of its main's shape, a part outside its component, a component's variable outside one", () => {
  const { root, read } = alto();
  assert.deepEqual(componentProblems(root), []); // the fixture's --btn-bg and --card-border sit on an instance's root
  const page = read("index.html");
  const line = (text) => page.slice(0, page.indexOf(text)).split("\n").length;
  // The AI swaps the instance's two parts (the main has the title first) and writes the rest by hand.
  writeFileSync(join(root, "index.html"), page.replace(/(<h2 class="h4 alto__title">Bloco alto<\/h2>)(\s*)(<p class="alto__text">[^\n]*<\/p>)/, "$3$2$1"));
  writeFileSync(join(root, "sobre.html"), read("sobre.html").replace(`<footer class="footer">`, `<footer class="footer" style="--card-pad: 1rem">`)
    .replace(`<p class="footer__text">`, `<p class="footer__text card__text">`).replace(`<h2 class="h4">Disco</h2>`, `<h2 class="h4" style="--card-pad: 1rem">Disco</h2>`));
  const sobre = read("sobre.html"), at = (text) => sobre.slice(0, sobre.indexOf(text)).split("\n").length;
  assert.deepEqual(componentProblems(root).map((p) => [p.file, p.line, p.rule]), [
    ["index.html", line(`<section class="section alto"`), "instance-shape"],
    ["sobre.html", at(`<footer`), "component-var"],
    ["sobre.html", at(`<p class="footer__text`), "part-outside"],
  ]);
  assert.match(componentProblems(root)[0].text, /^\.alto: not as its main in \.ydem\/components\/blocos\.html/);
  assert.deepEqual(lint(root), [], "none of them takes the folder out of the format");
});

test("componentProblems: two mains of one variation (a state drawn as a main) are a duplicate-variant", () => {
  const { root, read } = alto();
  const group = ".ydem/components/blocos.html", html = read(group);
  const main = html.match(/<section[^>]*class="[^"]*\balto\b[\s\S]*?<\/section>/)[0];
  writeFileSync(join(root, group), html.replace(main, `${main}\n${main.replace(/class="([^"]*)"/, 'class="$1 is-on"')}`));
  const found = componentProblems(root).filter((p) => p.rule === "duplicate-variant");
  assert.deepEqual(found.map((p) => [p.file, p.line]), [[group, read(group).split("\n").findLastIndex((l) => /<section[^>]*\balto\b/.test(l)) + 1]]);
  assert.match(found[0].text, /^\.alto: 2 mains are the variation "\(no name\)"/);
});

test("componentProblems: a variation named after a device, or with only Layout values, is a warning", () => {
  const { root, read, apply } = alto();
  const variation = (name, decls) => {
    writeFileSync(join(root, "components.css"), read("components.css").replace(new RegExp(`(\\.alto--${name} \\{)[^}]*\\}`), `$1\n        ${decls}\n    }`));
  };
  const rules = () => componentProblems(root).filter((p) => p.rule.startsWith("variant-")).map((p) => [p.rule, p.text.match(/--([\w-]+)/)[1], read("components.css").split("\n")[p.line - 1].trim()]);
  apply(variantEdit(root, "new", { block: "alto" }));
  apply(variantEdit(root, "rename", { block: "alto", from: "variant-2", to: "larga" }));
  assert.deepEqual(rules(), [], "nothing of its own yet");
  const base = read("components.css");
  variation("larga", "padding: 80px; gap: 8px;");
  assert.deepEqual(rules(), [["variant-layout", "larga", ".alto--larga {"]]);
  variation("larga", "color: red;");
  assert.deepEqual(rules(), [], "a color too: another look");
  writeFileSync(join(root, "components.css"), base);
  apply(variantEdit(root, "rename", { block: "alto", from: "larga", to: "mobile-menu" }));
  variation("mobile-menu", "color: red;");
  assert.deepEqual(rules(), [["variant-device", "mobile-menu", ".alto--mobile-menu {"]]);
  assert.deepEqual(lint(root), [], "neither takes the folder out of the format");
});
