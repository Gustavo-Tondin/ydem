// What the app keeps outside any project, in its own data folder (userData; principle 6).
import { app } from "electron";
import { createHash } from "node:crypto";
import { exists, makeDir, mtime, readBytes, readData, remove, write, writeData } from "../core/kit/index.js";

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
// Off Home's recents until opened again; its canvas stays kept.
export const forget = (folder) => remember(folder, { opened: undefined });

// The picture of each folder in Home (thumbs.js), thumbs/<hash of its path>.webp: its bytes and
// when it was taken (ms), undefined while there is none.
const thumb = (folder) => `thumbs/${createHash("sha256").update(folder).digest("hex").slice(0, 32)}.webp`;
export const readThumb = (folder) => (exists(dir(), thumb(folder)) ? readBytes(dir(), thumb(folder)) : undefined);
export const thumbTime = (folder) => (exists(dir(), thumb(folder)) ? mtime(dir(), thumb(folder)) : undefined);
export const writeThumb = (folder, bytes) => (makeDir(dir(), "thumbs"), write(dir(), thumb(folder), bytes));
export const dropThumb = (folder) => exists(dir(), thumb(folder)) && remove(dir(), thumb(folder));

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

// What the user turns on and off, in settings.json beside them: {updates: false} stops the daily
// check for a new version (D8); `checked`: when it last got an answer (ms). A missing or broken
// file is the default (all on).
export const readSettings = () => read("settings.json");
export const writeSettings = (entry) => writeData(dir(), "settings.json", { ...readSettings(), ...entry });
