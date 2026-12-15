<script>
  import { tick } from "svelte";
  import Icon from "../../ui/Icon.svelte";
  import Applied from "./Applied.svelte";
  import StyleButton from "./StyleButton.svelte";

  // A list's section (Fill, Effects), open with a value (D9): while the target or a winning rule
  // declares one of `names`, or after its "+", which writes `first` ([property, value or async () =>
  // value]) and focuses its field. `plus` {label, title, run(e, open, add)} keeps the + on the open one.
  let { s, p, title, names, first, plus = null, children } = $props();
  const open = $derived(p.added === `${s.el}|${title}` || names.some((n) => s.p[n].tag !== "none"));
  async function add(e) {
    const [prop, value] = first;
    const box = e.currentTarget.closest(".style__section");
    p.added = `${s.el}|${title}`;
    await tick();
    box.querySelector(`[data-prop="${prop}"]`)?.focus();
    s.write(prop, typeof value === "function" ? await value() : value);
  }
</script>

<div class="style__section" data-section={title} data-open={open}>
  <h2 class="style__title">{title}<span class="style__tools"><StyleButton {s} {p} kind={title} />{#if !open || plus}<button class="style__add" style:anchor-name="--add-{title}" aria-label={plus?.label ?? `Add ${title.toLowerCase()}`} title={plus?.title ?? `${first[0]}: ${typeof first[1] === "string" ? first[1] : "the first color token"}`}
    data-add={title} disabled={!s.can} onclick={(e) => (plus ? plus.run(e, open, add) : add(e))}><Icon name="plus" /></button>{/if}</span></h2>
  {#if open}<Applied {s} kind={title} />{@render children()}{/if}
</div>
