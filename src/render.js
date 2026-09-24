// Markdown → a complete HTML page. The preview and the PDF export both load this same page.
import fs from 'node:fs';
import path from 'node:path';
import MarkdownIt from 'markdown-it';
import anchor from 'markdown-it-anchor';
import footnote from 'markdown-it-footnote';
import taskLists from 'markdown-it-task-lists';
import attrs from 'markdown-it-attrs';
import texmath from 'markdown-it-texmath';
import katex from 'katex';
import hljs from 'highlight.js';
import matter from 'gray-matter';
import { loadTheme, themeCSS, fontStylesheets } from './theme.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

function makeMarkdown() {
  const md = new MarkdownIt({
    html: true,
    linkify: true,
    typographer: true,
    highlight(code, lang) {
      if (lang === 'mermaid') return `<pre class="mermaid">${esc(code)}</pre>`;
      if (lang && hljs.getLanguage(lang)) {
        try { return `<pre class="hljs"><code class="language-${esc(lang)}">${hljs.highlight(code, { language: lang, ignoreIllegals: true }).value}</code></pre>`; } catch {}
      }
      return `<pre class="hljs"><code>${esc(code)}</code></pre>`;
    },
  });
  let n = 0;
  md.use(anchor, {
    // Thai-safe ids: keep letters, marks and numbers; prefix to keep them valid & unique
    slugify: (s) => `h${++n}-` + s.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60),
  });
  md.use(footnote).use(taskLists, { enabled: false }).use(attrs, { allowedAttributes: ['id', 'class', 'style'] });
  md.use(texmath, { engine: katex, delimiters: 'dollars', katexOptions: { throwOnError: false } });
  return md;
}

/** Page breaks: <!-- pagebreak -->, <!-- page-break -->, \newpage, \pagebreak on their own line */
function preprocess(src) {
  return src
    .replace(/^﻿/, '')
    .replace(/^[ \t]*(<!--\s*page-?break\s*-->|\\newpage|\\pagebreak)[ \t]*$/gim, '\n<div class="page-break"></div>\n');
}

function buildToc(html, depth, tocTitle) {
  const items = [];
  const re = /<h([1-6])[^>]*\sid="([^"]+)"[^>]*>([\s\S]*?)<\/h\1>/g;
  let m;
  while ((m = re.exec(html))) {
    const level = Number(m[1]);
    if (level < 2 || level > depth) continue;
    const text = m[3].replace(/<[^>]+>/g, '').trim();
    items.push(`<li class="toc-l${level}"><a href="#${m[2]}"><span class="toc-text">${text}</span></a></li>`);
  }
  if (!items.length) return '';
  return `<nav class="toc"><h2 class="toc-title">${esc(tocTitle)}</h2><ol>${items.join('')}</ol></nav>`;
}

/**
 * @param {string} file   absolute path of the .md file
 * @param {object} opts   { theme, mode: 'preview'|'print', assetBase, cover, toc }
 */
export function renderFile(file, opts = {}) {
  const src = fs.readFileSync(file, 'utf8');
  const { data: fm, content } = matter(src);
  const theme = loadTheme(opts.theme || fm.theme || 'default');
  const md = makeMarkdown();
  let body = md.render(preprocess(content));

  // Title: frontmatter → first H1 → file name
  const h1 = body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
  const title = fm.title || (h1 ? h1[1].replace(/<[^>]+>/g, '').trim() : path.basename(file, path.extname(file)));
  const date = fm.date instanceof Date ? fm.date.toISOString().slice(0, 10) : fm.date;
  const meta = { title, subtitle: fm.subtitle || '', author: fm.author || '', date: date || '' };

  // Cover page (frontmatter `cover: true` or --cover)
  const wantCover = opts.cover ?? fm.cover ?? false;
  let cover = '';
  if (wantCover) {
    if (!fm.title && h1) body = body.replace(h1[0], ''); // the H1 moves to the cover
    cover = `<section class="cover">
      <div class="cover-inner">
        <h1 class="cover-title">${esc(meta.title)}</h1>
        ${meta.subtitle ? `<p class="cover-subtitle">${esc(meta.subtitle)}</p>` : ''}
        <div class="cover-meta">${[meta.author, meta.date].filter(Boolean).map(esc).join(' · ')}</div>
      </div>
    </section>`;
  }

  // Table of contents (frontmatter `toc: true` / `toc: 3` or --toc)
  const tocOpt = opts.toc ?? fm.toc ?? false;
  const toc = tocOpt ? buildToc(body, typeof tocOpt === 'number' ? tocOpt : 3, fm.tocTitle || (/[\u0E00-\u0E7F]/.test(content) ? 'สารบัญ' : 'Contents')) : '';

  const needsMath = /class="katex/.test(body);
  const needsMermaid = /class="mermaid"/.test(body);
  const fonts = fontStylesheets(theme);
  // Relative images (./img.png) are served from the markdown file's folder
  const base = opts.assetBase || '/files/';
  body = body.replace(/(<img\b[^>]*?\ssrc=")(?![a-z]+:|\/|#)([^"]+)"/gi, (_, pre, src) => `${pre}${base}${src}"`);

  const html = `<!doctype html>
<html lang="${esc(fm.lang || 'th')}">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
${fonts.map((h) => `<link rel="stylesheet" href="${h}">`).join('\n')}
<link rel="stylesheet" href="/nm/highlight.js/styles/github.css">
${needsMath ? '<link rel="stylesheet" href="/nm/katex/dist/katex.min.css">' : ''}
<link rel="stylesheet" href="/static/base.css">
<style id="theme-css">${themeCSS(theme, meta)}</style>
<script>window.MD2PDF = ${JSON.stringify({ mode: opts.mode || 'print', theme: theme.id, file: opts.fileId ?? '' })};</script>
${needsMermaid ? '<script src="/nm/mermaid/dist/mermaid.min.js"></script>' : ''}
<script src="/static/client.js"></script>
<script src="/nm/pagedjs/dist/paged.polyfill.js"></script>
</head>
<body>
${cover}
${toc}
<main class="doc">
${body}
</main>
</body>
</html>`;
  return { html, theme, meta };
}
