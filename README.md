# md2pdf

Turn Markdown (from any AI) into a PDF with **your** layout: fonts, colors, header and footer, cover page, table of contents.
The live preview and the exported PDF are the **same page rendered by the same engine** (Chromium + Paged.js), so what you see is exactly what you get.

**Docs:** [User manual](USER_MANUAL.md) for everyday use · [Architecture](ARCHITECTURE.md) for how it works and how to extend it

## Setup (once)

1. Install **Node.js 18+** from https://nodejs.org
2. Open this folder in a terminal and run:
   ```
   npm install
   ```
   (Or just double-click `md2pdf.bat`; it installs on first run.)

No browser download needed: export uses **Microsoft Edge** (built into Windows) or Google Chrome.
To use another Chromium browser, set `MD2PDF_BROWSER` to its .exe path.

## Use it

**Drag & drop (Windows)**
- Drop `.md` files or a folder onto **`md2pdf.bat`**. The PDFs are saved next to the `.md` files.
- Drop a `.md` file or folder onto **`preview.bat`** to open the live preview. Use **Export PDF** in the toolbar to save.
- Double-click **`theme-editor.bat`** to design a theme with a live preview.

**Terminal**
```
node bin/md2pdf.js report.md                         # export report.pdf next to it
node bin/md2pdf.js report.md --theme formal          # choose a theme
node bin/md2pdf.js report.md --cover --toc           # add a cover page + table of contents
node bin/md2pdf.js report.md --device phone          # report-phone.pdf, pages sized for a phone
node bin/md2pdf.js report.md --device all            # phone + 8" tablet + 10" tablet PDFs
node bin/md2pdf.js "example md" --out pdf            # a whole folder, PDFs into ./pdf
node bin/md2pdf.js report.md --watch                 # re-export every time you save
node bin/md2pdf.js preview report.md                 # live preview in your browser
node bin/md2pdf.js editor report.md                  # theme editor with live preview
node bin/md2pdf.js themes                            # list themes
```
Run `npm link` once to use the shorter `md2pdf ...` from any folder.

## Per-file settings (optional frontmatter)

Put this at the very top of a `.md` file:
```yaml
---
title: ข้อเสนอโครงการ
subtitle: สำหรับ The Art Plastic Surgery Hospital
author: Jone
date: 2026-09-24
theme: formal     # default | formal | modern | or your own
cover: true       # cover page
toc: true         # table of contents (or 2 = only H2)
tocTitle: สารบัญ
---
```
Without frontmatter, the title comes from the first `# Heading`.

## Theme editor

Double-click **`theme-editor.bat`**, or drop your own `.md` file onto it (or run `node bin/md2pdf.js editor report.md`).
You can also click **Edit theme** in the preview toolbar.

- Change page size, margins, fonts, sizes, colors, header/footer, options and custom CSS on the left, and the real page layout updates on the right.
- Colors change instantly. Changes that move text around (fonts, sizes, margins) re-flow the pages in about a second.
- **Save theme** writes `themes/<name>.yaml`. It then appears in every theme dropdown and works with `--theme <name>`.
- **Export PDF** saves a PDF with the current settings, even before you save the theme.
- The font list shows the bundled fonts (same on every computer) and the fonts installed on your computer.

## Themes

Themes are YAML files in `themes/`. Copy `default.yaml`, rename it (e.g. `edlab.yaml`), change it, and use `--theme edlab`.
The preview reloads automatically when you save a theme, so you can design it live.

| Setting | Examples |
| --- | --- |
| `page.size` | `A4`, `A5`, `Letter`, `A4 landscape` |
| `page.margin` | `20mm 18mm 22mm 18mm` (top right bottom left) |
| `fonts.heading` / `body` / `mono` | `IBM Plex Sans Thai`, `Sarabun`, `Noto Serif Thai`, or any installed font such as `TH Sarabun New` |
| `fonts.size`, `lineHeight` | `11pt`, `1.6` |
| `colors.*` | text, heading, accent, table header, code background… |
| `header` / `footer` | left / center / right with `{title}` `{page}` `{pages}` `{author}` `{date}` |
| `options` | `h1PageBreak`, `numberedHeadings`, `justify`, `headerOnFirstPage` |
| `css` | any extra CSS |

Bundled offline fonts: Sarabun, IBM Plex Sans Thai, IBM Plex Sans Thai Looped, Noto Sans Thai, Noto Serif Thai, JetBrains Mono.
For your own font files, put them in `themes/` and add them to the theme:
```yaml
fontFiles:
  - { family: "My Font", src: "fonts/MyFont-Regular.ttf", weight: 400 }
  - { family: "My Font", src: "fonts/MyFont-Bold.ttf", weight: 700 }
fonts:
  body: My Font
```

## Markdown features

Headings, lists, task lists, tables (split across pages cleanly), code with highlighting, quotes, footnotes, images (relative paths work),
math (`$...$`, `$$...$$`), Mermaid diagrams (```` ```mermaid ````), and PDF bookmarks from headings.

**New page:** put `<!-- pagebreak -->` on its own line.

## How it works

```
.md → markdown-it → HTML + theme CSS → Paged.js (splits into pages) → preview in your browser
                                                                   ↘ Edge/Chrome prints the same page → .pdf
```

| File | Purpose |
| --- | --- |
| `bin/md2pdf.js` | Command line |
| `src/render.js` | Markdown → HTML page |
| `src/theme.js` | Theme YAML → CSS |
| `src/server.js` | Local server for the preview and export |
| `src/pdf.js` | Prints to PDF with Edge/Chrome |
| `src/fonts.js` | Font lists for the theme editor |
| `static/editor.*` | Theme editor page |
| `static/base.css` | Base document styles (all driven by theme variables) |
