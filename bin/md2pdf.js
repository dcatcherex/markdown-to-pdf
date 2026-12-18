#!/usr/bin/env node
// md2pdf — Markdown to PDF with themes. The preview and the PDF come from the same page.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { spawn } from 'node:child_process';
import { startServer, listMarkdown } from '../src/server.js';
import { closeBrowser } from '../src/pdf.js';
import { listThemes, DEVICES, devicePreset } from '../src/theme.js';
import { ROOT as ROOT_DIR } from '../src/paths.js';

const HELP = `
md2pdf — Markdown → PDF with the same layout every time

Usage
  md2pdf <file.md | folder> [more files...]   Export PDF(s) next to the .md files
  md2pdf preview <file.md | folder>           Open a live preview in your browser
  md2pdf editor [file.md | folder]            Theme editor: adjust a theme with a live preview, save it
  md2pdf themes                               List available themes

Options
  -t, --theme <name|file.yaml>   Theme to use (default: frontmatter "theme", else "default")
  -d, --device <name>            Size pages for reading on a screen: phone, tablet8, tablet10
                                 (add -landscape, e.g. tablet10-landscape). Export only: a
                                 comma list or "all" makes one PDF per device (report-phone.pdf …)
  -o, --out <folder>             Save PDFs into this folder instead
      --cover                    Add a cover page (title, subtitle, author, date)
      --toc                      Add a table of contents with page numbers
  -w, --watch                    Export: re-export when files change
  -p, --port <number>            Preview: port (default: random free port)
      --no-open                  Preview: don't open the browser automatically
  -h, --help

Examples
  md2pdf report.md
  md2pdf report.md --theme formal --cover --toc
  md2pdf report.md --device phone
  md2pdf report.md --device all
  md2pdf "example md" --out pdf
  md2pdf preview report.md
`;

const { values: a, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    theme: { type: 'string', short: 't' },
    device: { type: 'string', short: 'd' },
    out: { type: 'string', short: 'o' },
    cover: { type: 'boolean' },
    toc: { type: 'boolean' },
    watch: { type: 'boolean', short: 'w' },
    port: { type: 'string', short: 'p' },
    'no-open': { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  },
});

function openBrowser(url) {
  const cmd = process.platform === 'win32' ? ['explorer.exe', [url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { spawn(cmd[0], cmd[1], { stdio: 'ignore', detached: true }).unref(); } catch {}
}

/** Group input paths by folder so each group can be served by one server. */
function collect(inputs) {
  const groups = new Map(); // root dir -> [relative file ids]
  for (const inp of inputs) {
    const abs = path.resolve(inp);
    if (!fs.existsSync(abs)) { console.error(`✗ Not found: ${inp}`); process.exitCode = 1; continue; }
    if (fs.statSync(abs).isDirectory()) {
      const files = listMarkdown(abs);
      if (!files.length) console.error(`✗ No .md files in ${inp}`);
      groups.set(abs, [...(groups.get(abs) || []), ...files]);
    } else {
      const dir = path.dirname(abs);
      groups.set(dir, [...(groups.get(dir) || []), path.basename(abs)]);
    }
  }
  return groups;
}

/** --device phone,tablet8 / all → ['phone', 'tablet8']; none given → [undefined] (frontmatter or theme decides) */
function deviceList() {
  if (!a.device) return [undefined];
  const list = a.device === 'all' ? Object.keys(DEVICES) : a.device.split(',').map((s) => s.trim()).filter(Boolean);
  list.forEach(devicePreset); // throws on an unknown name
  return list;
}

async function exportAll(inputs) {
  const groups = collect(inputs);
  const devices = deviceList();
  const outDir = a.out ? path.resolve(a.out) : undefined;
  let ok = 0, fail = 0;
  for (const [root, files] of groups) {
    const srv = await startServer({ root, theme: a.theme, cover: a.cover, toc: a.toc, outDir });
    try {
      for (const f of files) for (const dev of devices) {
        const t0 = Date.now();
        try {
          const r = await srv.exportOne(f, undefined, dev);
          ok++;
          console.log(`✓ ${path.relative(process.cwd(), r.out) || r.out}  (${r.pages} pages, ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
          for (const e of r.errors) console.warn(`  ⚠ ${e}`);
        } catch (e) {
          fail++;
          console.error(`✗ ${f}${dev ? ` (${dev})` : ''}: ${e.message}`);
        }
      }
    } finally {
      await srv.close();
    }
  }
  return { ok, fail };
}

async function watchExport(inputs) {
  await exportAll(inputs);
  console.log('\nWatching for changes… (Ctrl+C to stop)');
  let busy = false, again = false;
  const run = async () => {
    if (busy) { again = true; return; }
    busy = true;
    await exportAll(inputs).catch((e) => console.error(e.message));
    busy = false;
    if (again) { again = false; run(); }
  };
  let t;
  const dirs = new Set([...collect(inputs).keys()]);
  for (const d of dirs) {
    fs.watch(d, { recursive: true }, (_, name) => {
      if (name && !/\.(md|markdown|ya?ml|png|jpe?g|svg)$/i.test(name)) return;
      clearTimeout(t); t = setTimeout(run, 300);
    });
  }
}

async function preview(input, page = '') {
  const abs = path.resolve(input || '.');
  if (!fs.existsSync(abs)) { console.error(`✗ Not found: ${input}`); process.exit(1); }
  const isDir = fs.statSync(abs).isDirectory();
  const root = isDir ? abs : path.dirname(abs);
  const srv = await startServer({
    root, theme: a.theme, device: a.device, cover: a.cover, toc: a.toc, watch: true,
    outDir: a.out ? path.resolve(a.out) : undefined,
    port: a.port ? Number(a.port) : 0,
    initialFile: isDir ? undefined : path.basename(abs),
  });
  const first = isDir ? listMarkdown(root)[0] : path.basename(abs);
  const url = page === 'editor'
    ? `http://127.0.0.1:${srv.port}/editor?` + new URLSearchParams({ file: first || '', theme: a.theme || 'default' })
    : `http://127.0.0.1:${srv.port}/`;
  console.log(`Preview: ${url}\nEdits to the .md or theme files reload the page automatically. Ctrl+C to stop.`);
  if (!a['no-open']) openBrowser(url);
  const stop = async () => { await srv.close(); await closeBrowser(); process.exit(0); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

async function main() {
  if (a.help || positionals.length === 0) { console.log(HELP); return; }
  const [cmd, ...rest] = positionals;

  if (cmd === 'themes') {
    for (const t of listThemes()) console.log(`${t.id.padEnd(14)} ${t.name}`);
    console.log('\nDevices (--device):');
    for (const [id, d] of Object.entries(DEVICES)) console.log(`${id.padEnd(14)} ${d.name.padEnd(22)} ${d.page.size}`);
    return;
  }
  if (a.device && cmd === 'preview' && /,|^all$/.test(a.device)) throw new Error('Preview shows one device at a time, e.g. --device phone');
  if (cmd === 'preview') return preview(rest[0]);
  if (cmd === 'editor') return preview(rest[0] || path.join(ROOT_DIR, 'samples'), 'editor');

  const inputs = cmd === 'export' ? rest : positionals;
  if (a.watch) return watchExport(inputs);
  const { fail } = await exportAll(inputs);
  await closeBrowser();
  if (fail) process.exitCode = 1;
}

main().catch(async (e) => {
  console.error('✗ ' + e.message);
  await closeBrowser();
  process.exit(1);
});
