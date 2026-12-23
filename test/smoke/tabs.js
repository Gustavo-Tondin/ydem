// gesture · --tabs
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { wait } from "./helpers.js";

export default async function tabsGestures(t) {
  // The window's tabs (P1b 3): a second folder opens in a tab in front, on a server of its own, the
  // first one hidden; a click on a tab and Ctrl+Tab switch; Home lists the folders opened, the last
  // first, and a click opens one; the × and Ctrl+W close a tab, its server with it, and the
  // neighbour comes to the front; the last one closed leaves Home. Each card of
  // Home has its picture; New project makes a folder in the format, open on its design canvas; Remove
  // from list takes a card off and leaves the folder. The first tab is the smoke's: it stays.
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
  await until(() => js('[...document.querySelectorAll("[data-recent] img")].filter((i) => i.naturalWidth === 576 && i.naturalHeight === 360).length === 3'), "a picture on each card");
  check(true, "a picture 576 × 360 on each of the three cards");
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
  // New project (Home's button; the dialog answered), then its card off the list.
  const made = join(out, `novo-${Date.now()}`);
  process.env.TEST_NEW_PROJECT = made;
  await click("[data-home]"), await atHome();
  await click("[data-new-project]");
  await until(() => tabs.find(made) && web() === tabs.find(made).web, "the new project in front");
  await until(() => js('document.querySelector(".canvas")?.dataset.canvas'), "its canvas");
  const shownCanvas = await js('document.querySelector(".canvas").dataset.canvas');
  check(lint(made).length === 0 && shownCanvas.endsWith("/design/screens.html"), `New project → ${readdirSync(made).join(" ")}, ${lint(made).length} problems, open on ${shownCanvas}`);
  await png("smoke-novo.png");
  await tabs.close(tabs.find(made));
  await click("[data-home]"), await atHome();
  const card = `[data-recent="${made}"]`;
  await until(() => js(`!!document.querySelector('${card}')`), "its card");
  // Its page still empty, the picture is the frame drawn on its design canvas, upright.
  const screens = join(made, shownCanvas);
  writeFileSync(screens, readFileSync(screens, "utf8").replace("<body>", '<body>\n<div data-name="Phone"><style>@scope { :scope { position: absolute; left: 700px; top: 90px; width: 390px; height: 844px; container-type: size; contain: layout; background-color: #cf2d8e; } }</style><p data-name="Hi">Hi</p></div>'));
  await click(`[data-recent="${root}"]`), await front(project);
  await click("[data-home]"), await atHome();
  await until(() => js(`document.querySelector('${card} img')?.naturalHeight === 480`), "the frame's picture");
  check(lint(made).length === 0, `an empty page, a frame drawn → the frame's picture, ${await js(`(({ naturalWidth: w, naturalHeight: h }) => w + " × " + h)(document.querySelector('${card} img'))`)}`);
  await click(`article:has(${card}) [data-more]`, true);
  await until(() => js('document.querySelector(".home__menu").matches(":popover-open")'), "its menu");
  await png("smoke-home-menu.png");
  await click("[data-remove]");
  await until(() => js(`!document.querySelector('${card}')`), "the card gone");
  check(existsSync(join(made, "index.html")) && !(await recents()).includes(made), "Remove from list → the card gone, the folder kept");
  await click(`[data-recent="${root}"]`), await front(project);
  console.log(`tabs: ${ok ? "ok" : "WRONG"}`);
  return ok ? 0 : 1;
}
