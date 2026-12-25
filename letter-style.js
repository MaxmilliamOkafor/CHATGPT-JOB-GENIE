// SETTINGS > COVER LETTER: THE TEMPLATE AND YOUR SIGNATURE.
//
// The letter goes out as a DOCX (and as a PDF where a form refuses
// DOCX). Both read the choice saved here, jg_letter_style:
//
//   template   'block' (name, job title, one contact item per line, as a
//              printed business letter) or 'classic' (navy name, hairline)
//   accent     the colour of your name
//   signature  your signature as an image: typed in a script font,
//              drawn with the mouse or a finger, or uploaded. Saved as a
//              transparent PNG for the DOCX and a white-backed JPEG for
//              the PDF, at most 600 by 200 pixels.
//
// Until you choose, the letter uses the Block template and your name
// typed in Great Vibes, so every letter is signed from the first one.
(function (root) {
  'use strict';

  const FONTS = [
    { id: 'GreatVibes', label: 'Great Vibes', file: 'fonts/GreatVibes-Regular.woff2' },
    { id: 'Allura', label: 'Allura', file: 'fonts/Allura-Regular.woff2' },
    { id: 'AlexBrush', label: 'Alex Brush', file: 'fonts/AlexBrush-Regular.woff2' },
  ];
  const W = 600, H = 200;
  // Named colours for the name on the letter; any other colour stays possible.
  const COLOURS = [['#111827', 'Ink'], ['#1F4E79', 'Navy'], ['#0F766E', 'Teal'], ['#7F1D1D', 'Wine']];
  const colourName = (hex) => { const h = String(hex || '').toUpperCase(); const f = COLOURS.find((c) => c[0].toUpperCase() === h); return f ? f[1] : 'Custom'; };
  const DEFAULTS = { template: 'block', accent: '#111827', mode: 'type', font: 'GreatVibes', size: 'M', align: 'left', typed: '' };

  // The ink on a canvas, cropped to what was written and scaled into W x H.
  function trimmed(src) {
    const c = src.getContext('2d');
    const { width, height } = src;
    const px = c.getImageData(0, 0, width, height).data;
    let x0 = width, y0 = height, x1 = -1, y1 = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        // Ink is anything not transparent and not near-white.
        if (px[i + 3] > 24 && (px[i] < 230 || px[i + 1] < 230 || px[i + 2] < 230)) {
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) return null;
    const pad = 6;
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
    x1 = Math.min(width - 1, x1 + pad); y1 = Math.min(height - 1, y1 + pad);
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const k = Math.min(1, W / w, H / h);
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(w * k)); out.height = Math.max(1, Math.round(h * k));
    out.getContext('2d').drawImage(src, x0, y0, w, h, 0, 0, out.width, out.height);
    return out;
  }

  // An uploaded photo of a signature on paper: the paper goes, the ink stays.
  function clearPaper(canvas) {
    const c = canvas.getContext('2d');
    const img = c.getImageData(0, 0, canvas.width, canvas.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (lum > 200) d[i + 3] = 0;
      else if (lum > 150) d[i + 3] = Math.round(d[i + 3] * (200 - lum) / 50);
    }
    c.putImageData(img, 0, 0);
  }

  function encode(canvas) {
    const png = canvas.toDataURL('image/png').split(',')[1];
    const flat = document.createElement('canvas');
    flat.width = canvas.width; flat.height = canvas.height;
    const f = flat.getContext('2d');
    f.fillStyle = '#ffffff'; f.fillRect(0, 0, flat.width, flat.height);
    f.drawImage(canvas, 0, 0);
    const jpg = flat.toDataURL('image/jpeg', 0.92).split(',')[1];
    return { png, jpg, w: canvas.width, h: canvas.height };
  }

  async function typedCanvas(text, fontId, colour) {
    const font = FONTS.find((f) => f.id === fontId) || FONTS[0];
    try { await document.fonts.load('96px "' + font.id + '"'); } catch (e) {}
    const c = document.createElement('canvas');
    c.width = 1400; c.height = 320;
    const g = c.getContext('2d');
    g.font = '96px "' + font.id + '", cursive';
    g.fillStyle = colour || '#111827';
    g.textBaseline = 'middle';
    g.fillText(String(text || '').trim(), 30, 160);
    return trimmed(c);
  }

  function el(tag, attrs, kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'text') n.textContent = v; else if (k === 'class') n.className = v; else n.setAttribute(k, v);
    }
    (kids || []).forEach((k) => n.appendChild(k));
    return n;
  }
  function segmented(name, options, value) {
    const wrap = el('div', { class: 'ls-seg', role: 'radiogroup' });
    for (const [v, label] of options) {
      const b = el('button', { type: 'button', class: 'ls-seg-btn' + (v === value ? ' on' : ''), 'data-name': name, 'data-value': v, text: label });
      wrap.appendChild(b);
    }
    return wrap;
  }

  function mount(host) {
    if (!host || host.dataset.mounted) return;
    host.dataset.mounted = '1';
    const css = document.createElement('style');
    css.textContent = FONTS.map((f) => '@font-face{font-family:"' + f.id + '";src:url("' + f.file + '") format("woff2");font-display:block}').join('') +
      '.ls-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:6px 0}.ls-row>span{min-width:74px;font-size:12px;opacity:.85}' +
      '.ls-seg{display:inline-flex;border:1px solid var(--border-color,#d1d5db);border-radius:8px;overflow:hidden}' +
      '.ls-seg-btn{border:0;background:transparent;padding:4px 10px;font-size:12px;cursor:pointer;color:inherit}' +
      '.ls-seg-btn.on{background:var(--accent-primary,#4f46e5);color:#fff}' +
      '.ls-pad{width:100%;height:110px;border:1px dashed var(--border-color,#9ca3af);border-radius:8px;background:#fff;touch-action:none;cursor:crosshair}' +
      '.ls-preview{min-height:60px;border:1px solid var(--border-color,#e5e7eb);border-radius:8px;background:#fff;display:flex;align-items:center;padding:6px 10px}' +
      '.ls-preview img{max-height:64px;max-width:100%}.ls-input{flex:1;min-width:140px;padding:5px 8px;border-radius:6px;border:1px solid var(--border-color,#d1d5db);font-size:13px}' +
      '.ls-fonts{display:flex;gap:6px;flex-wrap:wrap}.ls-font{border:1px solid var(--border-color,#d1d5db);background:#fff;color:#111827;border-radius:8px;padding:2px 10px;font-size:22px;cursor:pointer}' +
      '.ls-font.on{outline:2px solid var(--accent-primary,#4f46e5)}.ls-small{font-size:11px;opacity:.75}' +
      '.ls-page{width:100%;background:#fff;color:#1f2937;border-radius:8px;padding:16px 18px 14px;box-sizing:border-box;font:400 9px/1.4 system-ui,sans-serif}' +
      '.ls-page-name{font-weight:700;font-size:13px;line-height:1.2}.ls-page.block .ls-page-name{text-transform:uppercase;font-size:12px}' +
      '.ls-page-rule{height:1.5px;margin:7px 0 9px}.ls-page.block .ls-page-rule{background:transparent!important;margin:4px 0 8px}' +
      '.ls-bar{height:4px;border-radius:2px;background:#e3e6ec;margin:0 0 5px}.ls-bar.sub{background:#cfd3dc;width:46%;height:3.5px;margin-top:5px}' +
      '.ls-page-contact{color:#4b5563;font-size:10.5px;margin-top:3px}.ls-page-close{margin:10px 0 2px;color:#374151;font-size:10.5px}'+
      '.ls-swatches{display:flex;gap:6px;flex-wrap:wrap}.ls-swatch{display:inline-flex;align-items:center;gap:6px;border:1px solid #d1d5db;border-radius:999px;background:transparent;padding:4px 10px 4px 5px;cursor:pointer;color:inherit;font-size:12px}.ls-swatch-dot{width:16px;height:16px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(255,255,255,.35)}.ls-page-sig{display:flex}.ls-page-sig img{max-width:100%}';
    document.head.appendChild(css);

    let st = Object.assign({}, DEFAULTS);
    let profileName = '';
    let profileClose = '';
    let profileContact = '';
    const status = el('p', { class: 'setting-help ls-small' });

    const ui = {
      template: segmented('template', [['block', 'Block'], ['classic', 'Classic']], st.template),
      accent: el('input', { type: 'color', value: st.accent, 'aria-label': 'Accent colour' }),
      mode: segmented('mode', [['type', 'Type'], ['draw', 'Draw'], ['upload', 'Upload'], ['none', 'None']], st.mode),
      size: segmented('size', [['S', 'Small'], ['M', 'Medium'], ['L', 'Large']], st.size),
      align: segmented('align', [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']], st.align),
      typed: el('input', { type: 'text', class: 'ls-input', placeholder: 'Your name as you sign it' }),
      fonts: el('div', { class: 'ls-fonts' }),
      pad: el('canvas', { class: 'ls-pad', width: '1200', height: '330' }),
      clear: el('button', { type: 'button', class: 'ls-seg-btn', text: 'Clear' }),
      file: el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp' }),
      preview: el('div', { class: 'ls-preview' }),
      swatches: el('div', { class: 'ls-swatches', role: 'radiogroup', 'aria-label': 'Name colour' }),
    };
    COLOURS.forEach(([hex, label]) => {
      const b = el('button', { type: 'button', class: 'ls-swatch', 'data-hex': hex, role: 'radio', title: label, 'aria-label': label });
      // The colour shown as ink on paper, the way it prints on the letter.
      const dot = el('span', { class: 'ls-swatch-dot ls-ink', text: 'A' }); dot.style.color = hex;
      b.append(dot, el('span', { class: 'ls-swatch-name', text: label }));
      ui.swatches.appendChild(b);
    });
    ui.swatches.addEventListener('click', (e) => {
      const b = e.target.closest('[data-hex]');
      if (!b) return;
      st.accent = b.dataset.hex; ui.accent.value = b.dataset.hex.toLowerCase();
      ui.accent.dispatchEvent(new Event('input', { bubbles: true }));
      if (st.mode === 'type') retype(); else persist();
    });
    FONTS.forEach((f) => ui.fonts.appendChild(el('button', { type: 'button', class: 'ls-font', 'data-font': f.id, title: f.label, style: 'font-family:"' + f.id + '", cursive !important', text: 'Signature' })));

    const typeRow = el('div', {}, [el('div', { class: 'ls-row ls-style-label' }, [el('span', { text: 'Name to sign' })]), el('div', { class: 'ls-row' }, [ui.typed]), el('div', { class: 'ls-row' }, [el('span', { class: 'ls-small', text: 'PDF letters end with your typed name only. To sign them, draw or upload your own signature.' })]), el('div', { class: 'ls-row ls-style-label' }, [el('span', { text: 'Handwriting' })]), el('div', { class: 'ls-row' }, [ui.fonts])]);
    const drawRow = el('div', {}, [ui.pad, el('div', { class: 'ls-row' }, [ui.clear, el('span', { class: 'ls-small', text: 'Sign with your mouse, trackpad or finger.' })])]);
    const uploadRow = el('div', { class: 'ls-row' }, [ui.file, el('span', { class: 'ls-small', text: 'A photo or scan of your signature on white paper.' })]);
    const layoutRows = el('div', {}, [
      el('div', { class: 'ls-row' }, [el('span', { text: 'Size' }), ui.size]),
      el('div', { class: 'ls-row' }, [el('span', { text: 'Alignment' }), ui.align]),
    ]);
    const sigRows = el('div', {}, [layoutRows, typeRow, drawRow, uploadRow, el('div', { class: 'ls-row ls-preview-label' }, [el('span', { text: 'Preview' })]), ui.preview]);
    host.append(
      el('div', { class: 'ls-row' }, [el('span', { text: 'Template' }), ui.template, el('span', { text: 'Accent' }), ui.accent, ui.swatches]),
      el('div', { class: 'ls-row' }, [el('span', { text: 'Signature' }), ui.mode]),
      sigRows, status
    );

    // ---- drawing
    const g = ui.pad.getContext('2d');
    let drawing = false, drawn = false;
    const at = (e) => { const r = ui.pad.getBoundingClientRect(); return [(e.clientX - r.left) * ui.pad.width / r.width, (e.clientY - r.top) * ui.pad.height / r.height]; };
    ui.pad.addEventListener('pointerdown', (e) => { drawing = true; ui.pad.setPointerCapture(e.pointerId); g.beginPath(); g.moveTo(...at(e)); });
    ui.pad.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      g.lineWidth = 5; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = st.accent || '#111827';
      g.lineTo(...at(e)); g.stroke(); drawn = true;
    });
    const endStroke = () => { if (!drawing) return; drawing = false; if (drawn) saveFrom(trimmed(ui.pad)); };
    ui.pad.addEventListener('pointerup', endStroke);
    ui.pad.addEventListener('pointerleave', endStroke);
    ui.clear.addEventListener('click', () => { g.clearRect(0, 0, ui.pad.width, ui.pad.height); drawn = false; st.signature = null; persist('Signature cleared.'); });

    // ---- upload
    ui.file.addEventListener('change', () => {
      const f = ui.file.files && ui.file.files[0];
      if (!f) return;
      if (f.size > 5 * 1024 * 1024) { status.textContent = 'That image is over 5 MB. Use a smaller photo or scan.'; return; }
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        const k = Math.min(1, 1600 / img.width, 800 / img.height);
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        clearPaper(c);
        const t = trimmed(c);
        if (!t) { status.textContent = 'No signature found in that image. Use dark ink on white paper.'; return; }
        saveFrom(t);
        URL.revokeObjectURL(img.src);
      };
      img.onerror = () => { status.textContent = 'That file could not be read as an image.'; };
      img.src = URL.createObjectURL(f);
    });

    // ---- typing
    let typeTimer = null;
    const retype = async () => {
      const text = (ui.typed.value || '').trim() || profileName;
      if (!text) { status.textContent = 'Type your name to make a signature.'; return; }
      st.typed = ui.typed.value.trim();
      const c = await typedCanvas(text, st.font, st.accent);
      if (c) saveFrom(c);
    };
    ui.typed.addEventListener('input', () => { clearTimeout(typeTimer); typeTimer = setTimeout(retype, 350); });
    ui.fonts.addEventListener('click', (e) => {
      const b = e.target.closest('[data-font]');
      if (!b) return;
      st.font = b.dataset.font; render(); retype();
    });

    host.addEventListener('click', (e) => {
      const b = e.target.closest('.ls-seg-btn[data-name]');
      if (!b) return;
      st[b.dataset.name] = b.dataset.value;
      render();
      if (b.dataset.name === 'mode' && st.mode === 'type') retype();
      else if (b.dataset.name === 'mode' && st.mode === 'none') persist('Letters go out without a signature.');
      else persist();
    });
    ui.accent.addEventListener('input', () => { st.accent = ui.accent.value; render(); });
    ui.accent.addEventListener('change', () => { st.accent = ui.accent.value; if (st.mode === 'type') retype(); else persist(); });

    function saveFrom(canvas) {
      if (!canvas) return;
      st.signature = Object.assign(encode(canvas), { source: st.mode });
      persist('Signature saved. Every cover letter is signed with it.');
    }

    function render() {
      host.querySelectorAll('.ls-seg-btn[data-name]').forEach((b) => b.classList.toggle('on', st[b.dataset.name] === b.dataset.value));
      ui.swatches.querySelectorAll('.ls-swatch[data-hex]').forEach((b) => { const on = b.dataset.hex.toUpperCase() === String(st.accent).toUpperCase(); b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
      { const custom = ui.swatches.querySelector('.ls-swatch:not([data-hex])'); if (custom) custom.classList.toggle('on', !ui.swatches.querySelector('.ls-swatch.on[data-hex]')); }
      ui.fonts.querySelectorAll('.ls-font').forEach((b) => b.classList.toggle('on', b.dataset.font === st.font));
      typeRow.style.display = st.mode === 'type' ? '' : 'none';
      drawRow.style.display = st.mode === 'draw' ? '' : 'none';
      uploadRow.style.display = st.mode === 'upload' ? '' : 'none';
      layoutRows.style.display = st.mode === 'none' ? 'none' : '';
      ui.preview.innerHTML = '';
      // The preview is a small letter: your name in the accent colour, laid
      // out as the chosen template, and the signature at its size and place.
      const block = st.template !== 'classic';
      const page = el('div', { class: 'ls-page ' + (block ? 'block' : 'classic') });
      const who = (ui.typed.value || '').trim() || profileName || 'Your name';
      const nm = el('div', { class: 'ls-page-name', text: who });
      nm.style.color = st.accent || '#111827';
      const rule = el('div', { class: 'ls-page-rule' });
      rule.style.background = st.accent || '#1F4E79';
      page.append(nm, profileContact ? el('div', { class: 'ls-page-contact', text: profileContact }) : el('div', { class: 'ls-bar sub' }), rule);
      [100, 94, 97, 62].forEach((w) => { const b = el('div', { class: 'ls-bar' }); b.style.width = w + '%'; page.appendChild(b); });
      if (st.mode !== 'none') page.appendChild(el('div', { class: 'ls-page-close', text: profileClose || 'Kind regards,' }));
      const sigBox = el('div', { class: 'ls-page-sig' });
      sigBox.style.justifyContent = ({ left: 'flex-start', center: 'center', right: 'flex-end' })[st.align] || 'flex-start';
      const sig = st.signature;
      if (sig && sig.png && st.mode !== 'none') {
        const img = el('img', { src: 'data:image/png;base64,' + sig.png, alt: 'Your signature' });
        img.style.height = ({ S: 26, M: 34, L: 44 })[st.size] + 'px';
        sigBox.appendChild(img);
      } else if (st.mode !== 'none') {
        sigBox.appendChild(el('span', { class: 'ls-small', text: st.mode === 'draw' ? 'Sign in the box above.' : 'No signature yet.' }));
      }
      page.appendChild(sigBox);
      ui.preview.appendChild(page);
    }

    // What the letter builders read.
    function persist(msg) {
      const out = { template: st.template, accent: st.accent, mode: st.mode, font: st.font, size: st.size, align: st.align, typed: st.typed };
      out.signature = st.mode !== 'none' && st.signature && st.signature.png
        ? Object.assign({}, st.signature, { size: st.size, align: st.align }) : null;
      try { chrome.storage.local.set({ jg_letter_style: out }); } catch (e) {}
      if (root.DocxGenerator && root.DocxGenerator.setLetterStyle) root.DocxGenerator.setLetterStyle(out);
      // The website's letter export reads the same style.
      if (root.DocumentSync) { clearTimeout(persist._t); persist._t = setTimeout(() => root.DocumentSync.saveLetterStyle(out).catch(() => {}), 1500); }
      status.textContent = msg || 'Saved.';
      render();
    }

    try {
      chrome.storage.local.get(['jg_letter_style', 'ats_profile'], (r) => {
        const p = (r && r.ats_profile) || {};
        profileContact = String(p.email || '').trim();
        // The preview closes the way your own letters do ("Warm regards,").
        const lines = String(p.cover_letter || p.coverLetter || p.cover_letter_template || '').split(/\r?\n/).map((l) => l.trim());
        const close = lines.reverse().find((l) => /^(?:kind regards|warm regards|best regards|regards|best wishes|sincerely|yours (?:sincerely|faithfully|truly)|many thanks|thank you)[,.]?$/i.test(l));
        if (close) profileClose = close.replace(/[.]$/, '').replace(/,?$/, ',');
        profileName = [p.first_name || p.firstName, p.last_name || p.lastName].filter(Boolean).join(' ').trim();
        const saved = r && r.jg_letter_style;
        if (saved) {
          st = Object.assign({}, DEFAULTS, saved);
          if (saved.signature) st.signature = saved.signature;
        }
        ui.accent.value = st.accent;
        ui.typed.value = st.typed || '';
        ui.typed.placeholder = profileName || 'Your name as you sign it';
        render();
        // First time: your name in Great Vibes, on the Block template.
        if (!saved && profileName) retype();
      });
    } catch (e) { render(); }
  }

  const api = { mount, FONTS, DEFAULTS, COLOURS, colourName };
  root.LetterStyle = api;
  if (typeof document !== 'undefined') {
    const go = () => mount(document.getElementById('letterStyleSetting'));
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
