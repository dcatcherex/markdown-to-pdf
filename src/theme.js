// Loads a theme (YAML) and turns it into CSS: variables, @page rules, header/footer.
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { ROOT } from './paths.js';

export const THEMES_DIR = path.join(ROOT, 'themes');
const FONTSOURCE_DIR = path.join(ROOT, 'node_modules', '@fontsource');

const DEFAULTS = {
  name: 'Untitled theme',
  page: { size: 'A4', margin: '20mm 18mm 22mm 18mm' },
  fonts: {
    heading: 'IBM Plex Sans Thai',
    body: 'Sarabun',
    mono: 'JetBrains Mono',
    size: '11pt',
    lineHeight: 1.6,
    headingWeight: 600,
  },
  colors: {
    text: '#1f2328',
    heading: '#0b3d91',
    accent: '#1e6fd9',
    muted: '#6b7280',
    border: '#d0d7de',
    tableHeaderBg: '#eef3fb',
    tableHeaderText: '#0b3d91',
    tableStripeBg: '#f8fafc',
    codeBg: '#f6f8fa',
    quoteBg: '#f3f6fb',
  },
  header: { left: '', center: '', right: '' },
  footer: { left: '', center: '', right: '{page} / {pages}' },
  cover: { background: '#0b3d91', text: '#ffffff' },
  options: {
    h1PageBreak: false,      // start every H1 on a new page
    numberedHeadings: false, // auto-number H2/H3 (1., 1.1)
    justify: false,          // justify body text
    headerOnFirstPage: true, // show header/footer on the first page
  },
  fontFiles: [],             // custom fonts: [{ family, src, weight, style }]
  css: '',                   // extra raw CSS appended at the end
};

// ---------- devices (screen-sized PDFs) ----------
// A device preset is laid on top of any theme: it keeps the theme's fonts and colors and changes the
// page to the screen's shape, with margins, text size and header/footer that suit reading on it.
// PDF readers fit the page width to the screen, so the page's proportions matter more than its size.
export const DEVICES = {
  phone: {
    name: 'Phone (6–7")',
    page: { size: '90mm 160mm', margin: '7mm 6mm 10mm 6mm', boxFontSize: '7pt' },
    fonts: { size: '10.5pt', lineHeight: 1.55 },
    header: { left: '', center: '', right: '' },
    footer: { left: '', center: '{page} / {pages}', right: '' },
    css: `
h1 { font-size: 1.6em; } h2 { font-size: 1.3em; } h3 { font-size: 1.1em; }
ul, ol { padding-left: 1.2em; }
blockquote { padding: 0.5em 0.7em; border-left-width: 3px; }
table { font-size: 0.82em; } th, td { padding: 0.3em 0.4em; }
pre.hljs { font-size: 0.85em; padding: 0.6em 0.7em; }
.cover { padding: 0 8mm; } .cover-title { font-size: 2em; }`,
  },
  tablet8: {
    name: 'Tablet 8"',
    page: { size: '120mm 180mm', margin: '11mm 10mm 13mm 10mm', boxFontSize: '7.5pt' },
    fonts: { size: '10.5pt', lineHeight: 1.6 },
    css: `
table { font-size: 0.9em; } th, td { padding: 0.4em 0.5em; }
.cover { padding: 0 12mm; } .cover-title { font-size: 2.3em; }`,
  },
  tablet10: {
    name: 'Tablet 10" or larger',
    page: { size: '160mm 228mm', margin: '14mm 14mm 16mm 14mm', boxFontSize: '8pt' },
    fonts: { size: '11pt', lineHeight: 1.6 },
    css: '.cover { padding: 0 15mm; }',
  },
};

/** "phone", "tablet10-landscape", … → the preset (landscape swaps width and height), or null. */
export function devicePreset(device) {
  if (!device || device === 'none' || device === 'theme') return null;
  const m = String(device).toLowerCase().match(/^([a-z0-9]+)(-landscape)?$/);
  const base = m && DEVICES[m[1]];
  if (!base) throw new Error(`Unknown device: "${device}". Available: ${Object.keys(DEVICES).join(', ')} (add -landscape to turn one)`);
  if (!m[2]) return base;
  const [w, h] = base.page.size.split(' ');
  return { ...base, name: base.name + ' landscape', page: { ...base.page, size: `${h} ${w}` } };
}

