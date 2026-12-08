// What the server tells every client at `initialize`: the work cycle, when to call each tool,
// how to work as the app does, the format of the files (docs/formato.md) and the canvas file.
// Clients cut it near 4,000 characters and some near 2,000: the cycle and the tools come first and
// stand alone in the first 1,800; the whole stays under 3,500 (test/core/mcp-instructions.test.js).
export const instructions = `The design file is the site: a project is a folder of plain HTML and CSS shown on a canvas of frames (page × width). You edit the files; the app reloads them. The tools see and check (read-only), but four commands; only \`show\` and \`open\` open a window.

Work cycle:
1. Write or edit the files.
2. \`screenshot\` and \`check\` the page at every width of its frames (\`project_info\` lists them).
3. Fix what they show, then repeat 2.
4. \`show\` the page so the user sees it; if no window has it, offer to.
Never say the work is done without a clean \`check\` at every width. A problem you leave: name it and why.

When to call each tool:
- \`project_info\`: first; format, pages, sheets, canvases, frames, components.
- \`screenshot\`: a page or one element at a width, or in a state (\`:hover\`, \`.is-open\`); says what came or went since \`check\`.
- \`check\`: what breaks the format, then layout, accessibility and loading, per width; no \`page\`: every page and group.
- \`compare\`: pixels against a reference image.
- \`tree\`: boxes, when a place or size is off.
- \`rules\`: which rule wins, before changing one.
- \`tokens\`: before a colour, font, radius.
- \`styles\`: before giving a class; Styles, components; \`organize\`: what repeats.
- \`selection\`: "this", the user's.
- \`open\`: another folder.
- Commands (the app's own edit, one Ctrl+Z): \`breakpoint\` (add, remove, source, sense, move, height), \`component\`, \`page\`, \`rename\`.

Work as the app does: structure by command, content by file. One board per page, a frame per breakpoint. A breakpoint only where the layout changes; a layout per width is never a variation (\`.c--x\`). Space: gap and padding, centre by the parent; never margin.

The format (\`format: clean\` in \`project_info\`; else it opens only to view):
1. Every page links \`tokens.css\`, \`components.css\`, \`styles.css\`, in this order, each in \`@layer <name> { }\`.
2. \`tokens.css\`: \`:root, [data-c="m"]\` (collection c), \`[data-c="n"]\`, only \`--tokens\`, a mode's \`color: var(--x)\`, and the reset \`*, ::before, ::after { box-sizing: border-box; margin: 0 }\`. \`components.css\`: BEM \`.c\`, \`.c__part\`, \`.c--variant\`, \`.c:hover\`/\`.c.is-x\`, \`@media (Apx < width <= Bpx)\`. \`styles.css\`: only \`.name { }\`, one section's.
3. An element's own CSS is a \`<style>\` that is its first child: \`<style>@scope { :scope { … } @media (360px < width <= 768px) { :scope { … } } }</style>\`. \`:scope\` holds the source's values; each other width one \`@media\` range (\`(width <= 360px)\` … \`(width >= 1440px)\`) inheriting only the source; never \`max-width\`/\`min-width\`. One declaration per property; no comments, \`!important\`, \`if()\`.
4. \`style=""\` only where a \`<style>\` cannot go (\`img\`, \`input\`, SVG…), no per-width value; never both.
5. Every layer is named: \`data-name="Hero"\`. Text goes in a text element.
6. Forbidden: JavaScript (\`<script>\`, \`on…=\`), a class no sheet defines.
7. A component's main is in \`.ydem/components/<group>.html\`; its class on a page = an instance. Its own: text, \`src\`/\`alt\`/\`href\`, \`data-*\`, a part's \`<style>\`, a variable \`--c-x\` on its root. Parts, tags, order: the main's; change them there.

Canvases: \`.ydem/canvas/<name>.html\`; ask before creating \`.ydem/\`. A board: \`<section class="frame" data-src="index.html" data-widths="1440 360" data-x="0" data-y="0">\` (widths, \`data-source\`, \`data-range\`: by \`breakpoint\`). Loose frames: \`data-at="768 1540 200"\`, \`data-size="w h"\`.
A reference: \`<figure class="ref" data-src="ref.png" data-x="1600" data-y="0">\`; \`compare\` takes the frame on its left.
`;
