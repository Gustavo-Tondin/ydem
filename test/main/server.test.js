import { test, after } from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import { fileURLToPath } from "node:url";
import { CSP, startServer } from "../../src/main/server.js";

const root = fileURLToPath(new URL("../fixtures/site-exemplo", import.meta.url));
const server = await startServer(() => root, null);
const { port } = server.address();
after(() => server.close());

const { name, value } = server.token;
const get = (path, host = `127.0.0.1:${port}`, token = value, site) =>
  new Promise((ok, fail) =>
    request({ host: "127.0.0.1", port, path, headers: { Host: host, ...(token && { [name]: token }), ...(site && { "Sec-Fetch-Site": site }) } }, (r) => (r.resume(), ok(r.statusCode)))
      .on("error", fail)
      .end(),
  );

test("serves the project under /project/", async () => {
  assert.equal(await get("/project/"), 200);
  assert.equal(await get("/project/styles.css"), 200);
  assert.equal(await get("/project/missing.html"), 404);
});

test("refuses traversal out of the project", async () => {
  assert.equal(await get("/project/..%2f..%2fpackage.json"), 404);
});

test("refuses foreign Host headers (DNS rebinding)", async () => {
  assert.equal(await get("/project/", `evil.com:${port}`), 403);
  assert.equal(await get("/project/", `localhost:${port}`), 403);
});

test("refuses requests without the app's token", async () => {
  assert.equal(await get("/project/", undefined, null), 403);
  assert.equal(await get("/project/", undefined, "wrong"), 403);
  assert.equal(await get("/project/", undefined, `${value}0`), 403);
  assert.match(value, /^[0-9a-f]{32}$/);
});

test("refuses what a page of another origin asks, token or not", async () => {
  assert.equal(await get("/project/", undefined, value, "same-origin"), 200);
  assert.equal(await get("/project/", undefined, value, "none"), 200);
  assert.equal(await get("/project/", undefined, value, "same-site"), 403);
  assert.equal(await get("/project/", undefined, value, "cross-site"), 403);
});

test("every file of the project goes with the CSP that stops its scripts; the editor's files do not", async () => {
  const s = await startServer(() => root, root); // the fixture stands in for the built editor
  const csp = (path) => new Promise((ok, fail) =>
    request({ host: "127.0.0.1", port: s.address().port, path, headers: { Host: `127.0.0.1:${s.address().port}`, [s.token.name]: s.token.value } },
      (r) => (r.resume(), ok([r.statusCode, r.headers["content-security-policy"]]))).on("error", fail).end());
  assert.deepEqual(await csp("/project/"), [200, CSP]);
  assert.deepEqual(await csp("/project/styles.css"), [200, CSP]);
  assert.deepEqual(await csp("/index.html"), [200, undefined]);
  s.close();
  assert.equal(CSP, "script-src 'none'; object-src 'none'");
});
