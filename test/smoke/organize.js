// gesture · --organize
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait } from "./helpers.js";

export default async function organize(t) {
  const { click, frames, js, png, root, selected, send, settled, until, win } = t;
  // Organize (design/ydem-ui/formato-exportar.html › 4), real input, on index.html (site-formato)
  // with three cards written by hand on disk first: the folder's menu opens Organize in the Styles
  // tab; the places of the link of #f74b2a (--color-accent) listed and one selected on the canvas;
  // Link 3; the token of 1.25rem renamed space-card and Created; a token skipped (×, one fewer);
  // the cards Created as a component. The cards look the same in every frame; Ctrl+Z × 3 = the
  // files as before the first step, the component's files gone.
  const card = (title) => `            <article data-name="Card">
                <style>@scope {
                    :scope { display: grid; gap: 0.75rem; padding: 1.25rem; background-color: #FFF; }
                    @media (540px < width <= 768px) { :scope { padding: 1.25rem 1rem; } }
                }</style>
                <h3><style>@scope { :scope { font-size: 1.25rem; font-weight: 600; color: #f74b2a; } }</style>${title}</h3>
                <p><style>@scope { :scope { font-size: 0.875rem; line-height: 1.5; color: rgb(27, 26, 28); } }</style>Texto de ${title}</p>
            </article>
`;
  const read = (f) => (existsSync(join(root, f)) ? readFileSync(join(root, f), "utf8") : null);
  const FILES = ["index.html", "tokens.css", "components.css", ".ydem/components/components.html"];
  const snap = () => FILES.map(read);
  const html = read("index.html");
  if (!html.includes("</main>")) throw new Error("--organize needs site-formato");
  writeFileSync(join(root, "index.html"), html.replace("</main>", `    <section data-name="Hand">\n${card("Um")}${card("Dois")}${card("Três")}        </section>\n    </main>`));
  await until('[...document.querySelectorAll("iframe")].some((f) => f.dataset.src === "index.html" && f.contentDocument?.querySelectorAll("[data-name=Card]").length === 3)', 10000);
  await settled();
  const start = snap();
  const at = (q) => js(`(() => { const e = ${q}; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const item = (kind, value) => `[...document.querySelectorAll('[data-proposal="${kind}"]')].find((e) => e.querySelector(".organize__from").textContent.trim() === ${JSON.stringify(value)})`;
  const count = () => js('+document.querySelector("[data-organize] .tokens__note").textContent');
  // What the cards look like in every frame of index.html: each one's padding, gap and fill, its title's and text's size and color.
  const look = () => frames(`JSON.stringify(fs.filter(({ f }) => f.dataset.src === "index.html").map(({ f, w, d }) => [f.dataset.width, [...d.querySelectorAll("[data-name=Card]")].map((a) => {
    const s = (e, ...p) => p.map((x) => w.getComputedStyle(e)[x]).join(" ");
    return [s(a, "padding", "gap", "backgroundColor"), s(a.querySelector("h3"), "fontSize", "fontWeight", "color"), s(a.querySelector("p"), "fontSize", "lineHeight", "color")].join(" | ");
  })]))`);
  const before = await look();
  const log = [];
  let ok = true;
  const check = (good, line) => (log.push(`  ${line} · ${good ? "ok" : "WRONG"}`), (ok &&= good));
  // A click that writes: wait for one of the files to change, then for the frames and the list.
  const step = async (act) => {
    const was = snap().join("\0");
    await act();
    for (const t0 = Date.now(); snap().join("\0") === was; await wait(20))
      if (Date.now() - t0 > 8000) throw new Error(`--organize: nothing written; the list says: ${await js('[...document.querySelectorAll(".organize__failed")].map((e) => e.textContent).join(" | ")')}`);
    await settled();
    await wait(1100); // the next write is a step of its own in the undo
  };

  click(await at('document.querySelector("[data-folder-menu]")'));
  await until('document.querySelector("#folder-menu").matches(":popover-open") && !document.querySelector("[data-organize-menu]").disabled');
  click(await at('document.querySelector("[data-organize-menu]")'));
  await until("document.querySelector('[data-organize-group]')");
  await until(item("link", "#f74b2a"));
  const groups = await js('[...document.querySelectorAll(".organize__label")].map((e) => e.textContent)');
  check(groups[0]?.startsWith("Same as a variable") && groups.some((g) => g.startsWith("New components")), `the folder's menu opens Organize: ${groups.join(", ")}`);
  await png("smoke-organize.png");

  click(await at(`${item("link", "#f74b2a")}.querySelector("[data-places]")`));
  await until(`${item("link", "#f74b2a")}.querySelector(".organize__place")`);
  const places = await js(`[...${item("link", "#f74b2a")}.querySelectorAll(".organize__place")].map((e) => e.textContent.trim())`);
  click(await at(`${item("link", "#f74b2a")}.querySelector(".organize__place")`));
  await until("document.querySelector('[data-selection]')");
  await wait(200);
  const sel = await selected();
  check(places.length === 3 && places.every((p) => p.startsWith("index.html") && p.endsWith("· color")) && sel?.label.startsWith("h3"), `#f74b2a: ${places.length} places (${places[0]}); one clicked = ${sel?.label} selected`);
  await png("smoke-organize-places.png");

  await step(async () => click(await at(`${item("link", "#f74b2a")}.querySelector("[data-accept]")`)));
  check((read("index.html").match(/color: var\(--color-accent\)/g) ?? []).length === 3, "Link 3: var(--color-accent) in the three titles");

  await until(item("token", "1.25rem"));
  click(await at(`${item("token", "1.25rem")}.querySelector("[data-name-of]")`));
  await until(`${item("token", "1.25rem")}.querySelector("input")`);
  await js("document.activeElement.select()");
  await win.webContents.insertText("space-card");
  send({ type: "keyDown", keyCode: "Return" });
  await until(`${item("token", "1.25rem")}.querySelector("[data-name-of]")?.textContent === "space-card"`);
  await step(async () => click(await at(`${item("token", "1.25rem")}.querySelector("[data-accept]")`)));
  check(/--space-card: 1.25rem;/.test(read("tokens.css")) && (read("index.html").match(/padding: var\(--space-card\)/g) ?? []).length === 6, "1.25rem renamed space-card and Created: tokens.css and the six paddings");

  const n = await count();
  click(await at('document.querySelector("[data-proposal=token] [data-skip]")'));
  await until(`+document.querySelector("[data-organize] .tokens__note").textContent === ${n - 1}`);
  check(true, `× skips one: ${n} → ${n - 1}`);

  await step(async () => click(await at('document.querySelector("[data-proposal=component] [data-accept]")')));
  const made = read("components.css").match(/\.(card-\d+) \{/)?.[1];
  check(!!made && (read("index.html").match(new RegExp(`<article data-name="Card" class="${made}">`, "g")) ?? []).length === 3 && !!read(".ydem/components/components.html"), `the cards Created as .${made}: three instances, the main in its group`);
  check(!lint(root).length, "the folder in the format");
  const after = await look();
  check(after === before, `the cards look the same in every frame (${JSON.parse(after).length} frames)`);
  await png("smoke-organize-done.png");

  await js("document.activeElement?.blur()");
  for (let i = 0; i < 3; i++) {
    send({ type: "keyDown", keyCode: "Z", modifiers: ["control"] });
    await wait(400);
  }
  for (const t0 = Date.now(); snap().join("\0") !== start.join("\0") && Date.now() - t0 < 5000; await wait(50));
  const back = snap().map((x, i) => x === start[i]);
  check(back.every(Boolean), `Ctrl+Z × 3 = the files as before (${FILES.filter((_, i) => !back[i]).join(", ") || "all"})`);
  console.log(`organize:\n${log.join("\n")}\norganize: ${ok ? "ok" : "WRONG"}`);
  if (!ok) return 1;
}
