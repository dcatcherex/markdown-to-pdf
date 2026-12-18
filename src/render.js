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
  md.use(anchor, {
    // GitHub-style ids (Thai kept), so links like [see](#1-install) work on GitHub and in the PDF.
    // Duplicates get -1, -2 … like GitHub.
    slugify: (s) => s.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '').replace(/\s/g, '-') || 'section',
    uniqueSlugStartIndex: 1,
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

/**
 * Table of contents. Page numbers use CSS target-counter(), which Paged.js looks up with a CSS
 * selector. Heading ids may start with a digit ("1-install"), which isn't a valid selector, so each
 * heading also gets an invisible <span id="_tN"> that the TOC points to for its page number.
 */
function buildToc(html, depth, tocTitle) {
  const items = [];
  let n = 0;
  const body = html.replace(/<h([1-6])([^>]*\sid="([^"]+)"[^>]*)>([\s\S]*?)<\/h\1>/g, (all, lvl, attrs, id, inner) => {
    const level = Number(lvl);
    if (level < 2 || level > depth) return all;
    const target = `_t${++n}`;
    const text = inner.replace(/<[^>]+>/g, '').trim();
    items.push(`<li class="toc-l${level}"><a href="#${id}" data-target="#${target}"><span class="toc-text">${text}</span></a></li>`);
    return `<h${lvl}${attrs}><span id="${target}" class="toc-target"></span>${inner}</h${lvl}>`;
  });
  if (!items.length) return { toc: '', body: html };
  return { toc: `<nav class="toc"><h2 class="toc-title">${esc(tocTitle)}</h2><ol>${items.join('')}</ol></nav>`, body };
}

/**
 * @param {string} file   absolute path of the .md file
 * @param {object} opts   { theme, device, mode: 'preview'|'print', assetBase, cover, toc }
 */
export function renderFile(file, opts = {}) {
  const src = fs.readFileSync(file, 'utf8');
  const { data: fm, content } = matter(src);
  const theme = loadTheme(opts.theme || fm.theme || 'default', { device: opts.device || fm.device });
  const md = makeMarkdown();
  let body = md.render(preprocess(content));
  // Page-break markers → a class on the element that follows them
  body = body.replace(/<div class="page-break"><\/div>\s*(?:<div class="page-break"><\/div>\s*)*(<([a-z][a-z0-9]*)\b[^>]*>|$)/gi, (all, tag) => {
    if (!tag) return '';
    return /\sclass="/.test(tag) ? tag.replace(/\sclass="/, ' class="break-before ') : tag.replace(/^<([a-z][a-z0-9]*)/i, '<$1 class="break-before"');
  });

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
  let toc = '';
  if (tocOpt) {
    const tocTitle = fm.tocTitle || (/[\u0E00-\u0E7F]/.test(content) ? 'สารบัญ' : 'Contents');
    ({ toc, body } = buildToc(body, typeof tocOpt === 'number' ? tocOpt : 3, tocTitle));
  }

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
<script>window.MD2PDF = ${JSON.stringify({ mode: opts.mode || 'print', theme: theme.id, device: theme.device || '', file: opts.fileId ?? '' })};</script>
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
