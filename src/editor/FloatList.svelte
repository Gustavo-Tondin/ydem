<script>
  // A list that floats to the left of the right panel, top on the button that opens it (D21): the
  // Styles of a section, the modes of a container. `anchor`: the button's anchor-name; `name`: its
  // own class (the smoke finds it by it); `label`; `onclose()` on Escape; the content as children.
  // `below`: a dropdown under its button instead, right edges aligned (a section's +, sessão 9).
  let { anchor, name = "", label, onclose, below = false, children } = $props();
</script>

<div class="float-list {name}" class:float-list--below={below} role="dialog" tabindex="-1" aria-label={label} popover="manual" style:position-anchor={anchor}
  {@attach (d) => (d.showPopover(), (d.querySelector("input") ?? d).focus())} onkeydown={(e) => e.key === "Escape" && onclose()}>
  {@render children()}
</div>

<style>
  /* to the left of the right panel, top on the button (D21) */
  .float-list {
    position: fixed;
    inset: auto;
    top: anchor(top);
    right: calc(anchor(--panel-right left) + 0.5rem);
    width: 15rem;
    max-height: 22rem;
    margin: 0;
    overflow-y: auto;
    padding: 0.25rem;
    border: none;
    border-radius: var(--radius-field);
    background: var(--control-strong);
    color: inherit;
    box-shadow: 0 0 0 1px var(--line), 0 0.5rem 1.5rem rgb(0 0 0 / 30%);
    position-try-fallbacks: flip-block;
  }

  .float-list--below {
    top: calc(anchor(bottom) + 0.25rem);
    right: anchor(right);
    width: 12rem;
  }

  .float-list:focus-visible,
  .float-list :global(:focus-visible) {
    outline: var(--ring) solid var(--accent);
  }
</style>
