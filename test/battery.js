// Every smoke flag at once: one `vite build`, then the flags of test/smoke/flags.js over parallel
// electron processes (X11 with no display): site-formato split into --jobs of them, longest
// module first, each to the lightest (each process pays the app start and the steps before the
// modules once, ~10 s); one process per other fixture and the MCP client beside them; then, alone,
// --clip (the clipboard is the machine's), site-formato-mobile (--source: it hung 12 to 40 min at
// the start among the others, never alone) and --fps, since it measures speed. A process past 8 min is killed and fails, as one with a module failed or not run. --quick: the steps before the modules, the critical path's
// flags and the MCP client. Summary in <out>/summary.txt and on stdout, a log per process; exits 1
// if anything failed.
// Usage: node test/battery.js --out <dir> [--jobs N, default 4, 2 with --quick] [--quick]
import electron from "electron";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { early, fixture, late } from "./smoke/flags.js";

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
if (!opt("--out")) throw new Error("usage: battery --out <dir> [--jobs 4] [--quick]");
const out = resolve(process.env.INIT_CWD ?? ".", opt("--out"));
const root = fileURLToPath(new URL("..", import.meta.url));
const quick = args.includes("--quick");

// Seconds each module took alone, the steps before it taken out (medians of 6 batteries, 0.116.x);
// a flag not here counts 30.
const cost = { "--multi": 69, "--panel": 48, "--fill": 45, "--variants": 43, "--page": 40, "--nudge": 32, "--styles": 30, "--layout": 29,
  "--read": 28, "--breakpoints": 28, "--hide": 28, "--tokens": 27, "--design": 27, "--canvases": 26, "--bp": 22, "--arrange": 21, "--drag": 21,
  "--instances": 21, "--source": 20, "--image": 18, "--library": 18, "--modes": 18, "--drawing": 18, "--frames": 18, "--clip": 18, "--token-field": 15,
  "--resize": 14, "--edge": 13, "--handles": 12, "--commands": 11, "--colors": 10, "--picker": 25, "--components": 10, "--insert": 8, "--tag": 8, "--export": 8,
  "--organize": 8, "--variant": 8, "--field-menu": 7, "--move": 6, "--guides": 6, "--panels": 6, "--rename": 5, "--order": 4, "--edit": 4,
  "--tabs": 12, "--updates": 3, "--screens": 2, "--code": 2, "--enter": 2 };
const critical = ["--panel", "--insert", "--commands", "--components", "--export", "--edit", "--drawing"];
const flags = quick ? critical : [...early, ...late, "--edit"].filter((f) => f !== "--fps");
// --panel runs as --undo (the same module, and Ctrl+Z over it); --edit needs its file.
const argv = (f) => ({ "--panel": ["--undo"], "--edit": ["--edit", "index.html"] })[f] ?? [f];

const groups = Array.from({ length: Number(opt("--jobs", quick ? 2 : 4)) }, (_, i) => ({ name: `formato-${i + 1}`, fx: "site-formato", flags: [], s: 0 }));
for (const f of flags.filter((f) => !fixture[f]).toSorted((a, b) => (cost[b] ?? 30) - (cost[a] ?? 30))) {
  const g = groups.reduce((a, b) => (b.s < a.s ? b : a));
  g.flags.push(f), (g.s += cost[f] ?? 30);
}
for (const [fx, fs] of Object.entries(Object.groupBy(flags.filter((f) => fixture[f]), (f) => fixture[f]))) groups.push({ name: fx, fx, flags: fs.filter((f) => f !== "--clip") });
// --clip pastes what it copied: the clipboard is one for the whole machine, and --image and --code write on it.
if (flags.includes("--clip")) groups.push({ name: "clip", fx: fixture["--clip"], flags: ["--clip"], alone: true });

const env = { ...process.env, XDG_SESSION_TYPE: "x11", WAYLAND_DISPLAY: "" };
const exec = (name, cmd, argv) => new Promise((done) => {
  const t0 = Date.now(), log = openSync(join(out, `${name}.log`), "w");
  spawn(cmd, argv, { cwd: root, env, stdio: ["ignore", log, log], timeout: 8 * 60e3, killSignal: "SIGKILL" }) // a ready Electron quits SIGTERM with exit 0, after what holds it
    .on("close", (code, signal) => done({ name, code: code ?? signal, s: Math.round((Date.now() - t0) / 1000) }));
});
const smoke = (g) => exec(g.name, electron, ["test/smoke.js", `test/fixtures/${g.fx}`, "--out", join(out, g.name), ...g.flags.flatMap(argv)]);

mkdirSync(out, { recursive: true });
if (spawnSync(join(root, "node_modules/.bin/vite"), ["build", "--logLevel", "warn"], { cwd: root, stdio: "inherit" }).status) process.exit(1);
const t0 = Date.now();
const live = groups.filter((g) => g.flags.length);
const alone = (g) => g.alone || g.fx === "site-formato-mobile";
const runs = await Promise.all([...live.filter((g) => !alone(g)).map(smoke), exec("mcp-client", process.execPath, ["test/mcp-client.js", "test/fixtures/site-formato", "--out", join(out, "mcp")])]);
for (const g of live.filter(alone)) runs.push(await smoke(g));
if (!quick) live.push({ name: "fps", flags: ["--fps"] }), runs.push(await smoke({ name: "fps", fx: "site-formato", flags: ["--fps"] }));

// Per process: its exit and time, each failed module, the modules it never reached (the steps
// before them failed, or it crashed or timed out), the MCP client's FAIL, --fps's numbers and --drawing's pan and zoom.
const lines = [], bad = [];
for (const r of runs) {
  const log = readFileSync(join(out, `${r.name}.log`), "utf8");
  const done = new Map([...log.matchAll(/^smoke (--[\w-]+): (ok|FAIL) · ([\d.]+) s$/gm)].map((m) => [m[1], m[2]]));
  const fails = [...done].filter(([, v]) => v === "FAIL").map(([f]) => f);
  const missing = (live.find((g) => g.name === r.name)?.flags ?? []).filter((f) => !done.has(f));
  lines.push(`${r.name} · exit ${r.code} · ${r.s} s${done.size ? ` · ${done.size - fails.length} ok` : ""}`);
  if (fails.length) lines.push(`  FAIL ${fails.join(" ")}`);
  if (missing.length) lines.push(`  NOT RUN ${missing.join(" ")}`);
  lines.push(...log.split("\n").filter((l) => /^FAIL |^fps: |^drag[ :].*paints|^  pan \d+ paints/.test(l)).map((l) => `  ${l}`));
  if (r.code !== 0 || fails.length || missing.length) bad.push(r.name);
}
lines.push(`${bad.length ? `failed: ${bad.join(" ")}` : "all green"} · ${Math.round((Date.now() - t0) / 1000)} s after the build`);
writeFileSync(join(out, "summary.txt"), lines.join("\n") + "\n");
console.log(lines.join("\n"));
process.exit(bad.length ? 1 : 0);
