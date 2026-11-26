import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveVars } from "../../src/main/rules.js";

test("resolveVars replaces each var() by its value, innermost first, with fallbacks", () => {
  const v = { "--a": "#f74b2a", "--b": "", "--pad": "1rem" };
  assert.equal(resolveVars("1px solid var(--a)", v), "1px solid #f74b2a");
  assert.equal(resolveVars("var(--b, 2px) var( --pad )", v), "2px 1rem");
  assert.equal(resolveVars("var(--b, var(--a))", v), "#f74b2a");
  assert.equal(resolveVars("var(--b, rgb(0 0 0 / 15%)) none", v), "rgb(0 0 0 / 15%) none");
  assert.equal(resolveVars("calc(var(--pad) * 2)", v), "calc(1rem * 2)");
  assert.equal(resolveVars("var(--missing)", v), "");
});
