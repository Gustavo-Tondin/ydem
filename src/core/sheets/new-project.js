import { SHEETS } from "../format/index.js";
import { newPage } from "../canvas/index.js";
import { RESET, layerName } from "../check/index.js";
import { DESIGN_DIR, newDesign } from "../design/index.js";

// New project (Home): the files of an empty folder in the format, titled `name`: the three sheets
// (tokens.css with the reset), an empty index.html and an empty design canvas, the one to open
// (`canvas`) → {writes: [{file, text}], canvas}.
export function newProject(name) {
  const reset = `    /* reset */\n\n    ${RESET.selectors.join(",\n    ")} {\n${RESET.decls.map((d) => `        ${d};\n`).join("")}    }\n`;
  const canvas = `${DESIGN_DIR}/screens.html`;
  return { canvas, writes: [
    ...SHEETS.map((file) => ({ file, text: `@layer ${layerName(file)} {\n${file === "tokens.css" ? reset : ""}}\n` })),
    { file: "index.html", text: newPage(name) },
    { file: canvas, text: newDesign("Screens") },
  ] };
}
