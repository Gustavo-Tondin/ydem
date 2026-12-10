// The author rules that match an element, highest priority first, and which declaration
// wins each property, from the DevTools Protocol. `dbg` is an attached webContents.debugger.
// Returns {count, groups}: `count` elements match (the first is shown); each group is
// {inherited, from, origin: "rule"|"own"|"style-attribute", conditions, selector, rule, where, decls} (`from`:
// the ancestor an inherited group is on, as `tag.classes`; `selector`
// = the parts that match, `rule` = the whole selector list, as css-edit finds it; "own": the
// `:scope` rule of an element's <style>@scope in a page of the project, `conditions` its @media) and each
// declaration {name, value, important, status: "wins"|"loses"|"partly"|"invalid", longhands, lost}, where
// `lost` lists [{by: group without decls, longhands}] for what does not win. A declaration
// that wins with var() also has `computed`: the element's computed value of that property.
// Inherited color and font come last, only the declarations that reach the element.
// `state` (the MCP's screenshot and rules): a pseudo-class (":hover") forced on the element first
// through the protocol, or a class (".is-open") put on in the DOM.
const INHERITED = /^(color|font(-.+)?|line-height)$/;

export async function matchedRules(dbg, selector, state = "") {
  const cdp = (method, params) => dbg.sendCommand(method, params);
  const sheets = new Map();
  const added = (e, method, p) => method === "CSS.styleSheetAdded" && sheets.set(p.header.styleSheetId, p.header);
  dbg.on("message", added);
  let nodeIds;
  try {
    nodeIds = await inState(dbg, selector, state); // CSS.enable announces the sheets already loaded
  } finally {
    dbg.off("message", added);
  }
  const m = await cdp("CSS.getMatchedStylesForNode", { nodeId: nodeIds[0] });

  // File relative to the project (full URL when from elsewhere) and 1-based line; an
  // inline <style> starts mid-file, and is the document's (its sourceURL is the <base>'s, the
  // project's root on a group page or a design canvas). Sheets built by script have no URL.
  const doc = (await cdp("Runtime.evaluate", { expression: "document.URL" })).result.value;
  const at = (id, range) => {
    const h = sheets.get(id), url = h?.isInline ? doc : h?.sourceURL;
    return url && range ? `${decodeURI(url.replace(/^http:\/\/127\.0\.0\.1:\d+\/project\//, ""))}:${h.startLine + range.startLine + 1}` : "";
  };
  // Groups in ascending priority: farthest ancestor first, the element's style attribute last.
  const groups = [];
  const add = (level, style, origin, conditions, selector, where, rule = null, from = "") => {
    const g = { level, origin, conditions, selector, where, rule, from };
    g.decls = style.cssProperties.filter((p) => p.range).map((p) => ({ ...p, level, group: g }));
    if (g.decls.length) groups.push(g);
  };
  const own = (level, { matchedCSSRules, inlineStyle }, from = "") => {
    for (const { rule, matchingSelectors } of matchedCSSRules) {
      if (rule.origin !== "regular") continue; // browser defaults: noise, and they never beat the author
      const sels = rule.selectorList.selectors;
      const where = at(rule.styleSheetId, sels[matchingSelectors[0]].range);
      // A format sheet's own @layer (@layer styles in styles.css, D24) says nothing: left out.
      const conds = [...(rule.media ?? []).map((c) => `@media ${c.text}`), ...(rule.containerQueries ?? []).map((c) => `@container ${c.text}`),
        ...(rule.supports ?? []).map((c) => `@supports ${c.text}`), ...(rule.layers ?? []).filter((c) => !where.startsWith(`${c.text}.css:`)).map((c) => `@layer ${c.text}`)];
      const origin = rule.selectorList.text === ":scope" && /^(?![a-z]+:)[^:]+\.html:\d+$/i.test(where) ? "own" : "rule";
      add(level, rule.style, origin, conds, [...new Set(matchingSelectors.map((i) => sels[i].text))].join(", "), where, rule.selectorList.text, from);
    }
    if (inlineStyle) add(level, inlineStyle, "style-attribute", [], null, "", null, from);
  };
  // One inherited entry per ancestor, the parent first: named when the counts agree.
  const { result: chain } = await cdp("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => { const out = []; for (let e = document.querySelector(${JSON.stringify(selector)}).parentElement; e; e = e.parentElement) out.push(e.tagName.toLowerCase() + [...e.classList].map((c) => "." + c).join("")); return out; })()`,
  });
  const ancestors = chain.value.length === m.inherited.length ? chain.value : [];
  for (let i = m.inherited.length - 1; i >= 0; i--) own(-1 - i, m.inherited[i], ancestors[i]); // nearest ancestor is [0]
  own(0, m);

  // Longhands of each property, from the browser itself: a shorthand set to `inherit`
  // expands to all of them (CDP leaves them out when the value has var()).
  const names = [...new Set(groups.flatMap((g) => g.decls.map((d) => d.name)))];
  const { result } = await cdp("Runtime.evaluate", {
    returnByValue: true,
    expression: `${JSON.stringify(names)}.map((n) => { const s = document.createElement("i").style; s.setProperty(n, "inherit"); return s.length ? [...s] : [n]; })`,
  });
  const longhands = Object.fromEntries(names.map((n, i) => [n, result.value[i]]));

  // Cascade, walking in ascending order: a later declaration wins unless the winner so far
  // is on a nearer element or is !important where this one is not.
  for (const g of groups) for (const d of g.decls) d.longhands = longhands[d.name].filter((l) => !d.level || INHERITED.test(l));
  const beats = (d, w) => (d.level !== w.level ? d.level > w.level : d.important || !w.important);
  const winner = {};
  for (const g of groups) for (const d of g.decls)
    if (d.parsedOk !== false && !d.disabled) for (const l of d.longhands) if (!winner[l] || beats(d, winner[l])) winner[l] = d;

  const ref = (g) => ({ inherited: g.level < 0, from: g.from, origin: g.origin, conditions: g.conditions, selector: g.selector, where: g.where });
  const shown = [];
  for (const g of groups.toReversed()) {
    const decls = [];
    for (const d of g.decls) {
      const lost = d.longhands.filter((l) => winner[l] !== d);
      if (g.level && lost.length === d.longhands.length) continue; // inherited and overridden: noise
      const status = d.parsedOk === false ? "invalid" : !lost.length ? "wins" : lost.length === d.longhands.length ? "loses" : "partly";
      const by = status === "invalid" ? [] : Map.groupBy(lost, (l) => winner[l].group);
      decls.push({ name: d.name, value: d.value, important: !!d.important, status, longhands: d.longhands, lost: [...by].map(([w, longhands]) => ({ by: ref(w), longhands })) });
    }
    if (decls.length) shown.push({ ...ref(g), level: g.level, rule: g.rule, decls });
  }
  // var() resolved by the browser on the element (an inherited winner reaches it unchanged):
  // a longhand or --* gives its computed value; a shorthand (whose computed value spells out
  // every default) gives its text with each var() replaced by the variable's value.
  const vars = shown.flatMap((g) => g.decls).filter((d) => d.status !== "loses" && d.status !== "invalid" && d.value.includes("var("));
  if (vars.length) {
    const short = (d) => !d.name.startsWith("--") && longhands[d.name].join() !== d.name;
    const wanted = [...new Set(vars.flatMap((d) => (short(d) ? d.value.match(/--[\w-]+/g) : [d.name])))];
    const { result: r } = await cdp("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => { const s = getComputedStyle(document.querySelector(${JSON.stringify(selector)})); return ${JSON.stringify(wanted)}.map((n) => s.getPropertyValue(n).trim()); })()`,
    });
    const value = Object.fromEntries(wanted.map((n, i) => [n, r.value[i]]));
    for (const d of vars) d.computed = short(d) ? resolveVars(d.value, value) : value[d.name];
  }
  return { count: nodeIds.length, groups: shown };
}

