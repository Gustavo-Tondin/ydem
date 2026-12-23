<div align="center">

<img src="packaging/icons/128x128.png" width="96" alt="">

# Ydem

**Design on a canvas that mirrors a real website.**

[Install](#install) · [Use it with an AI](#use-it-with-an-ai) · [Ydem × Figma](#ydem--figma-measured-once) · [Run from source](#run-from-source)

</div>

![Ydem with one page open at several widths, its layers on the left and the style panel on the right](.github/media/canvas.png)

## What Ydem is

Ydem is a visual editor for people who design websites and work with AI. You get what you expect from a design app: a canvas, frames, layers, variables, components. The difference is the file. There is nothing to translate from design to code, because the design **is** a folder of plain HTML and CSS stored on your computer.

So you can open your design in a browser, keep it in git, or edit it by hand. Your AI can edit it too, much faster than other MCPs, at the same time as you: it already knows HTML and CSS, and the canvas updates when a file changes.

The name comes from *idem*, Latin for "the same".

## What you can do

- **Draw freely**, with frames of any size, or **see a page at several widths** side by side.
- **Adjust by eye**: spacing, color, type and layout, with handles, snapping and a style panel.
- **Reuse**: variables with modes, styles, and components with variants.
- **Bring in** a static site you already have, and **export** an ordinary one.

## Where it stands

I'm a graphic designer, and I made Ydem because I wanted this tool for my own work. This is its first public version, so some things are worth knowing:

- It runs on **Linux only** for now.
- It works with plain HTML and CSS, organized [in a simple way of its own](#what-is-on-disk). It does not edit React or WordPress projects.
- Page scripts don't run on the canvas, and there is no pen tool.
- The format may still change before 1.0, so keep your projects in git.

If something breaks or feels wrong, [open an issue](https://github.com/Gustavo-Tondin/ydem/issues). It helps a lot.

## Install

Download `ydem-linux.AppImage` from the [latest release](https://github.com/Gustavo-Tondin/ydem/releases/latest), then:

```sh
chmod +x ydem-linux.AppImage
./ydem-linux.AppImage
```

If it does not open and the terminal mentions FUSE, install `libfuse2` (`sudo apt install libfuse2` on Ubuntu 22.04, `libfuse2t64` on 24.04).

**Updates.** Once a day Ydem asks GitHub whether there is a new version, and it replaces its own file only when you accept. To turn that off, open the app menu and uncheck **Check for updates daily**.

## Use it with an AI

Ydem comes with an MCP server, which lets the AI see the canvas and check its own work. In Claude Code:

```sh
claude mcp add --scope user ydem -- /path/to/ydem-linux.AppImage --mcp
```

Open a session in your project's folder and ask for what you want. The AI edits the files, takes screenshots, and looks for text that is cut off or boxes that overflow. It also knows what you have selected, so you can just say "this one".

## Ydem × Figma, measured once

I gave the same AI model the same task in both apps, each through its own MCP server: rebuild a task card from a real app, using its existing components, for desktop and mobile. Then check it against the original.

| | Ydem | Figma |
|---|---|---|
| Tokens used, in total | ~198,000 | ~1,200,000 |
| Time | ~1 min | ~3 min 15 s |
| Rounds of correction | 0 | 3 |

About **6× fewer tokens**. It was **one task, run once, by me** (December 2, 2026), so take it as a good sign, not as a benchmark. Three details to be fair:

- Most of those tokens are cached context, read again at each step, which costs less. Counting only new context and output, the difference is about **3×**.
- Figma's server requires about 33,000 tokens of instructions once per session. Leaving them out, building and checking took about 16,000 tokens of context in Ydem and 21,000 in Figma.
- I checked the Ydem result by the position and size of each box, not pixel by pixel.

## What is on disk

```
my-site/
├── index.html          ← a page
├── tokens.css          ← variables: colors, fonts, radii
├── components.css      ← components and their variants
├── styles.css          ← reusable styles
├── img/  fonts/
└── .ydem/              ← canvases, design frames and component sources
```

An element's own style lives inside it, in standard CSS:

```html
<section data-name="Hero">
  <style>@scope { :scope { display: grid; gap: 24px; } }</style>
  <h1>Hello</h1>
</section>
```

## Run from source

With Node.js 24:

```sh
npm install
npm start -- <folder>      # builds the editor and opens the folder
npm run dev -- <folder>    # the same, with the editor on Vite
npm test
```

To register the MCP server from the repository, build the editor once and point to the script:

```sh
npx vite build
claude mcp add --scope user ydem -- node "$PWD/src/mcp/server.js"
```

## License

[GPL-3.0 or later](LICENSE). © 2026 Gustavo Tondin.
