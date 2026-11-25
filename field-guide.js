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

  const RED = '#dc2626';
  const marked = new Map();   // element -> its own outline before ours
  let host = null, box = null, timer = null, dismissed = false, lastKey = '';
  const drafts = new Map();   // question -> what you have typed so far

  // The same rule as the answers learned from what you type: nothing that
  // identifies or pays you is saved.
  const NEVER_SAVE = /password|ssn|social security|passport|national (id|insurance)|bank|iban|sort code|account number|credit card|cvv|date of birth|\bdob\b|e-?mail|phone|first name|last name|full name|address|postcode|zip/i;

  // The whole question, not the shortened name in the list.
  function questionOf(it) {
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

  /** Fill it and, when asked to, keep it. What the list says afterwards. */
  async function answer(it, value, keep) {
    const question = questionOf(it);
    const a = clean(value);
    if (!a) return 'Type your answer first.';
    const ok = await fillWith(it.el, a, question);
    if (!ok) return 'That did not fit this field. Pick it on the form instead.';
    drafts.delete(it.label);
    if (keep && !NEVER_SAVE.test(question)) {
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
      + '.b{font:13px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111827;background:#fff;border:1px solid #e5e7eb;border-left:4px solid ' + RED + ';border-radius:8px;padding:10px 12px;width:320px;max-width:calc(100vw - 32px);box-sizing:border-box;box-shadow:0 4px 16px rgba(0,0,0,.12)}'
      + '.h{display:flex;justify-content:space-between;align-items:center;gap:8px;font-weight:600;margin-bottom:6px}'
      + '.x{border:0;background:none;font-size:16px;line-height:1;cursor:pointer;color:#6b7280;padding:0 2px}'
      + 'ul{list-style:none;margin:0;padding:0;max-height:340px;overflow:auto}'
      + 'li{padding:4px 0 8px;border-bottom:1px solid #f3f4f6}li:last-child{border-bottom:0}'
      + 'li button.q{all:unset;cursor:pointer;display:block;padding:3px 0;color:' + RED + ';text-decoration:underline}'
      + '.r{display:flex;gap:6px;margin-top:4px}'
      + '.r input,.r select{flex:1;min-width:0;font:inherit;color:#111827;background:#fff;border:1px solid #d1d5db;border-radius:6px;padding:4px 6px}'
      + '.r button{font:inherit;font-weight:600;color:#fff;background:#4f46e5;border:0;border-radius:6px;padding:4px 10px;cursor:pointer}'
      + '.r button:disabled{opacity:.6;cursor:default}'
      + '.s{display:flex;align-items:center;gap:5px;margin-top:4px;color:#4b5563;font-size:12px}'
      + '.m{margin-top:3px;font-size:12px;color:#4b5563}'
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
      btn.className = 'q';
      btn.textContent = it.label.slice(0, 70);
      btn.title = it.label;
      btn.addEventListener('click', () => {
        try { it.el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
        try { it.el.focus({ preventScroll: true }); } catch (e) {}
      });
      li.appendChild(btn);
      li.appendChild(answerRow(it));
      list.appendChild(li);
    }
    if (items.length > 12) {
      const li = document.createElement('li');
      li.textContent = '+' + (items.length - 12) + ' more, outlined in red';
      list.appendChild(li);
    }
  }

  // The answer box under a name: a list of the field's choices when it
  // has them, a text box otherwise; Fill; and "Save to my answers".
  function answerRow(it) {
    const wrap = document.createElement('div');
    const row = document.createElement('div');
    row.className = 'r';
    const choices = choicesOf(it.el);
    let input;
    if (choices && choices.length) {
      input = document.createElement('select');
      const first = document.createElement('option');
      first.value = ''; first.textContent = 'Choose...';
      input.appendChild(first);
      for (const c of choices) { const o = document.createElement('option'); o.value = c; o.textContent = c; input.appendChild(o); }
    } else {
      input = document.createElement('input');
      input.type = 'text';
      input.placeholder = it.el.type === 'checkbox' ? 'Yes to tick it' : 'Your answer';
    }
    input.setAttribute('aria-label', 'Answer for ' + it.label);
    if (drafts.has(it.label)) input.value = drafts.get(it.label);
    input.addEventListener('input', () => drafts.set(it.label, input.value));
    input.addEventListener('change', () => drafts.set(it.label, input.value));
    // Typing here never reaches the page's own key handlers.
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); fill.click(); } });
    const fill = document.createElement('button');
    fill.type = 'button';
    fill.textContent = 'Fill';
    row.append(input, fill);
    const keep = document.createElement('label');
    keep.className = 's';
    const tick = document.createElement('input');
    tick.type = 'checkbox';
    const personal = NEVER_SAVE.test(questionOf(it));
    tick.checked = !personal;
    tick.disabled = personal;
    keep.append(tick, document.createTextNode(personal ? 'Personal details are not saved' : 'Save to my answers'));
    const msg = document.createElement('div');
    msg.className = 'm';
    msg.setAttribute('role', 'status');
    fill.addEventListener('click', async () => {
      fill.disabled = true;
      msg.textContent = await answer(it, input.value, tick.checked);
      fill.disabled = false;
    });
    wrap.append(row, keep, msg);
    return wrap;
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
