<script>
  // An attribute of the element (ATTRS): Enter writes it, Escape gives it back.
  let { s, p, name, prefix = "", none } = $props();
  const attrs = $derived(s.selected.node.attrs);
  const v = $derived(attrs[name] ?? "");
</script>

<label class="style__field" data-origin={attrs[name] != null ? "here" : "none"} title={name}>
  {#if prefix}<span class="style__prefix">{prefix}</span>{/if}
  <input class="style__input" data-attr={name} value={v} placeholder={none} spellcheck="false" disabled={!s.can || p.many > 1}
    onkeydown={(e) => (e.key === "Enter" ? e.currentTarget.blur() : e.key === "Escape" && ((e.currentTarget.value = v), e.currentTarget.blur()))} onchange={(e) => p.writeAttr(name, e.currentTarget.value.trim())} />
</label>
