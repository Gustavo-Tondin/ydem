// gesture · --edit
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { wait } from "./helpers.js";

export default async function edit(t) {
  const { edit, frames, js, list, out, painted, png, root, selected, settled, show, until, win } = t;

  await settled(); // a wave the flag before left crossing would be judged as a frame "between"
  // Frames that scroll inside go to the middle, to check a reload keeps the scroll.
  await frames('(fs.forEach(({ f, w, d }) => f.dataset.scrolls === "true" && w.scrollTo(0, (d.documentElement.scrollHeight - w.innerHeight) / 2)), fs.forEach(({ w }) => (w.__smoke = 1)))');
  const before = await frames("fs.map(({ f, w }) => ({ v: f.dataset.version, y: w.scrollY }))");
  const url = new URL(edit, "http://x/project/").pathname;
  const affected = await frames(`fs.map(({ f, w }) => f.dataset.src === ${JSON.stringify(edit)} ||
    w.performance.getEntriesByType("resource").some((r) => new URL(r.name).pathname === ${JSON.stringify(url)}))`);
  await png("smoke-antes.png");

  const file = join(root, edit);
  const src = readFileSync(file, "utf8");
  let changed = edit.endsWith(".css") ? src.replace(/#[0-9a-f]{6}\b/i, "#3b5bdb") : src;
  if (changed === src) changed += edit.endsWith(".css") ? "\n/* smoke */\n" : "\n<!-- smoke -->\n";

  // Every frame the compositor paints (offscreen only) from just before the write until it
  // settles: each one must look like the image before or the image after, never between.
  // The wave over a changing frame is on purpose: hidden while paints are judged.
  const shots = [];
  const shoot = (_e, _dirty, image) => shots.push(image);
  await js('document.head.insertAdjacentHTML("beforeend", "<style id=smoke-nowave>.frame__wave { visibility: hidden; }</style>")');
  if (!show) win.webContents.on("paint", shoot), win.webContents.invalidate(), await painted();

  const t0 = performance.now();
  writeFileSync(file, changed);
  const v = JSON.stringify(before.map((b) => b.v));
  await until(`fs.every(({ f }, i) => !${JSON.stringify(affected)}[i] || f.dataset.version !== ${v}[i])`);
  const ms = Math.round(performance.now() - t0);
  const busy = await frames('fs.map(({ f }) => "busy" in f.dataset)');
  await wait(600); // time for a wrong frame to reload too, and for late fonts and images
  await png("smoke-depois.png");

  // Judged per page frame (frames switching at different moments is not a flash). "Looks
  // like" = at most 0.5% of the pixels off by more than 8/255: Chromium re-rasters a fresh
  // inner scroller for a few frames (≤ 0.2%, faint edges), which nobody sees as a flash.
  let between = 0;
  let settle = 0;
  if (!show) {
    win.webContents.invalidate();
    await painted();
    win.webContents.off("paint", shoot);
    const rects = await frames(`fs.map(({ f }) => { const r = f.getBoundingClientRect(), c = f.closest(".canvas").getBoundingClientRect();
      const x = Math.max(r.left, c.left), y = Math.max(r.top, c.top);
      return { x: Math.ceil(x), y: Math.ceil(y), width: Math.floor(Math.min(r.right, c.right) - x), height: Math.floor(Math.min(r.bottom, c.bottom) - y) }; })`);
    const off = (a, b) => {
      let n = 0;
      for (let p = 0; p < a.length; p += 4) n += Math.abs(a[p] - b[p]) > 8 || Math.abs(a[p + 1] - b[p + 1]) > 8 || Math.abs(a[p + 2] - b[p + 2]) > 8;
      return n / (a.length / 4);
    };
    rects.forEach((rect, i) => {
      if (rect.width < 1 || rect.height < 1) return;
      const crops = shots.map((s) => s.crop(rect));
      const [first, last] = [crops[0].toBitmap(), crops.at(-1).toBitmap()];
      for (const crop of crops) {
        const b = crop.toBitmap();
        if (b.equals(first) || b.equals(last)) continue;
        const worst = Math.min(off(b, first), off(b, last));
        if (worst <= 0.005) { settle = Math.max(settle, worst); continue; }
        if (++between <= 3) writeFileSync(join(out, `smoke-entre-${between}.png`), crop.toPNG());
        console.log(`  ${list[i].src}@${list[i].width}: frame between before and after · ${(worst * 100).toFixed(1)}% px off`);
      }
    });
    console.log(`paint: ${shots.length} frames · ${between} page frames between before and after${between ? " (smoke-entre-*.png)" : ""}${settle ? ` · settling ≤ ${(settle * 100).toFixed(2)}% px` : ""}`);
  }

  const after = await frames("fs.map(({ f, w }) => ({ v: f.dataset.version, how: f.dataset.how, y: w.scrollY, reloaded: w.__smoke !== 1 }))");
  const css = edit.endsWith(".css");
  let ok = ms < 1000 && between === 0;
  after.forEach((a, i) => {
    const hit = affected[i];
    const good = hit
      ? a.reloaded === !css && (css || Math.abs(a.y - before[i].y) < 1)
      : a.v === before[i].v && !a.reloaded;
    ok &&= good;
    if (hit || !good) console.log(`  ${list[i].src}@${list[i].width}: ${hit ? `how=${a.how} · reloaded=${a.reloaded} · scrollY ${before[i].y} -> ${a.y}` : "touched, should not be"}`);
  });
  // The wave marks exactly the affected frames, ends on its own, and shows (smoke-onda.png).
  const waved = busy.every((b, i) => b === affected[i]);
  let ended = true;
  await until('fs.every(({ f }) => !("busy" in f.dataset))').catch(() => (ended = false));
  await js('document.getElementById("smoke-nowave").remove()');
  // The selection as the flags before left it (each may pick its own), held over the write below.
  const held = await selected();
  writeFileSync(file, src);
  await until('fs.some(({ f }) => "busy" in f.dataset)');
  await wait(500);
  await png("smoke-onda.png");
  // The selection is a path in memory: it survives a reload of its page.
  const kept2 = !!held && (await selected())?.selector === held.selector;
  console.log(`selection after the change: ${kept2 ? `still ${held.label}` : `LOST (${JSON.stringify(await selected())}, was ${held?.label})`}`);
  ok &&= waved && ended && kept2;
  console.log(`wave: ${waved ? "on the affected frames only" : `wrong frames ${JSON.stringify(busy)}`} · ${ended ? "ended" : "did not end in 5 s"}`);
  console.log(`edit: ${edit} · ${ms} ms · ${affected.filter(Boolean).length}/${list.length} frames affected · ${ok ? "ok" : "FAIL"}`);
  return ok ? 0 : 1;
}
