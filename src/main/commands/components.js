// The components (D16): the groups with their mains, and their edits (src/main/structure.js), but
// the variation made in place, which lives with this window's undo.
import { instanceEdit, readComponents, variantEdit, variationFrom } from "../../core/components/index.js";
import { resolveInside } from "../../core/kit/index.js";
import { attempt } from "./index.js";

export function register(ipc, c) {
  // A variation made in place (D13): `instance-open` {page, path, el} makes a new variation from the
  // instance's and sets the instance to it, which edits as a main until `instance-done` {name}
  // (renamed, then `bake`: the variation takes what the instance has) or `instance-cancel` (all
  // undone); from open to done one undo step (`history.hold`). `c.variation` {page, path, block, name}.
  const inPlace = {
    open: (e) => {
      if (c.variation) throw new Error("a variation is open already");
      const { block, from } = variationFrom(c.root, e);
      c.history.hold();
      try {
        const made = variantEdit(c.root, "new", { block, from });
        c.put(made.writes);
        c.put(variantEdit(c.root, "set", { page: e.page, path: e.path, variant: made.name }).writes);
        c.variation = { page: e.page, path: [...e.path], block, name: made.name };
        return c.variation;
      } catch (err) {
        if (c.history.held === true) c.step(c.history.undo(c.read));
        c.history.release();
        throw err;
      }
    },
    done: (e) => {
      if (!c.variation) throw new Error("no variation is open");
      const was = c.variation;
      let name = was.name;
      if (e.name && e.name !== name) c.put(variantEdit(c.root, "rename", { block: was.block, from: name, to: e.name }).writes), (name = e.name);
      const r = instanceEdit(c.root, "bake", { page: was.page, path: was.path, source: e.source });
      c.put(r.writes);
      c.variation = null;
      c.history.release();
      return { path: r.path, name, lost: r.lost };
    },
    cancel: () => {
      if (!c.variation) return {};
      c.variation = null;
      if (c.history.held === true) c.step(c.history.undo(c.read));
      c.history.release();
      return {};
    },
  };
  ipc.handle("components", () => readComponents(c.root));
  // Create component from the selection: the page, components.css, the group's page and the
  // Components canvas in one undo step → {path, main: {file, path}} | {error}. The variations
  // (`variantEdit`): variant-new, variant-rename, variant-delete, variant-set, one undo step each.
  // The instances (D6): Reset, Make component variable (`instance-reset`, `instance-variable`).
  ipc.handle("edit-components", attempt((_event, { op, ...e }) => {
    const mine = op?.startsWith("instance-") && Object.hasOwn(inPlace, op.slice(9)) && inPlace[op.slice(9)];
    if (!mine) return c.s.components({ op, ...e });
    c.writable();
    if (e.page && !resolveInside(c.root, e.page)) throw new Error(`no page ${e.page}`);
    return mine(e);
  }));
}
