import { test } from "node:test";
import assert from "node:assert/strict";
import { NONE, dropAt, newStyle, ownAt, parse, scopeText, serialize, setAt, setOwn, split, valueAt } from "../../src/core/width-value.js";

const desk = { source: 1440 };
const mid = { source: 768 };
const phone = { source: 360 };

test("a canonical value comes back byte for byte", () => {
  for (const t of [
    "1rem",
    "if(media(max-width: 768px): 1fr; else: repeat(3, 1fr))",
    "if(media(max-width: 360px): 0.5rem; media(max-width: 768px): 1rem; else: 2rem)",
    "if(media(min-width: 1440px): 3rem; media(min-width: 1024px): 2rem; else: 1rem)",
    "if(media(max-width: 360px): 1px; media(min-width: 1440px): 3px; else: revert-layer)",
    'if(media(max-width: 768px): "a; b: c"; else: "d")',
  ])
    assert.equal(serialize(parse(t)), t);
});

test("three levels of parentheses, quotes and colons stay inside their branch", () => {
  const t = "if(media(max-width: 768px): calc(var(--a, 1px) * (1 + max(2, 3))); else: url(\"a:b;c.png\"))";
  assert.deepEqual(parse(t), { base: 'url("a:b;c.png")', below: [[768, "calc(var(--a, 1px) * (1 + max(2, 3)))"]], above: [] });
  assert.equal(valueAt(t, 540), "calc(var(--a, 1px) * (1 + max(2, 3)))");
  assert.equal(valueAt(t, 1024), 'url("a:b;c.png")');
  assert.deepEqual(split("a(b;c);d", ";"), ["a(b;c)", "d"]);
  assert.equal(split("a(b;c", ";"), null);
});

test("each width reads its branch, the nearest one beyond it toward the source, or else", () => {
  const t = "if(media(max-width: 360px): a; media(max-width: 768px): b; media(min-width: 1440px): c; media(min-width: 1024px): d; else: e)";
  assert.deepEqual([320, 360, 361, 540, 768, 769, 900, 1023, 1024, 1439, 1440, 1920].map((w) => valueAt(t, w)), ["a", "a", "b", "b", "b", "e", "e", "e", "d", "d", "c", "c"]);
  assert.equal(valueAt("if(media(max-width: 768px): 1px; else: revert-layer)", 1440), null);
  assert.equal(valueAt("", 768), null);
  assert.equal(valueAt("2rem", 360), "2rem");
});

test("foreign if(): read as text, with the reason, never written", () => {
  const cases = {
    "1px if(media(max-width: 600px): 2px; else: 3px)": "form",
    "if(media(width <= 600px): 1px; else: 2px)": "form",
    "if(style(--x: 1): 1px; else: 2px)": "form",
    "if(media(max-width: 600px): 1px)": "else",
    "if(media(max-width: 600px): 1px; else: )": "empty",
    "if(media(max-width: 768px): 1px; media(max-width: 360px): 2px; else: 3px)": "form", // 360 never wins
    "if(else: 1px; media(max-width: 600px): 2px)": "form",
    "if(media(max-width: 600px): if(media(max-width: 300px): 1px; else: 2px); else: 3px)": "form",
    "calc(if(media(max-width: 600px): 1px; else: 2px) + 1rem)": "form",
    "if(media(max-width: 600px): 1px; else: 2px) + if(media(max-width: 300px): 1px; else: 2px)": "form",
  };
  for (const [t, why] of Object.entries(cases)) {
    assert.deepEqual(parse(t), { foreign: t, why }, t);
    assert.equal(valueAt(t, 500), t);
    assert.throws(() => setAt(t, 500, "1px", desk), /not a value the app writes/);
  }
  assert.deepEqual(parse("diff(1px)"), { base: "diff(1px)", below: [], above: [] });
});

