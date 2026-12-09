import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, realpathSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { canWrite, copyForConvert, dropTemp, exists, existsAt, isFolder, listDir, listFiles, makeDir, projectDir, readBytes, readData, readText, remove, resolveInside, swapFolder, tempFolder, write, writeData } from "../../src/core/kit/fsio.js";

const tmp = realpathSync(mkdtempSync(join(tmpdir(), "paths-")));
const root = join(tmp, "site");
after(() => rmSync(tmp, { recursive: true }));
mkdirSync(join(root, "css"), { recursive: true });
writeFileSync(join(root, "css", "a.css"), "");
writeFileSync(join(tmp, "secret.txt"), "");
symlinkSync(join(tmp, "secret.txt"), join(root, "out-link"));
symlinkSync(join(root, "css", "a.css"), join(root, "in-link"));

test("accepts paths inside the root", () => {
  assert.equal(resolveInside(root, "css/a.css"), join(root, "css", "a.css"));
  assert.equal(resolveInside(root, "css/../css/a.css"), join(root, "css", "a.css"));
  assert.equal(resolveInside(root, ""), root);
  assert.equal(resolveInside(root, "missing.html"), join(root, "missing.html"));
});

test("follows symlinks that stay inside", () => {
  assert.equal(resolveInside(root, "in-link"), join(root, "css", "a.css"));
});

test("rejects ../", () => {
  assert.equal(resolveInside(root, "../secret.txt"), null);
  assert.equal(resolveInside(root, "css/../../secret.txt"), null);
  assert.equal(resolveInside(root, ".."), null);
});

test("rejects absolute paths", () => {
  assert.equal(resolveInside(root, "/etc/passwd"), null);
  assert.equal(resolveInside(root, join(root, "css", "a.css")), null);
});

test("rejects symlinks pointing outside", () => {
  assert.equal(resolveInside(root, "out-link"), null);
});

test("rejects a missing file under a folder linked outside, or through a dangling link", () => {
  mkdirSync(join(tmp, "away"));
  symlinkSync(join(tmp, "away"), join(root, "out-dir"));
  symlinkSync(join(tmp, "nowhere.txt"), join(root, "dangling"));
  assert.equal(resolveInside(root, "out-dir/canvas/new.html"), null);
  assert.equal(resolveInside(root, "out-dir"), null);
  assert.equal(resolveInside(root, "dangling"), null);
  assert.equal(resolveInside(root, "css/new/deep.css"), join(root, "css", "new", "deep.css"));
  assert.equal(resolveInside(root, "in-link/x"), null); // a file is no folder
});

test("rejects a sibling sharing the root prefix", () => {
  mkdirSync(join(tmp, "site-evil"), { recursive: true });
  assert.equal(resolveInside(root, "../site-evil"), null);
});

test("listFiles walks folders, skips dot folders, node_modules and symlinks", () => {
  for (const d of [".git", "node_modules/x", "pages"]) mkdirSync(join(root, d), { recursive: true });
  for (const f of [".git/a.css", "node_modules/x/b.css", "pages/c.css", "z.css"]) writeFileSync(join(root, f), "");
  assert.deepEqual(listFiles(root, ".css"), ["css/a.css", "pages/c.css", "z.css"]);
});

test("projectDir: a folder outside home's ancestry, by its real path; home, /, a link to home, a file, a relative path refused", () => {
  const dir = mkdtempSync(join(tmpdir(), "project-dir-"));
  try {
    symlinkSync(homedir(), join(dir, "home"));
    writeFileSync(join(dir, "a.html"), "");
    assert.equal(projectDir(dir), realpathSync(dir));
    for (const bad of [homedir(), "/", join(dir, "home")]) assert.throws(() => projectDir(bad), /is home or above it/, bad);
    assert.throws(() => projectDir(join(dir, "a.html")), /no folder/);
    assert.throws(() => projectDir("rel/dir"), /no folder/);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("the port reads and writes only inside the root", () => {
  makeDir(root, "port/sub");
  write(root, "port/sub/a.txt", "á");
  assert.equal(readText(root, "port/sub/a.txt"), "á");
  assert.deepEqual(readBytes(root, "port/sub/a.txt"), Buffer.from("á"));
  assert.throws(() => write(root, "port/sub/a.txt", "b", "wx"), { code: "EEXIST" });
  assert.deepEqual(listDir(root, "port/sub").map((e) => e.name), ["a.txt"]);
  assert.deepEqual(listDir(root, "port/none"), []);
  assert.equal(exists(root, "port/sub/a.txt"), true);
  remove(root, "port/sub/a.txt");
  assert.equal(exists(root, "port/sub/a.txt"), false);
  for (const rel of ["../secret.txt", "out-link", join(tmp, "secret.txt")]) {
    assert.equal(exists(root, rel), false);
    assert.deepEqual(listDir(root, rel), []);
    assert.throws(() => readText(root, rel), /leads outside the project/);
    assert.throws(() => write(root, rel, "x"), /leads outside the project/);
  }
});

test("Convert this folder's swap keeps everything but .git in the dot folder's original/", () => {
  const site = join(tmp, "swap"), from = join(tmp, "converted");
  for (const [f, t] of [[".git/HEAD", "ref"], [".ydem/canvas/main.html", "c"], ["index.html", "old"], ["css/a.css", "a"]]) makeDir(tmp, join("swap", f, "..")), write(site, f, t);
  for (const [f, t] of [["index.html", "new"], ["tokens.css", "t"]]) makeDir(tmp, "converted"), write(from, f, t);
  swapFolder(site, from, ".ydem/original");
  assert.deepEqual(["index.html", "tokens.css", ".git/HEAD", ".ydem/original/index.html", ".ydem/original/css/a.css", ".ydem/original/.ydem/canvas/main.html"].map((f) => readText(site, f)), ["new", "t", "ref", "old", "a", "c"]);
  assert.ok(!exists(site, "css") && isFolder(site, ".ydem/original") && canWrite(site, ".ydem") && canWrite(site, "missing"));
});

test("the Convert's copy leaves .git, scripts and sheets; a copy never goes over a folder", () => {
  const to = join(tmp, "copy");
  copyForConvert(join(tmp, "swap"), to);
  assert.deepEqual(listFiles(to, /./), ["index.html"]);
  assert.ok(!exists(to, ".git") && exists(to, ".ydem/original/index.html"));
  assert.throws(() => copyForConvert(join(tmp, "swap"), to), /exists: the copy goes into a new folder/);
});

test("the app's data: JSON written whole, missing is undefined; a temp folder removed only from the temp folder", () => {
  const data = join(tmp, "data");
  assert.equal(readData(data, "ui.json"), undefined);
  writeData(data, "ui.json", { left: 15 });
  assert.deepEqual([readData(data, "ui.json"), listFiles(data, /./)], [{ left: 15 }, ["ui.json"]]);
  const t = tempFolder("fsio-");
  assert.ok(exists(t, "."));
  dropTemp(t);
  assert.ok(!existsAt(t));
  assert.throws(() => dropTemp("/opt"), /no temp folder/);
});
