# md2pdf architecture

This document explains how md2pdf is built and why, for anyone changing the code.
For how to *use* the tool, see [USER_MANUAL.md](USER_MANUAL.md).

## 1. Goal and the one rule

**The preview and the PDF must look exactly the same.**

Most Markdown-to-PDF tools preview with one engine (a browser) and export with another (LaTeX, wkhtmltopdf, a PDF library), so the two never match. md2pdf avoids this by using **one page, rendered by one engine, for both**:

```
            ┌──────────────────────── the same /view page ────────────────────────┐
 .md ──► markdown-it ──► HTML + theme CSS ──► Paged.js splits it into pages ──┬──► browser preview (screen)
                                                                             └──► Edge/Chrome prints it ──► .pdf
```

Everything else in the design follows from this rule:

| Decision | Why |
| --- | --- |
| HTML + CSS, not LaTeX or a PDF library | Easy to style, great Thai text support, and a browser can show it live. |
| **Paged.js** for page layout | Shows real pages (size, margins, headers, footers, page numbers) *in the browser*, so the preview already has the PDF's page breaks. |
| **Chromium** prints the PDF (Edge on Windows, else Chrome) | Same engine as the preview, and already installed, so there is no big browser download. |
| A **local web server** serves the page | The preview and the export load the *same URL*, so they can't drift apart. |
| Themes are **YAML → CSS variables** | Non-programmers can edit them, and the editor can change colors instantly. |
| Fonts are **bundled** (`@fontsource`) | A PDF made on any computer looks the same, even without Thai fonts installed. |

## 2. Folder layout

```
bin/md2pdf.js        Command line: export, preview, editor, themes
src/
  paths.js           ROOT = the tool's own folder
  render.js          Markdown file → complete HTML page
  theme.js           Theme YAML → CSS; theme list, drafts, saving
  server.js          Local HTTP server (preview, editor, export, APIs)
  pdf.js             Starts Edge/Chrome with playwright-core and prints to PDF
  fonts.js           Font lists for the editor (bundled + installed)
static/
  base.css           All document styles, driven by CSS variables
  client.js          Runs inside every /view page (fonts, Mermaid, Paged.js, toolbar)
  preview.css        Screen-only look of the preview (gray desk, page shadows, toolbar)
  editor.html/css/js The theme editor page
themes/*.yaml        Themes (default, formal, modern, and any you save)
samples/showcase.md  A document that uses every feature
*.bat                Windows drag-and-drop launchers
```

## 3. Rendering pipeline (`src/render.js`)

`renderFile(file, opts)` returns one complete HTML page.