/** Lay a device preset over a loaded theme. Long words and URLs always wrap on small pages. */
export function applyDevice(t, device) {
  const d = devicePreset(device);
  if (!d) return t;
  const { name, css, ...rest } = d;
  const out = deepMerge(t, rest);
  out.device = device;
  out.css = `${t.css || ''}
/* device: ${name} */
main.doc { overflow-wrap: anywhere; }
${css || ''}`;
  return out;
}

function deepMerge(base, over) {
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return over ?? base;
  const out = { ...base };
  for (const [k, v] of Object.entries(over || {})) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) ? deepMerge(base[k] || {}, v) : v;
  }
  return out;
}

export function listThemes() {
  if (!fs.existsSync(THEMES_DIR)) return [];
  return fs.readdirSync(THEMES_DIR)
    .filter((f) => /\.ya?ml$/i.test(f))
    .map((f) => {
      const id = f.replace(/\.ya?ml$/i, '');
      let name = id;
      try { name = YAML.parse(fs.readFileSync(path.join(THEMES_DIR, f), 'utf8'))?.name || id; } catch {}
      return { id, name, file: path.join(THEMES_DIR, f) };
    });
}

export function resolveThemeFile(theme) {
  if (!theme) theme = 'default';
  if (/\.ya?ml$/i.test(theme) && fs.existsSync(theme)) return path.resolve(theme);
  for (const ext of ['.yaml', '.yml']) {
    const p = path.join(THEMES_DIR, theme + ext);
    if (fs.existsSync(p)) return p;
  }
  throw new Error(`Theme not found: "${theme}". Available: ${listThemes().map((t) => t.id).join(', ')}`);
}

// ---------- drafts (unsaved themes from the theme editor, kept in memory) ----------

const drafts = new Map();
export function setDraft(key, data) { drafts.set(String(key), data || {}); }

/** Theme data with every default filled in (what the editor shows). */
export function themeData(theme) {
  const t = loadTheme(theme);
  const { id, file, ...data } = t;
  return data;
}

const THEME_ID = /^[a-z0-9][a-z0-9_-]{0,40}$/;
/** Write a theme to themes/<id>.yaml. Returns the file path. */
export function saveTheme(id, data, { overwrite = false } = {}) {
  if (!THEME_ID.test(id || '')) throw new Error('Theme id must be lowercase letters, numbers, - or _ (e.g. "edlab")');
  const file = path.join(THEMES_DIR, id + '.yaml');
  if (fs.existsSync(file) && !overwrite) {
    const err = new Error(`Theme "${id}" already exists`);
    err.code = 'EEXIST';
    throw err;
  }
  const clean = deepMerge(DEFAULTS, data || {});
  delete clean.id; delete clean.file;
  const header = `# md2pdf theme "${id}" — made with the theme editor. You can also edit this file by hand.\n`;
  fs.writeFileSync(file, header + YAML.stringify(clean, { lineWidth: 0 }));
  return file;
}

export function loadTheme(theme, { device } = {}) {
  return applyDevice(loadBaseTheme(theme), device);
}

function loadBaseTheme(theme) {
  if (typeof theme === 'string' && theme.startsWith('draft:')) {
    const t = deepMerge(DEFAULTS, drafts.get(theme.slice(6)) || {});
    t.id = theme;
    t.file = path.join(THEMES_DIR, '_draft.yaml');
    return t;
  }
  const file = resolveThemeFile(theme);
  const raw = YAML.parse(fs.readFileSync(file, 'utf8')) || {};
  const t = deepMerge(DEFAULTS, raw);
  t.id = path.basename(file).replace(/\.ya?ml$/i, '');
  t.file = file;
  return t;
}

// ---------- fonts ----------

