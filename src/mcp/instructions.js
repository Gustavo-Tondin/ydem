// What the server tells every client at `initialize`: the work cycle, when to call each tool,
// the format of the files (docs/formato.md) and the canvas file. Clients cut it near
// 4,000 characters and some near 2,000: the cycle and the tools come first and stand alone in the
// first 1,800; the whole stays under 3,500 (test/core/mcp-instructions.test.js).
export const instructions = `The design file is the site: a project is a folder of plain HTML and CSS, no JavaScript, shown on a canvas of frames (pages × widths). You edit the files; the app reloads them. The tools only see and check (read-only). Only \`show\` and \`open\` open a window.

Work cycle:
1. Write or edit the files.
2. \`screenshot\` and \`check\` the page at every width its frames have on the canvas (\`project_info\` lists them).
3. Fix what they show, then repeat 2.
4. \`show\` the page so the user sees it; if no window has it, offer to.
Never say the work is done without a clean \`check\` at every width. A problem you leave: name it and why.

When to call each tool:
- \`project_info\`: first; format, pages, sheets, canvases, frames, references.
- \`screenshot\`: a page or one element at a width, or in a state (\`:hover\`, \`.is-open\`).
- \`check\`: what breaks the format, then layout, accessibility and loading problems at each width.
- \`compare\`: with a reference image (a Figma export); the pixels that differ.
- \`tree\`: each element's box, when a position or size is wrong.
- \`rules\`: which rule wins on an element and where from (own, Style, component), before changing it.
- \`tokens\`: before writing a colour, font or radius; the variables by collection and mode.
- \`styles\`: before giving a class; the Styles and components, their use; \`organize\`: what repeats.
- \`selection\`: when the user says "this"; what is selected.
- \`open\`: to work on another folder.

The format (the app edits a folder only when \`project_info\` says \`format: clean\`; else it opens only to view):
1. Every page links \`tokens.css\`, \`components.css\`, \`styles.css\`, in this order, each all in \`@layer <name> { }\`.
2. \`tokens.css\`: \`:root, [data-c="m"]\` (collection c, default m), \`[data-c="n"]\` (\`data-c="n"\` on a container), only \`--tokens\`, and the reset \`*, ::before, ::after { box-sizing: border-box; margin: 0 }\`. \`components.css\`: BEM, \`.c\`, \`.c__part\`, \`.c--variant\`, states \`.c:hover\`/\`.c.is-x\`, \`@media (max-width: Npx)\`. \`styles.css\`: only \`.name { }\`, one section's (Typography, Fill, Border or Effects).
3. An element's own CSS is a \`<style>\` that is its first child: \`<style>@scope { :scope { … } @media (max-width: 768px) { :scope { … } } }</style>\`. \`:scope\` holds the source width's values; \`@media (max-width: Npx)\` per width below it, widest first, then \`(min-width: Npx)\` per width above, narrowest first. One declaration per property, no comments, no \`!important\`, no \`if()\`.
4. \`style=""\` only where a \`<style>\` cannot go (\`img\`, \`input\`, \`video\`, SVG…), one value for every width; never both.
5. \`data-name="Hero"\` names a layer. Text goes in a text element (\`p\`, \`span\`, \`h1\`–\`h6\`…), never loose.
6. Forbidden: JavaScript (\`<script>\`, \`on…=\`), a class no sheet defines.
7. A component's main is in \`.ydem/components/<group>.html\`; an element with its class on a page is an instance. Its own: text, \`src\`/\`alt\`/\`href\`, \`data-*\`, a part's \`<style>\`, a variable \`--c-x\` on its root. Parts, tags, order: the main's; change them there.

The canvas is a file you may write: each \`.ydem/canvas/<name>.html\` (else \`.canvas.html\`; else one 1440 frame per page). Ask the user before creating \`.ydem/\`.
A frame: \`<section class="frame" data-src="index.html" data-widths="1440 768 360" data-x="0" data-y="0">\`; \`data-source="768"\` marks the source width, else the widest.
A reference image at real size: \`<figure class="ref" data-src="img/ref/home.png" data-x="1600" data-y="0">\`; \`compare\` alone takes the frame on its left.
`;
