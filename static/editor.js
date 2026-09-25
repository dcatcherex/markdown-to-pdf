// Theme editor: edit a theme with controls, see the real paged preview update, save as themes/<id>.yaml.
(() => {
  const $ = (s) => document.querySelector(s);
  const params = new URLSearchParams(location.search);
  const BUILT_IN = ['default', 'formal', 'modern'];
  const draftKey = Math.random().toString(36).slice(2, 10);

  let theme = null;           // the theme being edited (full data, defaults filled in)
  let baseId = params.get('theme') || 'default';
  let fileId = params.get('file') || '';
  let dirty = false;
  let zoom = 1;
  let baseName = '';

  // ---------- small helpers ----------
  const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
  const set = (obj, path, v) => {
    const keys = path.split('.');
    let o = obj;
    for (const k of keys.slice(0, -1)) o = o[k] ??= {};
    o[keys.at(-1)] = v;
  };
  const api = async (url, body) => {
    const r = await fetch(url, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    return r.json();
  };
  const toHex = (c) => {
    c = String(c || '').trim();
    if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + [...c.slice(1)].map((x) => x + x).join('').toLowerCase();
    const ctx = document.createElement('canvas').getContext('2d'); // named colors, rgb()
    ctx.fillStyle = '#000'; ctx.fillStyle = c;
    return /^#[0-9a-f]{6}$/i.test(ctx.fillStyle) ? ctx.fillStyle : '#000000';
  };
  const toMm = (v) => {
    const m = String(v).trim().match(/^(-?[\d.]+)\s*(mm|cm|in|pt|px)?$/i);
    if (!m) return 20;
    const n = parseFloat(m[1]);
    return Math.round({ mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, px: 25.4 / 96 }[(m[2] || 'mm').toLowerCase()] * n * 10) / 10;
  };
  const toPt = (v) => {
    const m = String(v).trim().match(/^([\d.]+)\s*(pt|px|em|rem)?$/i);
    if (!m) return 11;
    const n = parseFloat(m[1]);
    return { pt: n, px: n * 0.75, em: n * 12, rem: n * 12 }[(m[2] || 'pt').toLowerCase()];
  };
  const setDirty = (d) => { dirty = d; $('#dirty').classList.toggle('dirty', d); };

  // colors that can update instantly (CSS variables), no re-layout needed
  const COLOR_VARS = {
    'colors.text': '--c-text', 'colors.heading': '--c-heading', 'colors.accent': '--c-accent', 'colors.muted': '--c-muted',
    'colors.border': '--c-border', 'colors.tableHeaderBg': '--c-th-bg', 'colors.tableHeaderText': '--c-th-text',
    'colors.tableStripeBg': '--c-stripe', 'colors.codeBg': '--c-code-bg', 'colors.quoteBg': '--c-quote-bg',
    'cover.background': '--c-cover-bg', 'cover.text': '--c-cover-text',
  };

  // ---------- form <-> theme ----------
  function fillForm() {
    for (const el of document.querySelectorAll('[data-path]')) {
      const v = get(theme, el.dataset.path);
      if (el.type === 'checkbox') el.checked = !!v;
      else if (el.type === 'color') el.value = toHex(v);
      else el.value = v ?? '';
    }
    const [size, orient] = String(theme.page.size || 'A4').split(/\s+/);
    $('#page-size').value = [...$('#page-size').options].some((o) => o.value === size) ? size : 'A4';
    $('#page-orient').value = /landscape/i.test(orient || '') ? 'landscape' : '';
    const m = String(theme.page.margin || '20mm').trim().split(/\s+/).map(toMm);
    const [t, r = t, b = t, l = r] = m;
    $('#m-top').value = t; $('#m-right').value = r; $('#m-bottom').value = b; $('#m-left').value = l;
    $('#font-size').value = toPt(theme.fonts.size);
    updateLabels();
    $('#base-name').textContent = baseId;
  }

  function updateLabels() {
    $('#size-val').textContent = `${$('#font-size').value} pt`;
    $('#lh-val').textContent = Number(theme.fonts.lineHeight).toFixed(2);
  }

  function readSpecial() {
    theme.page.size = ($('#page-size').value + ' ' + $('#page-orient').value).trim();
    theme.page.margin = ['#m-top', '#m-right', '#m-bottom', '#m-left'].map((s) => `${Number($(s).value) || 0}mm`).join(' ');
    theme.fonts.size = `${$('#font-size').value}pt`;
  }

  // ---------- preview (two iframes: render in the hidden one, then swap → no flicker) ----------
  const frames = [$('#f0'), $('#f1')];
  let front = 0;
  let renderSeq = 0;
  let pending = null;

  const frontWin = () => frames[front].contentWindow;

  function applyZoom(win) {
    try { win.document.documentElement.style.zoom = zoom; } catch {}
  }

  function applyColors(win) {
    try {
      const root = win.document.documentElement;
      for (const [path, cssVar] of Object.entries(COLOR_VARS)) root.style.setProperty(cssVar, get(theme, path));
    } catch {}
  }

  let draftTimer = null;
  function pushDraftSoon() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => api('/api/draft', { key: draftKey, theme }), 150);
  }

  async function render() {
    const seq = ++renderSeq;
    $('#busy').hidden = false;
    await api('/api/draft', { key: draftKey, theme });
    if (seq !== renderSeq) return;
    const back = 1 - front;
    pending = { seq, back };
    frames[back].src = '/view?' + new URLSearchParams({ file: fileId, theme: 'draft:' + draftKey, mode: 'embed', _: Date.now() });
  }

  window.addEventListener('message', (ev) => {
    if (ev.data?.type === 'md2pdf-changed') { if (ev.source === frontWin()) scheduleRender(0); return; }
    if (ev.data?.type !== 'md2pdf-ready' || !pending) return;
    const { seq, back } = pending;
    if (ev.source !== frames[back].contentWindow || seq !== renderSeq) return;
    const y = (() => { try { return frontWin().scrollY; } catch { return 0; } })();
    const win = frames[back].contentWindow;
    applyZoom(win);
    applyColors(win); // colors changed while this frame was rendering
    win.scrollTo(0, y);
    frames[back].classList.remove('hidden');
    frames[front].classList.add('hidden');
    front = back;
    pending = null;
    $('#busy').hidden = true;
    $('#pages').textContent = `${ev.data.pages} page${ev.data.pages === 1 ? '' : 's'}`;
  });

  let renderTimer = null;
  function scheduleRender(delay = 250) {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(render, delay);
  }

  // ---------- events ----------
  function onChange(e) {
    const el = e.target;
    if (!theme || !el.matches('input, select, textarea')) return;
    if (el.closest('.panel-foot')) return;
    if (el.id === 'base') return;

    if (el.dataset.path) {
      let v = el.type === 'checkbox' ? el.checked : el.value;
      if (el.dataset.type === 'number') v = Number(v);
      set(theme, el.dataset.path, v);
    } else {
      readSpecial();
    }
    updateLabels();
    setDirty(true);

    if (COLOR_VARS[el.dataset.path]) {
      applyColors(frontWin()); // instant
      pushDraftSoon();
      return;
    }
    const slow = el.tagName === 'TEXTAREA' || el.type === 'text';
    // range sliders: re-layout when released, not on every pixel of the drag
    if (el.type === 'range' && e.type === 'input') return;
    scheduleRender(slow ? 600 : 200);
  }
  $('#form').addEventListener('input', onChange);
  $('#form').addEventListener('change', onChange);

  $('#base').addEventListener('change', async () => {
    if (dirty && !confirm('Discard your changes and start from this theme?')) { $('#base').value = baseId; return; }
    await loadBase($('#base').value);
  });

  $('#file').addEventListener('change', () => { fileId = decodeURIComponent($('#file').value); scheduleRender(0); });

  $('#zoom').addEventListener('change', () => {
    zoom = Number($('#zoom').value);
    for (const f of frames) applyZoom(f.contentWindow);
  });

  $('#back').addEventListener('click', (e) => {
    e.preventDefault();
    location.href = '/view?' + new URLSearchParams({ file: fileId, theme: baseId });
  });

  $('#export').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    $('#export-msg').textContent = 'Exporting…';
    await api('/api/draft', { key: draftKey, theme });
    const r = await api('/api/export', { file: fileId, theme: 'draft:' + draftKey }).catch((err) => ({ error: err.message }));
    $('#export-msg').textContent = r.ok ? `Saved: ${r.out}` : `Error: ${r.error}`;
    $('#export-msg').title = $('#export-msg').textContent;
    btn.disabled = false;
  });

  // ---------- save ----------
  const msg = (text, cls = '') => { const m = $('#save-msg'); m.className = 'msg ' + cls; m.innerHTML = text; };

  async function save(overwrite = false) {
    const id = $('#save-id').value.trim().toLowerCase().replace(/\s+/g, '-');
    $('#save-id').value = id;
    if (!id) { msg('Type a file name for the theme first.', 'err'); $('#save-id').focus(); return; }
    // a copy of a built-in theme gets its own display name
    if (!theme.name || theme.name === baseName) theme.name = id;
    const r = await api('/api/theme/save', { id, theme, overwrite });
    if (r.ok) {
      baseId = id;
      baseName = '';
      document.querySelector('[data-path="name"]').value = theme.name;
      setDirty(false);
      await loadThemeList();
      $('#base').value = id;
      $('#base-name').textContent = id;
      msg(`Saved <b>themes/${id}.yaml</b>. Use it with <code>--theme ${id}</code>.`, 'ok');
    } else if (r.exists) {
      msg(`"${id}" already exists. <button id="overwrite">Overwrite</button>`, 'warn');
      $('#overwrite').onclick = () => save(true);
    } else {
      msg(r.error, 'err');
    }
  }
  $('#save').addEventListener('click', () => save(false));
  $('#save-id').addEventListener('keydown', (e) => { if (e.key === 'Enter') save(false); });

  window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  // ---------- load ----------
  async function loadThemeList() {
    const themes = await api('/api/themes');
    $('#base').innerHTML = themes.map((t) => `<option value="${t.id}">${t.name}</option>`).join('');
    $('#base').value = baseId;
  }

  async function loadBase(id) {
    const data = await api('/api/theme?id=' + encodeURIComponent(id));
    if (data.error) { msg(data.error, 'err'); return; }
    baseId = id;
    theme = data;
    baseName = BUILT_IN.includes(id) ? data.name : '';
    fillForm();
    $('#save-id').value = BUILT_IN.includes(id) ? '' : id;
    setDirty(false);
    msg('');
    scheduleRender(0);
  }

  async function loadFonts() {
    const { bundled, system } = await api('/api/fonts');
    const opts = [
      ...bundled.map((f) => `<option value="${f}">bundled — works on every computer</option>`),
      ...system.filter((f) => !bundled.includes(f)).map((f) => `<option value="${f}">installed on this computer</option>`),
    ];
    $('#fontlist').innerHTML = opts.join('');
    $('#font-hint').textContent = `${bundled.length} bundled fonts + ${system.length} installed. Bundled fonts look the same on every computer.`;
  }

  (async () => {
    const files = await api('/api/files');
    if (!fileId) fileId = files[0] || '';
    $('#file').innerHTML = files.map((f) => `<option value="${encodeURIComponent(f)}"${f === fileId ? ' selected' : ''}>${f}</option>`).join('');
    await loadThemeList();
    await loadBase(baseId);
    loadFonts().catch(() => { $('#font-hint').textContent = 'Type any font name installed on your computer.'; });
  })();
})();
