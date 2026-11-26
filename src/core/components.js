// A one-line comment about class `name`, split: {note, vars}; "name: " and "vars: …" leave the note.
export function describe(text, name) {
  const [about, vars = ""] = text.split(/\s*[;·]?\s*\bvars:/);
  return { note: about.replace(new RegExp(`^${name}\\s*:\\s*`), "").replace(/\s*[;·]\s*$/, ""), vars: vars.match(/--[\w-]+/g) ?? [] };
}
