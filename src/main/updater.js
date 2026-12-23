// Updates of the packaged app (D8): one check a day, from the repo's GitHub release; download and
// swap the AppImage in place only with the user's yes, given on the title bar. electron-updater
// loads at the first check, so with it off the app opens no connection for updates.
import { app, autoUpdater as electronUpdater } from "electron";
import { spawn } from "node:child_process";
import { readSettings, writeSettings } from "./store.js";

const DAY = 24 * 60 * 60 * 1000;

async function load() {
  const { autoUpdater } = (await import("electron-updater")).default;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.autoRunAppAfterInstall = false; // its restart passes no folder: `restart` does
  return autoUpdater;
}

// `can`: this copy of the app can swap itself. `engine`: electron-updater's (the smoke gives its own).
// → {state() → {version: the app's, can, daily: the setting, found: {version, step: "available" |
// "downloading" | "ready" | "failed", percent} | null}, onchange (set by tabs.js), check(),
// daily(on), download(), restart(folders), later()}.
export function createUpdates({ can = app.isPackaged && !!process.env.APPIMAGE, engine = load } = {}) {
  let found = null, updater, checking = false;
  const daily = () => readSettings().updates !== false;
  const set = (next) => ((found = next), updates.onchange());

  const updates = {
    onchange() {},
    state: () => ({ version: app.getVersion(), can, daily: daily(), found }),

    // Asks for a newer version if the last answer is a day old; a check that fails (no network)
    // counts for nothing and the next call tries again.
    async check() {
      const since = Date.now() - (readSettings().checked ?? 0);
      if (!can || !daily() || checking || (since >= 0 && since < DAY) || ["downloading", "ready"].includes(found?.step)) return;
      checking = true;
      try {
        if (!updater) (updater = await engine()).on("download-progress", (p) => set({ ...found, percent: Math.floor(p.percent) }));
        const answer = await updater.checkForUpdates();
        writeSettings({ checked: Date.now() });
        if (answer?.isUpdateAvailable && daily()) set({ version: answer.updateInfo.version, step: "available" });
      } catch (e) {
        console.warn(`update: ${e.message}`);
      } finally {
        checking = false;
      }
    },
    daily(on) {
      writeSettings({ updates: on, checked: undefined }); // turned on again, it looks at once
      set(on || found?.step !== "available" ? found : null);
      return updates.check();
    },
    async download() {
      if (!["available", "failed"].includes(found?.step)) return;
      set({ version: found.version, step: "downloading", percent: 0 });
      try {
        await updater.downloadUpdate();
        set({ version: found.version, step: "ready" });
      } catch (e) {
        failed(e);
      }
    },
    // Once the file is swapped (the event comes only then), the new one starts when this process is
    // gone (the single-instance lock free), by a shell outside the AppImage's mount: app.relaunch
    // started nothing (measured, 0.117). `folders`: the ones open, which the new version opens again.
    restart(folders) {
      if (found?.step !== "ready") return;
      let file = process.env.APPIMAGE; // a file with a version in its name gets the new one's
      const renamed = (to) => (file = to);
      const start = () => spawn("sh", ["-c", 'while kill -0 "$0" 2>/dev/null; do sleep 0.2; done; exec "$@"', String(process.pid), file, ...folders],
        { detached: true, stdio: "ignore" }).unref();
      const stop = (e) => (electronUpdater.off("before-quit-for-update", start), updater.off("appimage-filename-updated", renamed), failed(e));
      updater.once("appimage-filename-updated", renamed);
      electronUpdater.once("before-quit-for-update", start);
      updater.once("error", stop); // a folder it cannot write to
      updater.quitAndInstall();
    },
    later: () => set(null), // until the next day's check
  };
  const failed = (e) => (console.warn(`update: ${e.message}`), set({ version: found.version, step: "failed" }));
  return updates;
}
