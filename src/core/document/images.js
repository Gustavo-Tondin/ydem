import { basename, extname } from "node:path";
import { exists, listFiles, makeDir, readBytes, resolveInside, write } from "../kit/index.js";

// The images an element's Fill can take (D28): the project's own, any folder but the dot ones.
export const IMAGE = [".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".svg"];
export const images = (root) => listFiles(root, /\.(png|jpe?g|gif|webp|avif|svg)$/i);

// `bytes` put into the project's img/ as `name` (kebab-case), "-2", "-3"… when one with other
// bytes has it; one with the same bytes is used as it is. The only image the app writes into the
// folder; the undo leaves it, as it does a copied font. → its path from the root.
export function putImage(root, name, bytes) {
  const ext = extname(name).toLowerCase();
  if (!IMAGE.includes(ext)) throw new Error(`"${basename(name)}" is not an image (${IMAGE.join(" ")})`);
  const stem = basename(name, extname(name)).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "image";
  if (!resolveInside(root, "img")) throw new Error("img/ leads outside the project");
  makeDir(root, "img");
  for (let i = 1; ; i++) {
    const file = `img/${stem}${i > 1 ? `-${i}` : ""}${ext}`;
    if (exists(root, file) && readBytes(root, file).equals(bytes)) return file;
    try {
      return write(root, file, bytes, "wx"), file; // never over one written meanwhile
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
    }
  }
}
