<script>
  import Icon from "../../../ui/Icon.svelte";
  import StyleField from "../StyleField.svelte";

  // Other (K2): the declarations with no field, each in mono with its −.
  let { s, p } = $props();
  // `+` opens a row with the name and value to type; Enter on the value writes it.
  async function addOther(input) {
    const name = input.closest(".other-row").querySelector("[data-other-name]").value.trim().toLowerCase();
    if (!/^-?[a-z][a-z0-9-]*$/.test(name)) return void (p.otherFailed = `"${name}" is not a property name`);
    if (!input.value.trim()) return;
    await s.write(name, input.value);
    p.otherFailed = s.failed?.prop === name ? s.failed.message : "";
    if (!p.otherFailed) p.adding = null;
  }
</script>

<div class="style__section" data-section="Other">
  <h2 class="style__title">Other<span class="style__tools">
    <button class="style__add" aria-label="Add property" title="Add property: a declaration with no field" data-other-add disabled={!s.can} onclick={() => (p.adding = s.el)}><Icon name="plus" /></button>
  </span></h2>
  {#each s.other as d (d.name)}
    {@const ignored = !CSS.supports(d.name, d.value)}
    <div class="other-row" class:is-ignored={ignored} data-other={d.name} title={ignored ? "the browser ignores this" : null}>
      <span class="other-row__name" title="{d.name} · {d.note}">{d.name}</span>
      <StyleField {s} name={d.name} placeholder="" />
      <button class="style__action style__action--panel other-row__remove" aria-label="Remove {d.name}" title="Remove" data-other-remove={d.name} disabled={!s.can} onclick={() => s.write(d.name, "")}><Icon name="minus" /></button>
    </div>
  {/each}
  {#if p.adding === s.el}
    <div class="other-row other-row--new" data-other-new>
      <label class="style__field"><input class="style__input" data-other-name placeholder="property" spellcheck="false" aria-label="Property" {@attach (el) => el.focus()}
        onkeydown={(e) => (e.key === "Enter" || e.key === "Tab") && e.currentTarget.value.trim() && (e.preventDefault(), e.currentTarget.closest(".other-row").querySelector("[data-other-value]").focus())} /></label>
      <label class="style__field"><input class="style__input" data-other-value placeholder="value" spellcheck="false" aria-label="Value" onkeydown={(e) => e.key === "Enter" && addOther(e.currentTarget)} /></label>
      <button class="style__action style__action--panel other-row__remove" aria-label="Cancel" title="Cancel" onclick={() => (p.adding = null)}><Icon name="x" /></button>
    </div>
    {#if p.otherFailed}<p class="style__note style__note--failed">{p.otherFailed}</p>{/if}
  {/if}
</div>
