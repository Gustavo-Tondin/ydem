import postcss from "postcss";

// The family field's fonts from outside the project (the computer's, Google's) and the faces
// that make one the project's own: woff2 files in fonts/ and an @font-face for each.

const unquote = (s) => s.trim().replace(/^(["'])(.*)\1$/, "$2");

// Families an @font-face of a stylesheet declares, in order, once each.
export function fontFamilies(css) {
  const out = new Set();
  postcss.parse(css).walkAtRules(/^font-face$/i, (r) => r.walkDecls(/^font-family$/i, (d) => void out.add(unquote(d.value))));
  return [...out];
}

// fontconfig weight → CSS weight: the nearest of fontconfig's named weights.
const FC = [[0, 100], [40, 200], [50, 300], [80, 400], [100, 500], [180, 600], [200, 700], [205, 800], [210, 900]];
const cssWeight = (fc) => FC.reduce((a, b) => (Math.abs(b[0] - fc) < Math.abs(a[0] - fc) ? b : a))[1];
export const FC_FORMAT = "%{family[0]}\t%{weight}\t%{slant}\t%{variable}\t%{file}\n";

// `fc-list --format FC_FORMAT` → [{family, faces: [{file, weight, style}]}] by family, one face
// per file (a variable file's weight is a range, "100 900"); only the files a site can take
// once compressed: TrueType, OpenType, woff2.
export function parseFcList(text) {
  const map = new Map();
  for (const line of text.split("\n")) {
    const [family, weight, slant, variable, file] = line.split("\t");
    if (!file || !/\.(ttf|otf|woff2)$/i.test(file)) continue;
    const w = [...new Set((weight.match(/\d+/g) ?? ["80"]).map(Number).map(cssWeight))].join(" ");
    const faces = map.get(family) ?? map.set(family, []).get(family);
    const face = { file, weight: w, style: +slant ? "italic" : "normal" };
    const i = faces.findIndex((f) => f.file === file);
    if (i < 0) faces.push(face);
    else if (variable === "True") faces[i] = face; // the variable entry over its named instances
  }
  return [...map].map(([family, faces]) => ({ family, faces })).sort((a, b) => a.family.localeCompare(b.family));
}

const GENERIC = { "Sans Serif": "sans-serif", Serif: "serif", Monospace: "monospace", Handwriting: "cursive", Display: "sans-serif" };

// fonts.google.com/metadata/fonts (JSON behind a `)]}'` guard) → [{family, generic, query}],
// most popular first; `query` is the css2 `family=` value with every style it has: the weight
// axis as a range, else each static weight, italics too.
export function parseGoogleList(text) {
  const { familyMetadataList: list } = JSON.parse(text.slice(text.indexOf("{")));
  return list.toSorted((a, b) => a.popularity - b.popularity).map((f) => {
    const keys = Object.keys(f.fonts);
    const ital = keys.some((k) => k.endsWith("i"));
    const axis = f.axes.find((a) => a.tag === "wght");
    const weights = axis ? [`${axis.min}..${axis.max}`] : [...new Set(keys.map((k) => parseInt(k)))].sort((a, b) => a - b);
    const tuples = ital ? [0, 1].flatMap((i) => weights.filter((w) => axis || keys.includes(`${w}${i ? "i" : ""}`)).map((w) => `${i},${w}`)) : weights;
    return { family: f.family, generic: GENERIC[f.category] ?? "sans-serif", query: `${f.family.replace(/ /g, "+")}:${ital ? "ital," : ""}wght@${tuples.join(";")}` };
  });
}

// A css2 answer (asked with a browser's User-Agent: woff2) → the faces of the `subsets`, each
// {subset, style, weight, url, range}.
export function parseGoogleCss(css, subsets = ["latin", "latin-ext"]) {
  return [...css.matchAll(/\/\* ([\w-]+) \*\/\s*@font-face\s*\{([^}]*)\}/g)].filter(([, s]) => subsets.includes(s)).map(([, subset, body]) => {
    const get = (p) => body.match(new RegExp(`${p}:\\s*([^;]+);`))?.[1].trim() ?? "";
    return { subset, style: get("font-style") || "normal", weight: get("font-weight") || "400", url: get("src").match(/url\(([^)]+)\)/)?.[1] ?? "", range: get("unicode-range") };
  });
}

// File name of a face in fonts/: "source-serif-4-latin-italic-200-900.woff2".
export const faceFile = (family, { subset, style, weight }) =>
  `${[family, subset, style, weight].filter(Boolean).join("-").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.woff2`;
