# md2pdf user manual

md2pdf turns Markdown files (for example, answers from ChatGPT, Claude or Gemini) into PDFs that **always have the same, good-looking layout**: your fonts, colors, header and footer.
What you see in the preview is exactly what you get in the PDF.

**Contents**
1. [Install (once)](#1-install-once)
2. [Make a PDF: the quick way](#2-make-a-pdf-the-quick-way)
3. [Live preview](#3-live-preview)
4. [Choose a theme](#4-choose-a-theme)
5. [Make your own theme with the theme editor](#5-make-your-own-theme-with-the-theme-editor)
6. [Writing Markdown that prints well](#6-writing-markdown-that-prints-well)
7. [Using the command line](#7-using-the-command-line)
8. [Editing a theme file by hand](#8-editing-a-theme-file-by-hand)
9. [Troubleshooting](#9-troubleshooting)
10. [FAQ](#10-faq)

---

## 1. Install (once)

1. Install **Node.js** (version 18 or newer) from <https://nodejs.org>. The "LTS" button is fine.
2. Put the md2pdf folder somewhere you like, for example `D:\ai\tools\markdown to pdf`.
3. Double-click **`md2pdf.bat`**. The first time, it installs what it needs (1–2 minutes, needs internet). After that it works offline.

You don't need to install a browser. md2pdf uses **Microsoft Edge**, which comes with Windows, or Google Chrome.

## 2. Make a PDF: the quick way

**Drag your `.md` file onto `md2pdf.bat`.**

The PDF appears next to the `.md` file, with the same name:

```
report.md   →   report.pdf
```

You can drop **several files at once**, or a **whole folder** to convert every `.md` file in it.

> Tip: to get a Markdown file from an AI chat, use its "Copy" or "Download" button, paste into a text editor (Notepad, VS Code), and save it as `something.md` with UTF-8 encoding.

## 3. Live preview

**Drag a `.md` file (or folder) onto `preview.bat`.** Your browser opens with the document laid out as real pages.

The toolbar at the top:

| Control | What it does |
| --- | --- |
| **File list** | Switch to another `.md` file in the same folder |
| **Theme list** | Try another theme; the pages re-draw immediately |
| **N pages** | How many pages the PDF will have |
| **Edit theme** | Opens the theme editor (see section 5) |
| **Export PDF** | Saves the PDF next to the `.md` file and shows where |

**Edit and watch:** keep the preview open, edit the `.md` file in your editor and save. The preview updates by itself and keeps your place on the page.

Close the black command window (or press `Ctrl+C` in it) when you're done.

## 4. Choose a theme

md2pdf comes with three themes:

| Theme | Look | Good for |
| --- | --- | --- |
| `default` | Clean, blue headings, IBM Plex Sans Thai + Sarabun | Everyday documents, notes, plans |
| `formal` | Serif (Noto Serif Thai), black and dark red, centered title | Proposals, letters, official reports |
| `modern` | Rounded Thai font, teal color, roomy | Presentations, handouts, marketing |

There are three ways to choose a theme, from strongest to weakest:

1. **In the preview**, pick it from the theme list, then click **Export PDF**.
2. **On the command line:** `--theme formal`.
3. **Inside the document**, at the very top (it applies whenever that file is exported):
   ```yaml
   ---
   theme: formal
   ---
   ```

If you don't choose one, `default` is used.

### PDFs for reading on a phone or tablet

An A4 page is too small to read on a phone. Choose a **device** to make pages shaped like the screen. A PDF reader then fits one page to the screen, so you never need to zoom or scroll sideways. The device works with any theme: you keep the theme's fonts and colors.

| Device | Page size | For |
| --- | --- | --- |
| `phone` | 90 × 160 mm | Phones, 6–7" screens. Page number only, no header |
| `tablet8` | 120 × 180 mm | 8" tablets (iPad mini, small Android tablets) |
| `tablet10` | 160 × 228 mm | Tablets of 10" or more (iPad, iPad Air/Pro, Galaxy Tab) |

Add `-landscape` to turn the page sideways, for example `tablet10-landscape`.

- **In the preview**, pick a device from the page-size list next to the theme list, then click **Export PDF**. The file is saved as `report-phone.pdf`, `report-tablet8.pdf`, and so on, so it doesn't replace your A4 PDF.
- **On the command line:** `md2pdf report.md --device phone`, or `--device all` for all three PDFs at once.
- **In the file:** add `device: phone` to the frontmatter.

Tips for phone PDFs: tables with more than 3–4 columns and wide Mermaid diagrams become small. Use `flowchart TD` (top to bottom) instead of `LR` for diagrams.

## 5. Make your own theme with the theme editor

Open it in any of these ways:

- Double-click **`theme-editor.bat`**. It uses a sample document.
- **Drag your own `.md` file onto `theme-editor.bat`**. This is best, because you design with your real content.
- Click **Edit theme** in the preview.

The settings are on the left, and the real pages of your document are on the right.

### The panel

| Section | Settings |
| --- | --- |
| **Theme** | *Start from*: the theme to copy. *Display name*: the name shown in theme lists. |
| **Page** | Size (A4, A5, B5, Letter, Legal), orientation, margins in millimeters |
| **Typography** | Heading, body and code fonts; body size (pt); line height; heading weight |
| **Colors** | Text, headings, accent/links, muted text, borders, table header/text/stripe, code and quote background, cover page colors |
| **Header & footer** | Left, center and right text for the top and bottom of each page |
| **Options** | Header on first page, start each H1 on a new page, number headings (1., 1.1), justify text |
| **Custom CSS** | Anything else (see section 8) |

**How fast does it update?**
- **Colors** change instantly.
- **Fonts, sizes, margins, page size**: the pages re-flow in about a second ("Updating layout…" shows while it works). You won't see a blank page, and the preview keeps your place.

**Header and footer placeholders:**

| Write | You get |
| --- | --- |
| `{title}` | The document title |
| `{page}` | The current page number |
| `{pages}` | The total number of pages |
| `{author}` | `author:` from the document's frontmatter |
| `{date}` | `date:` from the document's frontmatter |

Example: footer center `EdLab Experience · {page}/{pages}` gives `EdLab Experience · 3/8`.

**Fonts:** click a font box to see the list.
- *bundled* fonts come with md2pdf and look the same on every computer. **Prefer these for Thai.**
- *installed on this computer* fonts are fine for PDFs you make yourself. The PDF includes the font, so anyone can open it.
- You can also type any font name.

### Saving

1. Type a file name at the bottom, for example `edlab` (lowercase letters, numbers, `-` or `_`).
2. Click **Save theme**. It becomes `themes/edlab.yaml`.
3. The theme now appears in every theme list, and works with `--theme edlab`.

If the name already exists, md2pdf asks before overwriting it.
**Export PDF** in the editor uses your current settings, even if you haven't saved yet. This is handy for a quick test print.

## 6. Writing Markdown that prints well

### Settings at the top of a file (optional)

```yaml
---
title: ข้อเสนอโครงการสแกนเวชระเบียน
subtitle: สำหรับ The Art Plastic Surgery Hospital
author: Jone
date: 2026-09-24
theme: formal
device: phone      # page sized for a phone: phone, tablet8, tablet10 (see section 4)
cover: true        # adds a cover page
toc: true          # adds a table of contents with page numbers (toc: 2 = only ## headings)
tocTitle: สารบัญ    # default: สารบัญ for Thai documents, Contents otherwise
---
```

Without a `title:`, the first `# Heading` is used as the title.

### What you can use

| Markdown | Result |
| --- | --- |
| `# ## ###` | Headings (also become PDF bookmarks) |
| `**bold**`, `*italic*`, `~~strike~~`, `` `code` `` | Text styles |
| `- item`, `1. item`, `- [x] done` | Lists and checklists |
| `> quote` | A highlighted box |
| `\| a \| b \|` tables | Tables. Long tables continue on the next page, and rows are never cut in half |
| ```` ```python ```` | Code with colors |
| `$E=mc^2$`, `$$ … $$` | Math |
| ```` ```mermaid ```` | Diagrams (flowcharts, sequence diagrams, …) |
| `![alt](images/photo.png)` | Images. Paths are relative to the `.md` file |
| `text[^1]` + `[^1]: note` | Footnotes |
| `<!-- pagebreak -->` on its own line | Start a new page |
| `## Heading {.class #id}` | Add a class or id (advanced, for custom CSS) |

### Tips for AI-generated Markdown

- Ask the AI: *"Answer in Markdown with ## headings and tables."* The output then maps cleanly onto the theme.
- If a section should start on a new page, add `<!-- pagebreak -->` before it.
- Very wide tables (7+ columns) are easier to read in **A4 landscape**. Make a theme with that page size.
- Emoji work, but look different on each operating system.

## 7. Using the command line

Open a terminal (PowerShell) in the md2pdf folder. After running `npm link` once, you can type `md2pdf` from any folder. Otherwise use `node bin/md2pdf.js`.

```bash
md2pdf report.md                          # report.pdf next to it
md2pdf report.md --theme formal           # choose a theme
md2pdf report.md --cover --toc            # add a cover page and table of contents
md2pdf report.md --device phone           # report-phone.pdf, sized for a phone
md2pdf report.md --device all             # one PDF each for phone, tablet8, tablet10
md2pdf a.md b.md c.md                     # several files
md2pdf "D:\docs\meeting notes"            # every .md in a folder
md2pdf "D:\docs" --out "D:\docs\pdf"      # put the PDFs in another folder
md2pdf report.md --watch                  # re-export every time you save
md2pdf preview report.md                  # live preview
md2pdf editor report.md                   # theme editor
md2pdf themes                             # list themes and devices
md2pdf --help
```

| Option | Meaning |
| --- | --- |
| `-t`, `--theme <name or file.yaml>` | Theme to use |
| `-d`, `--device <name>` | Pages sized for a screen: `phone`, `tablet8`, `tablet10` (add `-landscape`). For export, a comma list or `all` makes one PDF per device |
| `-o`, `--out <folder>` | Where to save PDFs |
| `--cover` | Add a cover page |
| `--toc` | Add a table of contents |
| `-w`, `--watch` | Keep running and re-export on changes |
| `-p`, `--port <number>` | Preview/editor on a fixed port (default: any free port) |
| `--no-open` | Don't open the browser automatically |

## 8. Editing a theme file by hand

Themes are simple text files in the `themes` folder. You can copy one, rename it and edit it in any text editor. If a preview is open, it updates when you save.

```yaml
name: EdLab
page:
  size: A4                       # A4, A5, B5, Letter, Legal, or "A4 landscape", or "210mm 297mm"
  margin: 20mm 18mm 22mm 18mm    # top right bottom left
fonts:
  heading: IBM Plex Sans Thai
  body: Sarabun
  mono: JetBrains Mono
  size: 11pt
  lineHeight: 1.6
  headingWeight: 600
colors:
  heading: "#e4572e"
  accent: "#e4572e"
footer:
  center: "EdLab Experience · {page}/{pages}"
options:
  justify: true
css: |
  h2 { text-transform: uppercase; letter-spacing: 0.03em; }
```

Only include what you want to change. Anything you leave out uses the default value.

**Using your own font files** (for example, a brand font):

1. Put the font files in `themes/fonts/`.
2. Add them to the theme:
   ```yaml
   fontFiles:
     - { family: "Brand Sans", src: "fonts/BrandSans-Regular.ttf", weight: 400 }
     - { family: "Brand Sans", src: "fonts/BrandSans-Bold.ttf", weight: 700 }
   fonts:
     heading: Brand Sans
   ```

**Custom CSS examples** (in the `css:` field or the editor's Custom CSS box):

```css
h1 { text-align: center; border-bottom: 0; }          /* centered title, no line */
table { font-size: 0.85em; }                          /* smaller tables */
blockquote { border-left-color: #16a34a; }            /* green quote bar */
.cover { background: linear-gradient(135deg, #0b3d91, #1e6fd9); }  /* gradient cover */
img { border-radius: 8px; }
```

## 9. Troubleshooting

| Problem | Fix |
| --- | --- |
| **"Could not start a browser"** | Install Microsoft Edge or Google Chrome. Or set the `MD2PDF_BROWSER` environment variable to the full path of a Chromium-based browser (`chrome.exe`, `msedge.exe`, `brave.exe`). |
| **"node is not recognized"** | Node.js isn't installed, or the terminal was opened before installing it. Install Node.js, then open a new terminal or re-run the `.bat`. |
| **Thai text shows as boxes or looks wrong** | Use a bundled font (Sarabun, IBM Plex Sans Thai, Noto Sans Thai, Noto Serif Thai). Make sure the `.md` file is saved as **UTF-8**. |
| **The PDF looks different on a co-worker's computer when *they* export it** | You used a font that's installed only on your computer. Switch to a bundled font, or send them the PDF itself. PDFs always include their fonts. |
| **An image is missing** | Paths are relative to the `.md` file: `images/a.png` means an `images` folder next to the `.md` file. Web images (`https://…`) need internet at export time. |
| **A table or diagram leaves a big gap at the bottom of a page** | Diagrams and table rows aren't split across pages, so they move to the next page. Add `<!-- pagebreak -->` somewhere earlier, or make the diagram smaller. |
| **Preview doesn't update after saving** | Some network or cloud-synced folders don't report changes. Press **F5** in the browser. |
| **`npm install` fails** | Check your internet connection or proxy, then run `npm install` again in the md2pdf folder. |
| **"Theme not found"** | Run `md2pdf themes` to see the exact names. Names are the file name without `.yaml`. |
| **Git says "dubious ownership"** | Run `git config --global --add safe.directory "D:/ai/tools/markdown to pdf"`. |

## 10. FAQ

**Does it need internet?**
Only for the first `npm install`. After that, everything (fonts, preview, export) works offline.

**Does my document get uploaded anywhere?**
No. md2pdf runs a small web page on your own computer (`127.0.0.1`) that no other computer can reach.

**Can I share themes with my team?**
Yes. Send them the `.yaml` file and any font files it uses. They put it in their `themes` folder.

**Can I choose A5, or landscape?**
Yes. Use the Page section in the theme editor, or `size: A5` / `size: A4 landscape` in the theme file.

**Can I get the same style in Word (.docx)?**
Not yet. md2pdf makes PDFs. For editable documents, share the `.md` file together with the PDF.

**Why is the first export a bit slow?**
It starts Edge in the background (1–2 seconds). When you export many files at once, the browser starts once and is reused for all of them.