test("a width below the source: its branch, and the narrower ones without one follow it (D15)", () => {
  let t = setAt("2rem", 768, "1rem", desk);
  assert.equal(t, "if(media(max-width: 768px): 1rem; else: 2rem)");
  assert.equal(valueAt(t, 540), "1rem");
  t = setAt(t, 360, "0.5rem", desk);
  assert.equal(t, "if(media(max-width: 360px): 0.5rem; media(max-width: 768px): 1rem; else: 2rem)");
  t = setAt(t, 1024, "1.5rem", desk);
  assert.equal(t, "if(media(max-width: 360px): 0.5rem; media(max-width: 768px): 1rem; media(max-width: 1024px): 1.5rem; else: 2rem)");
  // the source reaches every width without a value of its own
  t = setAt(t, 1440, "3rem", desk);
  assert.equal(valueAt(t, 1200), "3rem");
  assert.equal(valueAt(t, 900), "1.5rem");
  // a value equal to the one it would follow leaves no branch
  assert.equal(setAt("if(media(max-width: 768px): 1rem; else: 2rem)", 768, "2rem", desk), "2rem");
  assert.equal(setAt("if(media(max-width: 360px): 1rem; media(max-width: 768px): 1rem; else: 2rem)", 768, "1rem", desk), "if(media(max-width: 768px): 1rem; else: 2rem)");
});

test("a width above the source (mobile source): min-width, widest first", () => {
  let t = setAt("1rem", 768, "2rem", phone);
  assert.equal(t, "if(media(min-width: 768px): 2rem; else: 1rem)");
  t = setAt(t, 1440, "3rem", phone);
  assert.equal(t, "if(media(min-width: 1440px): 3rem; media(min-width: 768px): 2rem; else: 1rem)");
  assert.deepEqual([360, 767, 768, 1024, 1440].map((w) => valueAt(t, w)), ["1rem", "1rem", "2rem", "2rem", "3rem"]);
});

test("the source in the middle: max-width below, min-width above", () => {
  let t = setAt(setAt("1rem", 360, "0.5rem", mid), 1440, "2rem", mid);
  assert.equal(t, "if(media(max-width: 360px): 0.5rem; media(min-width: 1440px): 2rem; else: 1rem)");
  t = setAt(t, 1024, "1.5rem", mid);
  assert.equal(t, "if(media(max-width: 360px): 0.5rem; media(min-width: 1440px): 2rem; media(min-width: 1024px): 1.5rem; else: 1rem)");
  assert.deepEqual([360, 540, 768, 1024, 1440].map((w) => valueAt(t, w)), ["0.5rem", "1rem", "1rem", "1.5rem", "2rem"]);
  assert.throws(() => setAt(t, 1024, "1px", desk), /do not fit source 1440/);
});

test("no value of its own: else revert-layer, and nothing at all when no branch is left", () => {
  let t = setAt(null, 768, "1fr", desk);
  assert.equal(t, `if(media(max-width: 768px): 1fr; else: ${NONE})`);
  assert.equal(valueAt(t, 1440), null);
  assert.equal(ownAt(t, 1440, desk), false);
  assert.equal(ownAt(t, 768, desk), true);
  assert.equal(ownAt(t, 540, desk), false);
  assert.equal(setAt(t, 768, "", desk), null);
  assert.equal(setAt("2rem", 1440, null, desk), null);
  assert.equal(setAt("if(media(max-width: 768px): 1fr; else: 2fr)", 1440, null, desk), `if(media(max-width: 768px): 1fr; else: ${NONE})`);
});

test("dropping a width's value: it follows the next one toward the source again", () => {
  const t = "if(media(max-width: 360px): a; media(max-width: 768px): b; else: c)";
  assert.equal(dropAt(t, 768, desk), "if(media(max-width: 360px): a; else: c)");
  assert.equal(dropAt(t, 540, desk), t);
  assert.equal(dropAt("if(media(max-width: 360px): c; media(max-width: 768px): b; else: c)", 768, desk), "c");
  assert.equal(dropAt(t, 1440, desk), `if(media(max-width: 360px): a; media(max-width: 768px): b; else: ${NONE})`);
  assert.equal(dropAt("if(media(min-width: 1024px): 2rem; else: 1rem)", 1024, phone), "1rem");
});