// The first element that matches `selector` put in `state` (as for matchedRules), with its
// transitions run to the end; returns the nodeIds of every match. Once per document.
export async function inState(dbg, selector, state = "") {
  const cdp = (method, params) => dbg.sendCommand(method, params);
  if (state.startsWith(".")) await cdp("Runtime.evaluate", { expression: `document.querySelector(${JSON.stringify(selector)})?.classList.add(${JSON.stringify(state.slice(1))})` });
  await cdp("DOM.enable");
  await cdp("CSS.enable");
  const { root } = await cdp("DOM.getDocument");
  const { nodeIds } = await cdp("DOM.querySelectorAll", { nodeId: root.nodeId, selector }).catch(() => {
    throw new Error(`bad selector ${selector}`);
  });
  if (!nodeIds.length) throw new Error(`no element matches ${selector}`);
  if (state.startsWith(":")) await cdp("CSS.forcePseudoState", { nodeId: nodeIds[0], forcedPseudoClasses: [state.slice(1)] });
  if (state) await cdp("Runtime.evaluate", { expression: "document.getAnimations().filter((a) => a instanceof CSSTransition).forEach((a) => a.finish())" });
  return nodeIds;
}

// `text` with each var(--x, fallback) replaced by values[--x] (the fallback when empty),
// innermost first.
export function resolveVars(text, values) {
  for (let i; (i = text.lastIndexOf("var(")) >= 0; ) {
    let depth = 0, end = i + 4, comma = -1;
    for (; end < text.length && !(text[end] === ")" && depth === 0); end++)
      if (text[end] === "(") depth++;
      else if (text[end] === ")") depth--;
      else if (text[end] === "," && depth === 0 && comma < 0) comma = end;
    const name = text.slice(i + 4, comma < 0 ? end : comma).trim();
    const v = values[name] || (comma < 0 ? "" : text.slice(comma + 1, end).trim());
    text = text.slice(0, i) + v + text.slice(end + 1);
  }
  return text;
}
