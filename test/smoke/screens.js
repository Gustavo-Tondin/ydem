// gesture · --screens
import { wait } from "./helpers.js";

export default async function screens(t) {
  const { click, js, pick, png, selected, send, tap, until } = t;
  // Plates (site-formato): one per <section> of the main canvas, each bar ≤ 768 (the primary its
  // width alone) and never wider than its frame, what it covers on the active one only; a press on a bar selects that frame's <body> and blacks its bar; Single shows one
  // width per plate (the one picked there, the source at first), a hidden width's layer row
  // brings it in; Side by side all again; a plate's fold button keeps only its source.
  const state = () => js(`JSON.stringify({
    plates: [...document.querySelectorAll(".plate")].map((p) => p.querySelector(".plate__head").textContent.replace(/\\s+/g, " ").trim()),
    frames: [...document.querySelectorAll(".canvas iframe")].map((f) => \`\${f.dataset.src}@\${f.dataset.width}\`).filter((v, i, a) => a.indexOf(v) === i),
    source: [...document.querySelectorAll(".frame__bar.is-source")].map((e) => e.closest(".frame").querySelector("iframe").dataset.width),
    marks: [...document.querySelectorAll(".frame")].filter((f) => f.querySelector("iframe")?.dataset.src === "index.html").map((f) => f.querySelector(".frame__bar b").textContent),
    spans: [...document.querySelectorAll(".frame__span")].map((e) => e.textContent),
    wide: [...document.querySelectorAll(".frame")].filter((f) => f.querySelector(".frame__bar").offsetWidth !== f.offsetWidth).length,
    rows: [...document.querySelectorAll(".layers__row--breakpoint")].map((r) => r.querySelector(".layers__end").textContent),
    active: [...document.querySelectorAll(".frame__bar.is-active")].map((b) => b.closest(".frame").querySelector("iframe").dataset.src + "@" + b.closest(".frame").querySelector("iframe").dataset.width),
  })`).then(JSON.parse);
  const ready = () => until('fs.every(({ d }) => d?.readyState === "complete" && d.body)');
  const center = (q, dx = 12) => js(`(() => { const e = ${q}; if (!e) return null; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + Math.min(r.width / 2, ${dx})), y: Math.round(r.top + r.height / 2) }; })()`);
  const bar = (src, w) => center(`[...document.querySelectorAll(".frame")].find((f) => f.querySelector('iframe[data-src="${src}"][data-width="${w}"]'))?.querySelector(".frame__bar")`);
  send({ type: "keyDown", keyCode: "F" });
  await wait(100);
  const all = await state();
  const want = ["1440", "≤ 1024", "≤ 768", "≤ 540", "≤ 360"];
  click(await bar("index.html", 768));
  await wait(150);
  const byBar = await selected();
  const after = await state();
  await png("smoke-telas-lado.png");
  await tap('.dock__view[aria-label="Single"]');
  await ready();
  const single = await state();
  await png("smoke-telas-single.png");
  click(await center('document.querySelector(\'.layers[data-key^="sobre.html|360|"] .layers__row--breakpoint\')', 60)); // past the caret
  await until('fs.some(({ f, d }) => f.dataset.src === "sobre.html" && f.dataset.width === "360" && d?.readyState === "complete" && d.body)');
  await wait(300);
  const viaRow = [await state(), await selected()];
  await tap('.dock__view[aria-label="Side by side"]');
  await ready();
  const back = await state();
  await tap('.plate[data-section="0"] .plate__fold');
  const folded = await state();
  await tap('.plate[data-section="0"] .plate__fold');
  await ready();
  const unfolded = await state();
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const ok = same(all.plates, ["index.html", "sobre.html"]) && all.frames.length === 10 && same(all.source, ["1440", "1440"]) && same(all.marks, want) && same(all.rows, [...want, ...want]) && !all.wide
    && byBar?.label.startsWith("body") && byBar.page === "index.html" && byBar.width === 768 && same(after.active, ["index.html@768"]) && same(after.spans, ["541–768"])
    && same(single.frames, ["index.html@768", "sobre.html@1440"]) && same(single.plates, ["index.html +4 breakpoints", "sobre.html +4 breakpoints"])
    && same(viaRow[0].frames, ["index.html@768", "sobre.html@360"]) && viaRow[1]?.page === "sobre.html" && viaRow[1].width === 360 && viaRow[1].label.startsWith("body")
    && back.frames.length === 10 && same(folded.frames.filter((f) => f.startsWith("index")), ["index.html@1440"]) && folded.plates[0] === "index.html +4 breakpoints" && unfolded.frames.length === 10;
  console.log(`screens: plates ${all.plates.join(" · ")} · ${all.frames.length} frames · primary ${all.source.join(" ")} · index bars ${all.marks.join(" | ")} · ${all.wide} bars wider than their frame · layer rows ${same(all.rows, [...want, ...want]) ? "the same" : `WRONG ${all.rows}`}`);
  console.log(`  bar index@768 → ${byBar?.label} in ${byBar?.page}@${byBar?.width}, active ${after.active} covers ${after.spans} · Single → ${single.frames.join(" ")} (${single.plates.join(" · ")}) · row sobre 360 → ${viaRow[0].frames.join(" ")}, selected ${viaRow[1]?.label} @${viaRow[1]?.width}`);
  console.log(`  Side by side → ${back.frames.length} frames · fold index → ${folded.frames.filter((f) => f.startsWith("index")).join(" ")} ("${folded.plates[0]}") · unfold → ${unfolded.frames.length} frames · ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
  await pick(); // the selection the next steps start from, its frame the only one open in the layers
  await tap('.panel__action[aria-label="Collapse all"]');
}
