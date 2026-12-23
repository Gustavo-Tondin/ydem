// model · --updates
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { wait } from "./helpers.js";

export default async function updatesNotice(t) {
  // A newer version told on the title bar (P1b 5, D8), with an engine of the smoke's in place of
  // electron-updater (`t.engine`: `answer`, `fails`, `asked`; no network): asked once a day and not
  // at all when off, Update downloads, Restart swaps, Not now puts it away, a failure is said; the
  // menu's setting is written to settings.json.
  const { project, updates, engine, userData, out } = t;
  const web = project.web, file = join(userData, "settings.json");
  let ok = true;
  const check = (good, line) => (console.log(`  ${line} · ${good ? "ok" : "WRONG"}`), (ok &&= !!good));
  const js = (code) => web.executeJavaScript(code);
  const settings = () => JSON.parse(readFileSync(file, "utf8"));
  const bar = () => js('document.querySelector("[data-update]")?.innerText.replace(/\\s+/g, " ").trim() ?? ""');
  const says = async (text) => { for (const t0 = Date.now(); (await bar()) !== text; await wait(20)) if (Date.now() - t0 > 4000) return check(false, `the bar says "${await bar()}", not "${text}"`); check(true, `the bar: "${text}"`); };
  const click = (q) => js(`document.querySelector(${JSON.stringify(q)}).click()`);
  const png = async (name) => (await wait(200), writeFileSync(join(out, name), (await web.capturePage()).toPNG()), console.log(`png: ${join(out, name)}`));
  rmSync(file, { force: true });

  engine.fails = true;
  await updates.check();
  check(engine.asked === 1 && !(await bar()) && updates.state().found === null, "no network → nothing said, nothing kept");
  engine.fails = false, engine.answer = null;
  await updates.check(), await updates.check();
  check(engine.asked === 2 && Date.now() - settings().checked < 5000, "no newer version → asked again only a day later");
  writeFileSync(file, JSON.stringify({ checked: Date.now() - 25 * 3600e3 }));
  engine.answer = "9.8.7";
  await updates.check();
  await says("9.8.7 available Update Not now");
  await png("smoke-update.png");
  await click("[data-update-later]"), await says("");
  await updates.check();
  check(engine.asked === 3 && !(await bar()), "Not now → quiet for the day");

  await js('document.getElementById("folder-menu").showPopover()');
  check((await js('document.querySelector("[data-version]").textContent')).endsWith(updates.state().version), `the menu says the version, ${updates.state().version}`);
  await png("smoke-update-menu.png");
  await click("[data-daily]");
  for (let i = 0; i < 100 && settings().updates !== false; i++) await wait(20);
  writeFileSync(file, JSON.stringify({ updates: false }));
  await updates.check();
  check(engine.asked === 3 && (await js('document.querySelector("[data-daily]").ariaChecked')) === "false", "the setting off → written, never asked");
  await click("[data-daily]");
  await says("9.8.7 available Update Not now");
  check(engine.asked === 4 && settings().updates === true, "on again → asked at once");
  await js('document.getElementById("folder-menu").hidePopover()');

  engine.fails = true;
  await click("[data-update-run]"), await says("Update failed Try again Not now");
  engine.fails = false;
  await click("[data-update-run]"), await says("Downloading 42%");
  engine.finish(), await says("9.8.7 ready Restart Not now");
  await png("smoke-update-ready.png");
  await click("[data-update-run]"), await says("Update failed Try again Not now");
  check(engine.swapped === 1 && engine.listenerCount("error") === 0, "Restart → the swap, refused by the folder, is said");
  await click("[data-update-later]"), await says("");
  console.log(`updates: ${ok ? "ok" : "WRONG"}`);
  return ok ? 0 : 1;
}
