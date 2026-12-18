// Runs inside the page, both in the preview and during PDF export.
// 1) wait for fonts + draw Mermaid diagrams, 2) let Paged.js lay out pages,
// 3) signal "done" (export waits for this), 4) preview only: toolbar + live reload.
(function () {
  const cfg = window.MD2PDF || {};

  window.PagedConfig = {
    auto: true,
    before: async () => {
      if (window.mermaid && document.querySelector('pre.mermaid')) {
        const body = getComputedStyle(document.documentElement).getPropertyValue('--font-body');
        window.mermaid.initialize({ startOnLoad: false, theme: 'neutral', fontFamily: body, securityLevel: 'strict' });
        try { await window.mermaid.run({ querySelector: 'pre.mermaid' }); } catch (e) { console.error('Mermaid:', e); }
      }
      await document.fonts.ready;
    },
    after: async (flow) => {
      await document.fonts.ready;
      window.MD2PDF_PAGES = flow && flow.total;
      window.MD2PDF_DONE = true;
      if (cfg.mode === 'preview') setupPreview(flow);
      if (cfg.mode === 'embed') setupEmbed(flow);
    },
  };

  // Inside the theme editor: screen styles only, tell the editor we're ready, no toolbar.
  function setupEmbed(flow) {
    document.documentElement.classList.add('md2pdf-embed');
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/static/preview.css';
    css.onload = () => parent.postMessage({ type: 'md2pdf-ready', pages: flow ? flow.total : 0 }, '*');
    document.head.appendChild(css);
    const es = new EventSource('/events');
    es.onmessage = (ev) => { if (ev.data === 'reload') parent.postMessage({ type: 'md2pdf-changed' }, '*'); };
  }

  function setupPreview(flow) {
    const params = new URLSearchParams(location.search);

    // Added after Paged.js has finished, so it only styles the screen view and never touches the layout.
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/static/preview.css';
    css.onload = () => {
      // restore scroll position after a live reload
      try {
        const y = sessionStorage.getItem('md2pdf-scroll');
        if (y) { window.scrollTo(0, Number(y)); sessionStorage.removeItem('md2pdf-scroll'); }
      } catch {}
    };
    document.head.appendChild(css);

    const bar = document.createElement('div');
    bar.className = 'md2pdf-toolbar';
    bar.innerHTML = `
      <span class="brand">md2pdf</span>
      <select id="md2pdf-file" title="File"></select>
      <select id="md2pdf-theme" title="Theme"></select>
      <select id="md2pdf-device" title="Page size: the theme's own, or sized for a phone or tablet screen"></select>
      <span class="pages">${flow ? flow.total : '?'} pages</span>
      <span class="spacer"></span>
      <span id="md2pdf-status"></span>
      <button id="md2pdf-edit" class="secondary" title="Open the theme editor">Edit theme</button>
      <button id="md2pdf-export" title="Save PDF next to the .md file">Export PDF</button>`;
    document.body.appendChild(bar);

    const fileSel = bar.querySelector('#md2pdf-file');
    const themeSel = bar.querySelector('#md2pdf-theme');
    const deviceSel = bar.querySelector('#md2pdf-device');
    const status = bar.querySelector('#md2pdf-status');

    fetch('/api/files').then((r) => r.json()).then((files) => {
      fileSel.innerHTML = files.map((f) => `<option value="${encodeURIComponent(f)}"${f === cfg.file ? ' selected' : ''}>${f}</option>`).join('');
      if (files.length < 2) fileSel.style.display = 'none';
    });
    fetch('/api/themes').then((r) => r.json()).then((themes) => {
      themeSel.innerHTML = themes.map((t) => `<option value="${t.id}"${t.id === cfg.theme ? ' selected' : ''}>${t.name}</option>`).join('');
    });

    fetch('/api/devices').then((r) => r.json()).then((devices) => {
      const opts = [{ id: '', name: 'Theme page size' }];
      for (const d of devices) opts.push(d, { id: d.id + '-landscape', name: d.name + ' landscape' });
      deviceSel.innerHTML = opts.map((d) => `<option value="${d.id}"${d.id === (cfg.device || '') ? ' selected' : ''}>${d.name}</option>`).join('');
    });

    const go = (file, theme, device = cfg.device || '') => {
      const p = new URLSearchParams({ file, theme, device });
      location.href = '/view?' + p.toString();
    };
    fileSel.onchange = () => go(decodeURIComponent(fileSel.value), params.get('theme') || '');
    themeSel.onchange = () => go(cfg.file, themeSel.value);
    deviceSel.onchange = () => go(cfg.file, params.get('theme') || '', deviceSel.value);

    bar.querySelector('#md2pdf-edit').onclick = () => {
      location.href = '/editor?' + new URLSearchParams({ file: cfg.file, theme: cfg.theme });
    };

    bar.querySelector('#md2pdf-export').onclick = async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      status.textContent = 'Exporting…';
      try {
        const r = await fetch('/api/export', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ file: cfg.file, theme: params.get('theme') || '', device: cfg.device || 'none' }),
        });
        const j = await r.json();
        status.textContent = j.ok ? `Saved: ${j.out}` : `Error: ${j.error}`;
      } catch (err) {
        status.textContent = 'Error: ' + err.message;
      }
      btn.disabled = false;
    };

    // live reload when the .md or a theme changes
    const es = new EventSource('/events');
    es.onmessage = (ev) => {
      if (ev.data === 'reload') {
        try { sessionStorage.setItem('md2pdf-scroll', String(window.scrollY)); } catch {}
        location.reload();
      }
    };
  }
})();
