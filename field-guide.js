/**
 * Job Genie - Shows you exactly what needs you
 *
 * When a form is filled as far as your profile allows, the required
 * fields still empty (and any the site marks as wrong) are outlined in
 * red, and a small list in the corner names them. Click a name to jump to
 * the field. Each outline goes as soon as the field is answered; the list
 * closes itself when nothing is left, or with its X.
 *
 * Under each name is a box for your answer. "Fill" puts it in the field,
 * and with "Save to my answers" ticked it is kept with your saved
 * screening answers, so the next form that asks the same is filled for
 * you. Anything that identifies or pays you is never saved. It fills only
 * when you click Fill, and never clicks or submits anything else.
 *
 * window.JGFieldGuide = { show, refresh, clear }
 */
(function (global) {
  'use strict';
  if (global.JGFieldGuide) return;

  const RED = '#dc2626';      // the outline on the form itself
  const ACCENT = '#5b5bf0';   // the card: Job Genie's own colour, as in the panel
  const marked = new Map();   // element -> its own outline before ours
  let host = null, box = null, timer = null, dismissed = false, lastKey = '';
  const drafts = new Map();   // question -> what you have typed so far

  // The same rule as the answers learned from what you type: nothing that
  // identifies or pays you is saved.
  const NEVER_SAVE = /password|ssn|social security|passport|national (id|insurance)|bank|iban|sort code|account number|credit card|cvv|date of birth|\bdob\b|e-?mail|phone|first name|last name|full name|address|postcode|zip/i;

  // The whole question, not the shortened name in the list.
  function questionOf(it) {
    if (it.group) return it.label;
    const core = global.AutofillCore;
    let q = '';
    try {
      if (core && it.el.type === 'radio' && core.questionFor) q = core.questionFor(it.el);
      if (!q && core && core.labelFor) q = core.labelFor(it.el);
    } catch (e) {}
    return clean(q) || it.label;
  }

  // The choices, when the field has them to hand: a select's options or a
  // radio group's labels. A custom dropdown lists its options only when
  // open, so it gets a text box and the option that matches is picked.
  function choicesOf(el) {
    const core = global.AutofillCore;
    try {
      if (el.tagName === 'SELECT') {
        return Array.from(el.options).filter((o) => o.value && !o.disabled && !/^(select|choose|please|--)/i.test(clean(o.textContent))).map((o) => clean(o.textContent));
      }
      if (el.type === 'radio' && el.name) {
        const group = el.ownerDocument.querySelectorAll('input[type="radio"][name="' + (core && core.escapeSelector ? core.escapeSelector(el.name) : el.name) + '"]');
        return Array.from(group).map((r) => clean(core && core.labelFor ? core.labelFor(r) : r.value) || r.value);
      }
    } catch (e) {}
    return null;
  }

  const YES = /^(yes|y|true|i agree|agree|i accept|accept|i confirm|confirm|i certify|certify)\b/i;

  /** Put an answer in a field the way the form expects. True when it took. */
  async function fillWith(el, answer, question) {
    const core = global.AutofillCore;
    if (!core || !answer) return false;
    try {
      if (el.tagName === 'SELECT') return core.fillSelect(el, answer, question);
      if (el.type === 'radio') return core.fillRadioGroup(el.ownerDocument, el.name, answer, question);
      if (el.type === 'checkbox') {
        if (!YES.test(answer)) return false;
        if (!el.checked) el.click();
        return el.checked;
      }
      const combo = el.getAttribute('role') === 'combobox' || el.getAttribute('aria-haspopup') === 'listbox' || el.getAttribute('aria-autocomplete') === 'list';
      if (combo && core.fillCustomDropdown) return !!(await core.fillCustomDropdown(el, answer, { question }));
      return !!core.setValue(el, answer);
    } catch (e) { return false; }
  }

  function saveAnswer(question, answer) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(['ua_profile'], (r) => {
          const prof = (r && r.ua_profile) || {};
          const answers = Object.assign({}, prof.application_answers || {}, { [question]: answer });
          chrome.storage.local.set({ ua_profile: Object.assign({}, prof, { application_answers: answers }) }, () => resolve(true));
        });
      } catch (e) { resolve(false); }
    });
  }

  // A declaration or an answer this form asks of you in person is given again
  // for each employer: a saved "Yes" to "this is all my own work" would sign
  // the next form for you (Hugging Face, 26 Dec 2026).
  const onceOnly = (q) => { const c = global.AutofillCore; return NEVER_SAVE.test(q) || !!(c && c.yoursAlone && c.yoursAlone(q)); };

  /** Fill it and, when asked to, keep it. What the list says afterwards. */
  async function answer(it, value, keep) {
    const question = questionOf(it);
    if (it.group) {
      const want = String(value || '').split('\n').map(clean).filter(Boolean);
      if (!want.length) return 'Tick at least one option first.';
      for (const b of it.group) {
        const on = want.indexOf(optionLabel(b)) !== -1;
        try { if (b.checked !== on) b.click(); } catch (e) {}
      }
      if (!it.group.some((b) => b.checked)) return 'That did not fit this field. Pick it on the form instead.';
      drafts.delete(it.label);
      if (keep) { await saveAnswer(question, want.join(', ')); return 'Filled and saved to your answers.'; }
      return 'Filled.';
    }
    const a = clean(value);
    if (!a) return 'Type your answer first.';
    const ok = await fillWith(it.el, a, question);
    if (!ok) return 'That did not fit this field. Pick it on the form instead.';
    drafts.delete(it.label);
    if (keep && !onceOnly(question)) {
      await saveAnswer(question, a);
      return 'Filled and saved to your answers.';
    }
    return 'Filled.';
  }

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

  // A list of tick boxes is ONE question ("Which scripting languages do you
  // have experience with?"), not one field per option: the card read
  // "PowerShell" over a box saying "Yes to tick it" (4 Dec, Virtu).
  function boxGroup(el) {
    if (!el || el.type !== 'checkbox') return null;
    const doc = el.ownerDocument;
    const set = el.closest('fieldset, [role="group"]');
    let boxes = [];
    if (el.name) {
      const core = global.AutofillCore;
      const sel = 'input[type="checkbox"][name="' + (core && core.escapeSelector ? core.escapeSelector(el.name) : el.name) + '"]';
      boxes = Array.from((set || doc).querySelectorAll(sel));
    }
    if (boxes.length < 2 && set) boxes = Array.from(set.querySelectorAll('input[type="checkbox"]'));
    if (boxes.length < 2) return null;
    const legend = set && set.querySelector('legend, [class*="label" i], [class*="description" i]');
    const question = clean(legend ? legend.textContent : (el.getAttribute('description') || ''));
    return { boxes, question, wrapper: set || el.parentElement };
  }
  function optionLabel(box) {
    const core = global.AutofillCore;
    try { return clean(core && core.labelFor ? core.labelFor(box) : '') || clean(box.value); } catch (e) { return clean(box.value); }
  }

  // Required fields still empty, plus fields the site marked invalid.
  // Its own answer boxes are not the site's questions (Fenergo on Workable,
  // 13 Dec 2026: "Answer for Answer for Answer for *Headline", 13 items for
  // 2 real ones). They live in this panel's shadow root, which the deep
  // search for invalid fields walks into.
  const ours = (el) => {
    try {
      for (let n = el; n; ) {
        if (n.nodeType === 1 && n.hasAttribute && n.hasAttribute('data-jg-field-guide')) return true;
        const r = n.getRootNode ? n.getRootNode() : null;
        n = n.parentElement || (r && r.host) || null;
      }
    } catch (e) {}
    return false;
  };

  function collect() {
    const items = [];
    const seen = new Set();
    const grouped = new Set();
    const add = (el, label) => {
      const g = boxGroup(el);
      if (g) {
        if (g.boxes.some((b) => grouped.has(b))) return;
        g.boxes.forEach((b) => { grouped.add(b); seen.add(b); });
        items.push({ el: g.wrapper || el, box: el, group: g.boxes, label: g.question || clean(label) || 'Choose the options that apply' });
        return;
      }
      seen.add(el);
      items.push({ el, label });
    };
    const V = global.ApplicationValidator;
    try {
      for (const m of (V && V.missingElements ? V.missingElements() : [])) {
        if (!m.el || seen.has(m.el) || ours(m.el)) continue;
        add(m.el, clean(m.label) || 'Required field');
      }
    } catch (e) {}
    try {
      const core = global.AutofillCore;
      const all = core && core.deepQueryAll ? core.deepQueryAll(document, '[aria-invalid="true"]', 200) : document.querySelectorAll('[aria-invalid="true"]');
      for (const el of all) {
        if (seen.has(el) || ours(el) || !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && el.getAttribute('role') !== 'combobox') continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        const label = core && core.labelFor ? core.labelFor(el) : (el.getAttribute('aria-label') || el.name || '');
        add(el, clean(label) || 'Field the site says is wrong');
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
      + ':host{all:initial}'
      + '.b{font:13px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111827;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:14px 16px;width:340px;max-width:calc(100vw - 32px);box-sizing:border-box;box-shadow:0 10px 30px rgba(17,24,39,.14)}'
      + '.h{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:10px}'
      + '.t{font-weight:600;font-size:14px}'
      + '.brand{display:block;font-size:11px;font-weight:600;letter-spacing:0;color:' + ACCENT + ';margin-bottom:2px}'
      + '.x{border:0;background:none;font-size:18px;line-height:1;cursor:pointer;color:#9ca3af;padding:2px 4px;border-radius:6px}.x:hover{color:#111827;background:#f3f4f6}'
      + 'ul{list-style:none;margin:0;padding:0 2px 0 0;max-height:min(440px,calc(100vh - 120px));overflow:auto}'
      + 'li{padding:10px 0;border-top:1px solid #f3f4f6}li:first-child{border-top:0;padding-top:0}'
      + 'li .qh{display:flex;flex-direction:column;align-items:flex-start;gap:2px;margin:0 0 8px}li .qt{font-weight:500;color:#111827;margin:0;line-height:1.4}'
      + 'li button.q{all:unset;flex:none;cursor:pointer;font-size:12px;color:' + ACCENT + ';white-space:nowrap}li button.q:hover{text-decoration:underline}'
      + '.opts{display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 8px}'
      + '.opts label{display:inline-flex;align-items:center;gap:6px;border:1px solid #d1d5db;border-radius:999px;padding:4px 10px;cursor:pointer;font-size:12px;color:#374151;background:#fff}'
      + '.opts label.on{border-color:' + ACCENT + ';background:#eef0ff;color:#1f2937}'
      + '.opts input{margin:0;accent-color:' + ACCENT + '}'
      + '.r{display:flex;gap:8px;align-items:stretch}'
      + '.r input,.r select{flex:1;min-width:0;height:32px;box-sizing:border-box;font:inherit;color:#111827;background:#fff;border:1px solid #d1d5db;border-radius:8px;padding:0 10px}'
      + '.r input:focus,.r select:focus{outline:2px solid ' + ACCENT + ';outline-offset:-1px;border-color:transparent}'
      + '.r button{height:32px;box-sizing:border-box;font:inherit;font-weight:600;color:#fff;background:' + ACCENT + ';border:0;border-radius:8px;padding:0 16px;cursor:pointer}'
      + '.r button:hover{filter:brightness(1.07)}.r button:disabled{opacity:.6;cursor:default}'
      + '.s{display:flex;align-items:center;gap:6px;margin-top:8px;color:#6b7280;font-size:12px}.s input{margin:0;accent-color:' + ACCENT + '}'
      + '.m{margin-top:4px;font-size:12px;color:#4b5563}.m:empty{display:none}'
      + '.ok{color:#15803d;font-weight:600}'
      + '</style><div class="b"><div class="h"><div><span class="brand">Job Genie</span><span class="t"></span></div><button class="x" title="Close" aria-label="Close">×</button></div><ul></ul></div>';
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
    title.textContent = items.length === 1 ? '1 question needs your answer' : items.length + ' questions need your answer';
    for (const it of items.slice(0, 12)) {
      const li = document.createElement('li');
      const qt = document.createElement('p');
      qt.className = 'qt';
      const full = it.label;
      qt.textContent = full.length > 200 ? full.slice(0, 197).replace(/\s+\S*$/, '') + '…' : full;
      qt.title = full;
      const btn = document.createElement('button');
      btn.className = 'q';
      btn.type = 'button';
      btn.textContent = 'Show on page';
      btn.addEventListener('click', () => {
        try { it.el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
        try { it.el.focus({ preventScroll: true }); } catch (e) {}
      });
      const qh = document.createElement('div');
      qh.className = 'qh';
      qh.append(qt, btn);
      li.appendChild(qh);
      li.appendChild(answerRow(it));
      list.appendChild(li);
    }
    if (items.length > 12) {
      const li = document.createElement('li');
      li.textContent = (items.length - 12) + ' more are outlined in red on the form.';
      list.appendChild(li);
    }
  }

  // The answer box under a name: a list of the field's choices when it
  // has them, a text box otherwise; Fill; and "Save to my answers".
  function answerRow(it) {
    const wrap = document.createElement('div');
    const row = document.createElement('div');
    row.className = 'r';
    // "On a scale of 1-10": the numbers to pick from, not a blank box.
    const scale = /\b1\s*(?:-|–|to)\s*(5|10)\b|out of (5|10)\b/i.exec(it.label);
    const choices = it.group ? null : (it.el.type === 'checkbox' ? ['Yes', 'No']
      : (choicesOf(it.el) || (scale && it.el.tagName === 'INPUT' ? Array.from({ length: +(scale[1] || scale[2]) }, (_, i) => String(i + 1)) : null)));
    let input;
    let opts = null;
    if (it.group) {
      // The form's own options, ticked here; Fill ticks the same on the form.
      opts = document.createElement('div');
      opts.className = 'opts';
      const picked = new Set(String(drafts.get(it.label) || '').split('\n').filter(Boolean));
      for (const b of it.group) {
        const name = optionLabel(b);
        const l = document.createElement('label');
        const c = document.createElement('input');
        c.type = 'checkbox';
        c.value = name;
        c.checked = picked.has(name) || b.checked;
        l.classList.toggle('on', c.checked);
        c.addEventListener('change', () => {
          l.classList.toggle('on', c.checked);
          drafts.set(it.label, Array.from(opts.querySelectorAll('input:checked')).map((x) => x.value).join('\n'));
        });
        l.append(c, document.createTextNode(name));
        opts.appendChild(l);
      }
      input = { value: '', addEventListener() {}, setAttribute() {} };
      Object.defineProperty(input, 'value', { get: () => Array.from(opts.querySelectorAll('input:checked')).map((x) => x.value).join('\n'), set() {} });
    } else if (choices && choices.length) {
      input = document.createElement('select');
      const first = document.createElement('option');
      first.value = ''; first.textContent = 'Choose…';
      input.appendChild(first);
      for (const c of choices) { const o = document.createElement('option'); o.value = c; o.textContent = c; input.appendChild(o); }
    } else {
      input = document.createElement('input');
      input.type = 'text';
      input.placeholder = 'Type your answer';
    }
    input.setAttribute('aria-label', 'Answer for ' + it.label);
    if (!opts) {
      if (drafts.has(it.label)) input.value = drafts.get(it.label);
      input.addEventListener('input', () => drafts.set(it.label, input.value));
      input.addEventListener('change', () => drafts.set(it.label, input.value));
      // Typing here never reaches the page's own key handlers.
      input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); fill.click(); } });
    }
    const fill = document.createElement('button');
    fill.type = 'button';
    fill.textContent = 'Fill';
    if (opts) { row.style.justifyContent = 'flex-end'; row.append(fill); }
    else row.append(input, fill);
    const keep = document.createElement('label');
    keep.className = 's';
    const tick = document.createElement('input');
    tick.type = 'checkbox';
    const personal = NEVER_SAVE.test(questionOf(it)), once = onceOnly(questionOf(it));
    tick.checked = !once;
    tick.disabled = once;
    keep.append(tick, document.createTextNode(personal ? 'Personal details are not saved' : once ? 'Asked of you each time, so not saved' : 'Save to my answers'));
    const msg = document.createElement('div');
    msg.className = 'm';
    msg.setAttribute('role', 'status');
    fill.addEventListener('click', async () => {
      fill.disabled = true;
      msg.textContent = await answer(it, input.value, tick.checked);
      fill.disabled = false;
    });
    if (opts) wrap.append(opts);
    wrap.append(row, keep, msg);
    return wrap;
  }

  // THE CARD NEVER COVERS THE FORM'S OWN BUTTONS (AVEVA Workday, 6 Dec
  // 2026): sitting bottom-right it hid "Save and Continue", so neither you
  // nor a click could reach it. It rises above any Next, Continue, Save,
  // Review or Submit button it would overlap, and scrolls inside itself
  // when that leaves it less room.
  const ACTION = /^(?:next|continue|save and continue|save & continue|submit|submit application|review|apply|send application|weiter|suivant|siguiente|avanti)$/i;
  /** How far up the card sits: above any button in its corner. */
  function clearBottom(rects, vh, left) {
    let bottom = 16;
    for (const r of rects || []) {
      if (!r || !r.width || !r.height || r.top >= vh || r.bottom <= 0) continue;
      if (r.right < left || r.top < vh * 0.35) continue;
      bottom = Math.max(bottom, Math.ceil(vh - r.top + 12));
    }
    return bottom;
  }
  function placeClear() {
    if (!host || !host.isConnected) return;
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    const vw = window.innerWidth || document.documentElement.clientWidth || 1200;
    const width = Math.min(340, vw - 32);
    const left = vw - 16 - width;
    let rects = [];
    try {
      const btns = Array.from(document.querySelectorAll('[data-automation-id="pageFooterNextButton"], [data-automation-id="pageFooterBackButton"], button, input[type="submit"], [role="button"]'))
        .filter((b) => !host.contains(b) && ((b.getAttribute('data-automation-id') || '').indexOf('pageFooter') === 0 || ACTION.test(String(b.innerText || b.textContent || b.value || b.getAttribute('aria-label') || '').trim())));
      rects = btns.map((b) => b.getBoundingClientRect());
    } catch (e) {}
    const bottom = clearBottom(rects, vh, left);
    host.style.bottom = bottom + 'px';
    if (box) { box.style.maxHeight = Math.max(160, vh - bottom - 16) + 'px'; box.style.overflowY = 'auto'; }
  }

  function refresh() {
    if (dismissed) return 0;
    const items = collect();
    const keep = new Set(items.map((i) => mark(i.el)));
    for (const t of Array.from(marked.keys())) if (!keep.has(t)) unmark(t);
    if (items.length || (host && host.isConnected)) render(items);
    placeClear();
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

  global.JGFieldGuide = { show, refresh, clear, placeClear, clearBottom };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.JGFieldGuide;
})(typeof window !== 'undefined' ? window : globalThis);