test("setOwn: the source sets the base, another width its branch, \"\" there is ↺, all = one plain value", () => {
  const d = [{ name: "gap", value: "2rem" }, { name: "color", value: "red" }];
  assert.deepEqual(setOwn(d, "gap", "1rem", desk), [{ name: "gap", value: "1rem" }, d[1]]);
  assert.deepEqual(setOwn(d, "gap", "1rem"), [{ name: "gap", value: "1rem" }, d[1]]); // no width: the base
  const w = setOwn(d, "gap", "1rem", { width: 768, source: 1440 });
  assert.deepEqual(w, [{ name: "gap", value: "if(media(max-width: 768px): 1rem; else: 2rem)" }, d[1]]);
  assert.deepEqual(setOwn(w, "gap", "", { width: 768, source: 1440 }), d); // ↺
  assert.deepEqual(setOwn(w, "gap", "3rem", { width: 768, source: 1440, all: true }), [{ name: "gap", value: "3rem" }, d[1]]);
  assert.deepEqual(setOwn(w, "gap", "", { all: true }), [d[1]]);
  assert.deepEqual(setOwn(d, "gap", "", desk), [d[1]]); // nothing of its own left: out
  assert.deepEqual(setOwn(d, "padding", "1rem", { width: 1440, source: 360 }), [...d, { name: "padding", value: `if(media(min-width: 1440px): 1rem; else: ${NONE})` }]); // new: last
  assert.deepEqual(setOwn(d, "padding", "", desk), d); // nothing to take out
  assert.throws(() => setOwn(d, "gap", "1rem", { width: 768 }), /needs its source/);
  assert.throws(() => setOwn([{ name: "gap", value: "if(style(--x: 1): 1px; else: 2px)" }], "gap", "1rem", desk), /not a value the app writes/);
});

test("scopeText: the <style>'s text on one line, empty without declarations; newStyle: its place", () => {
  assert.equal(scopeText([{ name: "gap", value: "if(media(max-width: 768px): 1rem; else: 2rem)" }, { name: "color", value: "red" }]), "@scope { :scope { gap: 2rem; color: red; } @media (max-width: 768px) { :scope { gap: 1rem; } } }");
  assert.equal(scopeText([{ name: "gap", value: `if(media(max-width: 768px): 1rem; else: ${NONE})` }]), "@scope { @media (max-width: 768px) { :scope { gap: 1rem; } } }");
  assert.equal(scopeText([]), "");
  const css = { base: [["gap", "1rem"]], media: [] };
  const h = "  <div>\n    <p>a</p>\n  </div>";
  assert.equal(newStyle(h, 2, 7, css, "  "), "\n    <style>@scope {\n      :scope { gap: 1rem; }\n    }</style>");
  assert.equal(newStyle("  <p>a</p>", 2, 5, css, "  "), "<style>@scope { :scope { gap: 1rem; } }</style>");
});

// ---- isolated breakpoints (docs/pendências/uxui-1-isolado-contrato.md)
import { inRange, isoDecls, isoOwnAt, isoParse, isoRules, isoSerialize, isoSetAt, isoSetOwn, isoValueAt, isolate, ownerAt, parseRange, ranges, rebreak, rulesText } from "../../src/core/width-value.js";

test("ranges: each width's condition, by sense, nearest to the source first", () => {
  assert.deepEqual(ranges([1440, 1080, 720], { source: 1440 }), [[1080, "(720px < width <= 1080px)"], [720, "(width <= 720px)"]]);
  assert.deepEqual(ranges([1440, 1080, 720], { source: 1440, sense: "max" }), ranges([1440, 1080, 720], { source: 1440 }));
  assert.deepEqual(ranges([360, 768, 1440], { source: 360 }), [[768, "(768px <= width < 1440px)"], [1440, "(width >= 1440px)"]]);
  assert.deepEqual(ranges([1200, 810, 390], { source: 1200, sense: "min" }), [[810, "(810px <= width < 1200px)"], [390, "(width < 810px)"]]);
  assert.deepEqual(ranges([390, 810, 1200], { source: 390, sense: "max" }), [[810, "(390px < width <= 810px)"], [1200, "(width > 810px)"]]);
  assert.deepEqual(ranges([768, 360, 1440], { source: 768 }), [[360, "(width <= 360px)"], [1440, "(width >= 1440px)"]]);
  assert.throws(() => ranges([768], { source: 1440 }), /not one of/);
});

