// Updates of the packaged app (D8): one check, from the repo's GitHub release; download and swap
// the AppImage in place only with the user's yes. main.js imports this only when the check is on,
// so with it off the app opens no connection for updates.
import { app, autoUpdater as electronUpdater, dialog } from "electron";
import { spawn } from "node:child_process";
import updater from "electron-updater";

const { autoUpdater } = updater;
autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = false;
autoUpdater.autoRunAppAfterInstall = false; // its restart passes no folder: `checkForUpdate` restarts

// Tests answer the two questions with TEST_UPDATE_YES (there is no one to click).
const yes = async (message, accept) =>
  process.env.TEST_UPDATE_YES === "1" || (await dialog.showMessageBox({ type: "info", message, buttons: [accept, "Later"], defaultId: 0, cancelId: 1 })).response === 0;

// `folders()`: the folders open now, which the new version opens again.
export async function checkForUpdate(folders) {
  const found = await autoUpdater.checkForUpdates();
  if (!found?.isUpdateAvailable) return;
  const { version } = found.updateInfo;
  if (!(await yes(`${app.getName()} ${version} is available (you have ${app.getVersion()}).`, "Download"))) return;
  await autoUpdater.downloadUpdate();
  if (!(await yes(`${app.getName()} ${version} is ready. Restart to use it?`, "Restart"))) return;
  // Once the file is swapped (the event comes only then), the new one starts when this process is
  // gone (the single-instance lock free), by a shell outside the AppImage's mount: app.relaunch
  // started nothing (measured, 0.117).
  electronUpdater.once("before-quit-for-update", () =>
    spawn("sh", ["-c", 'while kill -0 "$0" 2>/dev/null; do sleep 0.2; done; exec "$@"', String(process.pid), process.env.APPIMAGE, ...folders()],
      { detached: true, stdio: "ignore" }).unref());
  autoUpdater.quitAndInstall();
}
