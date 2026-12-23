// What the app keeps outside any project, in its own data folder (userData; principle 6).
import { app } from "electron";
import { readData, writeData } from "../core/kit/index.js";

const dir = () => app.getPath("userData");

// What the app keeps of each folder, by its absolute path, in projects.json (D7), never in the
// project: {canvas: the file of the canvas on screen, opened: when it was last opened, in ms (Home's recents)}. A missing file is no folder yet; a broken
// one throws.
export const projects = () => readData(dir(), "projects.json") ?? {};
export function remember(folder, entry) {
  const all = projects();
  all[folder] = { ...all[folder], ...entry };
  writeData(dir(), "projects.json", all);
}

// The window's own layout, the same in every folder, in ui.json beside it (D5): {left, right} in
// rem, `split`, the % of the left panel above the tab below (null: its content), and `vars`, the
// variables window ({x, y, w, h} in rem from the canvas's corner, `max`; D14). A missing or broken
// file is the default ({}): the editor fits each value into its limits.
function read(name) {
  try {
    return readData(dir(), name) ?? {};
  } catch (e) {
    console.warn(`${name}: ${e.message}`);
    return {};
  }
}
export const readUi = () => read("ui.json");
export const writeUi = (ui) => writeData(dir(), "ui.json", ui);

// What the user turns on and off, in settings.json beside them: {updates: false} stops the check
// for a new version (D8). A missing or broken file is the default (all on).
export const readSettings = () => read("settings.json");