const slug = (family) => family.trim().replace(/^['"]|['"]$/g, '').toLowerCase().replace(/\s+/g, '-');
const firstFamily = (stack) => String(stack).split(',')[0].trim().replace(/^['"]|['"]$/g, '');

/** Returns <link> URLs for bundled @fontsource fonts used by the theme. */
export function fontStylesheets(t) {
  const families = new Set();
  for (const key of ['heading', 'body', 'mono']) {
    for (const fam of String(t.fonts[key] || '').split(',')) families.add(fam.trim().replace(/^['"]|['"]$/g, ''));
  }
  const links = [];
  for (const fam of families) {
    if (!fam) continue;
    const dir = path.join(FONTSOURCE_DIR, slug(fam));
    if (!fs.existsSync(dir)) continue; // system font — the OS provides it
    for (const f of fs.readdirSync(dir)) {
      if (/^[1-9]00(-italic)?\.css$/.test(f)) links.push(`/nm/@fontsource/${slug(fam)}/${f}`);
    }
  }
  return links;
}

const q = (fam) => (/^[\w-]+$/.test(fam) && !/\s/.test(fam) ? fam : `'${fam.replace(/'/g, '')}'`);
function stack(value, generic) {
  const fams = String(value).split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
  return [...fams.map(q), "'Sarabun'", "'Noto Sans Thai'", 'Tahoma', generic, "'Segoe UI Emoji'", "'Apple Color Emoji'", "'Noto Color Emoji'"].join(', ');
}

// ---------- header / footer ----------

const cssString = (s) => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ') + '"';

/** "{title} — page {page} of {pages}" → CSS content value */
function contentValue(tpl, meta) {
  if (!tpl) return 'none';
  const parts = [];
  const re = /\{(title|page|pages|date|author|subtitle)\}/g;
  let last = 0, m;
  while ((m = re.exec(tpl))) {
    if (m.index > last) parts.push(cssString(tpl.slice(last, m.index)));
    const key = m[1];
    if (key === 'page') parts.push('counter(page)');
    else if (key === 'pages') parts.push('counter(pages)');
    else parts.push(cssString(meta[key] ?? ''));
    last = re.lastIndex;
  }
  if (last < tpl.length) parts.push(cssString(tpl.slice(last)));
  return parts.join(' ') || 'none';
}

// ---------- CSS ----------

export function themeCSS(t, meta = {}) {
  const c = t.colors, f = t.fonts, o = t.options;
  const box = (pos, side) => `  @${pos}-${side} { content: ${contentValue((pos === 'top' ? t.header : t.footer)[side], meta)}; }`;
  const boxes = ['top', 'bottom'].flatMap((p) => ['left', 'center', 'right'].map((s) => box(p, s))).join('\n');
  const empty = ['top', 'bottom'].flatMap((p) => ['left', 'center', 'right'].map((s) => `  @${p}-${s} { content: none; }`)).join('\n');

  const custom = (t.fontFiles || []).map((ff) => `@font-face { font-family: '${ff.family}'; src: url('/themefile/${encodeURIComponent(ff.src)}'); font-weight: ${ff.weight || 400}; font-style: ${ff.style || 'normal'}; }`).join('\n');

  return `${custom}
:root {
  --font-heading: ${stack(f.heading, 'sans-serif')};
  --font-body: ${stack(f.body, 'sans-serif')};
  --font-mono: ${stack(f.mono, 'monospace')};
  --font-size: ${f.size};
  --line-height: ${f.lineHeight};
  --heading-weight: ${f.headingWeight};
  --c-text: ${c.text};
  --c-heading: ${c.heading};
  --c-accent: ${c.accent};
  --c-muted: ${c.muted};
  --c-border: ${c.border};
  --c-th-bg: ${c.tableHeaderBg};
  --c-th-text: ${c.tableHeaderText};
  --c-stripe: ${c.tableStripeBg};
  --c-code-bg: ${c.codeBg};
  --c-quote-bg: ${c.quoteBg};
  --c-cover-bg: ${t.cover.background};
  --c-cover-text: ${t.cover.text};
  --text-align: ${o.justify ? 'justify' : 'left'};
}

@page {
  size: ${t.page.size};
  margin: ${t.page.margin};
${boxes}
}
${o.headerOnFirstPage ? '' : `@page :first {\n${empty}\n}`}
@page cover {
  margin: 0;
${empty}
}
@page {
  @top-left, @top-center, @top-right, @bottom-left, @bottom-center, @bottom-right {
    font-family: var(--font-body);
    font-size: ${t.page.boxFontSize || '8.5pt'};
    color: var(--c-muted);
  }
}

${o.h1PageBreak ? 'main h1:not(:first-child) { break-before: page; }' : ''}
${o.numberedHeadings ? `
body { counter-reset: h2 h3; }
main h2 { counter-increment: h2; counter-reset: h3; }
main h3 { counter-increment: h3; }
main h2::before { content: counter(h2) ". "; }
main h3::before { content: counter(h2) "." counter(h3) " "; }` : ''}

${t.css || ''}
`;
}
