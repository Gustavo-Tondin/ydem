// The pictures of Home: what stands for a project (`cover`) rendered off screen, small, kept in
// userData (store.js), from a server of its own (the folder may have no tab).
import { cover, designFiles } from "../core/design/index.js";
import { listFiles, mtime } from "../core/kit/index.js";
import { serveEditor } from "./app.js";
import { alone, render } from "./render.js";
import { dropThumb, thumbTime, writeThumb } from "./store.js";

const WIDTH = 1440, WIDE = 576, TALL = 480; // the page's width; a picture's width, or height when it is upright, in px

// The picture of `root` taken if none is newer than its pages, sheets and design canvases → whether
// it changed. A page: its first screen, 16:10; a design canvas's frame: alone, a long one cut.
export async function takeThumb(root) {
  const changed = Math.max(...[...listFiles(root, /\.(html|css)$/), ...designFiles(root)].map((f) => mtime(root, f)));
  if (thumbTime(root) > changed) return false;
  const c = cover(root);
  if (!c) return dropThumb(root), true;
  const width = Math.ceil(c.frame?.w ?? WIDTH), upright = c.frame && (c.frame.h ?? Infinity) > width;
  const most = Math.round(width * (upright ? 2.2 : 0.625));
  const server = await serveEditor(() => root, false);
  try {
    const bytes = await render(`http://127.0.0.1:${server.port}/project/${encodeURI(c.file)}`, width, ({ full, capture }) => {
      const height = Math.min(full, most);
      return capture({ x: 0, y: 0, width, height }, { format: "webp", scale: Math.min(1, upright ? TALL / height : WIDE / width) });
    }, c.frame ? { height: c.frame.h == null ? undefined : Math.ceil(c.frame.h), css: alone(c.frame.path) } : { height: WIDTH * 0.625 });
    writeThumb(root, bytes);
  } finally {
    server.close();
  }
  return true;
}
