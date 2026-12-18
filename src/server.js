// Small local web server. The preview and the PDF export load the same /view page from here.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { ROOT } from './paths.js';
import { renderFile } from './render.js';
import { listThemes, THEMES_DIR, themeData, setDraft, saveTheme, DEVICES } from './theme.js';
import { bundledFonts, systemFonts } from './fonts.js';
import { printToPdf } from './pdf.js';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.woff2': 'font/woff2',
  '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.pdf': 'application/pdf',
};

/** Serve a file from inside `base` only (no ../ escapes). */
function sendFile(res, base, rel) {
  const p = path.resolve(base, rel);
  if (p !== base && !p.startsWith(base + path.sep)) return notFound(res);
  fs.stat(p, (err, st) => {
    if (err || !st.isFile()) return notFound(res);
    res.writeHead(200, { 'content-type': MIME[path.extname(p).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(p).pipe(res);
  });
}
const notFound = (res) => { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found'); };
const json = (res, obj, code = 200) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };

async function readJson(req) {
  let body = '';
  for await (const chunk of req) body += chunk;
  return JSON.parse(body || '{}');
}

export function listMarkdown(dir) {
  const out = [];
  const walk = (d, depth) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory() && depth < 3) walk(p, depth + 1);
      else if (e.isFile() && /\.(md|markdown)$/i.test(e.name)) out.push(path.relative(dir, p).split(path.sep).join('/'));
    }
  };
  walk(dir, 0);
  return out.sort((a, b) => a.localeCompare(b));
}

/** report.md → report.pdf; with a device: report-phone.pdf, report-tablet8.pdf, … */
export const pdfPathFor = (mdFile, outDir, device) =>
  path.join(outDir || path.dirname(mdFile), path.basename(mdFile).replace(/\.(md|markdown)$/i, '') + (device ? '-' + device : '') + '.pdf');

/**
 * @param {object} o
 * @param {string} o.root     folder whose .md files are served
 * @param {string} [o.theme]  theme id/path that overrides frontmatter
 * @param {string} [o.device] device preset (phone, tablet8, tablet10) that overrides frontmatter
 * @param {boolean} [o.cover] @param {boolean|number} [o.toc]
 * @param {string} [o.outDir]
 * @param {boolean} [o.watch] live reload
 */
