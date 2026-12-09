import { test } from "node:test";
import assert from "node:assert/strict";
import {
  NONE, condAt, crosses, inRange, newStyle, ownAt, ownerAt, parse, parseRange, ranges, rebreak, rulesText, scopeText, serialize, setAt, setOwn, split, valueAt, widthRules,
} from "../../src/core/format/width-value.js";

// Page lists: desktop source with ≤ ranges, mobile source with ≥, and both sides (case 1).
const desk = { widths: [1440, 1080, 720], source: 1440, sense: "max" };
const phone = { widths: [360, 768, 1440], source: 360, sense: "min" };
const mid = { widths: [360, 768, 1440], source: 768, sense: null };
const sweep = (fn) => { for (let x = 200; x <= 2400; x += 0.5) fn(x); };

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
        for (const [i, [, a]] of list.entries()) for (const [, b] of list.slice(i + 1)) assert.equal(crosses(a, b), false, `${a} ${b}`);
        for (const w of widths) assert.equal(ownerAt(w, spec), w);
      }
  assert.ok(crosses("(width <= 768px)", "(width <= 360px)"));
  assert.ok(crosses("(width <= 768px)", "(768px <= width < 1024px)")); // 768 in both
  assert.ok(!crosses("(width < 768px)", "(768px <= width < 1024px)"));
  assert.ok(crosses("(width > 768px)", "(width < 769px)")); // 768.5
});

test("parseRange reads the six forms and nothing else", () => {
  assert.deepEqual(parseRange("(width <= 360px)"), { lo: null, hi: [360, true] });
  assert.deepEqual(parseRange("(width < 810px)"), { lo: null, hi: [810, false] });
  assert.deepEqual(parseRange("(width > 768px)"), { lo: [768, false], hi: null });
  assert.deepEqual(parseRange("(width >= 1440px)"), { lo: [1440, true], hi: null });
  assert.deepEqual(parseRange("(360px < width <= 768px)"), { lo: [360, false], hi: [768, true] });
  assert.deepEqual(parseRange("(768px <= width < 1440px)"), { lo: [768, true], hi: [1440, false] });
  for (const bad of ["(max-width: 768px)", "(768px < width <= 360px)", "(width<=360px)", "(360px <= width <= 768px)", "(360px < width < 768px)", "(360px <= width < 768px) and (x)"]) assert.equal(parseRange(bad), null, bad);
});

