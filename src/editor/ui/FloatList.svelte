<script>
  // A list that floats to the left of the right panel, top on the button that opens it (D21): the
  // Styles of a section, the modes of a container. `anchor`: the button's anchor-name; `name`: its
  // own class (the smoke finds it by it); `label`; `onclose()` on Escape; the content as children.
  // The one marked `data-focus` gets the focus, else its 1st input, else the list.
  // `below`: a dropdown under its button instead, right edges aligned (a section's +, sessão 9).
  let { anchor, name = "", label, onclose, below = false, children } = $props();
</script>

<div class="float-list {name}" class:float-list--below={below} role="dialog" tabindex="-1" aria-label={label} popover="manual" style:position-anchor={anchor}
  {@attach (d) => (d.showPopover(), (d.querySelector("[data-focus]") ?? d.querySelector("input") ?? d).focus())} onkeydown={(e) => e.key === "Escape" && onclose()}>
  {@render children()}
</div>