export function startServer(o) {
  const root = path.resolve(o.root);
  const clients = new Set();

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const p = decodeURIComponent(url.pathname);

      if (p === '/') {
        const first = o.initialFile || listMarkdown(root)[0];
        if (!first) { res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('No .md files in ' + root); }
        res.writeHead(302, { location: '/view?' + new URLSearchParams({ file: first, theme: o.theme || '', device: o.device || '' }) });
        return res.end();
      }

      if (p === '/view') {
        const fileId = url.searchParams.get('file') || '';
        const abs = path.resolve(root, fileId);
        if (!abs.startsWith(root) || !fs.existsSync(abs)) return notFound(res);
        const dirRel = path.relative(root, path.dirname(abs)).split(path.sep).filter(Boolean).map(encodeURIComponent).join('/');
        const { html } = renderFile(abs, {
          theme: url.searchParams.get('theme') || o.theme || undefined,
          device: url.searchParams.has('device') ? url.searchParams.get('device') || 'none' : o.device,
          mode: ['print', 'embed'].includes(url.searchParams.get('mode')) ? url.searchParams.get('mode') : 'preview',
          assetBase: '/files/' + (dirRel ? dirRel + '/' : ''),
          fileId, cover: o.cover, toc: o.toc,
        });
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        return res.end(html);
      }

      if (p.startsWith('/nm/')) return sendFile(res, path.join(ROOT, 'node_modules'), p.slice(4));
      if (p.startsWith('/static/')) return sendFile(res, path.join(ROOT, 'static'), p.slice(8));
      if (p.startsWith('/files/')) return sendFile(res, root, p.slice(7));
      if (p.startsWith('/themefile/')) return sendFile(res, THEMES_DIR, p.slice(11));

      if (p === '/favicon.ico') { res.writeHead(204); return res.end(); }
      if (p === '/api/files') return json(res, listMarkdown(root));
      if (p === '/api/devices') return json(res, Object.entries(DEVICES).map(([id, d]) => ({ id, name: d.name, size: d.page.size })));
      if (p === '/api/themes') return json(res, listThemes().map(({ id, name }) => ({ id, name })));

      // ----- theme editor -----
      if (p === '/editor') return sendFile(res, path.join(ROOT, 'static'), 'editor.html');
      if (p === '/api/theme') {
        try { return json(res, themeData(url.searchParams.get('id') || 'default')); }
        catch (e) { return json(res, { error: e.message }, 404); }
      }
      if (p === '/api/fonts') return json(res, { bundled: bundledFonts(), system: await systemFonts() });
      if (p === '/api/draft' && req.method === 'POST') {
        const { key, theme } = await readJson(req);
        setDraft(key, theme);
        return json(res, { ok: true });
      }
      if (p === '/api/theme/save' && req.method === 'POST') {
        const { id, theme, overwrite } = await readJson(req);
        try {
          const file = saveTheme(id, theme, { overwrite });
          return json(res, { ok: true, id, file });
        } catch (e) {
          return json(res, { ok: false, error: e.message, exists: e.code === 'EEXIST' }, e.code === 'EEXIST' ? 200 : 400);
        }
      }

      if (p === '/api/export' && req.method === 'POST') {
        const { file, theme, device } = await readJson(req);
        try {
          const r = await exportOne(file, theme, device);
          return json(res, { ok: true, out: r.out, pages: r.pages });
        } catch (e) {
          return json(res, { ok: false, error: e.message }, 500);
        }
      }

      if (p === '/events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
        res.write('retry: 1000\n\n');
        clients.add(res);
        req.on('close', () => clients.delete(res));
        return;
      }

      notFound(res);
    } catch (e) {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('md2pdf error: ' + e.stack);
    }
  });

  let port = 0;
  // device: undefined → the server's --device, else the frontmatter; 'none' → the theme's own page size
  const viewUrl = (fileId, theme, mode, device) => {
    const dev = device ?? o.device;
    return `http://127.0.0.1:${port}/view?` + new URLSearchParams({ file: fileId, theme: theme || o.theme || '', ...(dev ? { device: dev } : {}), ...(mode ? { mode } : {}) });
  };

  async function exportOne(fileId, theme, device) {
    const dev = device ?? o.device ?? '';
    const abs = path.resolve(root, fileId);
    const out = pdfPathFor(abs, o.outDir, dev && dev !== 'none' ? dev : '');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    return printToPdf(viewUrl(fileId, theme, 'print', dev), out);
  }

  // live reload: watch the documents folder and the themes folder
  const watchers = [];
  if (o.watch) {
    let t = null;
    const ping = (name) => {
      if (name && !/\.(md|markdown|ya?ml|css|png|jpe?g|svg|gif|webp)$/i.test(name)) return;
      clearTimeout(t);
      t = setTimeout(() => { for (const c of clients) c.write('data: reload\n\n'); o.onChange?.(name); }, 150);
    };
    for (const d of [root, THEMES_DIR, path.join(ROOT, 'static')]) {
      try { watchers.push(fs.watch(d, { recursive: true }, (_, name) => ping(name))); }
      catch { try { watchers.push(fs.watch(d, (_, name) => ping(name))); } catch {} }
    }
  }

  return new Promise((resolve) => {
    server.listen(o.port || 0, '127.0.0.1', () => {
      port = server.address().port;
      resolve({
        port, root, viewUrl, exportOne,
        close: () => { watchers.forEach((w) => w.close()); clients.forEach((c) => c.end()); return new Promise((r) => server.close(r)); },
      });
    });
  });
}
