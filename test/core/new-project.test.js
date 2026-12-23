import { after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { lint } from "../../src/core/check/index.js";
import { addFrame, cover } from "../../src/core/design/index.js";
import { newProject, styleEdit } from "../../src/core/sheets/index.js";
import { modeEdit } from "../../src/core/tokens/index.js";

const tmp = mkdtempSync(join(tmpdir(), "new-project-"));
after(() => rmSync(tmp, { recursive: true }));
const put = (dir, file, text) => (mkdirSync(dirname(join(dir, file)), { recursive: true }), writeFileSync(join(dir, file), text));
const make = (name) => {
  const dir = join(tmp, name), { writes, canvas } = newProject(name);
  for (const w of writes) put(dir, w.file, w.text);
  return { dir, canvas };
};

test("newProject: in the format, with no problem and no warning", () => {
  const { dir } = make("Meu <site> & cia");
  assert.deepEqual(lint(dir), []);
  assert.match(readFileSync(join(dir, "index.html"), "utf8"), /<title>Meu site> {2}cia<\/title>/);
});

test("cover: nothing drawn, then the frame drawn, then the page once it has something", () => {
  const { dir, canvas } = make("capa");
  assert.equal(cover(dir), null);
  const read = (f) => readFileSync(join(dir, f), "utf8");
  put(dir, canvas, addFrame(read(canvas), { name: "Vazio", x: 0, y: 0, w: 390, h: 844 }).text);
  assert.equal(cover(dir), null);
  put(dir, canvas, addFrame(read(canvas), { name: "Home", x: 500, y: 0, w: 1440, h: 900 }).text.replace(/<\/div>\s*<\/body>/, "<p>Oi</p></div>\n</body>"));
  assert.deepEqual([cover(dir).file, cover(dir).frame.name], [canvas, "Home"]);
  put(dir, "index.html", read("index.html").replace("<body>", "<body><h1>Oi</h1>"));
  assert.deepEqual(cover(dir), { file: "index.html" });
});

test("newProject: the first collection, variable and Style go into its empty sheets", () => {
  const { dir } = make("primeiros");
  const write = (r) => r.writes.forEach((w) => put(dir, w.file, w.text));
  write(modeEdit(dir, { op: "collection", name: "theme", mode: "light" }));
  write(modeEdit(dir, { op: "variable", collection: "theme", name: "--space", value: "16px" }));
  put(dir, "index.html", readFileSync(join(dir, "index.html"), "utf8").replace("<body>", '<body><p data-name="Intro"><style>@scope { :scope { font-size: 20px; } }</style>Oi</p>'));
  write(styleEdit(dir, { op: "create", page: "index.html", path: [1, 0], el: { tag: "p", classes: [] }, kind: "Typography", name: "lead", source: 1440 }));
  assert.match(readFileSync(join(dir, "styles.css"), "utf8"), /\.lead \{\s*font-size: 20px;/);
  assert.match(readFileSync(join(dir, "tokens.css"), "utf8"), /--space: 16px;[\s\S]*\*,/);
  assert.deepEqual(lint(dir), []);
});
