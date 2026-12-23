// gesture · --export
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";

export default async function exportSite(t) {
  const { click, frames, js, png, root, settled, until } = t;
  // Export (design/ydem-ui/formato-exportar.html, step 3), real input: the folder's name in the
  // title bar opens its menu (New project…, Open folder…, Export…, Organize…, Show in folder); Export… opens the
  // dialog with the place beside the folder (<folder>-site); Export writes it and says how many
  // frames match the design, its button counting the frames it compares first (D10). The site: no <style>@scope, no style="", local.css linked; the
  // folder as it was.
  const at = (q) => js(`(() => { const e = document.querySelector(${JSON.stringify(q)}); e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  const text = (q) => js(`document.querySelector(${JSON.stringify(q)})?.textContent.replace(/\\s+/g, " ").trim() ?? null`);
  const before = readFileSync(join(root, "index.html"), "utf8");
  const site = join(dirname(root), `${basename(root)}-site`);
  rmSync(site, { recursive: true, force: true });
  await settled();
  click(await at("[data-folder-menu]"));
  await until('document.querySelector("#folder-menu").matches(":popover-open") && !document.querySelector("[data-export]").disabled');
  const items = await js('[...document.querySelectorAll("#folder-menu [role=menuitem]")].map((b) => `${b.textContent.trim()}${b.disabled ? " (off)" : ""}`)');
  await png("smoke-export-menu.png");
  click(await at("[data-export]"));
  await until('document.querySelector("[data-export-dialog]").open && document.querySelector("[data-export-to]").textContent');
  const asked = { title: await text("#export-title"), to: await js('document.querySelector("[data-export-to]").title') };
  await png("smoke-export-dialog.png");
  await js(`(() => { const d = document.querySelector("[data-export-dialog]"); window.__go = [];
    new MutationObserver(() => { const t = d.querySelector("[data-go]")?.textContent.trim(); t && t !== window.__go.at(-1) && window.__go.push(t); }).observe(d, { subtree: true, childList: true, characterData: true }); })()`);
  click(await at("[data-export-dialog] [data-go]"));
  await until('document.querySelector("[data-export-status]") || document.querySelector("[data-export-dialog] .modal__error")', 60000);
  const status = await text("[data-export-status]") ?? await text("[data-export-dialog] .modal__error");
  const texts = await js("window.__go");
  const total = Number(status.match(/of (\d+)/)?.[1]);
  const counted = texts.filter((x) => x.startsWith("Comparing")).join() === Array.from({ length: total }, (_, i) => `Comparing ${i + 1} of ${total}`).join();
  await png("smoke-export-result.png");
  const page = existsSync(join(site, "index.html")) ? readFileSync(join(site, "index.html"), "utf8") : "";
  const clean = page && !/<style|\sstyle=|data-name/.test(page) && page.includes('href="local.css"') && existsSync(join(site, "local.css")) && !existsSync(join(site, ".ydem"));
  click(await at("[data-export-dialog] [data-done]"));
  await until('!document.querySelector("[data-export-dialog]").open');
  const ok = JSON.stringify(items) === JSON.stringify(["New project…", "Open folder…", "Export…", "Organize…", "Show in folder"]) && asked.title === `Export ${basename(root)}` && asked.to === site &&
    /^(\d+) of \1 frames match the design$/.test(status) && counted && clean && readFileSync(join(root, "index.html"), "utf8") === before;
  console.log(`export: menu ${JSON.stringify(items)} · "${asked.title}" → ${asked.to} · ${texts.length} labels (${texts[0]} … ${texts.at(-1)}) · "${status}" · site ${clean ? "plain (no <style>, style=\"\", data-name; local.css)" : "WRONG"} · the folder ${readFileSync(join(root, "index.html"), "utf8") === before ? "as it was" : "CHANGED"} · ${ok ? "ok" : "WRONG"}`);
  rmSync(site, { recursive: true, force: true });

  // Export of the selection (step 2): the Cards section of sobre.html at 1440, the Export section
  // of Design: + gives PNG 1x; a 2nd row as PDF, a 3rd as PNG 2x; Export cards writes
  // cards-1440.png (the section's box), cards-1440.pdf (text as text) and cards-1440@2x.png.
  const SRC = 'fs.find(({ f }) => f.dataset.src === "sobre.html" && f.dataset.width === "1440" && !f.nextElementSibling?.matches("iframe"))';
  // The panel may still show the previous selection's Export section: wait for the new one, or
  // the click on + lands on the empty panel between the two.
  await js('window.oldExport = document.querySelector("[data-export-add]")');
  click(await frames(`(({ f, d }) => { const r = f.getBoundingClientRect(), z = r.width / f.dataset.width, b = d.querySelector('[data-name="Cards"]').getBoundingClientRect();
    return { x: Math.round(r.left + (b.left + 8) * z), y: Math.round(r.top + (b.top + 8) * z) }; })(${SRC})`), 1, ["control"]);
  await until('((b) => b && b !== window.oldExport)(document.querySelector("[data-export-add]"))');
  const box = JSON.parse(await js('document.querySelector("[data-selection]").dataset.selection')).box;
  const shots = join(t.out, "export-shots");
  rmSync(shots, { recursive: true, force: true });
  mkdirSync(shots);
  process.env.TEST_EXPORT_TO = shots;
  for (let i = 1; i <= 3; i++) {
    click(await at("[data-export-add]"));
    await until(`document.querySelectorAll("[data-export-row]").length === ${i}`);
  }
  const pick = (row, label, value) => js(`(() => { const s = document.querySelector('[data-export-row="${row}"] select[aria-label="${label}"]'); s.value = "${value}"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  await pick(1, "Format", "pdf");
  await pick(2, "Scale", "2");
  const svgOff = await js('document.querySelector(\'[data-export-row="0"] option[value="svg"]\').disabled');
  await js('document.querySelector("[data-export-go]").scrollIntoView({ block: "nearest" })');
  const wide = await js('(() => { const p = document.querySelector(".style"); return p.scrollWidth - p.clientWidth; })()');
  await png("smoke-export-section.png");
  const go = await text("[data-export-go]");
  click(await at("[data-export-go]"));
  await until('document.querySelector("[data-export-note]")', 60000);
  const said = await text("[data-export-note]");
  delete process.env.TEST_EXPORT_TO;
  const files = readdirSync(shots).sort();
  // From the PNG's header: nativeImage reads @2x in a name as a scale.
  const size = (f) => { const b = readFileSync(join(shots, f)); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
  const [one, two] = [size("cards-1440.png"), size("cards-1440@2x.png")];
  const pdf = readFileSync(join(shots, "cards-1440.pdf"), "latin1");
  const media = pdf.match(/\/MediaBox \[([^\]]*)\]/)?.[1].split(" ").map(Number);
  const shotOk = go === "Export cards" && svgOff && JSON.stringify(files) === '["cards-1440.pdf","cards-1440.png","cards-1440@2x.png"]' && said.startsWith("3 files in ") &&
    Math.abs(one.width - box[2]) <= 1 && Math.abs(one.height - box[3]) <= 1 && two.width === one.width * 2 && media && Math.abs((media[2] - media[0]) / 0.75 - box[2]) <= 1 && wide === 0;
  console.log(`export: selection section[Cards] ${box[2]}×${box[3]} · "${go}" (SVG ${svgOff ? "off" : "ON"}) → "${said}" · ${JSON.stringify(files)} · png ${one.width}×${one.height}, @2x ${two.width}×${two.height}, pdf box ${media?.join(" ")} · panel ${wide ? `${wide} px too wide` : "fits"} · ${shotOk ? "ok" : "WRONG"}`);
  if (!ok || !shotOk) return 1;
}
