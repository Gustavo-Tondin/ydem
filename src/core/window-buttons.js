import { execFile } from "node:child_process";

// The window's own buttons as the desktop places them: GNOME's `button-layout`
// ("appmenu:minimize,maximize,close"), the colon between the sides, commas between the names.
// What the bar cannot draw (appmenu, icon, spacer) is dropped; no button on either side is the
// default, since a frameless window with no close is a trap.
const KNOWN = ["minimize", "maximize", "close"];
export const DEFAULT_BUTTONS = { left: [], right: KNOWN };

export function parseButtons(value) {
  const text = String(value ?? "").trim().replace(/^'|'$/g, "");
  const [left, right] = text.includes(":") ? text.split(":") : ["", text];
  const side = (part) => part.split(",").map((s) => s.trim()).filter((s) => KNOWN.includes(s));
  const out = { left: side(left), right: side(right) };
  return out.left.length || out.right.length ? out : DEFAULT_BUTTONS;
}

// The layout set on this desktop, or the default when gsettings is missing or slow.
export const windowButtons = () =>
  new Promise((done) =>
    execFile("gsettings", ["get", "org.gnome.desktop.wm.preferences", "button-layout"], { timeout: 1000 }, (e, out) => done(e ? DEFAULT_BUTTONS : parseButtons(out))),
  );
