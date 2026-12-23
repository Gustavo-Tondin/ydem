// gesture · --tabs
import { cpSync, existsSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { wait } from "./helpers.js";

export default async function tabsGestures(t) {
  // The window's tabs (P1b 3): a second folder opens in a tab in front, on a server of its own, the
  // first one hidden; a click on a tab and Ctrl+Tab switch; Home lists the folders opened, the last
  // first, and a click opens one; the × and Ctrl+W close a tab, its server with it, and the
  // neighbour comes to the front; the last one closed leaves Home. The first tab is the smoke's: it stays.
  const { tabs, root, original, out, project } = t;
  let ok = true;
  const check = (good, line) => (console.log(`  ${line} · ${good ? "ok" : "WRONG"}`), (ok &&= !!good));
  const views = () => project.win.contentView.children;
  const web = () => views().findLast((v) => v.getVisible())?.webContents;
  const shown = () => views().filter((v) => v.getVisible()).length;
  const until = async (f, what) => { for (const t0 = Date.now(); !(await f()); await wait(20)) if (Date.now() - t0 > 8000) throw new Error(`--tabs: timeout waiting for ${what}; in front "${project.win.getTitle()}"`); };
  const js = (code) => web().executeJavaScript(code);
  const click = async (q, hover) => {
    const p = await js(`(() => { const r = document.querySelector(${JSON.stringify(q)}).getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
    const w = web();
    if (hover) w.sendInputEvent({ type: "mouseMove", ...p }), await wait(200);
    for (const type of ["mouseDown", "mouseUp"]) w.sendInputEvent({ type, ...p, button: "left", clickCount: 1 });
  };
  const key = (keyCode, ...modifiers) => web().sendInputEvent({ type: "keyDown", keyCode, modifiers: ["control", ...modifiers] });
  const bar = () => js('[...document.querySelectorAll("[data-tab]")].map((e) => e.textContent.trim() + (e.classList.contains("is-here") ? "*" : "")).join(" ")');
  const png = async (name) => (await wait(200), writeFileSync(join(out, name), (await web().capturePage()).toPNG()), console.log(`png: ${join(out, name)}`));
  const front = (p) => until(async () => web() === p.web && (await js('document.querySelector("[data-tab].is-here")?.dataset.tab')) === p.root, `${basename(p.root)} in front`);
  const atHome = () => until(() => web()?.getURL().endsWith("#home"), "Home");

  const a = basename(root), dirs = ["tabs-b", "tabs-c"].map((n) => join(out, n));
  for (const d of dirs) if (!existsSync(d)) cpSync(original, d, { recursive: true });
  const [b, c] = [await tabs.open(dirs[0]), await tabs.open(dirs[1])];
  await until(async () => (await bar()) === `${a} tabs-b tabs-c*`, "three tabs on the bar").catch(() => {});
  check(web() === c.web && shown() === 1 && new Set([project.port, b.port, c.port]).size === 3 && (await bar()) === `${a} tabs-b tabs-c*`, `two folders more → "${await bar()}", ${shown()} view shown, ports ${[project.port, b.port, c.port].join(" ")}`);
  await png("smoke-abas.png");
  await click(`[data-tab="${dirs[0]}"] .titlebar__name`);
  await front(b);
  check((await bar()) === `${a} tabs-b* tabs-c`, `click on the 2nd tab → "${await bar()}", title "${project.win.getTitle()}"`);
  key("Tab"), await front(c);
  key("Tab"), await atHome();
  key("Tab", "shift"), await front(c);
  await click("[data-home]"), await atHome();
  await until(() => js('document.querySelectorAll("[data-recent]").length >= 3'), "the recents");
  const recents = () => js('[...document.querySelectorAll("[data-recent]")].map((e) => e.dataset.recent).join("|")');
  check((await recents()).startsWith(`${dirs[1]}|${dirs[0]}`), `Ctrl+Tab goes around by Home and back · the recents, the last first`);
  await png("smoke-home.png");
  await click(`[data-recent="${root}"]`), await front(project);
  check(tabs.projects.length === 3, `a recent already open → its tab, ${tabs.projects.length} tabs`);
  await click(`[data-tab="${dirs[0]}"] .titlebar__close`, true);
  await until(() => tabs.projects.length === 2, "the 2nd tab closed");
  const gone = await fetch(`http://127.0.0.1:${b.port}/`).then(() => false, () => true);
  check(web() === project.web && gone && (await bar()) === `${a}* tabs-c`, `× on a tab behind → "${await bar()}", its server ${gone ? "closed" : "STILL UP"}`);
  key("Tab"), await front(c);
  key("W"), await front(project);
  check(tabs.projects.length === 1 && shown() === 1, `Ctrl+W → its neighbour in front`);
  await click("[data-home]"), await atHome();
  await click(`[data-recent="${dirs[1]}"]`);
  await until(() => tabs.projects.length === 2 && web() === tabs.projects[1].web, "the closed folder opened again");
  check(await js('!!document.querySelector(".canvas")'), "a closed folder opens again from Home");
  await tabs.close(tabs.projects[1]);
  await front(project);
  console.log(`tabs: ${ok ? "ok" : "WRONG"}`);
  return ok ? 0 : 1;
}
