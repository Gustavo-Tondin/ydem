<script>
  import Icon from "../../../ui/Icon.svelte";
  import AttrField from "../AttrField.svelte";
  import Named from "../Named.svelte";

  // Form field (D6: input, textarea, select): Type (an input's), Placeholder, Name, Required.
  let { s, p } = $props();
  const selected = $derived(s.selected);
  const FIELD = ["input", "textarea", "select"];
  const TYPES = { text: "Text", email: "Email", number: "Number", tel: "Phone", url: "URL", password: "Password", search: "Search", date: "Date", time: "Time", checkbox: "Checkbox", radio: "Radio" };
  const typed = $derived(selected?.node.attrs?.type?.toLowerCase() || "text");
</script>

{#if FIELD.includes(selected.node.tag)}
  <div class="style__section" data-section="Form field">
    <h2 class="style__title">Form field</h2>
    {#if selected.node.tag === "input"}
      <div class="prop-row prop-row--default" data-field="type">
        <span class="prop-row__label">Type</span>
        <div class="prop-row__controls"><Named {s} {p} prop="type" names={TYPES} now={typed} onpick={(v) => p.writeAttr("type", v === "text" && !selected.node.attrs.type ? "" : v)} origin={selected.node.attrs.type ? "here" : "none"} /></div>
      </div>
    {/if}
    {#if selected.node.tag !== "select"}
      <div class="prop-row prop-row--default" data-field="placeholder">
        <span class="prop-row__label">Placeholder</span>
        <div class="prop-row__controls"><AttrField {s} {p} name="placeholder" none="None" /></div>
      </div>
    {/if}
    <div class="prop-row prop-row--default" data-field="name">
      <span class="prop-row__label">Name</span>
      <div class="prop-row__controls"><AttrField {s} {p} name="name" none="None" /></div>
    </div>
    <div class="prop-row prop-row--fields" data-field="required">
      <div class="prop-row__controls">
        <button class="check" role="checkbox" aria-checked={selected.node.attrs.required != null} data-attr="required" title="required" disabled={!s.can || p.many > 1}
          onclick={() => p.writeAttr("required", selected.node.attrs.required == null)}><span class="check__box"><Icon name="check" /></span>Required</button>
      </div>
    </div>
    {#if p.attrFailed}<p class="style__note style__note--failed">{p.attrFailed}</p>{/if}
  </div>
{/if}
