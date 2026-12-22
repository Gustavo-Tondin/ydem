// What the server tells every client at `initialize`: the work cycle, when to call each tool,
// how to work as the app does, the format of the files (docs/formato.md) and the canvas file.
// Clients cut it near 4,000 characters and some near 2,000: the cycle and the tools come first and
// stand alone in the first 1,800; the whole stays under 3,900 (test/core/mcp-instructions.test.js).
export const instructions = `The design file is the site: a folder of plain HTML and CSS shown on canvases of frames. You edit the files; the app reloads them. The tools see and check (read-only), but four commands; only \`show\` and \`open\` open a window.

Work cycle:
1. Write or edit the files.
2. \`screenshot\` and \`check\` the page at every width of its frames, or the design frame (\`project_info\` lists them).
3. Fix what they show, then repeat 2.
4. \`show\` the page so the user sees it; if no window has it, offer to.
Never say the work is done without a clean \`check\` at every width. A problem you leave: name it and why.

When to call each tool:
- \`project_info\`: first; format, pages, sheets, canvases, frames, components.
- \`screenshot\`: a page or element at a width, or in a state (\`:hover\`); says what came or went since \`check\`.
- \`check\`: what breaks the format, then layout, accessibility and loading, per width; no \`page\`: every page and group.
- \`compare\`: pixels against a reference.
- \`tree\`: boxes, when a place or size is off.
- \`rules\`: which rule wins, before changing one.
- \`tokens\`: before a colour, font, radius.
- \`styles\`: before giving a class; Styles, components; \`organize\`: what repeats.
- \`selection\`: "this", the user's.
- \`open\`: another folder.
- Commands (the app's own edit, one Ctrl+Z): \`breakpoint\`, \`component\`, \`page\`, \`rename\` (layer, page, canvas).

Work as the app does: structure by command, content by file. Draw screens on a design canvas, a frame each, any size, no \`@media\` (tools take \`frame\` by name). Breakpoints only when asked, on a breakpoint canvas: one board per page, a frame per breakpoint, a breakpoint only where the layout changes; a layout per width is never a variation (\`.c--x\`). Space: gap and padding, centre by the parent; never margin.

The format (\`format: clean\` in \`project_info\`; a blocking problem locks its file in the app, a warning does not):
1. Every page links \`tokens.css\`, \`components.css\`, \`styles.css\`, in this order, each in \`@layer <name> { }\`.
2. \`tokens.css\`: \`:root, [data-c="m"]\` (collection c), \`[data-c="n"]\`, only \`--tokens\`, a mode's \`color: var(--x)\`, and the reset \`*, ::before, ::after\`. \`components.css\`: BEM \`.c\`, \`.c__part\`, \`.c--variant\`, \`.c:hover\`/\`.c.is-x\`, \`@media (Apx < width <= Bpx)\`. \`styles.css\`: only \`.name { }\`, one section's.
3. An element's own CSS is a \`<style>\` that is its first child: \`<style>@scope { :scope { … } @media (360px < width <= 768px) { :scope { … } } }</style>\`. \`:scope\` holds the source's values; each other width one \`@media\` range inheriting only the source; never \`max-width\`/\`min-width\`. One declaration per property, lengths in px (the panel's unit); no comments, \`!important\`, \`if()\`.
4. \`style=""\` only where a \`<style>\` cannot go (\`img\`, \`input\`, SVG…), no per-width value; never both.
5. Every layer is named: \`data-name="Hero"\`. Text goes in a text element.
6. Forbidden: JavaScript (\`<script>\`, \`on…=\`), a class no sheet defines.
7. A component's main is in \`.ydem/components/<group>.html\`; its class on a page = an instance. Its own: text, \`src\`/\`alt\`/\`href\`, \`data-*\`, a part's \`<style>\`, a variable \`--c-x\` on its root. Parts, tags, order: the main's; change them there.

Ask before creating \`.ydem/\`. Design canvas: \`.ydem/design/<name>.html\`, a page with \`<base href="../../">\`, its \`<body>\` only frames: \`<div data-name="Home"><style>@scope { :scope { position: absolute; left: 0; top: 0; width: 390px; height: 844px; container-type: size; contain: layout; } }</style>…</div>\`; Fit content: no height, \`inline-size\`. In a frame \`cqw\`/\`cqh\`, never \`vw\`/\`vh\`.
Breakpoint canvas: \`.ydem/canvas/<name>.html\`. A board per page: \`<section class="frame" data-src="index.html" data-widths="1440 360" data-x data-y>\`; widths, \`data-source\`, \`data-range\`: by \`breakpoint\`. A reference: \`<figure class="ref" data-src="ref.png" data-x data-y>\`, compared with the frame on its left.
`;
