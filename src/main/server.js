import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname } from "node:path";
import { resolveInside } from "../core/kit/index.js";

const types = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
  ".avif": "image/avif", ".ico": "image/x-icon", ".woff2": "font/woff2", ".woff": "font/woff",
  ".ttf": "font/ttf", ".otf": "font/otf", ".mp4": "video/mp4", ".webm": "video/webm",
};

// What every file of the project goes with (D8, decision 5): no script of the project runs, in a
// frame or in an off-screen render, while the app's own (executeJavaScript, DevTools) still do.
export const CSP = "script-src 'none'; object-src 'none'";

async function send(res, root, rel, urlPath, headers = {}) {
  if (rel === "" || rel.endsWith("/")) rel += "index.html";
  const file = resolveInside(root, rel);
  const info = file && (await stat(file).catch(() => null));
  if (!info) return res.writeHead(404).end();
  if (info.isDirectory()) return res.writeHead(301, { Location: `${encodeURI(urlPath)}/` }).end();
  res.writeHead(200, {
    "Content-Type": types[extname(file).toLowerCase()] ?? "application/octet-stream",
    "Cache-Control": "no-store",
    ...headers,
  });
  createReadStream(file).pipe(res);
}

// Serves the project (`root()`, read per request; null: none) under /project/ and, when `editorDir` is
// given, the built editor everywhere else. Same origin for both, so the editor can read
// the frame's document. Only for requests that carry the header `server.token` (a random value
// the app adds to its own requests to this port): another user of the machine, or a page in a
// browser, gets 403. The app adds it to whatever its windows ask of this port, so a page of
// another origin among them (an iframe of a project) is refused by its Sec-Fetch-Site.
// The project's files go with CSP (`csp`, CSP; "" none: the converter's one run of a site's
// scripts, in a session of its own); the editor's do not.
export function startServer(root, editorDir, { csp = CSP } = {}) {
  const token = { name: "x-editor-token", value: randomBytes(16).toString("hex") };
  const server = createServer((req, res) => {
    // DNS rebinding: a page on evil.com resolving to 127.0.0.1 still sends its own Host.
    if (req.headers.host !== `127.0.0.1:${server.address().port}`) return res.writeHead(403).end();
    if (req.headers[token.name] !== token.value) return res.writeHead(403).end();
    if (!["same-origin", "none", undefined].includes(req.headers["sec-fetch-site"])) return res.writeHead(403).end();
    let path;
    try {
      path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    } catch {
      return res.writeHead(400).end();
    }
    if (path.startsWith("/project/") && root()) return send(res, root(), path.slice(9), path, csp ? { "Content-Security-Policy": csp } : {});
    if (editorDir) return send(res, editorDir, path.slice(1), path);
    res.writeHead(404).end();
  });
  server.token = token;
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}