test("condAt: a breakpoint's range in its page's list; null for the source", () => {
  assert.equal(condAt(1080, desk), "(720px < width <= 1080px)");
  assert.equal(condAt(1440, desk), null);
  assert.equal(condAt(768, phone), "(768px <= width < 1440px)");
  assert.equal(condAt(360, mid), "(width <= 360px)");
  assert.throws(() => condAt(500, desk), /not one of the page's widths/);
});

test("a value keyed by condition comes back byte for byte; any order reads lowest first", () => {
  for (const t of [
    "1rem",
    "if(media(width <= 720px): 0; media(720px < width <= 1080px): 1rem; else: 2rem)",
    "if(media(width <= 360px): 1px; media(width >= 1440px): 3px; else: revert-layer)",
    'if(media(width <= 768px): "a; b: c"; else: "d")',
    "if(media(768px <= width < 1440px): 2rem; media(width >= 1440px): 3rem; else: 1rem)",
  ])
    assert.equal(serialize(parse(t)), t);
  const v = parse("if(media(720px < width <= 1080px): 1rem; media(width <= 720px): 0; else: 2rem)");
  assert.deepEqual(v, { base: "2rem", at: [["(width <= 720px)", "0"], ["(720px < width <= 1080px)", "1rem"]] });
  assert.equal(serialize(v), "if(media(width <= 720px): 0; media(720px < width <= 1080px): 1rem; else: 2rem)");
  const t = "if(media(width <= 768px): calc(var(--a, 1px) * (1 + max(2, 3))); else: url(\"a:b;c.png\"))";
  assert.deepEqual(parse(t), { base: 'url("a:b;c.png")', at: [["(width <= 768px)", "calc(var(--a, 1px) * (1 + max(2, 3)))"]] });
  assert.deepEqual(split("a(b;c);d", ";"), ["a(b;c)", "d"]);
  assert.equal(split("a(b;c", ";"), null);
  assert.deepEqual(parse(""), { base: NONE, at: [] });
});

test("foreign if(): read as text, with the reason, never written", () => {
  const cases = {
    "1px if(media(width <= 600px): 2px; else: 3px)": "form",
    "if(media(max-width: 600px): 1px; else: 2px)": "form", // the cascade of before
    "if(style(--x: 1): 1px; else: 2px)": "form",
    "if(media(width <= 600px): 1px)": "else",
    "if(media(width <= 600px): 1px; else: )": "empty",
    "if(media(width <= 768px): 1px; media(width <= 360px): 2px; else: 3px)": "cross",
    "if(else: 1px; media(width <= 600px): 2px)": "form",
    "if(media(width <= 600px): if(media(width <= 300px): 1px; else: 2px); else: 3px)": "form",
    "calc(if(media(width <= 600px): 1px; else: 2px) + 1rem)": "form",
  };
  for (const [t, why] of Object.entries(cases)) {
    assert.deepEqual(parse(t), { foreign: t, why }, t);
    assert.equal(valueAt(t, 500), t);
    assert.throws(() => setAt(t, 1440, "1px", desk), /not a value the app writes/);
  }
  assert.deepEqual(parse("diff(1px)"), { base: "diff(1px)", at: [] });
});

test("valueAt between the frames: the range that holds the width, else the source's (never a neighbour's)", () => {
  const t = "if(media(width <= 720px): 0; media(720px < width <= 1080px): 1rem; else: 2rem)";
  assert.deepEqual([320, 720, 720.5, 900, 1080, 1080.5, 1200, 1440, 1920].map((w) => valueAt(t, w)), ["0", "0", "1rem", "1rem", "1rem", "2rem", "2rem", "2rem", "2rem"]);
  // 1080 has nothing of its own: the source's, not 720's
  assert.equal(valueAt("if(media(width <= 720px): 0; else: 2rem)", 900), "2rem");
  assert.equal(valueAt("if(media(width <= 768px): 1px; else: revert-layer)", 1440), null);
  assert.equal(valueAt("", 768), null);
  assert.equal(valueAt("2rem", 360), "2rem");
  assert.equal(ownAt(t, 900, desk), true);
  assert.equal(ownAt("if(media(width <= 720px): 0; else: 2rem)", 1080, desk), false);
  assert.equal(ownAt(`if(media(width <= 720px): 0; else: ${NONE})`, 1440, desk), false);
});

test("setAt touches only its own branch: nothing follows, a value equal to the source's stays", () => {
  let t = setAt("2rem", 1080, "1rem", desk);
  assert.equal(t, "if(media(720px < width <= 1080px): 1rem; else: 2rem)");
  t = setAt(t, 720, "1rem", desk);
  assert.equal(t, "if(media(width <= 720px): 1rem; media(720px < width <= 1080px): 1rem; else: 2rem)");
  assert.equal(setAt(t, 1080, "3rem", desk), "if(media(width <= 720px): 1rem; media(720px < width <= 1080px): 3rem; else: 2rem)");
  assert.equal(setAt(t, 1080, "", desk), "if(media(width <= 720px): 1rem; else: 2rem)");
  assert.equal(setAt(t, 1440, "4rem", desk), "if(media(width <= 720px): 1rem; media(720px < width <= 1080px): 1rem; else: 4rem)");
  assert.equal(setAt("2rem", 1080, "2rem", desk), "if(media(720px < width <= 1080px): 2rem; else: 2rem)");
  assert.equal(setAt("if(media(width <= 720px): 0; else: 1px)", 720, null, desk), "1px");
  assert.equal(setAt("1px", 1440, "", desk), null);
  assert.equal(setAt(null, 720, "1fr", desk), `if(media(width <= 720px): 1fr; else: ${NONE})`);
  // ≥ and both sides
  assert.equal(setAt(setAt("1rem", 1440, "3rem", phone), 768, "2rem", phone), "if(media(768px <= width < 1440px): 2rem; media(width >= 1440px): 3rem; else: 1rem)");
  assert.equal(setAt(setAt("1rem", 1440, "2rem", mid), 360, "0", mid), "if(media(width <= 360px): 0; media(width >= 1440px): 2rem; else: 1rem)");
  // a branch written for another list
  assert.throws(() => setAt("if(media(width <= 768px): 0; else: 1px)", 720, "2px", desk), /written for another list/);
  assert.throws(() => setAt("if(media(width <= 1440px): 0; else: 1px)", 1440, "2px", desk), /written for another list/);
  assert.throws(() => setAt("if(media(width <= 1000px): 0; else: 1px)", 1080, "2px", desk), /written for another list/);
});

test("setOwn: the source sets the base, another width its branch (it needs the page's widths), \"\" there is ↺, all = one plain value", () => {
  const d = [{ name: "gap", value: "2rem" }, { name: "color", value: "red" }];
  const at = (width) => ({ width, ...desk });
  assert.deepEqual(setOwn(d, "gap", "1rem", at(1440)), [{ name: "gap", value: "1rem" }, d[1]]);
  assert.deepEqual(setOwn(d, "gap", "1rem"), [{ name: "gap", value: "1rem" }, d[1]]); // no width: the base
  const w = setOwn(d, "gap", "1rem", at(1080));
  assert.deepEqual(w, [{ name: "gap", value: "if(media(720px < width <= 1080px): 1rem; else: 2rem)" }, d[1]]);
  assert.deepEqual(setOwn(w, "gap", "", at(1080)), d); // ↺
  assert.deepEqual(setOwn(w, "gap", "", at(720)), w); // nothing of its own there
  assert.deepEqual(setOwn(w, "gap", "3rem", { ...at(1080), all: true }), [{ name: "gap", value: "3rem" }, d[1]]);
  assert.deepEqual(setOwn(w, "gap", "", { all: true }), [d[1]]);
  assert.deepEqual(setOwn(d, "gap", "", at(1440)), [d[1]]);
  assert.deepEqual(setOwn(d, "padding", "1rem", { width: 1440, ...phone }), [...d, { name: "padding", value: `if(media(width >= 1440px): 1rem; else: ${NONE})` }]); // new: last
  assert.throws(() => setOwn(d, "gap", "1rem", { width: 768 }), /needs its source/);
  assert.throws(() => setOwn(d, "gap", "1rem", { width: 768, source: 1440 }), /a breakpoint needs the page's widths/);
  assert.throws(() => setOwn([{ name: "gap", value: "if(style(--x: 1): 1px; else: 2px)" }], "gap", "1rem", at(1440)), /not a value the app writes/);
});

test("widthRules: :scope, then below the source nearest first, then above it nearest first, in every sense", () => {
  const rules = (decls, source) => rulesText(widthRules(decls, source), ":scope");
  const ds = [{ name: "gap", value: "if(media(width <= 360px): 0; media(720px < width <= 1080px): 1rem; else: 2rem)" }, { name: "display", value: "if(media(360px < width <= 720px): none; else: flex)" }];
  assert.equal(rules(ds, 1440), ":scope { gap: 2rem; display: flex; } @media (720px < width <= 1080px) { :scope { gap: 1rem; } } @media (360px < width <= 720px) { :scope { display: none; } } @media (width <= 360px) { :scope { gap: 0; } }");
  // ≥ with a mobile source, ≥ with a desktop source (Framer's), ≤ with a mobile source
  assert.equal(rules([{ name: "a", value: "if(media(768px <= width < 1440px): 1; media(width >= 1440px): 2; else: 0)" }], 360), ":scope { a: 0; } @media (768px <= width < 1440px) { :scope { a: 1; } } @media (width >= 1440px) { :scope { a: 2; } }");
  assert.equal(rules([{ name: "a", value: "if(media(width < 810px): 1; media(810px <= width < 1200px): 2; else: 0)" }], 1200), ":scope { a: 0; } @media (810px <= width < 1200px) { :scope { a: 2; } } @media (width < 810px) { :scope { a: 1; } }");
  assert.equal(rules([{ name: "a", value: "if(media(390px < width <= 810px): 1; media(width > 810px): 2; else: 0)" }], 390), ":scope { a: 0; } @media (390px < width <= 810px) { :scope { a: 1; } } @media (width > 810px) { :scope { a: 2; } }");
  // case 1: both sides of the source, below first
  assert.equal(rules([{ name: "gap", value: "if(media(width <= 360px): 1px; media(width >= 1440px): 3px; else: 2px)" }, { name: "c", value: `if(media(width >= 1440px): red; else: ${NONE})` }], 768),
    ":scope { gap: 2px; } @media (width <= 360px) { :scope { gap: 1px; } } @media (width >= 1440px) { :scope { gap: 3px; c: red; } }");
  assert.deepEqual(widthRules([{ name: "color", value: "red" }]), { base: [["color", "red"]], media: [] }); // no branch: no source needed
  assert.throws(() => widthRules(ds), /needs the page's source/);
  assert.throws(() => widthRules([{ name: "a", value: "if(media(width <= 768px): 1; else: 0)" }, { name: "b", value: "if(media(width <= 360px): 1; else: 0)" }], 1440), /crosses/);
  assert.throws(() => widthRules([{ name: "a", value: "if(media(width <= 768px): 1; else: 0)" }], 360), /holds the source/);
  assert.throws(() => widthRules([{ name: "gap", value: "if(media(width <= 768px): 0; media(width <= 768px): 1rem; else: 2rem)" }], 1440), /^Error: gap: not a value the app writes/);
});

test("scopeText: the <style>'s text on one line, empty without declarations; newStyle: its place", () => {
  assert.equal(scopeText([{ name: "gap", value: "if(media(720px < width <= 1080px): 1rem; else: 2rem)" }, { name: "color", value: "red" }], 1440), "@scope { :scope { gap: 2rem; color: red; } @media (720px < width <= 1080px) { :scope { gap: 1rem; } } }");
  assert.equal(scopeText([{ name: "gap", value: `if(media(width <= 768px): 1rem; else: ${NONE})` }], 1440), "@scope { @media (width <= 768px) { :scope { gap: 1rem; } } }");
  assert.equal(scopeText([]), "");
  const css = { base: [["gap", "1rem"]], media: [] };
  const h = "  <div>\n    <p>a</p>\n  </div>";
  assert.equal(newStyle(h, 2, 7, css, "  "), "\n    <style>@scope {\n      :scope { gap: 1rem; }\n    }</style>");
  assert.equal(newStyle("  <p>a</p>", 2, 5, css, "  "), "<style>@scope { :scope { gap: 1rem; } }</style>");
});

// What the value shows at viewport width x on its page.
const shows = (text, x) => valueAt(text ?? "", x) ?? NONE;

test("rebreak: a new width copies its range's values (C3b), conditions in and out of each list, and nothing shows different", () => {
  const spec = { widths: [1440, 1080], source: 1440, sense: "max" };
  const decls = [{ name: "gap", value: "if(media(width <= 1080px): 1rem; else: 2rem)" }, { name: "color", value: "red" }];
  const r = rebreak(decls, { add: 720 }, spec);
  assert.deepEqual(r.spec, { widths: [720, 1080, 1440], source: 1440, sense: "max" });
  assert.deepEqual(r.decls, [{ name: "gap", value: "if(media(width <= 720px): 1rem; media(720px < width <= 1080px): 1rem; else: 2rem)" }, { name: "color", value: "red" }]);
  sweep((x) => assert.equal(shows(r.decls[0].value, x), shows(decls[0].value, x)));
  // from then on each one is edited on its own
  assert.equal(setAt(r.decls[0].value, 1080, "3rem", r.spec), "if(media(width <= 720px): 1rem; media(720px < width <= 1080px): 3rem; else: 2rem)");
  // born in the source's range: nothing copied, the conditions stay
  assert.deepEqual(rebreak(decls, { add: 1200 }, spec).decls, [{ name: "gap", value: "if(media(width <= 1080px): 1rem; else: 2rem)" }, decls[1]]);
  assert.throws(() => rebreak(decls, { add: 1080 }, spec), /already/);
  assert.throws(() => rebreak([{ name: "gap", value: "if(media(width <= 768px): 1rem; else: 2rem)" }], { add: 720 }, spec), /not a range of this page's breakpoints/);
});

test("rebreak: remove, move (never across a neighbour) and sense, condition-keyed", () => {
  const decls = [{ name: "gap", value: "if(media(width <= 720px): 0; media(720px < width <= 1080px): 1rem; else: 2rem)" }];
  const r = rebreak(decls, { remove: 1080 }, desk);
  assert.deepEqual(r, { spec: { ...desk, widths: [720, 1440] }, decls: [{ name: "gap", value: "if(media(width <= 720px): 0; else: 2rem)" }] });
  // removing 720: 1080's range takes what was 720's
  assert.deepEqual(rebreak(decls, { remove: 720 }, desk).decls, [{ name: "gap", value: "if(media(width <= 1080px): 1rem; else: 2rem)" }]);
  assert.throws(() => rebreak(decls, { remove: 1440 }, desk), /source/);
  assert.deepEqual(rebreak(decls, { move: [1080, 1024] }, desk).decls, [{ name: "gap", value: "if(media(width <= 720px): 0; media(720px < width <= 1024px): 1rem; else: 2rem)" }]);
  assert.throws(() => rebreak(decls, { move: [1080, 600] }, desk), /crosses/);
  assert.throws(() => rebreak(decls, { move: [1080, 1440] }, desk), /crosses/);
  const s = rebreak(decls, { sense: "min" }, desk);
  assert.deepEqual(s.decls, [{ name: "gap", value: "if(media(width < 1080px): 0; media(1080px <= width < 1440px): 1rem; else: 2rem)" }]);
  for (const w of desk.widths) assert.equal(shows(s.decls[0].value, w), shows(decls[0].value, w));
});

test("rebreak: a new source keeps what every width showed (case 7), between the frames too with a sense", () => {
  const spec = { widths: [1440, 1024, 768, 360], source: 1440, sense: "max" };
  const decls = [
    { name: "gap", value: "if(media(width <= 360px): 0; media(360px < width <= 768px): 1rem; else: 2rem)" },
    { name: "color", value: "if(media(360px < width <= 768px): revert-layer; else: red)" },
    { name: "width", value: "if(media(360px < width <= 768px): 50%; else: revert-layer)" },
  ];
  const r = rebreak(decls, { source: 768 }, spec);
  assert.equal(r.spec.source, 768);
  assert.deepEqual(r.decls[0], { name: "gap", value: "if(media(width <= 360px): 0; media(768px < width <= 1024px): 2rem; media(width > 1024px): 2rem; else: 1rem)" });
  for (const [i, d] of decls.entries()) sweep((x) => assert.equal(shows(r.decls[i]?.value, x), shows(d.value, x), `${d.name} at ${x}`));
  // with no sense (the same ranges below a desktop source) they are re-derived: the frames show the same
  const none = { ...spec, sense: null };
  const n = rebreak(decls, { source: 768 }, none);
  assert.equal(n.decls[0].value, "if(media(width <= 360px): 0; media(1024px <= width < 1440px): 2rem; media(width >= 1440px): 2rem; else: 1rem)");
  for (const [i, d] of decls.entries()) for (const w of spec.widths) assert.equal(shows(n.decls[i]?.value, w), shows(d.value, w), `${d.name} at ${w}`);
});
