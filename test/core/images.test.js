import { after, test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { images, putImage } from "../../src/core/document/images.js";

const fixture = new URL("../fixtures/site-formato", import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), "images-"));
after(() => rmSync(tmp, { recursive: true }));

test("putImage: into img/, kebab-case; the same bytes reused, other bytes numbered; not an image refused", () => {
  const dir = join(tmp, "a");
  cpSync(fixture, dir, { recursive: true });
  const before = images(dir);
  assert.ok(before.length && before.every((f) => /\.(png|jpe?g|gif|webp|avif|svg)$/.test(f)));
  const a = Buffer.from("one"), b = Buffer.from("two");
  assert.equal(putImage(dir, "/home/x/Foto Ação.PNG", a), "img/foto-acao.png");
  assert.equal(putImage(dir, "foto-acao.png", a), "img/foto-acao.png");
  assert.equal(putImage(dir, "Foto Ação.png", b), "img/foto-acao-2.png");
  assert.deepEqual(readFileSync(join(dir, "img/foto-acao-2.png")), b);
  assert.deepEqual(images(dir), [...before, "img/foto-acao-2.png", "img/foto-acao.png"].sort());
  assert.throws(() => putImage(dir, "notes.txt", a), /not an image/);
  writeFileSync(join(dir, "img/IMG_1.JPG"), a);
  assert.ok(images(dir).includes("img/IMG_1.JPG"));
});
