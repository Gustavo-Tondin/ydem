// The limits of if(media()) and of the CDP (the history of D3), and what `revert-layer` does in a
// branch of the format's <style>@scope (docs/formato.md), measured in this Electron:
// `electron test/format/if-media.cjs`. One line per case; exits 1 when one changes. In style="" a
// revert-layer goes back to the class; in a <style>@scope (unlayered, as the sheets) it goes back to
// the browser's value, past the class and the reset: measured 2026-11-23. With the sheets in @layer
// (D24, 2026-11-24) it goes back to them, and the <style>@scope beats a two-class selector.
const { app, BrowserWindow } = require("electron");

const page = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>if-media</title><style>
.c { padding: 9px; color: rgb(9, 9, 9); }
.s { padding: if(media(max-width: 600px): 1px; else: 2px); }
.p { color: rgb(5, 5, 5); }
.btn::before { content: "x"; }
.t { color: rgb(0, 0, 255); }
*, ::before, ::after { box-sizing: border-box; margin: 0; }
@layer styles { .u { color: rgb(0, 0, 255); } .k .k__t { padding: 7px; } }
</style></head><body>
<div id="max" style="padding: if(media(max-width: 600px): 1px 2px; else: 3px 4px)"></div>
<div id="edge" style="padding: if(media(max-width: 768px): 1px; else: 2px)"></div>
<div id="min" style="padding: if(media(min-width: 800px): 5px; else: 1px)"></div>
<div id="three" style="padding: if(media(max-width: 500px): 1px; media(max-width: 768px): 2px; else: 3px)"></div>
<div id="mid" style="padding: if(media(max-width: 500px): 1px; media(min-width: 900px): 3px; else: 2px)"></div>
<div id="revert" class="c" style="padding: if(media(max-width: 600px): 1px; else: revert-layer)"></div>
<div class="p"><span id="inherit" style="color: if(media(max-width: 600px): rgb(1, 1, 1); else: revert-layer)"></span></div>
<div id="noelse" class="c" style="padding: 5px; padding: if(media(max-width: 600px): 1px)"></div>
<div id="empty" class="c" style="padding: if(media(max-width: 600px): 1px; else: )"></div>
<div id="bogus" class="c" style="padding: if(media(max-width: 600px): 1px; else: bogus)"></div>
<div id="sheet" class="s"></div>
<div id="prop" style="--v: if(media(max-width: 600px): 1px; else: 2px); padding: var(--v)"></div>
<div id="font" style="font: if(media(max-width: 600px): 700 12px/1.2 serif; else: 400 20px/1.5 monospace)"></div>
<div id="grid" style="display: grid; width: 300px; grid-template-columns: if(media(max-width: 600px): 1fr; else: repeat(3, 1fr))"><i></i><i></i><i></i></div>
<div id="display" style="display: if(media(max-width: 600px): none; else: flex)"></div>
<div id="calc" style="padding: if(media(max-width: 600px): calc(var(--x, 2px) * 2); else: var(--x, 3px))"></div>
<div id="lt" style="padding: if(media(width <= 600px): 1px; else: 2px)"></div>
<div id="write" style="margin: if(media(max-width: 600px): 1px; else: 2px); margin-top: 3px"></div>
<div id="cdp" class="c btn" style="padding: if(media(max-width: 600px): 1px 2px; else: revert-layer); gap: 1rem"></div>
<p id="scoped" class="t"><style>@scope { :scope { color: rgb(255, 0, 0); margin: 3px; } @media (max-width: 768px) { :scope { color: revert-layer; margin: revert-layer; } } }</style>x</p>
<p id="layered" class="u"><style>@scope { :scope { color: rgb(255, 0, 0); } @media (max-width: 768px) { :scope { color: revert-layer; } } }</style>x</p>
<div class="k"><p id="near" class="k__t"><style>@scope { :scope { padding: 1px; } }</style>x</p></div>
<iframe id="frame" style="width: 400px; height: 50px; border: 0" srcdoc='<div id="in" style="padding: if(media(max-width: 600px): 1px; else: 2px)"></div>'></iframe>
</body></html>`;

// [name, at 500, at 768, at 769, at 900]: the computed value each width must give.
const probe = `(() => {
  const cs = (id) => getComputedStyle(document.getElementById(id));
  const pad = (id) => cs(id).paddingTop;
  return {
    "max-width branch, shorthand": cs("max").paddingTop + " " + cs("max").paddingLeft,
    "max-width is inclusive (768 in, 769 out)": pad("edge"),
    "min-width branch": pad("min"),
    "three branches, narrowest first": pad("three"),
    "max-width and min-width around the source": pad("mid"),
    "else revert-layer = the class": pad("revert"),
    "else revert-layer, inherited property = the parent": cs("inherit").color,
    "no else: initial value, the declaration before is no fallback": pad("noelse"),
    "empty else: initial value at that width": pad("empty"),
    "invalid branch: initial value at that width": pad("bogus"),
    "if() in a stylesheet rule": pad("sheet"),
    "if() in a custom property": pad("prop"),
    "font shorthand": cs("font").fontSize + " " + cs("font").fontWeight,
    "grid-template-columns": String(cs("grid").gridTemplateColumns.split(" ").length),
    "display": cs("display").display,
    "calc() and var() inside the branches": pad("calc"),
    "<style>@scope branch revert-layer = the browser's, not the class's blue": cs("scoped").color,
    "<style>@scope branch revert-layer = the browser's margin, not the reset's 0": cs("scoped").marginTop,
    "<style>@scope branch revert-layer, sheets in @layer = the class's blue": cs("layered").color,
    "<style>@scope beats a layered two-class selector": pad("near"),
    "media() in an iframe reads the iframe's width": getComputedStyle(document.getElementById("frame").contentDocument.getElementById("in")).paddingTop,
  };
})()`;
const want = {
  "max-width branch, shorthand": ["1px 2px", "3px 4px", "3px 4px", "3px 4px"],
  "max-width is inclusive (768 in, 769 out)": ["1px", "1px", "2px", "2px"],
  "min-width branch": ["1px", "1px", "1px", "5px"],
  "three branches, narrowest first": ["1px", "2px", "3px", "3px"],
  "max-width and min-width around the source": ["1px", "2px", "2px", "3px"],
  "else revert-layer = the class": ["1px", "9px", "9px", "9px"],
  "else revert-layer, inherited property = the parent": ["rgb(1, 1, 1)", "rgb(5, 5, 5)", "rgb(5, 5, 5)", "rgb(5, 5, 5)"],
  "no else: initial value, the declaration before is no fallback": ["1px", "0px", "0px", "0px"],
  "empty else: initial value at that width": ["1px", "0px", "0px", "0px"],
  "invalid branch: initial value at that width": ["1px", "0px", "0px", "0px"],
  "if() in a stylesheet rule": ["1px", "2px", "2px", "2px"],
  "if() in a custom property": ["1px", "2px", "2px", "2px"],
  "font shorthand": ["12px 700", "20px 400", "20px 400", "20px 400"],
  "grid-template-columns": ["1", "3", "3", "3"],
  "display": ["none", "flex", "flex", "flex"],
  "calc() and var() inside the branches": ["4px", "3px", "3px", "3px"],
  "<style>@scope branch revert-layer, sheets in @layer = the class's blue": ["rgb(0, 0, 255)", "rgb(0, 0, 255)", "rgb(255, 0, 0)", "rgb(255, 0, 0)"],
  "<style>@scope beats a layered two-class selector": ["1px", "1px", "1px", "1px"],
  "media() in an iframe reads the iframe's width": ["1px", "1px", "1px", "1px"],
  "<style>@scope branch revert-layer = the browser's, not the class's blue": ["rgb(0, 0, 0)", "rgb(0, 0, 0)", "rgb(255, 0, 0)", "rgb(255, 0, 0)"],
  "<style>@scope branch revert-layer = the browser's margin, not the reset's 0": ["16px", "16px", "3px", "3px"],
};

// What the DOM and the CDP give back of a style with if(), at one width.
const dom = `(() => {
  const el = (id) => document.getElementById(id);
  const out = {};
  out.getAttribute = el("max").getAttribute("style");
  out.getPropertyValue = el("max").style.getPropertyValue("padding");
  out.longhand = el("max").style.paddingTop;
  out.outerHTMLmax = el("max").outerHTML.includes("max-width: 600px");
  out.outerHTMLlt = el("lt").outerHTML.includes("&lt;=");
  el("write").style.color = "blue";
  out.cssomWrite = el("write").getAttribute("style");
  return out;
})()`;

let failed = 0;
const line = (ok, name, got) => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name.padEnd(64)} ${got}`);
};