test("ranges never cross, and each width of the list falls in its own", () => {
  const lists = [[1440, 1024, 768, 540, 360], [360, 768, 1440], [768, 360, 1440, 1920], [412, 1440]];
  for (const widths of lists)
    for (const source of widths)
      for (const sense of [null, "max", "min"]) {
        const spec = { widths, source, sense }, list = ranges(widths, spec);
        for (let x = 200; x <= 2400; x += 0.5) assert.ok(list.filter(([, c]) => inRange(c, x)).length <= 1, `${widths} ${source} ${sense} at ${x}`);
        for (const w of widths) assert.equal(ownerAt(w, spec), w);
      }
});

test("parseRange reads the six forms and nothing else", () => {
  assert.deepEqual(parseRange("(width <= 360px)"), { lo: null, hi: [360, true] });
  assert.deepEqual(parseRange("(width < 810px)"), { lo: null, hi: [810, false] });
  assert.deepEqual(parseRange("(width > 768px)"), { lo: [768, false], hi: null });
  assert.deepEqual(parseRange("(width >= 1440px)"), { lo: [1440, true], hi: null });
  assert.deepEqual(parseRange("(360px < width <= 768px)"), { lo: [360, false], hi: [768, true] });
  assert.deepEqual(parseRange("(768px <= width < 1440px)"), { lo: [768, true], hi: [1440, false] });
  for (const bad of ["(max-width: 768px)", "(768px < width <= 360px)", "(width<=360px)", "(360px <= width <= 768px) and (x)"]) assert.equal(parseRange(bad), null, bad);
});

test("an isolated value comes back byte for byte; each width is its own or the source's", () => {
  for (const t of ["1rem", "if(media(width: 360px): 0; media(width: 768px): 1rem; else: 2rem)", "if(media(width: 768px): revert-layer; else: red)"]) assert.equal(isoSerialize(isoParse(t)), t);
  assert.ok(isoParse("if(media(max-width: 768px): 1px; else: 2px)").foreign);
  const t = "if(media(width: 360px): 0; media(width: 1080px): 1rem; else: 2rem)";
  assert.equal(isoValueAt(t, 720), "2rem"); // no branch: the source's, never 1080's
  assert.equal(isoValueAt(t, 360), "0");
  assert.equal(isoValueAt("if(media(width: 768px): revert-layer; else: red)", 768), null);
  assert.equal(isoOwnAt(t, 720, desk), false);
  assert.equal(isoOwnAt(t, 1080, desk), true);
});

test("isoSetAt touches only its width and keeps a value equal to the source's", () => {
  const t = "if(media(width: 720px): 1rem; media(width: 1080px): 1rem; else: 2rem)";
  assert.equal(isoSetAt(t, 1080, "3rem", desk), "if(media(width: 720px): 1rem; media(width: 1080px): 3rem; else: 2rem)");
  assert.equal(isoSetAt(t, 1080, "", desk), "if(media(width: 720px): 1rem; else: 2rem)");
  assert.equal(isoSetAt("2rem", 768, "2rem", desk), "if(media(width: 768px): 2rem; else: 2rem)");
  assert.equal(isoSetAt(t, 1440, "4rem", desk), "if(media(width: 720px): 1rem; media(width: 1080px): 1rem; else: 4rem)");
  assert.equal(isoSetAt("if(media(width: 768px): 0; else: 1px)", 768, null, desk), "1px");
  assert.equal(isoSetAt("1px", 1440, "", desk), null);
  assert.deepEqual(isoSetOwn([{ name: "gap", value: t }], "gap", "5px", { all: true }), [{ name: "gap", value: "5px" }]);
  assert.deepEqual(isoSetOwn([], "gap", "5px", { width: 768, source: 1440 }), [{ name: "gap", value: "if(media(width: 768px): 5px; else: revert-layer)" }]);
});

