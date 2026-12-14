<script>
  import Icon from "../../ui/Icon.svelte";
  import { refusal } from "../../ui/refusal.js";

  // Code tab (design/ydem-ui/formato-exportar.html, step 1): the selection as it is outside the
  // app, HTML over CSS, each with its Copy button; the file's form (<style>@scope) never shows.
  // Elements in blue, classes in magenta, the rest plain; a guide per level; a long line wraps one
  // step in under its own start. `selected` {page, path, node}; `rules` changes after every
  // write, and the code is read again then.
  let { selected, rules = null } = $props();
  let code = $state(null);
  $effect(() => {
    void rules;
    const { page, path, node } = selected;
    window.bridge.plain({ page, path: [...path], el: { tag: node.tag, classes: [...node.classes] } }).then((r) => (code = r));
  });
  const copy = (what) => window.bridge.plain({ page: selected.page, path: [...selected.path], el: { tag: selected.node.tag, classes: [...selected.node.classes] }, copy: what });

  // The text → lines {depth, gap, parts: [[kind, text]]}: kind "t" element, "c" class, "a" attribute
  // or property, "v" a var() (kept whole on a line), "" plain. The level is the indentation over the smallest step.
  function lines(text, css) {
    const rows = text.replace(/\n+$/, "").split("\n");
    const step = Math.min(...rows.map((l) => l.match(/^ */)[0].length).filter(Boolean)) || 4;
    let gap = false;
    return rows.flatMap((l) => {
      if (!l.trim()) return (gap = true), [];
      const row = { depth: Math.round(l.match(/^ */)[0].length / step), gap, parts: css ? cssParts(l.trim()) : htmlParts(l.trim()) };
      gap = false;
      return [row];
    });
  }
  const HTML = /(<\/?)([a-z][\w-]*)|(\sclass=)"([^"]*)"|(\s[\w:-]+=)/gi;
  function htmlParts(l) {
    const out = [];
    let at = 0;
    for (const m of l.matchAll(HTML)) {
      out.push(["", l.slice(at, m.index)]);
      if (m[2]) out.push(["", m[1]], ["t", m[2]]);
      else if (m[3]) out.push(["a", m[3]], ["", '"'], ["c", m[4]], ["", '"']);
      else out.push(["a", m[5]]);
      at = m.index + m[0].length;
    }
    return [...out, ["", l.slice(at)]].filter(([, t]) => t);
  }
  function cssParts(l) {
    if (l.startsWith("@")) return [["a", l.replace(/\s*\{$/, "")], ["", l.endsWith("{") ? " {" : ""]];
    const decl = l.match(/^([\w-]+:)(.*)$/);
    if (decl && !l.endsWith("{")) return [["a", decl[1]], ...decl[2].split(/(var\(--[\w-]+\))/).filter(Boolean).map((t) => [t.startsWith("var(") ? "v" : "", t])];
    return l.split(/(\.-?[a-z_][\w-]*)/i).filter(Boolean).map((t) => [t.startsWith(".") ? "c" : "", t]);
  }
</script>

{#snippet block(title, text, css, what)}
  <div class="code__section">
    <h2 class="code__title">{title}<button class="code__copy" data-copy={what} onclick={() => copy(what)}><Icon name="copy" />Copy {title}</button></h2>
    <div class="code__text" data-code={what}>
      {#each lines(text, css) as l, i (i)}
        <p class="code__line" class:code__line--gap={l.gap} style:--d={l.depth}>{#each l.parts as [k, t], j (j)}{#if k === "t"}<b class="code__tag">{t}</b>{:else if k === "c"}<b class="code__class">{t}</b>{:else if k === "a"}<i class="code__attr">{t}</i>{:else if k === "v"}<span class="code__var">{t}</span>{:else}{t}{/if}{/each}</p>
      {/each}
    </div>
  </div>
{/snippet}

{#if code?.error}
  <p class="code__note code__note--pad">{refusal(code.error)}</p>
{:else if code}
  <section class="code" aria-label="Code">
    {@render block("HTML", code.html, false, "html")}
    {#if code.css}{@render block("CSS", code.css, true, "css")}{:else}<p class="code__note code__note--pad">no CSS of its own</p>{/if}
  </section>
{:else}
  <p class="code__note code__note--pad">reading…</p>
{/if}
