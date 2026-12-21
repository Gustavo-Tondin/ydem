// Values as the panels show and type them: a variable by its name, a computed value rounded, a mode's
// name, an error without Electron's wrapper. Read by the style panel, Layers, Assets and the tables.

// A variable shows by its name, var(--x) as x (D3); `isName(x)` says whether x is a variable here,
// so x typed is written as var(--x) and auto stays auto (D7). --x typed is var(--x) always.
export const shown = (v) => v.replace(/^var\(--([\w-]+)\)$/, "$1");
export const variable = (v) => /^var\(--[\w-]+\)$/.test(v);
export const css = (t, isName = () => false) => (/^--[\w-]+$/.test(t) ? `var(${t})` : /^[a-z_][\w-]*$/i.test(t) && isName(t) ? `var(--${t})` : t);
// Computed value as a hint, px dropped and rounded: "96", "0 0 16".
export const round = (c) => c?.replace(/(-?[\d.]+)px/g, (_, n) => Math.round(n)) ?? "";
export const hint = (c, v) => (v && c !== v ? round(c) : ""); // beside a value; an empty field shows the computed one anyway
// Top-level words of a value: "clamp(1rem, 2vw, 3rem) 2rem" → 2 parts.
export const parts = (v) => v.match(/(?:[^\s(]+|\((?:[^()]|\([^()]*\))*\))+/g) ?? [];
export const isVar = (name) => name.startsWith("--");
// A mode's name as the UI shows it (D20): "escuro" → "Escuro"; the unnamed default, "Default".
export const modeName = (m) => (m ? m[0].toUpperCase() + m.slice(1).replace(/-/g, " ") : "Default");
// A token as a change to it is announced: "color-accent", "color-surface · Escuro".
export const tokenName = (t) => [shown(`var(${t.name})`), !t.base && modeName(t.mode)].filter(Boolean).join(" · ");
// A Style in one line, as its list rows show it: "Georgia · 600 · 1.25rem · 1.2".
export const summary = (st) => st.decls.map((d) => shown(d.value)).join(" · ");
export const clean = (m) => m.replace(/^Error invoking remote method '[^']+': (Error: )?/, "");
