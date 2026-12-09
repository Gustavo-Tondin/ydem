// The family field's lists (D8) and a family from outside made the project's own (D12, D13).
import { fontFamilies } from "../../core/fonts/index.js";
import { addFonts } from "../../core/sheets/index.js";
import { listFiles } from "../../core/kit/index.js";
import { fetchFaces, googleFonts, localFonts } from "../fonts.js";

export function register(ipc, c) {
  // The families of the project's @font-face, the computer's and Google's (`error`: one of those failed).
  ipc.handle("fonts", async () => {
    const project = [...new Set(listFiles(c.root, ".css").flatMap((f) => { try { return fontFamilies(c.read(f) ?? ""); } catch { return []; } }))];
    const [local, google] = await Promise.allSettled([localFonts(), googleFonts()]);
    return { project, local: local.value?.map((f) => f.family) ?? [], google: google.value?.map(({ family, generic }) => ({ family, generic })) ?? [],
      error: [local, google].find((r) => r.reason)?.reason.message };
  });
  // Its woff2 into fonts/ and an @font-face per face into tokens.css, unless it declares the family
  // already; the same undo step as the font-family write that follows → {value} for it.
  ipc.handle("install-font", async (_event, { family, source }) => {
    c.writable();
    const css = "tokens.css";
    const { faces, value } = await fetchFaces(c.root, css, family, source, fontFamilies(c.read(css) ?? "").includes(family));
    if (faces.length) {
      const w = addFonts(c.root, css, faces);
      c.wrote(w.file, w.text);
    }
    return { value };
  });
}
