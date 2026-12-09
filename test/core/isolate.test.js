import { after, test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NONE, valueAt } from "../../src/core/format/width-value.js";
import { lint } from "../../src/core/check/lint.js";
import { cascadeAt, cascadeDecls, isolate, isolateFolder, parseCascade } from "../isolate.js";

const tmp = mkdtempSync(join(tmpdir(), "isolate-"));
after(() => rmSync(tmp, { recursive: true }));
const sweep = (fn) => { for (let x = 200; x <= 2400; x += 0.5) fn(x); };
const sense = (widths, source) => {
  const [below, above] = [widths.some((w) => w < source), widths.some((w) => w > source)];
  return below && above ? null : below ? "max" : "min";
};

test("the cascade of before: its if() and its <style>, read as the migration needs them", () => {
  assert.deepEqual(parseCascade("if(media(max-width: 360px): 0; media(max-width: 768px): 1rem; media(min-width: 1440px): 3rem; else: 2rem)"), { base: "2rem", below: [[360, "0"], [768, "1rem"]], above: [[1440, "3rem"]] });
  assert.ok(parseCascade("if(media(width <= 360px): 0; else: 1px)").foreign);
  const v = parseCascade("if(media(max-width: 360px): a; media(max-width: 768px): b; else: c)");
  assert.deepEqual([300, 360, 500, 768, 900].map((w) => cascadeAt(v, w)), ["a", "a", "b", "b", "c"]);
  assert.deepEqual(cascadeDecls("@scope { :scope { b: 1; } @media (max-width: 768px) { :scope { a: 2; b: 3; } } @media (min-width: 1920px) { :scope { c: 4; } } }"), [
    { name: "a", value: "if(media(max-width: 768px): 2; else: revert-layer)" },
    { name: "b", value: "if(media(max-width: 768px): 3; else: 1)" },
    { name: "c", value: "if(media(min-width: 1920px): 4; else: revert-layer)" },
  ]);
});

test("isolate: the isolated value shows what the cascade showed at every width, not only the frames'", () => {
  const cases = [
    [[1440, 1024, 768, 540, 360], 1440, ["if(media(max-width: 768px): 1rem; else: 2rem)", "if(media(max-width: 360px): 0; media(max-width: 1024px): 1rem; else: 2rem)", "if(media(max-width: 768px): revert-layer; else: red)", "if(media(max-width: 540px): blue; else: revert-layer)", "if(media(max-width: 360px): red; media(max-width: 768px): blue; else: red)"]],
    [[360, 768, 1440], 360, ["if(media(min-width: 768px): 3rem; else: 1rem)", "if(media(min-width: 1440px): 2; media(min-width: 768px): 1; else: 0)"]],
    [[360, 768, 1440], 768, ["if(media(max-width: 360px): 1px; media(min-width: 1440px): 3px; else: 2px)", "if(media(min-width: 1440px): wide; else: revert-layer)"]],
  ];
  for (const [widths, source, texts] of cases)
    for (const text of texts) {
      const [out] = isolate([{ name: "x", value: text }], { widths, source, sense: sense(widths, source) });
      sweep((x) => assert.equal(valueAt(out?.value ?? "", x) ?? NONE, cascadeAt(parseCascade(text), x), `${text} at ${x}`));
    }
  const desk = { widths: [1440, 1024, 768, 360], source: 1440, sense: "max" };
  assert.deepEqual(isolate([{ name: "gap", value: "if(media(max-width: 768px): 1rem; else: 2rem)" }], desk), [{ name: "gap", value: "if(media(width <= 360px): 1rem; media(360px < width <= 768px): 1rem; else: 2rem)" }]);
  // A branch the cascade wrote, equal to the source's value, stays its own.
  assert.deepEqual(isolate([{ name: "c", value: "if(media(max-width: 360px): red; media(max-width: 768px): blue; else: red)" }], { widths: [1440, 768, 360], source: 1440, sense: "max" }), [{ name: "c", value: "if(media(width <= 360px): red; media(360px < width <= 768px): blue; else: red)" }]);
  assert.throws(() => isolate([{ name: "gap", value: "if(media(max-width: 500px): 0; else: 1px)" }], { widths: [1440, 768], source: 1440, sense: "max" }), /no frame has/);
});

test("isolateFolder: a cascade folder (View only, width-cascade) → a copy in the format; the folder stays", () => {
  const from = join(tmp, "from");
  cpSync(new URL("../fixtures/site-formato", import.meta.url).pathname, from, { recursive: true });
  const pages = ["index.html", "sobre.html"], canvases = [".ydem/canvas/main.html", ".ydem/canvas/fluxo.html"];
  for (const f of pages) writeFileSync(join(from, f), readFileSync(join(from, f), "utf8").replace(/\n {16}@media \(540px < width <= 768px\)[^\n]*\n[^\n]*\n[^\n]*\n/, "\n                @media (max-width: 768px) { :scope { grid-template-columns: 1fr; } }\n"));
  for (const f of canvases) writeFileSync(join(from, f), readFileSync(join(from, f), "utf8").replace(/ data-source="1440" data-range="max"/g, ""));
  const was = readFileSync(join(from, "index.html"), "utf8");
  assert.deepEqual(lint(from).map((e) => `${e.file} ${e.rule}`), ["index.html width-cascade", "sobre.html width-cascade"]);
  const to = join(tmp, "to");
  isolateFolder(from, to);
  assert.equal(readFileSync(join(from, "index.html"), "utf8"), was);
  assert.deepEqual(lint(to), []);
  for (const f of [...pages, ...canvases]) assert.equal(readFileSync(join(to, f), "utf8"), readFileSync(new URL(`../fixtures/site-formato/${f}`, import.meta.url), "utf8"), f);
});