1. **Read and split frontmatter** with `gray-matter` (`title`, `subtitle`, `author`, `date`, `theme`, `cover`, `toc`, `tocTitle`, `lang`).
2. **Preprocess**: `<!-- pagebreak -->`, `\newpage` or `\pagebreak` alone on a line becomes `<div class="page-break">`. After markdown-it runs, each marker is removed and the element after it gets `class="break-before"`. An empty marker element would get a page to itself (a blank page) when it falls at the end of a page.
3. **markdown-it** with plugins:
   - `markdown-it-anchor`: heading ids. The custom slug keeps Thai letters and combining marks and adds a counter prefix (`h3-การติดตั้ง`) so ids are unique and valid.
   - `markdown-it-footnote`, `markdown-it-task-lists`, `markdown-it-attrs` (`{.class #id}`).
   - `markdown-it-texmath` + KaTeX: `$…$` and `$$…$$` are rendered to HTML on the server.
   - `highlight.js` for code blocks. ```` ```mermaid ```` blocks become `<pre class="mermaid">` and are drawn later in the browser.
4. **Title**: frontmatter `title`, else the first H1, else the file name. It is used for `<title>` (the PDF's title) and `{title}` in headers and footers.
5. **Cover** (`cover: true`): a `<section class="cover">` on a named page `cover` with no margins and no header or footer. If the title came from the H1, that H1 moves to the cover.
6. **Table of contents** (`toc: true` or a depth number): links to heading ids. Page numbers come from CSS `target-counter(attr(href), page)`, which Paged.js resolves.
7. **Relative images** (`![](img.png)`) are rewritten to `/files/<folder>/img.png` so the server can serve them from the Markdown file's folder.
8. **Assemble the page**: bundled font stylesheets, highlight.js CSS, KaTeX CSS (only if math is used), `base.css`, the theme CSS inline, `client.js`, Mermaid (only if used), then Paged.js.

`window.MD2PDF = { mode, theme, file }` tells `client.js` which mode it runs in:

| mode | Used by | Extra behavior |
| --- | --- | --- |
| `print` | PDF export | none |
| `preview` | preview window | toolbar, live reload |
| `embed` | iframe inside the theme editor | tells the editor when it's ready |

The three modes produce **identical page layout**. They differ only in things added *after* Paged.js has finished.

## 4. In the browser (`static/client.js`)

`client.js` loads **before** Paged.js and sets `window.PagedConfig`:

1. `before()`: draws Mermaid diagrams, then waits for `document.fonts.ready`. Paged.js must measure the final diagrams and fonts, or page breaks would be wrong.
2. Paged.js lays the content out into `.pagedjs_page` elements.
3. `after()`: sets `window.MD2PDF_DONE = true` and `window.MD2PDF_PAGES`. The PDF exporter waits for this flag.
4. Preview mode only: adds `preview.css`, the toolbar (file, theme, Edit theme, Export PDF) and a live-reload `EventSource('/events')`.

> **Why `preview.css` is added at runtime:** Paged.js reads and rewrites every stylesheet in the page. When `preview.css` was a normal `<link>`, Paged.js's processing hid the toolbar. Adding it after Paged.js finishes keeps it out of the page layout, which also guarantees it can never change the PDF.

## 5. Themes (`src/theme.js`)

A theme is YAML merged over `DEFAULTS` (so a theme file only needs the keys it changes):

```yaml
name, page{size, margin}, fonts{heading, body, mono, size, lineHeight, headingWeight},
colors{text, heading, accent, muted, border, tableHeaderBg, tableHeaderText, tableStripeBg, codeBg, quoteBg},
header{left, center, right}, footer{left, center, right}, cover{background, text},
options{h1PageBreak, numberedHeadings, justify, headerOnFirstPage}, fontFiles[], css
```

`themeCSS(theme, meta)` turns it into:

- **CSS variables** on `:root` (`--font-body`, `--c-heading`, …). `base.css` uses only these variables, never fixed values.
- An **`@page` rule** with size, margins and six margin boxes (`@top-left` … `@bottom-right`). `{page}` and `{pages}` become `counter(page)` and `counter(pages)`. `{title}`, `{author}` and `{date}` become quoted strings.
- Option rules: `@page :first` without header/footer, H1 page breaks, heading counters (the counters are reset on `body` and incremented on the heading itself, so they continue across pages).
- `@font-face` rules for `fontFiles`, then the theme's raw `css`.

**Font stacks.** Every font value is followed by `Sarabun, Noto Sans Thai, Tahoma, <generic>` and emoji fonts. A Latin-only font still shows Thai text correctly.

**Bundled fonts.** `fontStylesheets()` looks for `node_modules/@fontsource/<slug>` for each font family in the theme and links its weight files (`400.css`, `700.css`, …). A font not found there is assumed to be installed on the computer.

**Theme resolution order:** URL `?theme=` or CLI `--theme` → frontmatter `theme:` → `default`. A value ending in `.yaml` is treated as a file path.

**Drafts.** The editor's unsaved theme lives in memory (`setDraft(key, data)`) and is used through the theme id `draft:<key>`. It works everywhere a theme id works, including export.

**Saving.** `saveTheme(id, data, {overwrite})` checks `id` against `^[a-z0-9][a-z0-9_-]{0,40}$` and writes `themes/<id>.yaml` with defaults filled in.

**Devices.** `DEVICES` (`phone`, `tablet8`, `tablet10`) are partial themes for reading on a screen: a page with the screen's proportions, smaller margins, text size, header/footer, `page.boxFontSize` for the margin boxes, and extra CSS (tighter tables and code, `overflow-wrap: anywhere`). `loadTheme(theme, { device })` merges one over the loaded theme, so it works with every theme and draft. `-landscape` swaps width and height. Order: URL `?device=` or CLI `--device` → frontmatter `device:` → none; `device=none` means "the theme's own page". With a device, the PDF is named `<name>-<device>.pdf`.

## 6. Server (`src/server.js`)

`startServer({ root, theme, cover, toc, outDir, watch, port, initialFile })` listens on **127.0.0.1 only**, on a random free port unless `--port` is given.

| Route | Purpose |
| --- | --- |
| `GET /` | Redirects to `/view` for the first (or given) file |
| `GET /view?file=&theme=&mode=` | The rendered page (`mode` = `preview` default, `print`, `embed`) |
| `GET /editor?file=&theme=` | The theme editor |
| `GET /nm/*` | Files from `node_modules` (Paged.js, fonts, KaTeX, Mermaid, highlight.js) |
| `GET /static/*` | Files from `static/` |
| `GET /files/*` | Files from the documents folder (images) |
| `GET /themefile/*` | Files next to the themes (custom font files) |
| `GET /events` | Server-sent events: `reload` when a `.md`, theme, CSS or image changes |
| `GET /api/files` | Markdown files in the folder (up to 3 levels deep) |
| `GET /api/themes` | `[{id, name}]` |
| `GET /api/theme?id=` | Full theme data with defaults filled in |
| `GET /api/fonts` | `{bundled: [...], system: [...]}` |
| `POST /api/draft` | `{key, theme}` stores an unsaved theme |
| `POST /api/theme/save` | `{id, theme, overwrite}` writes a theme file. If it exists and `overwrite` isn't set, returns `{ok:false, exists:true}` |
| `POST /api/export` | `{file, theme}` writes the PDF and returns `{ok, out, pages}` |

**Safety:** `sendFile()` refuses paths outside its base folder (no `../`). The server only accepts connections from the same computer.

**Export** (`exportOne`) opens `/view?...&mode=print` in the browser and prints it (see §7). The CLI starts a temporary server for each folder, exports and stops it.

**Live reload** uses `fs.watch` (recursive) on the documents folder, `themes/` and `static/`. Changes are debounced for 150 ms.

## 7. PDF export (`src/pdf.js`)

`getBrowser()` starts one headless browser and reuses it for a whole batch. It tries these in order:

1. `MD2PDF_BROWSER` (path to any Chromium-based browser)
2. Windows: Edge, then Chrome. Mac and Linux: Chrome, then Edge.
3. Playwright's own Chromium (only if installed with `npx playwright install chromium`)

`printToPdf(url, out)`:

1. `page.goto(url)` and wait for `window.MD2PDF_DONE === true` (timeout 120 s).
2. `emulateMedia('print')`.
3. `page.pdf({ preferCSSPageSize: true, printBackground: true, margin: 0, outline: true, tagged: true })`.
   - `preferCSSPageSize`: the page size comes from the theme's `@page`.
   - Margins are 0 because Paged.js already drew the margins inside each page.
   - `outline`: PDF bookmarks from headings. `tagged`: accessible PDF structure.

## 8. Theme editor (`static/editor.*`)

```
┌──────────── /editor ────────────┐
│ panel (form)  │  iframe A (front, visible)   │
│               │  iframe B (back, hidden)     │
└─────────────────────────────────┘
```

- On load it fetches `/api/theme?id=<base>` and fills the form. Inputs with `data-path="colors.accent"` map directly to theme keys. Page size, margins and font size are read by `readSpecial()`.
- **Colors (instant):** writes CSS variables straight onto the visible iframe's `<html>` (`--c-heading`, …). There's no re-layout, so it takes about 40 ms. The draft is also sent to the server so a later export or re-layout uses it.
- **Everything else (re-layout):** debounced 200 ms (600 ms for text boxes; sliders update when released). Then:
  1. `POST /api/draft` with the whole theme.
  2. Load `/view?theme=draft:<key>&mode=embed` in the **hidden** iframe.
  3. The page sends `postMessage({type:'md2pdf-ready', pages})` when Paged.js is done.
  4. The editor copies zoom and scroll position, re-applies colors, and swaps the two iframes.

  Double-buffering means you never see a blank or half-drawn preview. Old renders that finish late are ignored (`renderSeq`).
- If the Markdown file changes on disk, the embed page sends `md2pdf-changed` and the editor re-renders.
- **Save** → `POST /api/theme/save`. When saving a copy of a built-in theme, its display name becomes the new file name.
- **Fonts** (`src/fonts.js`): the bundled list comes from `@fontsource`. Installed fonts come from the Windows registry (`HKLM`/`HKCU …\Fonts`, with style words like "Bold" removed) or from `fc-list` on Mac/Linux. The list is cached per server.

## 9. Command line (`bin/md2pdf.js`)

| Command | What it does |
| --- | --- |
| `md2pdf <files or folders…>` | Groups inputs by folder, starts one server per folder, exports every file, prints `✓ path (N pages, Xs)` |
| `md2pdf … --watch` | Exports, then re-exports on changes (one run at a time) |
| `md2pdf preview <file or folder>` | Starts a server with live reload and opens `/` in the default browser |
| `md2pdf editor [file or folder]` | Same, but opens `/editor` (default document: `samples/`) |
| `md2pdf themes` | Lists theme ids and names |

Options: `--theme`, `--out`, `--cover`, `--toc`, `--port`, `--no-open`. Arguments are parsed with Node's built-in `util.parseArgs`. There is no CLI framework.

## 10. Dependencies

| Package | Role |
| --- | --- |
| `markdown-it` + plugins | Markdown → HTML |
| `gray-matter`, `yaml` | Frontmatter and theme files |
| `highlight.js`, `katex`, `mermaid` | Code, math, diagrams |
| `pagedjs` | Page layout in the browser (polyfill, `auto` + `before`/`after` hooks) |
| `playwright-core` | Controls Edge/Chrome. No bundled browser |
| `@fontsource/*` | Offline fonts: Sarabun, IBM Plex Sans Thai (+ Looped), Noto Sans/Serif Thai, JetBrains Mono |

Node 18 or newer. ES modules (`"type": "module"`). There is no build step: the browser loads files from `static/` and `node_modules/` directly.

## 11. How to extend

**Add a theme setting** (for example, a heading underline color):
1. Add it to `DEFAULTS` in `src/theme.js`.
2. Output it in `themeCSS()`, ideally as a CSS variable.
3. Use the variable in `static/base.css`.
4. Add a control to `static/editor.html` with `data-path="colors.headingRule"`. If it's a color, add it to `COLOR_VARS` in `editor.js` so it updates instantly.

**Add a Markdown feature:** install a markdown-it plugin and `md.use(...)` it in `makeMarkdown()`. Add styles to `base.css`.

**Bundle another font:** `npm install @fontsource/<font-name>`. It's picked up automatically. Use the family name exactly as written in the package's CSS.

**Change what's in the toolbar:** `setupPreview()` in `static/client.js` and `static/preview.css`.

## 12. Known limits

- Paged.js 0.4 is the page engine. Very large documents (hundreds of pages) take a few seconds to lay out. Rare CSS features (floats that cross page breaks, complex multi-column layouts) may not split perfectly.
- Fonts installed on *your* computer only look the same on computers that also have them. Use bundled fonts for documents you share as source.
- The installed-font list on Windows comes from registry names, so a few unusual font families may show a slightly different name. Typing the exact family name always works.
- Live reload uses `fs.watch`. On network drives it may not see changes, so use the browser's refresh instead.
- There are no automated tests yet. The quickest check is exporting `samples/showcase.md` with each theme.