test("isoRules writes one @media per breakpoint, in the ranges' order, and isoDecls reads it back", () => {
  const list = ranges([1440, 1080, 720, 360], desk);
  const decls = [
    { name: "gap", value: "if(media(width: 360px): 0; media(width: 1080px): 1rem; else: 2rem)" },
    { name: "display", value: "if(media(width: 720px): none; else: flex)" },
  ];
  const css = isoRules(decls, list);
  assert.equal(rulesText(css, ":scope"), ":scope { gap: 2rem; display: flex; } @media (720px < width <= 1080px) { :scope { gap: 1rem; } } @media (360px < width <= 720px) { :scope { display: none; } } @media (width <= 360px) { :scope { gap: 0; } }");
  assert.deepEqual(isoDecls([["", css.base], ...css.media], list), decls);
  assert.throws(() => isoDecls([["(width <= 500px)", [["gap", "0"]]]], list), /not a range/);
  assert.throws(() => isoRules([{ name: "gap", value: "if(media(width: 500px): 0; else: 1px)" }], list), /not a breakpoint/);
});

// What the cascade (parse's text) and the isolated value give at viewport width x.
const cascadeAtX = (text, x) => {
  const v = parse(text);
  return v.below.find(([b]) => x <= b)?.[1] ?? v.above.find(([a]) => x >= a)?.[1] ?? v.base;
};
const isoAtX = (text, x, spec) => {
  const v = isoParse(text ?? ""), w = ownerAt(x, spec);
  return v.at.find(([y]) => y === w)?.[1] ?? v.base;
};
const sweep = (fn) => { for (let x = 200; x <= 2400; x += 0.5) fn(x); };

test("isolate: the isolated value shows what the cascade showed at every width, not only the frames'", () => {
  const cases = [
    [[1440, 1024, 768, 540, 360], 1440, ["if(media(max-width: 768px): 1rem; else: 2rem)", "if(media(max-width: 360px): 0; media(max-width: 1024px): 1rem; else: 2rem)", "if(media(max-width: 768px): revert-layer; else: red)", "if(media(max-width: 540px): blue; else: revert-layer)", "if(media(max-width: 360px): red; media(max-width: 768px): blue; else: red)"]],
    [[360, 768, 1440], 360, ["if(media(min-width: 768px): 3rem; else: 1rem)", "if(media(min-width: 1440px): 2; media(min-width: 768px): 1; else: 0)"]],
    [[360, 768, 1440], 768, ["if(media(max-width: 360px): 1px; media(min-width: 1440px): 3px; else: 2px)", "if(media(min-width: 1440px): wide; else: revert-layer)"]],
  ];
  for (const [widths, source, texts] of cases)
    for (const text of texts) {
      const [out] = isolate([{ name: "x", value: text }], { widths, source });
      const below = widths.some((w) => w < source), above = widths.some((w) => w > source);
      const spec = { widths, source, sense: below && above ? null : below ? "max" : "min" };
      sweep((x) => assert.equal(isoAtX(out?.value, x, spec), cascadeAtX(text, x), `${text} at ${x}`));
    }
  assert.deepEqual(isolate([{ name: "gap", value: "if(media(max-width: 768px): 1rem; else: 2rem)" }], { widths: [1440, 1024, 768, 360], source: 1440 }), [{ name: "gap", value: "if(media(width: 360px): 1rem; media(width: 768px): 1rem; else: 2rem)" }]);
  // A branch the cascade wrote, equal to the source's value, stays its own.
  assert.deepEqual(isolate([{ name: "c", value: "if(media(max-width: 360px): red; media(max-width: 768px): blue; else: red)" }], { widths: [1440, 768, 360], source: 1440 }), [{ name: "c", value: "if(media(width: 360px): red; media(width: 768px): blue; else: red)" }]);
  assert.throws(() => isolate([{ name: "gap", value: "if(media(max-width: 500px): 0; else: 1px)" }], { widths: [1440, 768], source: 1440 }), /no frame has/);
});