app.on("window-all-closed", () => {});
app.whenReady().then(async () => {
  try {
    const got = {};
    const widths = [500, 768, 769, 900];
    let win;
    for (const width of widths) {
      const w = new BrowserWindow({ show: false, width, height: 400, useContentSize: true, webPreferences: { offscreen: true } });
      await w.loadURL("data:text/html;base64," + Buffer.from(page).toString("base64"));
      await w.webContents.executeJavaScript("new Promise((r) => document.getElementById('frame').contentDocument.readyState === 'complete' ? r() : document.getElementById('frame').onload = r)");
      const iw = await w.webContents.executeJavaScript("innerWidth");
      if (iw !== width) throw new Error(`window ${iw} px, not ${width}`);
      got[width] = await w.webContents.executeJavaScript(probe);
      if (width === 500) win = w;
      else w.destroy();
    }
    for (const [name, values] of Object.entries(want)) {
      const seen = widths.map((w) => got[w][name]);
      line(seen.every((v, i) => v === values[i]), name, widths.map((w, i) => `${w}: ${seen[i]}`).join(" · "));
    }

    // At 500: the DOM and the CDP.
    const d = await win.webContents.executeJavaScript(dom);
    line(d.getAttribute === "padding: if(media(max-width: 600px): 1px 2px; else: 3px 4px)", "getAttribute('style') keeps the text", d.getAttribute);
    line(d.getPropertyValue === "if(media(max-width: 600px): 1px 2px; else: 3px 4px)", "style.getPropertyValue keeps the text", d.getPropertyValue);
    line(d.longhand === "", "the longhands read empty (iterating el.style hides the value)", JSON.stringify(d.longhand));
    line(d.outerHTMLmax, "outerHTML keeps max-width as written", d.outerHTMLmax);
    line(d.outerHTMLlt, "outerHTML writes <= as &lt;= (why the format has no <=)", d.outerHTMLlt);
    line(!d.cssomWrite.includes("if("), "a CSSOM write drops a shorthand if() (the app never writes so)", d.cssomWrite);

    const dbg = win.webContents.debugger;
    dbg.attach("1.3");
    await dbg.sendCommand("DOM.enable");
    await dbg.sendCommand("CSS.enable");
    const { root } = await dbg.sendCommand("DOM.getDocument");
    const { nodeId } = await dbg.sendCommand("DOM.querySelector", { nodeId: root.nodeId, selector: "#cdp" });
    const m = await dbg.sendCommand("CSS.getMatchedStylesForNode", { nodeId });
    const pad = m.inlineStyle.cssProperties.find((p) => p.name === "padding");
    line(m.inlineStyle.cssText === "padding: if(media(max-width: 600px): 1px 2px; else: revert-layer); gap: 1rem", "CDP inlineStyle.cssText as written", m.inlineStyle.cssText);
    line(pad?.value === "if(media(max-width: 600px): 1px 2px; else: revert-layer)", "CDP cssProperties value as written", pad?.value);
    const top = m.inlineStyle.cssProperties.find((p) => p.name === "padding-top");
    line(!top || top.value === "", "CDP longhands come empty", JSON.stringify(top?.value));
    line((m.pseudoElements ?? []).some((p) => p.pseudoType === "before"), "CDP lists ::before", (m.pseudoElements ?? []).map((p) => p.pseudoType).join(","));
    const c = await dbg.sendCommand("CSS.getComputedStyleForNode", { nodeId });
    const ct = c.computedStyle.find((p) => p.name === "padding-top")?.value;
    line(ct === "1px", "CDP computed style resolves the branch", ct);
    win.destroy();
    console.log(`electron ${process.versions.electron} · chrome ${process.versions.chrome} · ${failed ? `${failed} failed` : "all ok"}`);
  } catch (e) {
    console.log("ERROR", e);
    failed++;
  }
  app.exit(failed ? 1 : 0);
});
