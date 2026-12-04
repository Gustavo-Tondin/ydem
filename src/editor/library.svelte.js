// The project's components (D16), shared by the Components tab, the Layers and the canvas: read
// again when a .css or a page changes. `isComponent(classes)`: an instance, a main or one of their
// parts (magenta); `isInstance(classes)`: the component's own element (its icon).
export const library = $state({ groups: [], loose: [] });
export const readLibrary = () => window.bridge.components().then((l) => Object.assign(library, l), (e) => console.warn(e.message));
const names = () => [...library.groups.flatMap((g) => g.components.map((c) => c.name)), ...library.loose.map((c) => c.name)];
export const isInstance = (classes) => classes.some((c) => names().includes(c));
// The component an instance is of (its class), and a part's name ("alto__text-2" → "Text 2"); else null.
export const componentName = (classes) => classes.find((c) => names().includes(c)) ?? null;
export const partName = (classes) => {
  const p = classes.find((c) => c.includes("__") && !c.includes("--") && names().includes(c.split("__")[0]))?.split("__")[1].replace(/-/g, " ");
  return p ? p[0].toUpperCase() + p.slice(1) : null;
};
export const isComponent = (classes) => classes.some((c) => names().includes(c) || (!c.includes("--") && names().includes(c.split("__")[0])));
// Multi-edit variants (D16): on, a part selected on the Components canvas selects the same part
// in every variation; stays as left.
export const multiEdit = $state({ on: false });
// The component a selection is in, and how → null | {g, c, variant (the one it is or sits in),
// root (the variation's own element), instance (in a page of the site)}.
export function componentAt(selected) {
  if (!selected) return null;
  const classes = selected.node.classes;
  const g = library.groups.find((g) => g.file === selected.page);
  if (g) {
    const c = g.components.find((c) => classes.some((x) => x === c.name || x.startsWith(`${c.name}__`)));
    const variant = c?.variants.find((v) => v.path.join() === selected.path.slice(0, v.path.length).join());
    return c && variant ? { g, c, variant, root: variant.path.length === selected.path.length } : null;
  }
  for (const g of library.groups)
    for (const c of g.components)
      if (classes.includes(c.name)) return { g, c, variant: c.variants.find((v) => v.name && classes.includes(`${c.name}--${v.name}`)) ?? c.variants.find((v) => !v.name), instance: true };
  return null;
}
// The state being edited on the Components canvas (D23): ":hover", ".is-open"…, "" = Default.
export const editState = $state({ name: "" });
export const STATES = { ":hover": "Hover", ":focus-visible": "Focus", ":active": "Pressed", ":disabled": "Disabled" };
export const stateName = (st) => STATES[st] ?? st.slice(1);
// The state a write or a read of the selection goes to: the one being edited, on a main that has it.
export function stateOf(selected) {
  const at = editState.name && componentAt(selected);
  return at && !at.instance && at.c.states?.includes(editState.name) ? editState.name : "";
}
// What frame page `src` shows in a state (D23) → [{path, state}]: on a group page, `editing` on
// each variation of its components that have it; on a page, the instances held in one (`heldStates`).
export const heldStates = $state({ list: [] }); // [{src, path, state}] from the canvas file
export function stateFor(src, editing) {
  const g = library.groups.find((g) => g.file === src);
  if (g) return editing ? g.components.filter((c) => c.states?.includes(editing)).flatMap((c) => c.variants.map((v) => ({ path: v.path, state: editing }))) : [];
  return heldStates.list.filter((h) => h.src === src);
}
// An element of a page of the site that is an instance or a part of one (D6): its classes are a
// component's or a part's (a part's class lives only in its component).
// Only a component with a main (in a group) locks its instances: one only in the sheet is free.
const mains = () => library.groups.flatMap((g) => g.components.map((c) => c.name));
export const isLocked = (classes) => classes.some((c) => mains().includes(c));
export const inInstance = (selected) => !!selected && !library.groups.some((g) => g.file === selected.page) && selected.node.classes.some((c) => !c.includes("--") && mains().includes(c.split("__")[0]));
// The instance made a variation in place (D13): {page, path, block, name} from New variant to
// Done or Cancel; it edits as a main, the page around it stays still.
export const placing = $state({ at: null });