test("rebreak: a new width copies its range's values (C3b) and nothing shows different", () => {
  const spec = { widths: [1440, 1080], source: 1440, sense: "max" };
  const decls = [{ name: "gap", value: "if(media(width: 1080px): 1rem; else: 2rem)" }, { name: "color", value: "red" }];
  const r = rebreak(decls, { add: 720 }, spec);
  assert.deepEqual(r.spec.widths, [1080, 1440, 720]);
  assert.deepEqual(r.decls, [{ name: "gap", value: "if(media(width: 720px): 1rem; media(width: 1080px): 1rem; else: 2rem)" }, { name: "color", value: "red" }]);
  sweep((x) => assert.equal(isoAtX(r.decls[0].value, x, r.spec), isoAtX(decls[0].value, x, spec)));
  // From then on each one is edited on its own.
  assert.equal(isoSetAt(r.decls[0].value, 1080, "3rem", spec), "if(media(width: 720px): 1rem; media(width: 1080px): 3rem; else: 2rem)");
  // Born in the source's range: nothing copied.
  assert.deepEqual(rebreak(decls, { add: 1200 }, spec).decls, decls);
  assert.throws(() => rebreak(decls, { add: 1080 }, spec), /already/);
});

test("rebreak: remove, move (never across a neighbour) and sense", () => {
  const spec = { widths: [1440, 1080, 720], source: 1440, sense: "max" };
  const decls = [{ name: "gap", value: "if(media(width: 720px): 0; media(width: 1080px): 1rem; else: 2rem)" }];
  assert.deepEqual(rebreak(decls, { remove: 1080 }, spec), { spec: { ...spec, widths: [720, 1440] }, decls: [{ name: "gap", value: "if(media(width: 720px): 0; else: 2rem)" }] });
  assert.throws(() => rebreak(decls, { remove: 1440 }, spec), /source/);
  assert.deepEqual(rebreak(decls, { move: [1080, 1024] }, spec).decls, [{ name: "gap", value: "if(media(width: 720px): 0; media(width: 1024px): 1rem; else: 2rem)" }]);
  assert.throws(() => rebreak(decls, { move: [1080, 600] }, spec), /crosses/);
  assert.throws(() => rebreak(decls, { move: [1080, 1440] }, spec), /crosses/);
  const s = rebreak(decls, { sense: "min" }, spec);
  assert.deepEqual(s.decls, decls);
  for (const w of spec.widths) assert.equal(isoAtX(s.decls[0].value, w, s.spec), isoAtX(decls[0].value, w, spec));
});

test("rebreak: a new source keeps what every width showed, between the frames too with a sense", () => {
  const spec = { widths: [1440, 1024, 768, 360], source: 1440, sense: "max" };
  const decls = [
    { name: "gap", value: "if(media(width: 360px): 0; media(width: 768px): 1rem; else: 2rem)" },
    { name: "color", value: "if(media(width: 768px): revert-layer; else: red)" },
    { name: "width", value: "if(media(width: 768px): 50%; else: revert-layer)" },
  ];
  const r = rebreak(decls, { source: 768 }, spec);
  assert.equal(r.spec.source, 768);
  assert.deepEqual(r.decls[0], { name: "gap", value: "if(media(width: 360px): 0; media(width: 1024px): 2rem; media(width: 1440px): 2rem; else: 1rem)" });
  for (const [i, d] of decls.entries()) sweep((x) => assert.equal(isoAtX(r.decls[i]?.value, x, r.spec), isoAtX(d.value, x, spec), `${d.name} at ${x}`));
});
