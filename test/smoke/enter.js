// gesture · --enter
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { wait } from "./helpers.js";

export default async function enter(t) {
  // A child with its parent's box (P7: the icon-btn in the top-bar__more): the lead of the Hero in
  // a <div> "Pai" of the same box (fit-content). A fast series of clicks on it goes in to Pai, one more click of
  // the series to the lead "Filho" (it is no stop of the first click, which skips it); a new
  // single click on it keeps it; Esc goes back to Pai.
  const { frames, selected, send, until } = t;
  await t.fresh((root) => {
    const file = join(root, "index.html");
    const page = readFileSync(file, "utf8").replace(/(<p class="lead">.*?<\/p>)/, (p) => `<div data-name="Pai"><style>@scope { :scope { width: fit-content; } }</style>${p.replace('class="lead"', 'class="lead" data-name="Filho"')}</div>`);
    writeFileSync(file, page);
  });
  const frame = `fs.find(({ f }) => f.dataset.src === "index.html" && f.dataset.width === "1440")`;
  await until(`${frame}?.d.querySelector('[data-name="Filho"]')`, 10000);
  await t.settled();
  const at = await frames(`(({ f, d }) => { const c = d.querySelector('[data-name="Filho"]'), p = c.parentElement, r = f.getBoundingClientRect(), z = r.width / f.dataset.width;
    const [a, b] = [c, p].map((e) => e.getBoundingClientRect());
    const same = ["left", "top", "right", "bottom"].every((k) => Math.abs(a[k] - b[k]) < 0.5);
    return { x: Math.round(r.left + (a.left + a.width / 2) * z), y: Math.round(r.top + (a.top + a.height / 2) * z), same };
  })(${frame})`);
  const press = async (c) => {
    send({ type: "mouseDown", x: at.x, y: at.y, button: "left", clickCount: c });
    send({ type: "mouseUp", x: at.x, y: at.y, button: "left", clickCount: c });
    await wait(30);
    return (await selected())?.label ?? "nothing";
  };
  const chain = [];
  let c = 1;
  for (; c <= 12 && !chain.at(-1)?.startsWith("div"); c++) chain.push(await press(c));
  const pai = chain.at(-1)?.startsWith("div");
  const filho = await press(c);
  const kept = await press(1);
  send({ type: "keyDown", keyCode: "Escape" });
  await until('JSON.parse(document.querySelector("[data-selection]")?.dataset.selection ?? "null")?.label.startsWith("div")', 2000).catch(() => {});
  const up = (await selected())?.label ?? "nothing";
  const ok = at.same && pai && filho.startsWith("p") && kept.startsWith("p") && up.startsWith("div");
  console.log(`enter: Pai and Filho ${at.same ? "same box" : "DIFFERENT BOXES"} · series ${chain.join(" → ")} → ${filho} · a new click → ${kept} · Esc → ${up} · ${ok ? "ok" : "FAIL"}`);
  if (!ok) return 1;
}
