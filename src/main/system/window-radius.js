import { readAt } from "../../core/kit/index.js";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

// Corner radius (px) the compositor gives every window, or null when unknown. Only niri says it,
// in its config: the last `geometry-corner-radius` of a `window-rule` with no `match` (the first
// value when it has four), following `include "…"` in order.
export function windowRadius(env = process.env, read = (p) => readAt(p, "utf8")) {
  if (!env.NIRI_SOCKET && !/niri/i.test(env.XDG_CURRENT_DESKTOP ?? "")) return null;
  const file = env.NIRI_CONFIG || join(env.XDG_CONFIG_HOME || join(homedir(), ".config"), "niri", "config.kdl");
  try {
    return niriRadius(file, read);
  } catch {
    return null; // no readable config: the compositor's default is not ours to guess
  }
}

// The radius set by the niri config at `file` (and what it includes), or null.
export function niriRadius(file, read, seen = new Set()) {
  if (seen.has(file)) return null;
  seen.add(file);
  const text = read(file).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  let radius = null;
  // Top-level nodes in order: the includes between blocks, then each block by its name.
  for (let i = 0; i < text.length; ) {
    const open = text.indexOf("{", i) < 0 ? text.length : text.indexOf("{", i);
    const head = text.slice(i, open);
    for (const [, path] of head.matchAll(/^\s*include\s+"([^"]+)"/gm)) {
      const r = niriRadius(resolve(dirname(file), path), read, seen);
      if (r !== null) radius = r;
    }
    let depth = 0, end = open;
    for (; end < text.length; end++) if (text[end] === "{") depth++; else if (text[end] === "}" && --depth === 0) break;
    const body = text.slice(open + 1, end);
    const set = /(?:^|\s)geometry-corner-radius\s+([\d.]+)/.exec(body);
    if (head.trim().split(/\s+/).at(-1) === "window-rule" && !/(?:^|\s)match\b/.test(body) && set) radius = Number(set[1]);
    i = end + 1;
  }
  return radius;
}
