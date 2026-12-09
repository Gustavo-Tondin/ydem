// gesture · --tag
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait } from "./helpers.js";

export default async function tag(t) {
  const { js, png, root, selected, send, settled, tap, until } = t;
  // Then Accessibility (D6 of UX/UI 2, sessão 10): the tag in its group and the Name (aria-label).
  // Tag in Typography (D27), on the text the modules start from (an h1 or a p): its field names
  // it; the list (to the left of the panel, D21) has Paragraph and Heading 1 to 6, the element's
  // checked; Heading 2 picked: one line of the page changes, only the tag's name in it, the
  // selection kept on it (now an h2), the lint empty; Paragraph, then two Ctrl+Z: the page as it was.
  const first = await selected();
  const file = join(root, first.page);
  const page0 = readFileSync(file, "utf8");
  const tag0 = first.label.split(".")[0];
  await until('document.querySelector("[data-tag]")');
  const field = await js('document.querySelector("[data-tag]").textContent.trim()');
  await tap("[data-tag]");
  const list = await js('[...document.querySelectorAll(".tag-list [data-pick-tag]")].map((b) => b.textContent.trim() + (b.classList.contains("is-active") ? "*" : "")).join(", ")');
  const pick = async (to) => {
    const before = readFileSync(file, "utf8");
    if (!(await js('!!document.querySelector(".tag-list")'))) await tap("[data-tag]");
    await tap(`.tag-list [data-pick-tag="${to}"]`);
    for (const t0 = Date.now(); readFileSync(file, "utf8") === before && Date.now() - t0 < 5000; ) await wait(10);
    await settled();
    await until(`JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null")?.label.startsWith("${to}")`).catch(() => {});
    await wait(1100); // its own undo step
    return readFileSync(file, "utf8");
  };
  const h2 = await pick("h2");
  const sel = await selected();
  const [lines0, lines1] = [page0.split("\n"), h2.split("\n")];
  const changed = lines1.map((l, i) => [lines0[i], l]).filter(([a, b]) => a !== b);
  const only = lines0.length === lines1.length && changed.length === 1 && changed[0][1] === changed[0][0].replace(`<${tag0}`, "<h2").replace(`</${tag0}>`, "</h2>").replace(/^(\s*<h2[^>]*?)(>)/, (m, a, b) => (/data-name=/.test(a) ? m : `${a} data-name="Text 1"${b}`)); // an unnamed layer named on its first touch (D5)
  const problems = lint(root);
  await png("smoke-tag.png");
  const back = await pick("p");
  const key = async () => {
    const before = readFileSync(file, "utf8");
    await js("document.activeElement?.blur()");
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    for (const t0 = Date.now(); readFileSync(file, "utf8") === before && Date.now() - t0 < 5000; ) await wait(10);
    await wait(300);
  };
  await key(), await key();
  const undone = readFileSync(file, "utf8") === page0;
  // Accessibility (D6), folded: opened, its Tag names the element and lists its group (headings are
  // Typography's, but its own and Paragraph); blockquote picked = only the tag; Name typed = aria-label on it;
  // Ctrl+Z × 2 → the page as it was.
  const tapIn = async (q) => (await js(`document.querySelector(${JSON.stringify(q)}).scrollIntoView({ block: "nearest" })`), await tap(q)); // the panel scrolls
  await tapIn('[data-section="Accessibility"] .style__fold');
  await until('document.querySelector("[data-a11y-tag]")');
  const a11yTag = await js('document.querySelector("[data-a11y-tag]").dataset.a11yTag');
  await tapIn("[data-a11y-tag]");
  await until('document.querySelector(".tag-list")');
  await png("smoke-a11y.png");
  const group = await js('[...document.querySelectorAll(".tag-list [data-pick-tag]")].map((b) => b.dataset.pickTag).join(" ")');
  const before = readFileSync(file, "utf8");
  await tap('.tag-list [data-pick-tag="blockquote"]');
  for (const t0 = Date.now(); readFileSync(file, "utf8") === before && Date.now() - t0 < 5000; ) await wait(10);
  await settled();
  await wait(1100);
  const quoted = readFileSync(file, "utf8");
  const oneTag = quoted.split("\n").filter((l, i) => l !== before.split("\n")[i]).length === 1 && quoted.includes("<blockquote") && !quoted.includes(`<${tag0} `);
  await until('document.querySelector("[data-attr=\'aria-label\']")');
  await tapIn("[data-attr='aria-label']");
  await t.win.webContents.insertText("Sobre o site");
  send({ type: "keyDown", keyCode: "Return" });
  for (const t0 = Date.now(); readFileSync(file, "utf8") === quoted && Date.now() - t0 < 5000; ) await wait(10);
  await settled();
  await wait(1100);
  const labeled = /<blockquote[^>]* aria-label="Sobre o site">/.test(readFileSync(file, "utf8"));
  await key(), await key();
  const a11yBack = readFileSync(file, "utf8") === page0;
  const a11yOk = a11yTag === tag0 && group === `p span blockquote figcaption label${tag0 === "p" ? "" : ` ${tag0}`}` && oneTag && labeled && a11yBack;
  console.log(`tag: Accessibility · Tag "${a11yTag}" · list ${group} · blockquote ${oneTag ? "only the tag" : "WRONG"} · Name "Sobre o site" ${labeled ? "→ aria-label" : "NOT written"} · Ctrl+Z × 2 → ${a11yBack ? "as it was" : "WRONG"} · ${a11yOk ? "ok" : "FAIL"}`);
  const tagOk = a11yOk && field === { h1: "Heading 1", p: "Paragraph" }[tag0] && list.split(", ").length === 7 && list.includes(`${field}*`)
    && only && sel?.label.startsWith("h2") && sel.selector === first.selector && !problems.length && /<p[ >]/.test(back) && undone;
  console.log(`tag: ${first.label} in ${first.page} · field "${field}" · list ${list} · Heading 2 → ${changed.length} line(s) changed${only ? ", only the tag" : ` ${JSON.stringify(changed).slice(0, 300)}`}, selection ${sel?.label} ${sel?.selector === first.selector ? "kept" : "MOVED"} · lint ${problems.length ? JSON.stringify(problems).slice(0, 200) : "empty"} · Paragraph, Ctrl+Z × 2 → ${undone ? "as it was" : "WRONG"} · ${tagOk ? "ok" : "FAIL"}`);
  if (!tagOk) return 1;
}
