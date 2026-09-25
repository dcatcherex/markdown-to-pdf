// Font lists for the theme editor: fonts bundled with md2pdf + fonts installed on this computer.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { ROOT } from './paths.js';

const run = (cmd, args) => new Promise((resolve) => {
  execFile(cmd, args, { maxBuffer: 16 * 1024 * 1024, timeout: 15000, windowsHide: true }, (err, stdout) => resolve(err ? '' : String(stdout)));
});

/** Families bundled in node_modules/@fontsource (work offline, on every computer). */
export function bundledFonts() {
  const dir = path.join(ROOT, 'node_modules', '@fontsource');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).map((slug) => {
    try {
      const css = fs.readFileSync(path.join(dir, slug, '400.css'), 'utf8');
      return css.match(/font-family:\s*'([^']+)'/)?.[1];
    } catch { return null; }
  }).filter(Boolean).sort();
}

// Strip style words so "Leelawadee UI Bold (TrueType)" → "Leelawadee UI"
const STYLE_WORDS = /\s+(Thin|Hairline|ExtraLight|Extra Light|UltraLight|Light|SemiLight|Semilight|Regular|Book|Medium|SemiBold|Semibold|DemiBold|Demibold|Bold|ExtraBold|Extra Bold|UltraBold|Black|Heavy|Italic|Oblique|Condensed|SemiCondensed|Narrow|Variable)\b/gi;

async function windowsFonts() {
  const names = new Set();
  for (const hive of ['HKLM', 'HKCU']) {
    const out = await run('reg', ['query', `${hive}\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts`]);
    for (const line of out.split(/\r?\n/)) {
      const m = line.match(/^\s{2,}(.+?)\s+REG_SZ\s+/);
      if (!m) continue;
      for (const part of m[1].replace(/\s*\((TrueType|OpenType|All res)\)\s*$/i, '').split(' & ')) {
        const fam = part.replace(STYLE_WORDS, '').trim();
        if (fam) names.add(fam);
      }
    }
  }
  return [...names];
}

async function fcListFonts() {
  const out = await run('fc-list', [':', 'family']);
  const names = new Set();
  for (const line of out.split('\n')) {
    const fam = line.split(',')[0].trim();
    if (fam) names.add(fam);
  }
  return [...names];
}

let cache = null;
/** Fonts installed on this computer (cached for the session). */
export async function systemFonts() {
  if (cache) return cache;
  let list = [];
  if (process.platform === 'win32') list = await windowsFonts();
  else list = await fcListFonts();
  cache = [...new Set(list)].sort((a, b) => a.localeCompare(b));
  return cache;
}
