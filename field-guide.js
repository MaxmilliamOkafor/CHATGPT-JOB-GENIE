/**
 * Job Genie - Shows you exactly what needs you
 *
 * When a form is filled as far as your profile allows, the required
 * fields still empty (and any the site marks as wrong) are outlined in
 * red, and a small list in the corner names them. Click a name to jump to
 * the field. Each outline goes as soon as the field is answered; the list
 * closes itself when nothing is left, or with its X.
 *
 * Look only: it never fills, clicks or submits anything.
 *
 * window.JGFieldGuide = { show, refresh, clear }
 */
(function (global) {
  'use strict';
  if (global.JGFieldGuide) return;

  const RED = '#dc2626';
  const marked = new Map();   // element -> its own outline before ours
  let host = null, box = null, timer = null, dismissed = false, lastKey = '';

  const clean = (s) => String(s || '').replace(/\s+/g, ' ').replace(/\s*[*＊]\s*$/, '').trim();

  // The thing to outline: the field, or its visible wrapper when the
  // field itself is tiny (a styled checkbox or radio).
  function target(el) {
    try {
      const r = el.getBoundingClientRect();
      if (r.width >= 8 && r.height >= 8) return el;
      return el.closest('label, fieldset, [role="radiogroup"], [role="group"], [class*="field" i]') || el.parentElement || el;
    } catch (e) { return el; }
  }

  function mark(el) {
    const t = target(el);
    if (marked.has(t)) return t;
    marked.set(t, { outline: t.style.outline, offset: t.style.outlineOffset });
    t.style.outline = '2px solid ' + RED;
    t.style.outlineOffset = '2px';
    return t;
  }
  function unmark(t) {
    const prev = marked.get(t);
    if (!prev) return;
    t.style.outline = prev.outline;
    t.style.outlineOffset = prev.offset;
    marked.delete(t);
  }

  // Required fields still empty, plus fields the site marked invalid.
  function collect() {
    const items = [];
    const seen = new Set();
    const V = global.ApplicationValidator;
    try {
      for (const m of (V && V.missingElements ? V.missingElements() : [])) {
        if (!m.el || seen.has(m.el)) continue;
        seen.add(m.el);
        items.push({ el: m.el, label: clean(m.label) || 'Required field' });
      }
    } catch (e) {}
    try {
      const core = global.AutofillCore;
      const all = core && core.deepQueryAll ? core.deepQueryAll(document, '[aria-invalid="true"]', 200) : document.querySelectorAll('[aria-invalid="true"]');
      for (const el of all) {
        if (seen.has(el) || !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && el.getAttribute('role') !== 'combobox') continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        seen.add(el);
        const label = core && core.labelFor ? core.labelFor(el) : (el.getAttribute('aria-label') || el.name || '');
        items.push({ el, label: clean(label) || 'Field the site says is wrong' });
      }
    } catch (e) {}
    // A verification code's boxes are not form fields to fill: the code
    // comes by email (Job Genie reads it when Gmail codes are connected).
    const CODE = /verification code|security code|one.?time|\bcode digit|digit \d+ of|character \d+ of|\botp\b/i;
    return items.filter((x) => !CODE.test(x.label));
  }

  function panel() {
    if (host && host.isConnected) return box;
    host = document.createElement('div');
    host.setAttribute('data-jg-field-guide', '');
    host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483646;';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<style>'
      + '.b{font:13px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111827;background:#fff;border:1px solid #e5e7eb;border-left:4px solid ' + RED + ';border-radius:8px;padding:10px 12px;max-width:300px;box-shadow:0 4px 16px rgba(0,0,0,.12)}'
      + '.h{display:flex;justify-content:space-between;align-items:center;gap:8px;font-weight:600;margin-bottom:6px}'
      + '.x{border:0;background:none;font-size:16px;line-height:1;cursor:pointer;color:#6b7280;padding:0 2px}'
      + 'ul{list-style:none;margin:0;padding:0;max-height:220px;overflow:auto}'
      + 'li button{all:unset;cursor:pointer;display:block;padding:3px 0;color:' + RED + ';text-decoration:underline}'
      + '.ok{color:#15803d;font-weight:600}'
      + '</style><div class="b"><div class="h"><span class="t"></span><button class="x" title="Close" aria-label="Close">×</button></div><ul></ul></div>';
    box = root.querySelector('.b');
    root.querySelector('.x').addEventListener('click', () => { dismissed = true; clear(); });
    (document.body || document.documentElement).appendChild(host);
    return box;
  }

  function render(items) {
    const key = items.map((i) => i.label).join('|');
    const b = panel();
    if (key === lastKey && b.querySelector('.t').textContent) return;
    lastKey = key;
    const title = b.querySelector('.t');
    const list = b.querySelector('ul');
    list.textContent = '';
    if (!items.length) {
      title.innerHTML = '<span class="ok">All required fields are done.</span>';
      const li = document.createElement('li');
      li.textContent = 'Check the form and submit it.';
      list.appendChild(li);
      setTimeout(() => { if (!collect().length) clear(); }, 5000);
      return;
    }
    title.textContent = 'Job Genie: ' + items.length + (items.length === 1 ? ' field needs you' : ' fields need you');
    for (const it of items.slice(0, 12)) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.textContent = it.label.slice(0, 70);
      btn.addEventListener('click', () => {
        try { it.el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
        try { it.el.focus({ preventScroll: true }); } catch (e) {}
      });
      li.appendChild(btn);
      list.appendChild(li);
    }
    if (items.length > 12) {
      const li = document.createElement('li');
      li.textContent = '+' + (items.length - 12) + ' more, outlined in red';
      list.appendChild(li);
    }
  }

  function refresh() {
    if (dismissed) return 0;
    const items = collect();
    const keep = new Set(items.map((i) => mark(i.el)));
    for (const t of Array.from(marked.keys())) if (!keep.has(t)) unmark(t);
    if (items.length || (host && host.isConnected)) render(items);
    if (!items.length) stopWatching();
    return items.length;
  }

  function stopWatching() { if (timer) { clearInterval(timer); timer = null; } }

  /** Outline what needs you and list it. Returns how many need you. */
  function show() {
    if (dismissed) return 0;
    const n = refresh();
    if (n && !timer) timer = setInterval(refresh, 1500);
    if (n) {
      const first = Array.from(marked.keys())[0];
      try { if (first && !show._scrolled) { first.scrollIntoView({ block: 'center' }); show._scrolled = true; } } catch (e) {}
    }
    return n;
  }

  function clear() {
    stopWatching();
    for (const t of Array.from(marked.keys())) unmark(t);
    if (host) { try { host.remove(); } catch (e) {} }
    host = null; box = null; lastKey = '';
  }

  global.JGFieldGuide = { show, refresh, clear };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.JGFieldGuide;
})(typeof window !== 'undefined' ? window : globalThis);
