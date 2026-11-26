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
