// A component's Device property (D30), the row's data-device: "Device: Desktop, Mobile 768" →
// {name, values: [{name, width}]}: the first value is the default (no width), each other one a
// range of the component's rules (up to <width>px). null without one.
export function parseDevice(text) {
  const m = String(text ?? "").match(/^\s*([^:]+?)\s*:\s*(.+)$/);
  if (!m) return null;
  const values = m[2].split(",").map((v) => v.trim().match(/^(.*?)(?:\s+(\d+))?$/)).map(([, name, w]) => ({ name: name.trim(), width: w ? Number(w) : null }));
  if (values.some((v) => !v.name) || values[0].width || values.slice(1).some((v) => !v.width)) throw new Error(`"${text}" is not a property: Name: Default, Other 768, …`);
  return { name: m[1], values: values.map((v, i) => (i ? v : { name: v.name, width: null })) };
}
export const deviceText = (d) => `${d.name}: ${d.values.map((v) => (v.width ? `${v.name} ${v.width}` : v.name)).join(", ")}`;
