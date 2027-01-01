/**
 * Job Genie - Autofill Core (shared field intelligence)
 *
 * WHY THIS EXISTS
 * ---------------
 * Label matching and fill primitives were duplicated across the vendor
 * engine and the per-site fillers, so every bug had to be fixed three
 * times (and in practice wasn't). This is the single source of truth:
 * label resolution, profile answer mapping, and React-safe fill
 * primitives. Per-site modules (Indeed, LinkedIn Easy Apply) supply only
 * what is genuinely site-specific.
 *
 * Everything here is honest-by-default: it fills facts from the user's
 * profile and safe standard answers. It never invents credentials, never
 * overwrites something the user already typed, and never submits a form.
 *
 * Pure DOM + logic, no network.  window.AutofillCore
 */
(function (global) {
  'use strict';

  if (global.AutofillCore && global.AutofillCore.__jg) return;

  // ===================================================================
  // LABEL RESOLUTION
  // Order matters: explicit associations first, then ARIA, then the
  // enclosing question group (how modern ATS forms actually mark up a
  // question), then weak fallbacks.
  // ===================================================================
  const GROUP_SELECTOR = [
    'fieldset', '[role="group"]', '[role="radiogroup"]',
    '[class*="form-element" i]', '[class*="form-group" i]',
    '[class*="question" i]', '[class*="field" i]', '[data-qa]', 'li',
  ].join(',');

  const LABEL_IN_GROUP = [
    'legend', 'label', 'h1', 'h2', 'h3', 'h4',
    '[class*="label" i]', '[class*="Label" i]', '[class*="title" i]',
  ].join(',');

  // An icon's fallback text is not the question (Workable, 4 Dec 2026:
  // "SVGs not supported by this browser." three times pushed the consent
  // words past the cut, and the Privacy Notice box was never ticked).
  function _clean(s) {
    return String(s || '').replace(/SVGs? (?:are )?not supported by this browser\.?/gi, ' ').replace(/\s+/g, ' ').replace(/\*+$/, '').trim();
  }

  function escapeSelector(v) {
    try {
      if (global.CSS && CSS.escape) return CSS.escape(v);
    } catch (e) {}
    return String(v).replace(/["\\]/g, '\\$&');
  }

  // ===================================================================
  // FIELDS INSIDE PAGE COMPONENTS (open shadow roots)
  // Some career sites (SAP SuccessFactors among them) build the form out
  // of web components, so querySelectorAll on the page never sees the
  // inputs and they stayed empty. Every open shadow root is searched too.
  // ===================================================================
  // OTHER TOOLS' PANELS ARE NOT THE APPLICATION. LazyApply, OptimHire,
  // Jobright, Simplify and the rest put their own panels into the same
  // page (often inside a shadow root), with their own buttons and inputs:
  // LazyApply's speed buttons, Pause, Skip and Quit. Job Genie never reads,
  // fills, clicks or unhides anything inside one, so the tools can run side
  // by side. Recognised by the tool's name on the panel, and by how an
  // extension attaches a panel: a shadow root hosted directly on <html>, or
  // a custom element directly on <body>. Kept the same in autofill-core.js
  // and document-attachments.js.
  const FOREIGN_UI_NAME = /lazy-?apply|optimhire|optim-hire|jobright|job-?alchemy|simplify|jobcopilot|aiapply|careerflow|tealhq|\bteal-|huntr|jobscan|loopcv|sonara|jobassist|zippia|jobrefer|closely|grammarly|lastpass|1password|bitwarden|dashlane|honey-?extension/i;
  const _foreignTop = new WeakMap();
  function isForeignUi(el) {
    try {
      let n = el;
      for (let depth = 0; n && depth < 80; depth++) {
        if (n.nodeType === 11 && n.host) {
          const host = n.host, hp = host.parentNode;
          if (hp && hp.nodeType === 1 && (hp.tagName === 'HTML' || (hp.tagName === 'BODY' && /-/.test(host.tagName)))) return true;
          n = host;
          continue;
        }
        if (n.nodeType === 1) {
          const cls = typeof n.className === 'string' ? n.className : (n.getAttribute && n.getAttribute('class')) || '';
          if (FOREIGN_UI_NAME.test((n.id || '') + ' ' + cls + ' ' + n.tagName)) return true;
          const p = n.parentNode;
          // The panel's own top-level box, read once: its name in its text.
          // Jobright's own boxes on <body>: #ua-drawer (with a hidden CV
          // upload, a URL box and a CSV upload), #ua-fab, #ua-ats. Their
          // upload boxes made McKesson's Forgot Password page (13 Dec
          // 2026) look like an application form, so the reset was never sent.
          if (p && p.nodeType === 1 && (p.tagName === 'BODY' || p.tagName === 'HTML') && /^ua-/i.test(n.id || '')) return true;
          if (p && p.nodeType === 1 && (p.tagName === 'BODY' || p.tagName === 'HTML') && n.tagName !== 'MAIN' && n.tagName !== 'FORM') {
            if (!_foreignTop.has(n)) {
              const st = (n.ownerDocument.defaultView || window).getComputedStyle(n);
              const floating = st.position === 'fixed' || st.position === 'sticky' || Number(st.zIndex) >= 100000;
              _foreignTop.set(n, floating && FOREIGN_UI_NAME.test(String(n.textContent || '').slice(0, 3000)));
            }
            if (_foreignTop.get(n)) return true;
          }
        }
        n = n.parentNode;
      }
    } catch (e) {}
    return false;
  }

  function deepQueryAll(scope, selector, limit) {
    const out = [];
    const max = limit || 3000;
    const seen = new Set();
    const walk = (root) => {
      if (!root || seen.has(root) || out.length >= max) return;
      seen.add(root);
      try { for (const el of root.querySelectorAll(selector)) { if (isForeignUi(el)) continue; out.push(el); if (out.length >= max) return; } } catch (e) {}
      try {
        const all = root.querySelectorAll('*');
        for (let i = 0; i < all.length && out.length < max; i++) if (all[i].shadowRoot && !isForeignUi(all[i].shadowRoot)) walk(all[i].shadowRoot);
      } catch (e) {}
    };
    walk(scope || document);
    return out;
  }
  // The document or shadow root an element lives in, for id lookups.
  function _onLinkedIn() {
    try { return /(^|\.)linkedin\.com$/i.test(global.location.hostname || ''); } catch (e) { return false; }
  }
  function _rootOf(el) {
    try { const r = el.getRootNode && el.getRootNode(); if (r && r.querySelector) return r; } catch (e) {}
    return (el && el.ownerDocument) || document;
  }

  // ===================================================================
  // HONEYPOT FIELDS
  // A form may hide a field that only a bot would fill ("leave this
  // blank", name="honeypot", moved off the page). Filling it marks the
  // application as a bot and it is dropped without anyone seeing it.
  // These are never filled and never counted as missing.
  // ===================================================================
  const TRAP_WORDS = /\bhoney[\s_-]*pot\b|\bhoneypot\b|\bbot[\s_-]*(?:field|trap|check)\b|\bspam[\s_-]*(?:trap|check)\b|\brobots?\s+only\b|\bleave\s+(?:this\s+)?(?:field\s+)?(?:blank|empty)\b|\bdo\s+not\s+(?:enter|fill|complete|change)\b[^.!?]{0,80}\b(?:human|blank|empty|field)\b|\bif\s+you\s+are\s+(?:a\s+)?human\b|\bhumans?\s+(?:should|must)\s+(?:not|leave)\b/i;
  function isTrapField(el, label) {
    try {
      if (!el || !el.getAttribute) return false;
      const corpus = [label, el.getAttribute('name'), el.id, el.getAttribute('aria-label'), el.getAttribute('placeholder'),
        el.getAttribute('data-testid'), el.getAttribute('data-qa'), el.className && String(el.className)].filter(Boolean).join(' ');
      if (TRAP_WORDS.test(corpus)) return true;
      // HIDDEN FROM YOU AND FROM THE KEYBOARD (Workable, 4 Dec 2026): its
      // city/postcode/country helpers catch the browser's autofill and are
      // merged into Address, which came out "..., Ireland, Dublin, D04 XY12,
      // Ireland". A text box marked aria-hidden and out of the tab order is
      // not a question.
      if (el.getAttribute('aria-hidden') === 'true' && el.getAttribute('tabindex') === '-1' && !/^(?:radio|checkbox|file)$/i.test(el.type || '')) return true;
      // Moved off the page or clipped to nothing: a field nobody can see.
      // Only for typed fields; real checkboxes and radios are often hidden
      // behind a styled label, and a dropdown's search box is part of it.
      const type = String(el.type || '').toLowerCase();
      if (el.tagName === 'INPUT' && !/^(text|email|url|tel|search|number|)$/.test(type)) return false;
      if (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA') return false;
      if (el.getAttribute('role') === 'combobox' || el.getAttribute('aria-autocomplete') || el.closest('[role="combobox"],[role="listbox"]')) return false;
      const win = el.ownerDocument.defaultView;
      const r = el.getBoundingClientRect();
      const sx = win.scrollX || 0, sy = win.scrollY || 0;
      const docW = Math.max(el.ownerDocument.documentElement.scrollWidth || 0, win.innerWidth || 0);
      const offPage = (r.right + sx) <= 0 || (r.bottom + sy) <= 0 || (r.left + sx) >= docW + 50;
      const st = win.getComputedStyle(el);
      const clipped = /rect\(\s*0(?:px)?[\s,]+0(?:px)?[\s,]+0(?:px)?[\s,]+0(?:px)?\s*\)/.test(st.clip || '')
        || (r.width <= 1 && r.height <= 1);
      if (!offPage && !clipped) return false;
      // A screen-reader-only label for a real field is clipped too; a
      // trap has no visible label and is not marked required.
      const required = el.required || el.getAttribute('aria-required') === 'true';
      return !required;
    } catch (e) { return false; }
  }

  // LINKEDIN WRITES EVERY LABEL TWICE (Dec 2026): once for the eye
  // (aria-hidden) and once for screen readers (.visually-hidden), and a
  // legend ends in a hidden "Required". Read whole, "Earliest start
  // date" became "Earliest start dateEarliest start date" and was cut at
  // 160 characters, so long questions lost their end. The copy shown to
  // the eye is dropped when the same words are there again, and a bare
  // "Required" or "Optional" hint is dropped.
  function _textOf(n) {
    try {
      if (!n || !n.querySelector || !n.querySelector('[aria-hidden="true"], .visually-hidden, .a11y-text, .sr-only')) return n ? n.textContent : '';
      const c = n.cloneNode(true);
      for (const x of c.querySelectorAll('.visually-hidden, .a11y-text, .sr-only')) {
        if (/^\s*\(?(?:required|optional)\)?\s*$/i.test(x.textContent || '')) x.remove();
      }
      for (const x of c.querySelectorAll('[aria-hidden="true"]')) {
        const t = _clean(x.textContent);
        if (t && _clean(c.textContent).split(t).length > 2) x.remove();
      }
      return c.textContent;
    } catch (e) { return n ? n.textContent : ''; }
  }

  // THE OPTION'S OWN WORDS (LinkedIn, live 20 Dec 2026). LinkedIn's
  // newest Easy Apply form gives each radio an EMPTY <label for> and puts
  // the question in the radio's aria-label; "Yes" and "No" sit in a <p>
  // beside it. labelFor read the question for both options, so neither
  // looked like Yes or No and the required question was left blank.
  // The text of the radio's own row -- the nearest wrapper that holds no
  // other radio -- is the option.
  function optionTextFor(r) {
    try {
      if (r.id) {
        const l = _rootOf(r).querySelector('label[for="' + escapeSelector(r.id) + '"]');
        const t = l && _clean(_textOf(l));
        if (t) return t.slice(0, 160);
      }
      const wrap = r.closest('label');
      if (wrap && _clean(_textOf(wrap))) return _clean(_textOf(wrap)).slice(0, 160);
      const aria = _clean(r.getAttribute('aria-label') || '');
      const name = r.name;
      let node = r.parentElement;
      for (let i = 0; node && i < 5; i++, node = node.parentElement) {
        const radios = node.querySelectorAll('input[type="radio"]');
        if (radios.length > 1 || (name && Array.prototype.some.call(radios, (x) => x !== r && x.name === name))) break;
        const t = _clean(_textOf(node));
        if (t && t !== aria) return t.slice(0, 160);
      }
    } catch (e) {}
    return labelFor(r);
  }

  /** The label with no "for" in the smallest wrapper that holds only this field. */
  function _ownLabel(el) {
    let node = el.parentElement;
    for (let i = 0; node && i < 8; i++, node = node.parentElement) {
      if (/^(?:FORM|BODY|FIELDSET)$/.test(node.tagName)) break;
      const others = Array.prototype.filter.call(node.querySelectorAll('input:not([type="hidden"]), select, textarea'), (x) => x !== el && !(el.id && x.id === el.id));
      if (others.length) break;
      for (const lab of node.querySelectorAll('label')) {
        if (lab.htmlFor || lab.contains(el) || lab.querySelector('input, select, textarea')) continue;
        const t = _clean(_textOf(lab));
        if (t && !/^\(?(?:optional|required|\*)\)?$/i.test(t)) return t;
      }
    }
    return '';
  }
  /** The nearest heading written above this element, up to three wrappers out. */
  function _headingBefore(el) {
    let node = el;
    for (let i = 0; node && i < 4; i++, node = node.parentElement) {
      for (let s = node.previousElementSibling, k = 0; s && k < 6; s = s.previousElementSibling, k++) {
        if (/^(?:H[1-6]|LABEL|LEGEND)$/.test(s.tagName)) { const t = _clean(_textOf(s)); if (t) return t; }
        if (s.querySelector('input:not([type="hidden"]), select, textarea')) return '';
      }
    }
    return '';
  }
  /**
   * The question of one radio group inside a section holding several (Pinpoint,
   * live 24 Dec 2026: every Yes/No in "Questions" was read as the first one,
   * so "Do you need sponsorship?" got the answer to "Are you authorised?").
   */
  function _ownRadioQuestion(el) {
    const mine = Array.prototype.slice.call(_rootOf(el).querySelectorAll('input[type="radio"][name="' + escapeSelector(el.name) + '"]'));
    if (mine.length < 2) return '';
    let node = el.parentElement;
    for (let i = 0; node && i < 10; i++, node = node.parentElement) {
      if (!mine.every((r) => node.contains(r))) continue;
      if (Array.prototype.some.call(node.querySelectorAll('input:not([type="hidden"]), select, textarea'), (x) => mine.indexOf(x) === -1)) break;
      for (const c of node.querySelectorAll('label, legend, h1, h2, h3, h4, h5, h6, p')) {
        if (c.querySelector('input, select, textarea')) continue;
        if (c.tagName === 'LABEL' && c.htmlFor) {
          const t = el.ownerDocument.getElementById(c.htmlFor);
          if (t && /^(?:radio|checkbox)$/i.test(t.type || '')) continue;
        }
        const t = _clean(_textOf(c));
        if (t.length > 3 && !mine.some((r) => optionTextFor(r) === t)) return t;
      }
    }
    return '';
  }

  function labelFor(el) {
    try {
      if (!el) return '';
      // 1. <label for="id">
      if (el.id) {
        const l = _rootOf(el).querySelector('label[for="' + escapeSelector(el.id) + '"]');
        if (l && _clean(_textOf(l))) return _clean(_textOf(l)).slice(0, 160);
      }
      // 2. wrapping <label>
      const wrap = el.closest('label');
      if (wrap && _clean(_textOf(wrap))) return _clean(_textOf(wrap)).slice(0, 160);
      // 3. ARIA
      const aria = el.getAttribute('aria-label');
      if (_clean(aria)) {
        // BambooHR writes the choice into the name: "Country United States"
        // (live 24 Dec 2026). Read whole, no country was ever picked and a
        // Dublin address was left under United States.
        const now = el.tagName === 'BUTTON' && el.getAttribute('aria-haspopup') === 'listbox' ? _clean(el.textContent) : '';
        const a = _clean(aria);
        if (now && a.length > now.length && a.slice(-now.length) === now) return _clean(a.slice(0, -now.length)).slice(0, 160);
        return a.slice(0, 160);
      }
      const lb = el.getAttribute('aria-labelledby');
      if (lb) {
        const parts = lb.split(/\s+/)
          .map((id) => (_rootOf(el).getElementById ? _rootOf(el).getElementById(id) : null) || el.ownerDocument.getElementById(id))
          .filter(Boolean)
          .map((n) => _clean(n.textContent))
          .filter(Boolean);
        if (parts.length) return parts.join(' ').slice(0, 160);
      }
      // 3b. A <label> with no "for" beside the box, in a wrapper holding this
      // one field (Pinpoint, live 24 Dec 2026: "Town", "Postcode"). The next
      // group out was the whole "Personal Details" section, whose words
      // mention LinkedIn: the address lines got the LinkedIn link.
      if (!/^(?:radio|checkbox)$/i.test(el.type || '')) {
        const own = _ownLabel(el);
        if (own) return own.slice(0, 160);
      }
      // 4. Question group heading (fieldset legend / form-element label).
      // The nearest group can be the input's own wrapper with nothing but
      // an "Optional" hint in it: ClearCompany (2026-11-09) puts each input
      // in .form-field inside .form-group, with the label in .form-group,
      // so Email read as unlabelled and Mobile Phone as "Optional". The
      // next group out is tried, up to three, and only while it holds this
      // one field: a group of several fields has several labels.
      let grp = el.closest(GROUP_SELECTOR);
      for (let hop = 0; grp && hop < 3; hop++) {
        if (hop > 0 && grp.querySelectorAll('input:not([type="hidden"]), select, textarea').length > 1) break;
        const q = Array.prototype.find.call(grp.querySelectorAll(LABEL_IN_GROUP), (n) => {
          const t = _clean(n.textContent);
          return t && !/^\(?(?:optional|required|\*)\)?$/i.test(t);
        });
        // The group's label belongs to another box in it (JazzHR, live 24 Dec
        // 2026: "Address" points at the street, and City, State and Postal
        // each got the whole address). This box says what it is itself.
        if (q && q.tagName === 'LABEL' && q.htmlFor && q.htmlFor !== el.id && _clean(el.getAttribute('placeholder') || '')) {
          const other = el.ownerDocument.getElementById(q.htmlFor);
          if (other && other !== el && grp.contains(other)) return _clean(el.getAttribute('placeholder')).slice(0, 160);
        }
        if (q) return _clean(q.textContent).slice(0, 160);
        grp = grp.parentElement && grp.parentElement.closest(GROUP_SELECTOR);
      }
      // 5. Weak fallbacks
      const prev = el.previousElementSibling;
      // The box after a currency list reads that list's own heading, not
      // its hundred currencies (Breezy "Desired Salary", 24 Dec 2026).
      if (prev && (prev.tagName === 'SELECT' || prev.querySelector('select') || /^[A-Za-z. ]{3,30}\((?:[^\w\s]|[A-Z]{1,3}\W?)\)$/.test(_clean(prev.textContent)))) {
        const h = _headingBefore(prev);
        if (h) return h.slice(0, 160);
      } else if (prev && _clean(prev.textContent)) return _clean(prev.textContent).slice(0, 160);
      // 6. A question written in a <p> above the field's own wrapper
      // (LinkedIn, live 20 Dec 2026: "Location (city)*" sat in a <p>, the
      // input two divs down, and the placeholder "Enter city or location"
      // was read as the question). Only a wrapper holding this one field.
      {
        let node = el.parentElement;
        for (let i = 0; node && i < 5; i++, node = node.parentElement) {
          if (node.querySelectorAll('input:not([type="hidden"]), select, textarea').length > 1) break;
          const q = Array.prototype.find.call(node.children, (c) => /^(?:P|LABEL|LEGEND|H[1-6]|SPAN)$/.test(c.tagName)
            && !c.querySelector('input, select, textarea') && _clean(c.textContent) && !/^\(?(?:optional|required|\*)\)?$/i.test(_clean(c.textContent)));
          if (q) return _clean(q.textContent).replace(/\s*\*\s*$/, '').slice(0, 160);
        }
      }
      return _clean(el.getAttribute('placeholder') || el.name || el.id || '');
    } catch (e) {
      return '';
    }
  }

  // For a RADIO, the element's own <label> is the OPTION text ("Yes"),
  // not the question. The answer can only be derived from the group's
  // question ("Are you legally authorized to work..."), which lives on the
  // enclosing fieldset legend / radiogroup label. Option <label>s are
  // explicitly excluded here, which is why this can't just call labelFor.
  const QUESTION_IN_GROUP = 'legend, h1, h2, h3, h4, [class*="label" i], [class*="title" i], p, span';

  // Your skills are saved with their years ({ name, years }): a Skills box got
  // "[object Object], [object Object]" (Paylocity, 26 Dec 2026, live).
  function _skillNames(list) {
    return (Array.isArray(list) ? list : []).map((s) => String((s && typeof s === 'object') ? s.name || s.label || s.skill || '' : s || '').trim()).filter(Boolean);
  }

  function questionFor(el) {
    try {
      // THE QUESTION STANDS ABOVE A GROUP THAT DOES NOT NAME IT (Paylocity, 26
      // Dec 2026, live): "How did you hear about us?" over a radiogroup whose
      // first words are its own first option, read as the question.
      if (el.type === 'radio' && el.closest) {
        const rg = el.closest('[role="radiogroup"]');
        if (rg && !_clean(rg.getAttribute('aria-label') || '') && !rg.getAttribute('aria-labelledby') && !rg.querySelector('legend')) {
          for (let n = rg, i = 0; n && i < 3 && !/^(?:FORM|BODY)$/.test(n.tagName); i++, n = n.parentElement) {
            const above = n.previousElementSibling;
            const t = above && !above.querySelector('input, select, textarea') ? _clean(above.textContent) : '';
            if (t.length > 3 && t.length < 300) return t.slice(0, 160);
          }
        }
      }
      // Every radio of the group carrying the same aria-label, which is
      // not the option's own text: that aria-label IS the question
      // (LinkedIn, 20 Dec 2026 -- the question <p> sits outside the
      // fieldset, and the first <p> inside it is "Yes").
      if (el.type === 'radio' && el.name) {
        const aria = _clean(el.getAttribute('aria-label') || '');
        if (aria.length > 3) {
          const group = _rootOf(el).querySelectorAll('input[type="radio"][name="' + escapeSelector(el.name) + '"]');
          const same = Array.prototype.every.call(group, (x) => _clean(x.getAttribute('aria-label') || '') === aria);
          if (same && group.length > 1 && optionTextFor(el) !== aria) return aria.slice(0, 160);
        }
      }
      // From the PARENT: LinkedIn's radio carries the class
      // fb-form-element__checkbox, so closest() from the radio returned the
      // radio itself and every Yes/No was read as the question "Yes".
      const grp = (el.parentElement || el).closest('fieldset, [role="radiogroup"], [role="group"], [class*="form-element" i], [class*="question" i], [class*="form-group" i]');
      if (grp && el.type === 'radio' && el.name
          && Array.prototype.some.call(grp.querySelectorAll('input:not([type="hidden"]), select, textarea'), (x) => x.type !== 'radio' || x.name !== el.name)) {
        const own = _ownRadioQuestion(el);
        if (own) return own.slice(0, 160);
      }
      if (grp) {
        const aria = grp.getAttribute('aria-label');
        if (_clean(aria)) return _clean(aria).slice(0, 160);
        const lb = grp.getAttribute('aria-labelledby');
        if (lb) {
          const parts = lb.split(/\s+/)
            .map((id) => el.ownerDocument.getElementById(id))
            .filter(Boolean).map((n) => _clean(n.textContent)).filter(Boolean);
          if (parts.length) return parts.join(' ').slice(0, 160);
        }
        // ASHBY ASKS IN A <label> (4 Dec 2026, Paddle): "Do you ... require
        // Visa sponsorship?" is a label inside the fieldset that labels no
        // option, so every Yes/No there went unanswered. A label pointing
        // at no radio or checkbox, and holding none, is the question.
        for (const lab of grp.querySelectorAll('label')) {
          if (lab.querySelector('input, select, textarea')) continue;
          const tgt = lab.htmlFor ? el.ownerDocument.getElementById(lab.htmlFor) : null;
          if (tgt && /^(?:radio|checkbox)$/i.test(tgt.type || '')) continue;
          const t = _clean(lab.textContent);
          if (t && t.length > 3) return t.slice(0, 160);
        }
        for (const cand of grp.querySelectorAll(QUESTION_IN_GROUP)) {
          // Skip anything that labels an individual option.
          if (cand.tagName === 'LABEL') continue;
          if (cand.querySelector('input, select, textarea')) continue;
          const t = _clean(_textOf(cand));
          if (t && t.length > 3) return t.slice(0, 160);
        }
      }
    } catch (e) {}
    return labelFor(el);
  }

  // "ARE YOU CURRENTLY BASED IN ANY OF THESE COUNTRIES?"
  //
  // The places are not in the question: they sit in the description
  // under it. Read alone, the label cannot be answered, and on Vercel's
  // form both of these went unanswered and the application stopped. So
  // for a question that points at a list, the field's own text, which
  // holds the list, goes with it.
  const _LISTS_PLACES = /\b(?:any|one|either) of (?:these|the following|the listed|those)\b|\bthe following (?:countries|states|locations|regions|provinces|cities|areas)\b|\bthese (?:countries|states|locations|regions|provinces|cities|areas)\b|\blisted (?:countries|states|locations|regions|provinces)\b/i;
  function _withListedPlaces(el, label) {
    try {
      if (!label || !el || !_LISTS_PLACES.test(label)) return label;
      const head = _clean(label).toLowerCase().slice(0, 30);
      let node = el.parentElement;
      for (let i = 0; i < 6 && node; i++, node = node.parentElement) {
        const all = _clean(node.textContent);
        if (all.toLowerCase().indexOf(head) === -1) continue;
        if (all.length > 3000) break;                      // the whole form, not the field
        const rest = all.slice(all.toLowerCase().indexOf(head) + head.length);
        const extra = rest.slice(rest.indexOf('?') + 1).trim();
        return extra ? (label.replace(/\?*\s*$/, '?') + ' ' + extra).slice(0, 1600) : label;
      }
    } catch (e) {}
    return label;
  }

  // ===================================================================
  // PROFILE ANSWER MAPPING
  // Ordering is load-bearing: narrow/compound questions must be tested
  // BEFORE the broad field rules, or a sentence like "...authorized to
  // work at the stated location, what sponsorship..." gets hijacked by
  // the /location/ or /state/ rule. Each guard below encodes a real
  // mis-fill observed on a live ATS form.
  // ===================================================================
  // AN EMPTY OBJECT IS NOT THE SAME AS AN EMPTY ANSWER.
  //
  // Reducing this to Object.freeze({}) was meant to stop the autofill
  // inventing personal facts, and that part was right. But a dozen
  // rules downstream read `P.something || DEFAULTS.something`, so each
  // of them began returning `undefined` rather than '' -- a different
  // type from the one the contract promises, reaching callers that
  // expect a string.
  //
  // So every key exists, and every key that would be a CLAIM about the
  // candidate is empty: availability, relocation, remote pattern,
  // country, phone code, how they heard, work authorisation,
  // sponsorship. None of those can be known unless the profile says so.
  //
  // The four EEO questions are the exception, and not because a value
  // is guessed for them. Declining is itself one of the answers every
  // one of those forms offers, it asserts nothing whatsoever about the
  // candidate, and the questions are frequently required -- so leaving
  // them blank protects no one, it just blocks the submission. The
  // old defaults here made real claims ("I am not a protected
  // veteran", "I do not have a disability"); these do not.
  const DEFAULTS = Object.freeze({
    authorized: '', sponsorship: '', relocation: '', remote: '',
    country: '', phoneCode: '', availability: '', howHeard: 'Google search',
    gender: 'Prefer not to say', ethnicity: 'Prefer not to say',
    veteran: 'Prefer not to say', disability: 'Prefer not to say',
    // Years with a named skill ("years of Kubernetes") when the profile
    // and the CV do not say.
    skillYears: '7',
  });

  // Every way a form writes "I would rather not say". Treated as one
  // answer, so "Prefer not to say" finds an option reading "I don't
  // wish to answer" or "Decline to self-identify".
  // Workday writes "Not Declared" and "I do not wish to self-identify".
  const _DECLINE_RE = /^(i )?(prefer not|would rather not|do ?n(?:o|')t wish|do not wish|do ?n(?:o|')t want to|decline|choose not|wish not|rather not)\b|^(not disclosed|undisclosed|not declared|undeclared|no answer|n\/a)$/i;
  function _isDecline(text) {
    // LinkedIn writes "I don’t wish to answer" with a curly apostrophe,
    // which the straight one here never matched: Race was left empty.
    const s = String(text || '').replace(/[\u2018\u2019\u02bc]/g, "'").replace(/\s+/g, ' ').trim();
    return !!s && _DECLINE_RE.test(s);
  }

  const ISO2_NAMES = {
    IE: 'Ireland', US: 'United States', GB: 'United Kingdom', UK: 'United Kingdom',
    CA: 'Canada', AU: 'Australia', DE: 'Germany', FR: 'France', NL: 'Netherlands',
    ES: 'Spain', IT: 'Italy', PT: 'Portugal', CH: 'Switzerland', BE: 'Belgium',
    AT: 'Austria', SE: 'Sweden', NO: 'Norway', DK: 'Denmark', FI: 'Finland',
    PL: 'Poland', NZ: 'New Zealand', IN: 'India', SG: 'Singapore',
    // The rest of the EEA. Every code in _EEA needs a name here: the
    // name is how a question is matched ("...authorised to work in
    // Croatia?") AND how a country NAME from the profile resolves back
    // to its code. A code in _EEA with no name here is authorisation
    // the candidate holds and cannot prove on a form.
    BG: 'Bulgaria', HR: 'Croatia', CY: 'Cyprus', CZ: 'Czechia',
    EE: 'Estonia', GR: 'Greece', HU: 'Hungary', IS: 'Iceland',
    LV: 'Latvia', LI: 'Liechtenstein', LT: 'Lithuania', LU: 'Luxembourg',
    MT: 'Malta', RO: 'Romania', SK: 'Slovakia', SI: 'Slovenia',
  };
  // Spellings a form may use that are not the canonical name above.
  const _NAME_ALIASES = {
    'CZECH REPUBLIC': 'CZ', 'USA': 'US', 'U.S.': 'US', 'U.S.A.': 'US',
    'UNITED STATES OF AMERICA': 'US', 'AMERICA': 'US', 'GREAT BRITAIN': 'GB',
    'ENGLAND': 'GB', 'SCOTLAND': 'GB', 'WALES': 'GB', 'BRITAIN': 'GB',
    'HOLLAND': 'NL', 'THE NETHERLANDS': 'NL', 'EIRE': 'IE',
    'REPUBLIC OF IRELAND': 'IE', 'DEUTSCHLAND': 'DE',
  };

  // ===================================================================
  // WORK AUTHORISATION IS A COUNTRY-BY-COUNTRY FACT
  // -------------------------------------------------------------------
  // DEFAULTS.authorized was 'Yes' and DEFAULTS.sponsorship was 'No', and
  // both were returned for every posting on earth. For an applicant in
  // Ireland that is true of Ireland, the EEA and the UK -- the Common
  // Travel Area -- and false of the United States, Brazil, Canada and
  // everywhere else.
  //
  // It fails in the direction that LOOKS like success. A blanket "Yes,
  // authorised" and "No, no sponsorship needed" clears the knockout
  // filter, so the application progresses to a human, and the first
  // screening call establishes that the form said something untrue.
  // That does not read as a form-filling bug. It ends the conversation,
  // and at that employer it ends the next one too.
  //
  // The question almost always names the country -- "Are you legally
  // authorised to work in the United States?" -- so no extra plumbing
  // is needed to know which country is being asked about. When it names
  // one, answer for THAT country. When it does not, the posting is
  // usually local and the old default is right.
  //
  // Nothing here guesses in the applicant's favour. A country the
  // profile does not claim is answered honestly, which may cost the
  // application, which is the correct outcome for a job the applicant
  // cannot lawfully take without sponsorship.
  const _EEA = ['IE', 'DE', 'FR', 'NL', 'ES', 'IT', 'PT', 'BE', 'AT', 'SE', 'NO',
    'DK', 'FI', 'PL', 'GR', 'CZ', 'HU', 'RO', 'BG', 'HR', 'SK', 'SI', 'LT', 'LV',
    'EE', 'LU', 'MT', 'CY', 'IS', 'LI'];

  // Which countries this applicant can work in with no sponsorship.
  // An explicit profile list always wins; otherwise it is derived from
  // where they live, using only relationships that are matters of law.
  // "IE", "ie", "Ireland" and "IRELAND" are the same claim. The profile
  // app sends ISO codes today and added a parallel country-NAMES array;
  // whichever arrives, the answer must be the ISO code the matcher
  // below compares against. An unrecognised name upper-cased to
  // "IRELAND" would never match "IE", and the miss answers a work
  // authorisation question "No" -- a knockout answer, in the one place
  // that is worse than saying nothing.
  function _toIso(value) {
    const v = String(value || '').trim();
    if (!v) return '';
    const upper = v.toUpperCase();
    if (ISO2_NAMES[upper]) return upper;
    if (_NAME_ALIASES[upper]) return _NAME_ALIASES[upper];
    const hit = Object.keys(ISO2_NAMES).find((k) => ISO2_NAMES[k].toUpperCase() === upper);
    return hit || upper;
  }

  function authorisedCountries(p) {
    const P = p || {};
    const explicit = P.work_authorized_countries || P.workAuthorizedCountries
      || P.authorised_countries || P.authorized_countries
      || P.work_authorized_country_names || P.workAuthorizedCountryNames;
    // BOTH ARE THE USER'S OWN STATEMENT, SO BOTH COUNT.
    //
    // The country list used to win outright and stop here. The website
    // seeds that list with ['IE'], so a profile that also said "EU
    // Citizen" answered No to Germany -- a default silently overriding
    // a stated citizenship. They are unioned instead: a picked country
    // adds a US work permit the citizenship cannot imply, and a stated
    // citizenship adds the EEA the picker was never going to enumerate.
    // Neither invents anything; both were typed in by the applicant.
    const out = new Set((Array.isArray(explicit) ? explicit : []).map(_toIso).filter(Boolean));

    // CITIZENSHIP IS AN EXPLICIT ANSWER. RESIDENCE IS NOT.
    //
    // This returned an empty list for everything but a hand-written
    // country array, which is correct about residence and wrong about
    // citizenship. Living somewhere proves nothing -- a person on a
    // study visa lives in Ireland -- but HOLDING a citizenship is a
    // legal fact the applicant has stated in their own profile, and the
    // right to work that comes with it is a matter of law, not a guess:
    // an EU/EEA citizenship carries the whole EEA, and Ireland and the
    // United Kingdom carry each other under the Common Travel Area.
    //
    // Without this, every work-authorisation question on every form
    // went unanswered -- including "are you authorised to work in
    // Ireland", from an Irish citizen, where the answer is not in
    // doubt. An unanswered required question is a rejection too.
    for (const iso of _citizenshipCodes(P)) {
      out.add(iso);
      if (_EEA.indexOf(iso) !== -1) for (const c of _EEA) out.add(c);
      if (iso === 'IE' || iso === 'GB' || iso === 'UK') { out.add('IE'); out.add('GB'); out.add('UK'); }
    }
    return Array.from(out);
  }

  // Nationality as people write it: "Irish", "EU Citizen", "Ireland",
  // "IE", "Irish/British". Read ONLY from fields that state citizenship
  // or right to work -- never from country, city or location.
  const _NATIONALITY_ADJECTIVES = {
    IRISH: 'IE', BRITISH: 'GB', ENGLISH: 'GB', SCOTTISH: 'GB', WELSH: 'GB',
    AMERICAN: 'US', CANADIAN: 'CA', AUSTRALIAN: 'AU', GERMAN: 'DE', FRENCH: 'FR',
    DUTCH: 'NL', SPANISH: 'ES', ITALIAN: 'IT', PORTUGUESE: 'PT', BELGIAN: 'BE',
    AUSTRIAN: 'AT', SWEDISH: 'SE', NORWEGIAN: 'NO', DANISH: 'DK', FINNISH: 'FI',
    POLISH: 'PL', GREEK: 'GR', CZECH: 'CZ', HUNGARIAN: 'HU', ROMANIAN: 'RO',
    BULGARIAN: 'BG', CROATIAN: 'HR', SLOVAK: 'SK', SLOVENIAN: 'SI',
    LITHUANIAN: 'LT', LATVIAN: 'LV', ESTONIAN: 'EE', LUXEMBOURGISH: 'LU',
    MALTESE: 'MT', CYPRIOT: 'CY', ICELANDIC: 'IS', SWISS: 'CH',
    INDIAN: 'IN', SINGAPOREAN: 'SG', 'NEW ZEALANDER': 'NZ',
  };

  // The countries you are a citizen of, named one by one. "EU Citizen" names
  // none: it gives the right to work across the EEA, not 30 nationalities.
  // Empty = the profile does not say, and nothing is claimed from it.
  function _nations(p) {
    const P = p || {};
    const out = [];
    for (const v of [P.citizenships, P.nationality, P.citizenship, P.additional_citizenship, P.second_citizenship, P.dual_citizenship]) {
      if (!v || v === true) continue;
      const codes = _citizenshipCodes({ citizenships: v });
      if (codes.length >= _EEA.length) continue;
      for (const c of codes) if (out.indexOf(c) === -1) out.push(c);
    }
    return Array.isArray(P.citizenships) && P.citizenships.length ? out : [];
  }

  function _citizenshipCodes(p) {
    const P = p || {};
    const raw = [];
    const push = (v) => {
      if (!v) return;
      if (Array.isArray(v)) { v.forEach(push); return; }
      if (typeof v === 'string') raw.push(v);
    };
    push(P.citizenship); push(P.citizenships); push(P.nationality); push(P.nationalities);
    push(P.citizenship_status); push(P.citizenshipStatus);
    push(P.right_to_work); push(P.rightToWork);
    push(P.work_authorization); push(P.workAuthorization);
    const out = [];
    for (const entry of raw) {
      // "Irish and British", "EU Citizen / Irish", "Irish, British"
      for (const piece of String(entry).split(/[,/;]|\band\b|\bor\b/i)) {
        const token = piece.replace(/\b(citizen(ship)?|national(ity)?|passport|holder|status|dual)\b/gi, ' ')
          .replace(/\s+/g, ' ').trim();
        if (!token) continue;
        const upper = token.toUpperCase();
        if (/^(EU|EEA|EUROPEAN UNION|EUROPEAN ECONOMIC AREA|EUROPEAN)$/.test(upper)) {
          for (const c of _EEA) out.push(c);
          continue;
        }
        const adjective = _NATIONALITY_ADJECTIVES[upper];
        if (adjective) { out.push(adjective); continue; }
        const iso = _toIso(token);
        // "UK citizen" and "British" are the same country (28 Dec 2026).
        if (ISO2_NAMES[iso]) out.push(iso === 'UK' ? 'GB' : iso);
      }
    }
    return out;
  }


  // Sub-national names that identify a country on a work-authorisation
  // question. Written out rather than fetched: it is a short, stable
  // list of facts, and a form asking about "Ontario" cannot wait for a
  // network call.
  const _REGION_COUNTRY = (() => {
    const map = {};
    const add = (iso, names) => { for (const n of names) map[n.toLowerCase()] = iso; };
    add('US', ['alabama', 'alaska', 'arizona', 'arkansas', 'california', 'colorado',
      'connecticut', 'delaware', 'district of columbia', 'florida', 'hawaii', 'idaho',
      'illinois', 'indiana', 'iowa', 'kansas', 'kentucky', 'louisiana', 'maine',
      'maryland', 'massachusetts', 'michigan', 'minnesota', 'mississippi', 'missouri',
      'montana', 'nebraska', 'nevada', 'new hampshire', 'new jersey', 'new mexico',
      'new york', 'north carolina', 'north dakota', 'ohio', 'oklahoma', 'oregon',
      'pennsylvania', 'rhode island', 'south carolina', 'south dakota', 'tennessee',
      'texas', 'utah', 'vermont', 'virginia', 'washington', 'west virginia',
      'wisconsin', 'wyoming', 'puerto rico']);
    add('CA', ['alberta', 'british columbia', 'manitoba', 'new brunswick',
      'newfoundland', 'newfoundland and labrador', 'nova scotia', 'northwest territories',
      'nunavut', 'ontario', 'prince edward island', 'quebec', 'saskatchewan', 'yukon']);
    add('GB', ['england', 'scotland', 'wales', 'northern ireland', 'great britain']);
    add('AU', ['new south wales', 'victoria', 'queensland', 'western australia',
      'south australia', 'tasmania', 'northern territory']);
    return map;
  })();

  // The country a question is asking about, if it names one.
  // THE JOB'S COUNTRY FROM ITS PLACE (McKesson and Genesys on Workday,
  // 6 Dec 2026): "Cork" and "Galway, IE" named no country, and "authorised
  // to work in the country where this position is based" went unanswered.
  // The name, then a trailing ISO code, then the city itself.
  const _CITY_COUNTRY = {
    dublin: 'IE', cork: 'IE', galway: 'IE', limerick: 'IE', waterford: 'IE', athlone: 'IE', sligo: 'IE', kilkenny: 'IE', shannon: 'IE', letterkenny: 'IE', dundalk: 'IE', drogheda: 'IE', swords: 'IE', blanchardstown: 'IE', sandyford: 'IE', leopardstown: 'IE',
    london: 'GB', manchester: 'GB', edinburgh: 'GB', glasgow: 'GB', belfast: 'GB', birmingham: 'GB', leeds: 'GB', bristol: 'GB', cambridge: 'GB', oxford: 'GB', reading: 'GB',
    amsterdam: 'NL', rotterdam: 'NL', eindhoven: 'NL', berlin: 'DE', munich: 'DE', hamburg: 'DE', frankfurt: 'DE', paris: 'FR', lyon: 'FR', madrid: 'ES', barcelona: 'ES', lisbon: 'PT', porto: 'PT', milan: 'IT', rome: 'IT', warsaw: 'PL', krakow: 'PL', prague: 'CZ', vienna: 'AT', zurich: 'CH', geneva: 'CH', stockholm: 'SE', copenhagen: 'DK', oslo: 'NO', helsinki: 'FI', brussels: 'BE', luxembourg: 'LU',
    // Cities job pages name with no country (24 Dec 2026).
    nyc: 'US', brooklyn: 'US', manhattan: 'US', seattle: 'US', boston: 'US', chicago: 'US', austin: 'US', denver: 'US', atlanta: 'US', miami: 'US', philadelphia: 'US', houston: 'US', dallas: 'US', phoenix: 'US', portland: 'US',
    toronto: 'CA', vancouver: 'CA', montreal: 'CA', ottawa: 'CA', calgary: 'CA', mumbai: 'IN', bengaluru: 'IN', bangalore: 'IN', hyderabad: 'IN', pune: 'IN', chennai: 'IN', gurgaon: 'IN', gurugram: 'IN', noida: 'IN',
    tokyo: 'JP', osaka: 'JP', sydney: 'AU', melbourne: 'AU', brisbane: 'AU', singapore: 'SG', cologne: 'DE', stuttgart: 'DE', bochum: 'DE', utrecht: 'NL', nijmegen: 'NL', athens: 'GR', bucharest: 'RO', budapest: 'HU', sofia: 'BG',
  };
  const _US_CODES = /,\s*(?:A[LKZR]|C[AOT]|D[CE]|FL|GA|HI|I[DLNA]|K[SY]|LA|M[EDAINSOT]|N[EVHJMYCD]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[TA]|W[AVIY])\b(?!\s*,\s*[A-Z]{2}\b(?!A))/;
  function jobCountry(loc) {
    const byName = countryInQuestion(loc);
    if (byName) return byName;
    const raw = String(loc || '');
    if (/\b(?:san (?:francisco|jose|diego|mateo)|los angeles|menlo park|mountain view|palo alto|foster city|sunnyvale|bay area|las vegas|salt lake city)\b/i.test(raw)) return 'US';
    // "Cambridge, MA", "Dublin, OH": the two letters are a US state, unless
    // the city is known to be in the country those letters stand for
    // ("Berlin, DE", "Toronto, CA").
    const st = _US_CODES.exec(raw);
    if (st) {
      const two = st[0].replace(/[^A-Z]/g, '');
      const cityIso = raw.slice(0, st.index).toLowerCase().split(/[^a-z]+/).map((w) => _CITY_COUNTRY[w]).find(Boolean);
      if (cityIso === two) return two;
      if (cityIso || !ISO2_NAMES[two]) return 'US';
    }
    const code = (/(?:^|[,\s-])([A-Z]{2})\s*$/.exec(raw.trim()) || [])[1];
    if (code && ISO2_NAMES[code] && code !== 'US' && !/,\s*[A-Z]{2}\s*$/.test(raw.replace(/,\s*(IE|GB|UK|NL|DE|FR|ES|PT|IT|PL|CZ|AT|CH|SE|DK|NO|FI|BE|LU)\s*$/, ''))) return code;
    if (code === 'UK') return 'GB';
    const words = raw.toLowerCase().split(/[^a-z]+/).filter(Boolean);
    for (const w of words) if (_CITY_COUNTRY[w]) return _CITY_COUNTRY[w];
    return '';
  }

  function countryInQuestion(question) {
    // Punctuation stripped to spaces first. Matching on " australia "
    // against "...to work in Australia?" fails on the question mark,
    // and a country that is not detected falls through to the local
    // default -- which is the exact wrong answer this function exists
    // to prevent.
    // "Northern Ireland" is the United Kingdom, not Ireland: "Do you
    // currently live in the United Kingdom (England, Wales, Northern
    // Ireland, and/or Scotland)?" was answered Yes for a Dublin address
    // (JumpCloud on Lever, 24 Dec 2026).
    const l = ' ' + String(question || '').toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim()
      .replace(/\bnorth(?:ern)? ireland\b/g, 'united kingdom')
      // "U.S. Citizen" had become "u s citizen", which named no country.
      .replace(/\bu s(?: a)?\b/g, 'united states').replace(/\bu k\b/g, 'united kingdom') + ' ';
    for (const iso of Object.keys(ISO2_NAMES)) {
      const name = ISO2_NAMES[iso].toLowerCase();
      if (l.indexOf(' ' + name + ' ') !== -1) return iso;
    }
    // A STATE, A PROVINCE OR A HOME NATION NAMES ITS COUNTRY.
    //
    // "Are you authorized to work in California?" is a question about
    // the United States, and "the right to work in England" is one
    // about the United Kingdom. Neither matched, so both went
    // unanswered -- on a required field, from an applicant whose answer
    // was not in doubt either way. American forms name the state far
    // more often than the country.
    //
    // Georgia is deliberately absent: it is a country as well as a
    // state, and guessing wrong on a work-authorisation question is the
    // one place a guess costs the application.
    for (const region of Object.keys(_REGION_COUNTRY)) {
      if (l.indexOf(' ' + region + ' ') !== -1) return _REGION_COUNTRY[region];
    }
    for (const [re, iso] of [[/\b(the )?u\.?s\.?a?\b/, 'US'], [/\bunited states\b/, 'US'],
      [/\bu\.?k\.?\b/, 'GB'], [/\bbrazil|brasil\b/, 'BR'], [/\bcanada\b/, 'CA'],
      [/\bmexico\b/, 'MX'], [/\bjapan\b/, 'JP'], [/\bchina\b/, 'CN'],
      [/\buae|emirates\b/, 'AE'], [/\bsouth africa\b/, 'ZA'], [/\bphilippines\b/, 'PH'],
      [/\beuropean union|\bthe eu\b|\beea\b/, 'EU']]) {
      if (re.test(l)) return iso;
    }
    return '';
  }

  // '' when the question names no country, so the caller keeps its own
  // default and nothing changes for an ordinary local application.
  // A right-to-work question that asks for a sentence, not Yes/No.
  const _WHICH_COUNTRIES = /\b(?:what|which) (?:countries|country|countries or regions)\b.{0,60}\b(?:right to work|authori[sz]ed to work|eligible to work|entitled to work|permitted to work|work authori[sz]ation|legally (?:able|allowed|permitted) to work|work without (?:visa )?sponsorship)\b|\bcountries (?:where|in which) you (?:have|hold|are)\b.{0,40}\bwork\b/;
  function whichCountriesAnswer(P) {
    const codes = [...new Set(_citizenshipCodes(P))];
    if (!codes.length) return '';
    const home = String((P && (P.country || P.country_code)) || '').trim();
    const homeName = ISO2_NAMES[home.toUpperCase()] || home;
    const allEea = _EEA.every((c) => codes.includes(c));
    const others = codes.filter((c) => !_EEA.includes(c)).map((c) => ISO2_NAMES[c] || c);
    if (allEea) {
      const lead = homeName && !/^(?:eu|eea)$/i.test(homeName) ? homeName + ' and all EU/EEA member states' : 'All EU/EEA member states';
      const us = _nations(P).indexOf('US') !== -1, gb = _nations(P).indexOf('GB') !== -1;
      return lead + (others.length ? ', plus ' + others.join(', ') : '') + (us ? (gb ? ' (EU, UK and US citizen)' : ' (EU and US citizen)') : ' (EU citizen)');
    }
    return codes.map((c) => ISO2_NAMES[c] || c).join(', ');
  }
  const _FREE_ELIGIBILITY = /^(?:what is|what s|whats|please (?:state|describe|confirm|explain|detail|outline)|describe|state|explain|outline|detail)\b.{0,40}\b(?:eligibility|right|entitlement|authori[sz]ation|permission) to (?:live and )?work\b|^(?:your )?(?:eligibility|right) to work\b/;

  function authorisedForQuestion(question, p) {
    // A question that names no country ("Do you require sponsorship?",
    // "...to work in this country?") is about the country the job is in.
    // "...in the country you're currently based?" is about where you live,
    // not where the job is (Recruitee, 22 Dec 2026).
    const atHome = /\bcountry (?:where |in which |that )?you(?:\s*['\u2019]?\s*re| are)? (?:currently |presently )?(?:based|located|living|live|reside|residing)\b|\b(?:in|from) your current (?:location|country)\b/i.test(String(question || ''));
    const iso = countryInQuestion(question) || (atHome && p && p.country ? _toIso(p.country) : '') || (p && p._jobLocation ? jobCountry(p._jobLocation) : '')
      // "Will you require an H-1B visa?" is about the United States. The
      // job's own country comes first, and "(e.g. H-1B)" is only an example:
      // Palantir's London form says it too (24 Dec 2026).
      || (/\bh-?1b\b/i.test(String(question || '')) && !/(?:e\.?g\.?|for example|such as|like|including)[^)]{0,25}\bh-?1b\b/i.test(String(question || '')) ? 'US' : '');
    if (!iso) return '';
    const allowed = authorisedCountries(p);
    if (!allowed.length) return '';          // nothing known: do not guess
    if (iso === 'EU') return allowed.some((c) => _EEA.indexOf(c) !== -1) ? 'Yes' : 'No';
    return allowed.indexOf(iso) !== -1 ? 'Yes' : 'No';
  }

  // ===================================================================
  // YEARS OF EXPERIENCE
  // -------------------------------------------------------------------
  // Every "years of X" question used to get the same constant back: the
  // profile's `years` if set, otherwise a hard-coded '5'. That is the
  // single most direct auto-reject lever on an application form, and it
  // was wrong in three separate ways.
  //
  //   1. A threshold question is a YES/NO question. "Do you have 5+
  //      years of experience?" is a dropdown with two options, and
  //      writing "5" into it either fails validation or leaves the
  //      answer unset -- which scores as "requirement not met".
  //   2. The constant was answered for EVERY skill. "Years of
  //      Kubernetes?" and "Years of people management?" both got 5,
  //      regardless of whether the candidate had touched either. That is
  //      a false statement on an application, and it is grounds for
  //      withdrawing an offer later.
  //   3. '5' was invented when the profile said nothing, so a candidate
  //      with nine years was filtered out of senior roles, and one with
  //      two years was filtered out for overclaiming.
  //
  // The employment history is right there, so use it.
  // ===================================================================
  function _skillYears(P, subject) {
    const own = P.skill_years && (P.skill_years[subject] ?? P.skill_years[String(subject).toLowerCase()]);
    if (own != null && String(own).trim() !== '' && !isNaN(parseFloat(own))) return parseFloat(own);
    const exp = P.professional_experience || P.professionalExperience || P.workExperience;
    const all = _totalYears(P);
    if (!Array.isArray(exp) || !exp.length) return all;
    const textOf = (job) => Object.keys(job || {}).filter((k) => !/date|period|start|end|company|employer|location/i.test(k))
      .map((k) => (Array.isArray(job[k]) ? job[k].join(' ') : typeof job[k] === 'string' ? job[k] : '')).join(' ');
    const described = exp.filter((job) => _norm(textOf(job)).split(' ').length > 6);
    if (!described.length) return all;      // no role says what it involved
    const t = _norm(subject);
    const used = exp.filter((job) => _norm(textOf(job)).indexOf(t) !== -1);
    if (!used.length) return all;
    return _totalYears({ professional_experience: used }) ?? all;
  }

  function _totalYears(p) {
    const explicit = p.years ?? p.years_experience ?? p.yearsExperience;
    if (explicit != null && String(explicit).trim() !== '') {
      const n = parseInt(String(explicit), 10);
      if (!isNaN(n) && n > 0) return n;
    }
    const exp = p.professional_experience || p.professionalExperience || p.workExperience;
    if (!Array.isArray(exp) || !exp.length) return null;

    // Merge overlapping roles rather than summing them. A contract held
    // alongside a full-time job is not two separate careers, and summing
    // them is how "9 years" becomes "14 years".
    const now = new Date();
    const spans = [];
    for (const job of exp) {
      // dateRange is what the profile actually stores; `dates` is what
      // this code was written against. Both are read rather than one
      // being renamed, because the row is edited in a separate app.
      const text = [job.dates, job.dateRange, job.date_range, job.period,
        job.startDate, job.start_date, job.endDate, job.end_date]
        .filter(Boolean).join(' ');
      if (!text) continue;
      const ongoing = /present|current|now|ongoing/i.test(text);
      // In months: a year is counted when twelve months have passed, not when the calendar turns (1 Jan 2027: a career begun in August 2017 read "10+ years").
      const at = []; const dre = /(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+|(\d{1,2})\/)?\b((?:19|20)\d{2})\b(?:-(\d{2})(?![\d]))?/gi; let dm;
      while ((dm = dre.exec(text))) {
        const mo = dm[1] ? 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(dm[1].toLowerCase()) / 3 : dm[2] ? +dm[2] - 1 : dm[4] ? +dm[4] - 1 : -1;
        at.push({ m: +dm[3] * 12 + Math.min(11, Math.max(0, mo)), known: mo >= 0 });
      }
      if (!at.length) continue;
      const start = at[0].m, last = at[at.length - 1];
      // The month a job ended in was worked; a bare year stays the year.
      const end = ongoing ? now.getFullYear() * 12 + now.getMonth() : last.m + (last.known ? 1 : 0);
      if (end < start) continue;
      spans.push([start, end]);
    }
    if (!spans.length) return null;
    spans.sort((a, b) => a[0] - b[0]);
    let total = 0, cursor = -Infinity;
    for (const [s, e] of spans) {
      const from = Math.max(s, cursor);
      if (e > from) { total += e - from; cursor = e; }
      else if (e > cursor) cursor = e;
    }
    return total >= 12 ? Math.floor(total / 12) : null;
  }

  // "Do you have 5+ years..." / "at least 3 years" / "minimum of 7 years"
  // -- a threshold, not a quantity. Returns the required number, or null
  // when the question is asking "how many".
  function _yearsThreshold(l) {
    const m = l.match(/(\d{1,2})\s*\+?\s*(?:or more\s+)?years?/);
    if (!m) return null;
    const asksHowMany = /how many|number of|total years|years of experience do you have\b/.test(l)
      && !/\bdo you have\b[^?]*\b\d/.test(l);
    if (asksHowMany) return null;
    // Threshold phrasing: "do you have", "at least", "minimum", "+".
    if (/\bdo you have\b|\bat least\b|\bminimum\b|\bor more\b|\d\s*\+/.test(l)) {
      return parseInt(m[1], 10);
    }
    return null;
  }

  function _country(p) {
    let c = String(p.country || '').trim();
    if (c.includes(',')) c = c.split(',').pop().trim();     // "Dublin, Dublin, IE" -> "IE"
    if (/^[A-Za-z]{2}$/.test(c)) c = ISO2_NAMES[c.toUpperCase()] || c;
    return c || DEFAULTS.country;
  }


  // ===================================================================
  // THE PROFILE THE WEBSITE STORES IS NOT THE PROFILE THE RULES READ
  // -------------------------------------------------------------------
  // An audit of eighty label rules against the profile table found
  // fifty-three keys being read that the row never carries -- and, worse
  // than the harmless aliases among them, a dozen where the CANONICAL
  // key was the one missing:
  //
  //   the rules read      the profile stores
  //   postal_code, zip    zip_code
  //   degree              highest_education
  //   ethnicity, race     race_ethnicity
  //   drivers_license     driving_license
  //   sponsorship_required visa_required
  //   years               total_experience
  //   school, major,      inside education[]
  //     graduation_year
  //   current_company,    inside professional_experience[]
  //     current_title
  //
  // Every one of those fields came out BLANK on a real form while the
  // data sat in the profile. Postal code, degree, field of study and
  // current employer are required on most applications.
  //
  // Fixed in one place rather than by sprinkling "|| P.other_name"
  // through eighty rules: the row is adapted once into the flat shape
  // the rules expect, and the adapter is the single list of what maps
  // to what. Nothing is invented -- every derived value is copied or
  // read out of a structure the user filled in themselves.
  // ===================================================================

  // THE SUBJECT IS INSIDE THE DEGREE STRING, NOT BESIDE IT.
  //
  // The profile stores one line per qualification --
  //
  //   "Master of Science in Artificial Intelligence and Machine
  //    Learning - Distinction (3.90/4.00)"
  //
  // -- and there is no separate field for the subject. So "Field of
  // Study" and "Major", which are required on most graduate forms, had
  // nothing to read and came back blank. The subject is the part after
  // "in", cut before the grade; where the line has no "in", it is
  // whatever is left once the qualification itself is removed.
  const _QUALIFICATION = /^\s*(?:ph\.?d|doctor(?:ate)?(?: of \w+)?|master(?:'?s)?(?: of [\w ]+?)?|m\.?sc|m\.?eng|m\.?b\.?a|m\.?a|bachelor(?:'?s)?(?: of [\w ]+?)?|b\.?sc|b\.?eng|b\.?a|b\.?s|associate(?:'?s)?(?: degree)?|diploma|certificate|higher diploma)\b[\s,:-]*/i;

  function _fieldOfStudy(degree) {
    let text = String(degree || '').trim();
    if (!text) return '';
    // Cut the grade and anything parenthetical off the end first, so
    // "- Distinction (3.90/4.00)" never becomes part of the subject.
    text = text.split(/\s+[-–—]\s+/)[0].replace(/\([^)]*\)/g, '').trim();
    const at = text.toLowerCase().indexOf(' in ');
    if (at !== -1) return text.slice(at + 4).replace(/[,;]+$/, '').trim();
    const stripped = text.replace(_QUALIFICATION, '').trim();
    // "Bachelor of Arts, Economics" -- the subject after the comma.
    if (stripped.indexOf(',') !== -1) return stripped.split(',').pop().trim();
    return stripped === text ? '' : stripped;
  }

  // A SUBJECT LIST WITHOUT YOUR SUBJECT (Elastic on Greenhouse, 13 Dec
  // 2026): "Discipline" offers no Artificial Intelligence, and the typed
  // text stayed in the box as if it were a choice. The broader subject your
  // degree belongs to is the true answer there; a list that names another
  // subject alongside yours ("Artificial Intelligence and Robotics") is not.
  const _FIELD_Q = /\b(?:major|field.?of.?study|discipline|concentration|area of study|subject of study|course of study|study subject)\b/;
  function _fieldFallbacks(subject) {
    const x = String(subject || '');
    const out = [];
    if (/artificial intelligence|machine learning|\bai\b|\bml\b|data science|software engineering|computing|informatics|cyber ?security|computer science/i.test(x)) {
      out.push('Computer Science', 'Computer and Information Science', 'Computer and Information Sciences', 'Computer Science and Engineering', 'Computer Engineering', 'Computing', 'Information Technology');
    }
    return out.filter((v) => _lower(v) !== _lower(x.trim()));
  }
  function _sameSubject(opt, form) {
    const n = (t) => _lower(t).replace(/&/g, 'and').replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/s$/, '');
    return n(opt) === n(form);
  }

  // A "highest level of education" box is a SELECT offering Bachelor's,
  // Master's and so on. Writing seventy characters of degree title and
  // grade into it matches no option and fails validation, so the level
  // is derived from the same line.
  function _degreeLevel(degree) {
    const t = String(degree || '').toLowerCase();
    if (!t.trim()) return '';
    if (/\bph\.?d\b|doctor/.test(t)) return 'PhD';
    if (/\bmaster|\bm\.?sc\b|\bm\.?eng\b|\bm\.?b\.?a\b|\bm\.?a\b|\bmres\b/.test(t)) return "Master's Degree";
    if (/\bbachelor|\bb\.?sc\b|\bb\.?eng\b|\bb\.?a\b|\bb\.?s\b/.test(t)) return "Bachelor's Degree";
    if (/\bassociate/.test(t)) return 'Associate Degree';
    if (/higher diploma|\bhdip\b/.test(t)) return 'Higher Diploma';
    if (/\bdiploma\b/.test(t)) return 'Diploma';
    if (/certificate/.test(t)) return 'Certificate';
    if (/high school|secondary school|leaving cert/.test(t)) return 'High School';
    return '';
  }

  const _adapted = new WeakMap();

  function _firstOf(list, keys) {
    for (const item of (Array.isArray(list) ? list : [])) {
      if (!item || typeof item !== 'object') continue;
      for (const key of keys) {
        const v = item[key];
        if (typeof v === 'string' && v.trim()) return v.trim();
      }
    }
    return '';
  }

  /** True when a role in the history has no end date. */
  function _stillEmployed(list) {
    for (const job of (Array.isArray(list) ? list : [])) {
      if (!job || typeof job !== 'object') continue;
      if (job.current === true || job.is_current === true) return true;
      const text = [job.dates, job.dateRange, job.date_range, job.end_date, job.endDate, job.period]
        .filter((v) => typeof v === 'string').join(' ');
      if (/\b(present|current|now|ongoing|to date)\b/i.test(text)) return true;
    }
    return false;
  }

  /**
   * Your saved answer to this question: the same wording, or one close
   * enough ("Are you willing to travel?" / "Are you willing to travel for
   * work?"). A saved answer always beats a default.
   */
  function _savedAnswer(P, question) {
    const all = P && P.application_answers;
    if (!all || typeof all !== 'object') return undefined;
    const q = String(question || '');
    if (all[q] !== undefined && all[q] !== null && all[q] !== '') return all[q];
    const words = (x) => new Set(_norm(x).split(' ').filter((w) => w.length > 2));
    const A = words(q);
    if (A.size < 2) return undefined;
    let best, score = 0;
    for (const [k, v] of Object.entries(all)) {
      if (v === undefined || v === null || v === '' || !sameClaim(q, k)) continue;
      const B = words(k);
      let both = 0;
      for (const w of A) if (B.has(w)) both++;
      const sc = both / (A.size + B.size - both);
      if (sc > score) { score = sc; best = v; }
    }
    return score >= 0.75 ? best : undefined;
  }

  // WHERE YOU LIVE, AS A FORM ASKS IT (Max, 28 Dec 2026: "Lucan, Ireland"
  // stood in a Location box). LazyApply's shared answers carry the postal town;
  // a location question gets the city: Dublin for a home in Co. Dublin. A
  // postal address, with its street and postcode, keeps the town.
  const _IE_CITY = /^(?:dublin|cork|galway|limerick|waterford)$/i;
  const _DUBLIN_TOWN = /^(?:lucan|swords|tallaght|blanchardstown|clondalkin|d[uú]n laoghaire|malahide|balbriggan|rathfarnham|dundrum|howth|skerries|castleknock|finglas|santry|sandyford|stillorgan|blackrock|dalkey|killiney|portmarnock)$/i;
  function _homeCity(P) {
    const town = String((P && P.city) || '').split(',')[0].trim();
    if (!town || _toIso(String(P.country || '')) !== 'IE') return String((P && P.city) || '').trim();
    const county = [P.state, P.county].map((x) => String(x || '').split(',')[0].replace(/^\s*(?:co\.?|county)\s+/i, '').trim()).find((x) => _IE_CITY.test(x));
    return county || (_DUBLIN_TOWN.test(town) ? 'Dublin' : String(P.city).trim());
  }
  // Workday and Oracle ask the city as part of your postal address, a page at a time.
  function _addressHost() { try { return /(^|\.)(?:myworkdayjobs|myworkdaysite|oraclecloud)\.com$/i.test(location.hostname || ''); } catch (e) { return false; } }
  /** Does this text name your city, by either name? */
  function _namesHome(text, P) {
    return [_homeCity(P), P.city].some((c) => { const x = _lower(c); return x.length > 2 && new RegExp('\\b' + x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(_lower(text)); });
  }

  function normaliseProfile(p) {
    if (!p || typeof p !== 'object') return p || {};
    if (_adapted.has(p)) return _adapted.get(p);
    const out = Object.assign({}, p);
    const take = (target, ...sources) => {
      if (out[target] !== undefined && out[target] !== null && out[target] !== '') return;
      for (const src of sources) {
        if (src !== undefined && src !== null && src !== '') { out[target] = src; return; }
      }
    };
    take('postal_code', p.zip_code, p.zipCode, p.zip, p.eircode);
    take('zip', p.zip_code, p.zipCode, p.postal_code);
    take('degree', p.highest_education, p.highestEducation,
      _firstOf(p.education, ['degree', 'qualification', 'level']));
    // Race and ethnicity always take the form's decline option (Max, 15 Dec
    // 2026), whatever the profile holds: GoCardless and Smartsheet were
    // answered from race_ethnicity on 18 Dec (3.13.53).
    out.ethnicity = DEFAULTS.ethnicity;
    take('drivers_license', p.driving_license, p.drivingLicense, p.drivers_licence);
    take('sponsorship_required', p.visa_required, p.visaRequired);
    // Every citizenship you hold, by country (28 Dec 2026). The one-line
    // `citizenship` still words letters and CVs; this list answers forms.
    take('citizenships', p.learned_preferences && p.learned_preferences.citizenships);
    take('years', p.total_experience, p.totalExperience, p.years_experience);
    take('school', _firstOf(p.education, ['school', 'institution', 'university', 'college', 'name']));
    take('university', out.school);
    take('major', p.field_of_study, p.fieldOfStudy,
      _firstOf(p.education, ['field_of_study', 'fieldOfStudy', 'major', 'subject', 'discipline']),
      _fieldOfStudy(_firstOf(p.education, ['degree', 'qualification'])));
    take('degree_level', p.degree_level, _degreeLevel(out.degree),
      _degreeLevel(_firstOf(p.education, ['degree', 'qualification'])));
    take('graduation_year', _firstOf(p.education, ['graduation_year', 'graduationYear', 'graduation_date', 'graduationDate', 'end_year', 'endYear', 'end_date', 'endDate', 'year', 'dates']));
    // The year only: "Sept 2015 - June 2019" graduated in 2019.
    if (out.graduation_year) {
      const ys = String(out.graduation_year).match(/\b(?:19|20)\d\d\b/g);
      out.graduation_year = ys ? ys[ys.length - 1] : '';
    }
    const exp = p.professional_experience || p.professionalExperience;
    take('current_company', _firstOf(exp, ['company', 'employer', 'organisation', 'organization']));
    take('current_title', _firstOf(exp, ['title', 'role', 'position', 'job_title']));
    if (out.currently_employed === undefined && _stillEmployed(exp)) out.currently_employed = true;
    _adapted.set(p, out);
    return out;
  }

  /* An employer under every name a form uses (28 Dec 2026): "Citigroup Inc" on the CV was
     compared letter for letter, so "Have you ever worked for Citi?" came out No. */
  function employerNames(company) {
    const n = String(company || '').toLowerCase().replace(/[^a-z0-9&]+/g, ' ').replace(/\b(incorporated|inc|ltd|limited|llc|plc|gmbh|corp|corporation|co|company|group|holdings?|the)\b/g, ' ').replace(/\s+/g, ' ').trim();
    const same = [['citi', 'citigroup', 'citibank'], ['meta', 'meta platforms', 'facebook']].find((g) => g.includes(n));
    return !n ? [] : same || [n];
  }
  // The same employer, as whole words: "Citi" is not "Citizens Bank".
  function sameEmployer(a, b) {
    const x = employerNames(a), y = employerNames(b);
    return x.some((m) => y.some((n) => (m + ' ').indexOf(n + ' ') === 0 || (n + ' ').indexOf(m + ' ') === 0));
  }

  // "Are you a former Motive Employee?", "Are you a current or former Citi team member?"
  const _FORMER_STAFF = /\b(?:are|were) you (?:an? )?(?:(?:current|existing)(?: or |\/| and\/or ))?(?:former|ex|past|previous|returning)[ -]((?:[A-Z][\w&.-]*\s){1,3})(?:[Ee]mployee|[Ss]taff|[Cc]olleague|[Aa]ssociate|[Tt]eam [Mm]ember)\b/i;

  // Everything the profile says you have worked with, lower-cased.
  function _toolEvidence(profile) {
    try {
      const p = profile || {};
      const parts = [p.skills, p.technical_skills, p.base_cv, p.summary, p.professional_experience || p.work_experience || p.experience,
        p.relevant_projects || p.projects, p.certifications, p.cvText];
      return parts.map((x) => (typeof x === 'string' ? x : x ? JSON.stringify(x) : '')).join(' ').toLowerCase();
    } catch (e) { return ''; }
  }

  function _selfRating(raw, profile) {
    try {
      const q0 = String(raw || '');
      const q = q0.replace(/\(?\s*(?:on a scale (?:of|from) )?\b1\s*(?:-|–|to)\s*(?:5|10)\b\s*\)?/gi, ' ').replace(/\bon a scale\b/gi, ' ').replace(/\s+([?.,])/g, '$1').replace(/\s+/g, ' ').trim();
      const five = /\b1\s*(?:-|–|to)\s*5\b|out of 5\b/i.test(q0);
      const m = /\b(?:proficiency|experience|skills?|knowledge|familiarity|expertise|comfort)\s+(?:level\s+)?(?:in|with|of|using)\s+(.+?)\s*\??\s*$/i.exec(q);
      if (!m) return '';
      // "your overall familiarity with artificial intelligence (AI) concepts
      // and tools" (Smartsheet, 18 Dec 2026): the subject is AI; "concepts"
      // and "tools" are not things to find on a CV (3.13.53).
      const subj = m[1].replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\b(?:concepts?|tools?|technolog(?:y|ies)|in general|overall|generally)\b/gi, ' ');
      const AI_RX = /\b(?:artificial intelligence|machine learning|generative ai|gen ?ai|ai|ml|llms?)\b/i;
      if (AI_RX.test(subj)) {
        const ev0 = _toolEvidence(profile);
        // Builds and trains models with ML frameworks: the top band of an
        // AI scale says exactly that; otherwise one below it.
        if (/\b(?:pytorch|tensorflow|keras|scikit-learn|sklearn|hugging ?face|xgboost)\b/.test(ev0) && /\b(?:machine learning|artificial intelligence|\bai\b|nlp|deep learning|model)/.test(ev0)) return five || !/\b1\s*(?:-|–|to)\s*10\b/.test(q0) ? '5' : '9';
        if (/\b(?:machine learning|artificial intelligence|nlp|deep learning|llm)\b/.test(ev0)) return five || !/\b1\s*(?:-|–|to)\s*10\b/.test(q0) ? '4' : '8';
        return '';
      }
      const named = subj.replace(/\b(?:systems?|environments?|platforms?|operating systems?)\b/gi, ' ')
        .split(/\s*(?:,|\/|\band\b|\bor\b|&)\s*/i).map((s) => s.trim().toLowerCase()).filter((s) => s.length > 1 && s.length < 30);
      if (!named.length) return '';
      const ev = _toolEvidence(profile);
      if (!ev) return '';
      const has = (t) => new RegExp('(^|[^a-z0-9])' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9]|$)').test(ev);
      const hit = named.filter(has).length;
      if (!hit) return '';
      if (hit === named.length) return five ? '4' : '8';
      return five ? '4' : '7';
    } catch (e) { return ''; }
  }

  // THE QUESTION ITSELF, WITHOUT ITS NOTES (Fin on Greenhouse, 13 Dec).
  // "Are you authorised to work in the country in which this role is
  // located? (Fin sponsors immigration for some roles so we encourage you
  // to still apply if you require sponsorship.)" was read as a sponsorship
  // question because of its note, answered "No", and the sponsorship option
  // was picked for an Irish citizen. "US Export Control laws 2026: Are you
  // a citizen...?" never reached the yes/no answers because of its topic
  // prefix. The question is what sits before the first question mark,
  // after any "Topic:" heading.
  function _coreQuestion(raw) {
    let s = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    const m = s.match(/^[^?:]{3,80}:\s*(?=(?:are|do|did|have|has|will|would|can|could|is|were|was|in which|which|what|please)\b)/i);
    if (m) s = s.slice(m[0].length);
    const q = s.indexOf('?');
    if (q > 15) s = s.slice(0, q + 1);
    return s.trim();
  }

  // YOURS TO ANSWER (Hugging Face on Workable, 26 Dec 2026): "Write it
  // yourself", "everything in this application is true and your own", "Did you
  // start with the exact phrase we asked for?", "Share 2-3 of your open-source
  // contributions with links". The declaration was ticked Yes and the
  // contributions got one bare profile link. Only an answer you saved goes in.
  const _YOURS_ALONE = /\bwrite (?:it|this|these|them|your (?:own )?(?:answers?|responses?)) yourself\b|\b(?:do not|don['\u2019]?t|please avoid|without) (?:use|using|the use of|the help of|help from)\b.{0,30}\b(?:ai|llms?|chatgpt|generative)\b|\bai[- ](?:generated|written|assisted) (?:answers?|responses?|applications?|content|text)\b|\b(?:true|accurate|correct|honest)\b.{0,20}\band your own\b|\b(?:your|my) own (?:work|words) and not\b|\bwritten by (?:you|me)(?:rself|self)?\b.{0,30}\b(?:not|without)\b|\bdid (?:you|i) (?:use|write).{0,60}\b(?:ai|chatgpt|yourself)\b|\bexact (?:phrase|words?|sentence)\b|\b(?:share|list|name|give)\b.{0,40}\bopen[- ]source contributions\b/i;
  // "I hereby declare that I am legal of age and the information provided about
  // my citizenship(s) is true, correct and complete" (Isar Aerospace, 29 Dec
  // 2026): the applicant's own declaration, answered like "I certify".
  const _DECLARES = /\bi (?:hereby |solemnly |also |further )*(?:declare|affirm|state|warrant)\b|\bhereby (?:declare|affirm|state)\b|\binformation\b.{0,60}\bis (?:true|correct|accurate|complete)\b/i;
  const yoursAlone = (q) => _YOURS_ALONE.test(String(q || ''));

  function answerFor(label, p, opts) {
    const o = { ...(opts || {}) };
    const raw = String(label || '');
    const core = _coreQuestion(raw);
    const l = core.toLowerCase().replace(/[^a-z0-9/ ]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!l) return '';
    const P = normaliseProfile(p);
    const saved = _savedAnswer(P, raw);
    // "IN WHAT COUNTRIES DO YOU HAVE THE UNRESTRICTED RIGHT TO WORK?"
    // (Elastic on Greenhouse, 13 Dec 2026) wants country names; it got a
    // bare "Yes". Named from the citizenship; a saved bare Yes/No is no
    // answer to it, and nothing is written when the citizenship is unknown.
    if (_WHICH_COUNTRIES.test(l) && (saved === undefined || saved === null || /^(?:yes|no)$/i.test(String(saved).trim()))) return whichCountriesAnswer(P);
    if (saved !== undefined && saved !== null) return String(saved);
    if (yoursAlone(raw)) return '';
    { const a = agreementAnswer(raw, P); if (a) return a; }
    // It names your citizenship but asks for a Yes, never for "Ireland".
    if (_DECLARES.test(raw)) return '';
    // 2,180 QUESTIONS FROM 125 LIVE GREENHOUSE FORMS (23 Dec 2026).
    // "If you answered 'Yes - Consultant', please provide the name of the
    // employer": hangs on the answer above, so the follow-up step decides
    // ("N/A" or yours to write). It got the current employer's name.
    if (/^\s*if\s+(?:you\s+(?:have\s+)?(?:answered|selected)\s+)?['"\u2018\u201c]?(?:yes|no)\b/i.test(raw) && /\b(?:elaborate|explain|specify|details?|provide|list|n\/a)\b/i.test(raw)) return '';
    // "If you selected "Employee Referral" or "Other", could you please
    // specify?" (Alan on Ashby, 29 Dec 2026, live) got "No".
    if (/^\s*if\s+you\s+(?:have\s+)?(?:selected|chose|chosen|picked|ticked|answered)\b.{0,80}\b(?:other|referral|referred)\b.{0,60}\b(?:specify|details?|name|who|explain|tell us)\b/i.test(raw)) return '';
    // WHERE YOU WERE BORN IS NOT WHERE YOU LIVE (Isar Aerospace, live 29 Dec
    // 2026): "Country of birth" was answered "Ireland" from your address. Only
    // a birth place your profile states is ever given; otherwise it is yours.
    if (_BIRTH_PLACE.test(l)) {
      const place = String((/country/.test(l) ? P.country_of_birth || P.birth_country : /city|town/.test(l) ? P.city_of_birth || P.birth_city : P.place_of_birth || P.birth_place) || '').trim();
      return /country/.test(l) ? ISO2_NAMES[_toIso(place)] || place : place;
    }
    // 1,690 MORE QUESTIONS (Recruitee, Workable, Lever, Ashby; 24 Dec 2026).
    if (/^\s*if yes\b.{0,40}\bvisa\b/i.test(raw)) return '';
    // "Current Address (State)": the part in the brackets is what is asked.
    {
      const part = (/\baddress\b[^()]*\((city|town|state|province|county|postal code|post ?code|zip(?: code)?|country)\)/i.exec(raw) || [])[1];
      if (part) return /city|town/i.test(part) ? P.city || '' : /zip|post/i.test(part) ? P.postal_code || P.zip || '' : /country/i.test(part) ? _country(P) : P.state || '';
    }
    if (/\bfirst (?:and |or )?last name\b/.test(l)) return ((P.first_name || P.firstName || '') + ' ' + (P.last_name || P.lastName || '')).trim();
    // YOUR PAST JOB THERE (Citi Workday, 25 Dec 2026): after "Have you ever
    // been employed by Citi?" Yes, "What was your work location?" got your
    // home (Lucan, Dublin) and "What was your work email?" your own Gmail.
    // The location is where that job was in your work history; the work
    // email and the staff number are not in your profile, so they stay empty.
    if (/^what (?:was|were) your (?:work|office|employee|staff|corporate|company|business)\b/.test(l)) {
      if (/\b(?:location|city|office|site|country|based)\b/.test(l)) {
        const co = _norm(String(P._company || '').replace(/\b(?:inc|ltd|llc|plc|limited|corporation|corp|group|europe|bank|n a)\b\.?/gi, ' ')).replace(/^\d+\s+/, '');
        const exp = Array.isArray(P.professional_experience) ? P.professional_experience : (Array.isArray(P.work_experience) ? P.work_experience : []);
        const same = (c) => { c = _norm(c || ''); return !!co && !!c && (c.indexOf(co) === 0 || co.indexOf(c) === 0 || c.split(' ')[0] === co.split(' ')[0]); };
        const job = exp.find((j) => j && same(j.company || j.employer || j.organisation || j.organization));
        return job ? String(job.location || job.city || '') : '';
      }
      return '';
    }
    if (/\bhours\b.{0,20}\b(?:a|per|each) week\b/.test(l)) return '';
    if (/\bearliest (?:date|day)\b.{0,30}\b(?:join|start|begin)\b|^when (?:are|can|could|will|would) you\b.{0,30}\b(?:available|start|begin|join)\b/.test(l)) return P.notice_period || DEFAULTS.availability;
    if (/\b(?:need|require|like|want)\b.{0,30}\b(?:adjustments?|accommodations?)\b/.test(l) && !/essential|with or without|what|describe|which/.test(l)) {
      const st = _pref(P.needs_accommodation, '');
      return st === 'Yes' || /^yes/i.test(String(P.disability || '')) ? '' : 'No adjustments needed, thank you.';
    }
    if (/\benglish\b/.test(l) && /\b(?:level|proficiency|fluency|skills)\b/.test(l)) return _languageLevel(P, 'english') || 'Fluent';
    // "If located in the US, in what city and state do you reside?"
    if (/^if (?:you are |youre )?(?:located|based|living|residing) in (?:the )?(?:us|usa|u s|united states)\b/.test(l) && P.country && _toIso(P.country) && _toIso(P.country) !== 'US') return 'N/A';
    if (/\b(?:where|from where|which (?:city|location)) (?:do|would|will) you (?:intend|plan|expect|want|like)(?: to| on)? (?:be )?work(?:ing)?\b/.test(l) && !/relocat|office/.test(l)) return P.city ? _homeCity(P) + (_country(P) ? ', ' + _country(P) : '') : '';
    if (/\b(?:links?|urls?)\b.{0,40}\bopen source\b|\bopen source\b.{0,40}\b(?:links?|urls?)\b/.test(l)) return P.github || P.github_url || '';
    // Your skills in your own order: the first language listed.
    if (/^(?:what|which) (?:is|s)\b.{0,30}\b(?:most proficient|primary|main|strongest|preferred)\b.{0,20}\b(?:programming|development|coding) language\b/.test(l)) {
      const list = (Array.isArray(P.skills) ? P.skills.map((s) => (s && typeof s === 'object') ? s.name || s.label || '' : s) : String(P.skills || '').split(/[,;\n|]/)).map((s) => String(s).trim());
      return list.find((s) => /^(?:python|java|javascript|typescript|c\+\+|c#|c|go|golang|rust|ruby|scala|kotlin|swift|php|r|sql|perl|matlab)$/i.test(s)) || '';
    }
    // "What tech stack are you most familiar with?" (Hostaway, 26 Dec 2026:
    // a required box left empty): the tools this job's CV leads with, else
    // the first of your skills. Never your spoken languages.
    if (/\b(?:tech|technology|technical|software) stacks?\b.{0,60}\b(?:familiar|comfortable|experienced?|proficient|work(?:ed|ing)? (?:with|in)|used?|know|strongest|prefer)|^(?:what|which)\b.{0,40}\b(?:technologies|programming languages|coding languages|frameworks|tools)\b.{0,60}\b(?:familiar|comfortable|experienced|proficient|work(?:ed|ing)? (?:with|in)|used?|know|strongest)\b/.test(l)
      && !/years|\bwe\b|\bour\b|\bwhy\b/.test(l)) {
      const kit = /(?:^|\n)\s*(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)\s*\n[\s\S]{0,900}?\b(?:Skilled in [^.\n]*?, with|Works with) ((?:[^.\n]|\.(?=\w))+)\./.exec(String(P._docText || p && p._docText || ''));
      if (kit) return kit[1].trim();
      const TECH = /^(?:python|java|javascript|typescript|c\+\+|c#|go|golang|rust|ruby|scala|kotlin|swift|php|r|sql|react|angular|vue(?:\.js)?|node(?:\.js)?|graphql|fastapi|django|flask|spring(?: boot)?|aws|azure|microsoft azure|gcp|google cloud|kubernetes|docker|terraform|kafka|airflow|spark|pyspark|snowflake|postgresql|mysql|mongodb|pytorch|tensorflow|power bi|tableau)$/i;
      const mine = (Array.isArray(P.skills) ? P.skills.map((s) => (s && typeof s === 'object') ? s.name || s.label || '' : s) : String(P.skills || '').split(/[,;\n|]/)).map((s) => String(s).trim()).filter((s, i, a) => TECH.test(s) && a.indexOf(s) === i).slice(0, 8);
      if (mine.length > 2) return mine.slice(0, -1).join(', ') + ' and ' + mine[mine.length - 1];
      return mine.join(' and ');
    }
    if (/^if you (?:do )?(?:require|need)\b.{0,60}\b(?:sponsorship|assistance|support)\b.{0,60}\b(?:list|state|describe|specify|type)\b/.test(l)) {
      const ok = authorisedForQuestion(raw, P);
      return ok === 'Yes' ? 'N/A' : (P.sponsorship_details || (ok === 'No' ? 'Visa sponsorship' : ''));
    }
    // "Were you referred by an employee?" is a Yes/No question too (5 Nov),
    // and so is one after a lead-in sentence ("We work under a hybrid
    // model. Are you willing to work from our office 3 days per week?").
    let asked = (core.replace(/\b(e)\.\s?(g)\./gi, '$1$2').split(/(?<=[.!])\s+/).pop() || '').toLowerCase().replace(/[^a-z0-9/ ]/g, ' ').trim();
    // A lead-in before a comma too ("This is a Hybrid position, are you
    // comfortable with that?", Holafly on Teamtailor, 25 Dec 2026: left
    // empty, a required box). Only a clause that asks "<verb> you".
    if (!/^(are|do|did|have|has|will|would|can|could|is|were|was)\b/.test(asked)) {
      const tail = /,\s+((?:are|do|did|have|will|would|can|could|were) you\b[^,]*)$/i.exec(String(core.split(/(?<=[.!])\s+/).pop() || ''));
      if (tail) asked = tail[1].toLowerCase().replace(/[^a-z0-9/ ]/g, ' ').trim();
    }
    if (/^(are|do|did|have|has|will|would|can|could|is|were|was)\b/.test(asked) && !/years/.test(asked)
      // "at least 1 year of experience" (singular) bounced between this and
      // yesNoFor until the page's fill died (Hostaway, 24 Dec 2026).
      && !(/\byear\b/.test(asked) && /experience/.test(asked))) return yesNoFor(core, P);
    // "Please email me about future job openings" (Yes / No) asks for
    // consent, not your address: it got maxokafordev@gmail.com typed into
    // its dropdown (Fin, 13 Dec). The talent-pool rule: No.
    if (/\b(?:email|e mail|contact|notify|inform|update) me\b.{0,30}\b(?:future|other|new|upcoming|similar)\b.{0,20}\b(?:job|jobs|openings?|opportunit|roles?|positions?|vacanc)/.test(l)
      || /\b(?:join|add me to) (?:our|the) talent (?:community|pool|network)\b/.test(l)) return _pref(P.future_jobs_consent, 'No');

    // --- compound / trap questions FIRST -----------------------------
    // Referral-name asks for a person we don't have; the /state/ rule
    // below would otherwise write the user's region into it.
    // Not referred (the default): "N/A" is the true answer, and a required
    // box left empty stopped the form. Referred: the name is yours to give.
    // "If you were referred by a DataKinder..., please let us know their
    // name" and "Who referred you?" ask for a person, not where you saw
    // the job: they got "LinkedIn" (5 Nov).
    if (/^referred by\b|referral.*name|referr(er|ing).*name|employee.?s? .*name|name of .*(referr|employee)|\breferred\b.*\b(?:their|his|her|the person'?s?|who)\b.*\bname\b|\bwho referred\b|\breferred\b.*\bname\b/.test(l)) return /^(yes|true)$/i.test(String(P.was_referred || '')) ? (P.referrer_name || '') : 'N/A';
    // "What sponsorship would you require" needs a sentence, not Yes/No.
    if (/what .*sponsor|which .*sponsor|sponsor(ship)? .*(would|do) .*(require|need)/.test(l)) {
      return P.sponsorship_details || '';
    }

    // --- open-ended motivation questions ------------------------------
    // Employers add their own questions to Easy Apply, and some form of
    // "why do you want this job" is the commonest of them. Nothing here
    // answered it: it names no field of the profile, so it fell through
    // to the '' at the end. These questions are nearly always REQUIRED,
    // so runAutoFlow stopped with 'needs-you' on a question that asserts
    // no credential and has no factual answer to get wrong -- while the
    // cover letter the user wrote for exactly this purpose sat unread in
    // the same profile.
    //
    // This has to run UP HERE, with the other traps, for the same reason
    // the referral-name rule does. "What attracts you to our company?"
    // contains the word company, and "What interests you about this
    // role?" contains the word role, so the field-name rules below claim
    // both and answer them with the user's CURRENT employer and job
    // title -- which are empty for most profiles, so the question came
    // back blank and the flow stopped anyway, having matched a rule.
    //
    // Motivation ONLY, and the boundary is the point. "Describe your
    // experience with Kubernetes" is a CLAIM about what the user has
    // done. It stays unanswered unless the profile evidences it, because
    // pasting a cover letter that never mentions Kubernetes does not
    // answer the question, it just fills the box. Stopping there is the
    // correct outcome and this must not take it away.
    // A SHORT ANSWER, NOT THE LETTER (Fin, 13 Dec): "What excites you most
    // about this opportunity?" got the whole letter, "Dear Fin team" and all.
    // The letter's own sentences about this employer and role, no greeting
    // or sign-off, cut at a sentence to fit the box.
    if (_isMotivationQuestion(l)) return _motivationAnswer(core, o, P) || P.summary || '';

    // A SCREENING QUESTION PHRASED AS "WHY" IS STILL A SCREENING QUESTION.
    //
    // The yes/no router above only fires on questions that OPEN with an
    // auxiliary verb -- are, do, will, can. "Why do you require
    // sponsorship?" and "Why do you want to relocate?" open with "why",
    // so they fell past it, were correctly refused the cover letter by
    // the rule above, and then reached the end of the function with
    // nothing: the profile knew the answer and the box stayed empty.
    // Sponsorship, work authorisation and relocation are the three
    // polarity-critical fields on any form; an unanswered one is read
    // as a knockout.
    // "What is your visa / immigration status?" as free text: a sentence from
    // the citizenship, never a bare "No" (8 Dec 2026). Before the yes/no
    // rules, which read "authorisation" and answered No.
    if (/^(what is |please state |please describe |describe )?(your )?(current )?(visa|immigration|work authori[sz]ation|right to work|work permit|residency)( (?:or|and) (?:visa|immigration|work authori[sz]ation|right to work|work permit|residency))? status( in [a-z ]+| required)?$/.test(l)) {
      // "... visa or work authorisation status?" (Huawei, 26 Dec 2026, live)
      // was answered "No" in a text box.
      const codes = _citizenshipCodes(P);
      const EUC = ['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','NO','IS','LI'];
      const cit = String(P.citizenship || P.nationality || '').split(/[,/;]|\band\b/i)[0].replace(/\b(citizen(ship)?|national(ity)?)\b/gi, '').trim();
      if (codes.length && cit) {
        const eu = codes.some((c) => EUC.includes(c));
        const uk = codes.includes('IE') || codes.includes('GB');
        // "Ireland citizen" (Huawei, 26 Dec 2026, live): a country's name is no
        // nationality; an EU one reads "EU citizen".
        const country = Object.keys(ISO2_NAMES).some((k) => String(ISO2_NAMES[k]).toLowerCase() === cit.toLowerCase());
        const nice = country && eu ? 'EU' : cit.charAt(0).toUpperCase() + cit.slice(1);
        if (eu && uk && _nations(P).indexOf('US') !== -1) return (_nations(P).indexOf('GB') !== -1 ? 'EU, UK and US citizen' : 'EU and US citizen') + ': free to work in the EU, the UK and the US. No visa sponsorship needed there.';
        return nice + ' citizen' + (eu ? ': free to work in the EU' + (uk ? ' and the UK' : '') : '') + '. No visa sponsorship needed' + (eu ? ' there.' : '.');
      }
    }
    if (/sponsor|authoriz|authoris|right to work|eligible to work|relocat|willing to move/.test(l) && !_FREE_ELIGIBILITY.test(l)) {
      const screened = yesNoFor(raw, P);
      if (screened) return screened;
    }
    // "Are you a U.S. citizen or permanent resident?", "Do you hold Irish
    // citizenship?": yes or no, from the countries you are a citizen of.
    if (/^(?:are|do) you\b/i.test(raw.trim().replace(/^if you (?:answered|selected|said)\b[^,?]*,\s*/i, '')) && /\b(?:citizen|national|nationality|citizenship|person|passport)\b/.test(l) && _nations(P).length) {
      const mine = yesNoFor(raw, P);
      if (mine) return mine;
    }

    // --- identity ----------------------------------------------------
    if (/first.?name|given.?name|forename/.test(l)) return P.first_name || P.firstName || '';
    if (/last.?name|family.?name|surname/.test(l)) return P.last_name || P.lastName || '';
    // Two boxes under one "Name" heading, labelled just First and Last
    // (Personio, 22 Dec 2026).
    if (/^first$/.test(l)) return P.first_name || P.firstName || '';
    if (/^last$/.test(l)) return P.last_name || P.lastName || '';
    if (/middle.?name/.test(l)) return P.middle_name || '';
    if (/preferred.?name|nick.?name/.test(l)) return P.preferred_name || P.first_name || P.firstName || '';
    // "Name" beside a "Lastname" box is the first name (TRAFFIT, live 24 Dec 2026).
    if (/^name$/.test(l) && o.surnameAskedApart) return P.first_name || P.firstName || '';
    if (/full.?name|your name|legal.?name|^name$/.test(l) && !/company|user|referr|employee/.test(l)) {
      return ((P.first_name || P.firstName || '') + ' ' + (P.last_name || P.lastName || '')).trim();
    }
    // "E-mail address" is normalised to "e mail address": it went to the
    // street-address rule below and put the street in the email box.
    if (/\be ?mail\b/.test(l)) return P.email || '';
    // A PHONE NUMBER IS NOT A PHONE TYPE.
    //
    // "Phone Type" is a dropdown offering Mobile, Home and Work, and it
    // was matching the /phone/ rule below -- so a live Workday form got
    // "+353 874 261 508" written into it, which is visibly wrong on a
    // submitted application. Checked before the number rule, and only
    // answered when the profile says which kind of number it is.
    if (/phone.?(?:device.?)?type|device type|type of phone|number type/.test(l)) return P.phone_type || 'Mobile';
    if (/country.?code|phone.?code|dial.?code|calling.?code/.test(l)) {
      // Derived from the number itself when the profile has no separate
      // field for it. A required country-code select left empty blocks
      // the form, and the code is sitting in front of the number.
      const stored = P.phoneCountryCode || P.phone_country_code || DEFAULTS.phoneCode;
      if (stored) return stored;
      const m = String(P.phone || '').match(/^\s*\+(\d{1,3})/);
      return m ? '+' + m[1] : '';
    }
    // An extension is for a desk phone: the mobile number written there
    // made a Workday page refuse to save.
    if (/\bextension\b|\bext\.?$|durchwahl/.test(l)) return '';
    // "Phonetic Pronunciation" is how to say your name, not a number
    // (Ashby, Paddle, 4 Dec 2026): it got the phone number.
    if (/phonetic|pronunciation|pronounce/.test(l)) return '';
    if (/phone|mobile|cell|telephone|^(?:your |best )?contact (?:number|no)\b/.test(l)) {
      // National when the form carries the country code separately, or
      // it arrives twice and the field is rejected. See fillContainer.
      if (o.dialCodeBeside) return _nationalPhone(P.phone, o.dialCodeBeside, { afterCode: true });
      const full = _dropTrunkZero(P.phone || '', P.phoneCountryCode || P.phone_country_code);
      // With no code stored apart from the number (+353 87 426 1508 is how
      // the profile holds it), the code was never taken off, and LinkedIn's
      // number box got +353 beside its own "Ireland (+353)" box. The code is
      // read from the number itself.
      const ph = o.hasCountryCodeField
        ? (P.phoneCountryCode || P.phone_country_code ? _nationalPhone(full, P.phoneCountryCode || P.phone_country_code) : _nationalPhone(full, '', { afterCode: true }))
        : full;
      // Paylocity refuses a number with spaces ("Invalid phone number format").
      return o.compactPhone ? String(ph).replace(/[\s().-]+/g, '') : ph;
    }

    // --- location ----------------------------------------------------
    if (/\bcity\W{1,4}(?:and )?country\b/i.test(String(label || '')) && P.city && P.country) return _homeCity(P) + ', ' + _country(P);
    if (/^(?:town|town ?\/ ?city|suburb \/ town|post town|locality)$|^city$|\bcity\b|current.?city/.test(l)) return ((o && o.cityAskedApart) || /^(?:post town|suburb)/.test(l) || _addressHost() ? P.city : _homeCity(P)) || '';
    // "state" as a NOUN only -- never "please state the...", "stated location".
    // "Country/Region" is a country field, not a region field, and it is
    // one of the commonest labels on LinkedIn Easy Apply. Matching
    // /region/ first sent it to the state rule, which returned the user's
    // state -- empty for most profiles -- so a required field was left
    // blank and the flow stalled on it.
    // ADDRESS LINE 2 IS ONLY EVER YOUR SECOND LINE (flat, unit), never the
    // street again; ADDRESS LINE 1 is the street, never the country.
    // ONE ADDRESS BOX, THE WHOLE ADDRESS (Workable, 4 Dec 2026: "Include
    // your city, region, and country"): the street alone left it unusable.
    if (/^(?:your |home |current |postal |mailing )?address\b/.test(l) && !/line|street|e ?mail|2\b|1\b/.test(l)) {
      // The form asks the city and postcode in boxes of their own (JazzHR,
      // live 24 Dec 2026): the street alone goes here.
      const street = _streetAlone(P, o);
      if (o.cityAskedApart && street) return street;
      const parts = [P.address_line1 || P.address1 || P.address, P.city, P.postal_code || P.zip_code || P.zip, _country(P)]
        .map((x) => String(x || '').trim()).filter(Boolean);
      // A street saved with its city and country already in it is not
      // given them twice ("..., Dublin, D04 XY12, Ireland, Dublin, ...").
      const seen = new Set(), out = [];
      parts.join(', ').split(/\s*,\s*/).forEach((x) => { const k = x.toLowerCase(); if (x && !seen.has(k)) { seen.add(k); out.push(x); } });
      return out.join(', ');
    }
    if (/address\s*(?:line)?\s*2|\bline 2\b|apartment|apt\b|suite|\bunit\b|\bflat\b|address 2/.test(l) && !/e ?mail/.test(l)) return P.address_line2 || P.address2 || P.addressLine2 || '';
    if (/address\s*(?:line)?\s*1|street address|\bstreet\b|address 1/.test(l) && !/e ?mail/.test(l)) {
      const a = _streetAlone(P, o);
      return a && a.toLowerCase() !== String(_country(P)).toLowerCase() && !ISO2_NAMES[a.toUpperCase()] ? a : '';
    }
    if (/\b(state|province|region|county)\b|^administrative area$/.test(l)
        && !/country|nationality|citizenship/.test(l)
        && !/please state|stated\b|state[sd] (the|your|why|how|what|any)/.test(l)) {
      // "Dublin, IE" is a place, not a county: the county alone. An Irish
      // address has a county and no province (Oracle asks both, Dell).
      const st = String(P.state || '').replace(/,\s*[A-Z]{2,3}\s*$/, '').trim();
      if (/\bprovince\b/.test(l) && !/county|state/.test(l) && /^ireland$/i.test(String(_country(P) || ''))) return o.provinceAlone ? _irishProvince(st) : '';
      return st;
    }
    // ORACLE CLOUD: the postcode in your profile (Eircode/postcode on the
    // website) comes first, as you asked (6 Dec 2026). A postcode saved
    // for Oracle only (oracle_postal_code) is the fallback; no fixed code.
    if (/zip|postal|eircode|post.?code/.test(l) && typeof location !== 'undefined' && (/(^|\.)oraclecloud\.com$/i.test(location.hostname || '') || /^\/hcmUI\/CandidateExperience\//i.test(location.pathname || ''))) return P.postal_code || P.zip || P.oracle_postal_code || '';
    if (/zip|postal|eircode|post.?code/.test(l)) return P.postal_code || P.zip || '';
    if (/nationality|citizenship/.test(l)) {
      const mine = _nations(P);
      if (mine.length) {
        // Which one came first is not in the profile.
        if (/\bfirst\b.*\b(?:obtain|acquire|receive)|\b(?:obtain|acquire|receive)\w*\b.*\bfirst\b/.test(l)) return '';
        return ISO2_NAMES[/\b(?:second|secondary|additional|other|dual|2)\b/.test(l) ? mine[1] : mine[0]] || '';
      }
      return P.nationality || P.citizenship || '';
    }
    // "Please choose the country in which you are located" on a US role
    // (GitLab, 6 Nov): United States, when the profile says you can work
    // there. Residence, citizenship and nationality still get your own.
    if (/country/.test(l) && /\b(?:located|based)\b/.test(l) && !/code|phone|dial|resid|citizen|nationalit|born|passport/.test(l)
      && (/united states/i.test(String(P._jobLocation || '')) || /\bU\.?S\.?A?\b|,\s*(?:A[LKZR]|C[AOT]|D[EC]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])\b/.test(String(P._jobLocation || '')))
      && authorisedForQuestion('Are you legally authorised to work in the United States?', P) === 'Yes') return 'United States';
    if (/country/.test(l) && !/code|phone|dial/.test(l)) return _country(P);
    // Lines 3 and 4 (and any other numbered line) are extra lines, left
    // empty: the catch-all put the street in all of them (Oracle, Dell,
    // 6 Dec 2026).
    if (/address\s*(?:line)?\s*[3-9]\b|\bline [3-9]\b/.test(l)) return '';
    // "Describe a project you led, including the problem addressed" got the
    // street typed in (Databricks, 23 Dec 2026).
    if (/\baddress\b|\bstreet\b/.test(l) && !/e ?mail/.test(l) && !/^(?:please )?(?:describe|explain|tell us|give|share)\b|\bhow (?:would|do|did|have) you\b/.test(l)) return P.address || '';
    // Location FIELDS only -- not eligibility questions mentioning "location".
    if (/location|where .*(you|do you) (?:currently |presently )?(live|based|located|reside)|where are you|based in|current.?residence/.test(l) && !/authoriz|authoris|sponsor|relocat|eligib|stated|willing/.test(l)) {
      // "(City, country)" asks for exactly those two (Recruitee, 22 Dec 2026).
      if (/\bcity\W{1,4}(?:and )?country\b/i.test(String(label || '')) && P.city && P.country) return _homeCity(P) + ', ' + P.country;
      {
        const home = _homeCity(P);
        // "Dublin, Ireland", never "Dublin, Dublin".
        const wide = P.state && _lower(P.state).replace(/^(?:co\.?|county)\s+/, '').split(',')[0].trim() !== _lower(home) ? P.state : (_toIso(String(P.country || '')) === 'IE' ? _country(P) : '');
        return home ? home + (wide ? ', ' + wide : '') : '';
      }
    }

    // --- links / education / work ------------------------------------
    if (/linkedin/.test(l)) return P.linkedin || P.linkedin_profile_url || '';
    if (/github/.test(l)) return P.github || P.github_url || '';
    if (/website|portfolio|personal.?url|personal.?site/.test(l)) return P.website || P.portfolio || P.website_url || P.github || P.github_url || P.linkedin || P.linkedin_profile_url || '';
    if (/time ?zone/.test(l)) return P.timezone || P.time_zone || _tzLabel(P);
    if (/employment type|job type|type of (?:employment|role|position|contract|work)|contract type|work type/.test(l)) return P.employment_type || P.job_type || 'Full-time';
    if (/university|school|college|institution|alma.?mater/.test(l) && !/how many|years of|secondary school|high school/.test(l)) return P.school || P.university || '';
    // "Highest level of education completed" is the same question as
    // "Degree" and was matching neither.
    // Both of these are dropdowns on nearly every form, so both get the
    // LEVEL. The full qualification line, grade and all, belongs on the
    // CV; typed into a select it matches nothing.
    if (/qualification level|level of education|education level|highest.*education/.test(l)) {
      return P.degree_level || P.degree || '';
    }
    if (/\bdegree\b/.test(l)) return P.degree_level || P.degree || '';
    if (/major|field.?of.?study|discipline|concentration|^area of study\b/.test(l)) return P.major || '';
    if (/\bgpa\b|grade.?point/.test(l)) return P.gpa || '';
    // "Enter today's date" / "Date signed" typed into a text box (Marsh on
    // Workday, 9 Dec 2026): today, day first.
    if (/^(?:enter )?(?:today s|todays|current) date$|^date signed$|^signature date$|date signed on/.test(l)) {
      const d = new Date();
      return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
    }
    if (/graduation|grad.?year|grad.?date/.test(l)) return P.graduation_year || P.grad_year || '';
    // "How can our company benefit from hiring you?" got the last employer's
    // name (TRAFFIT, 24 Dec 2026): that is a written question.
    if (/company|employer|organisation|organization/.test(l) && !/why|about|salary|compensation|remunerat|^how\b|\bour (?:company|organi[sz]ation)\b|benefit|hiring you/.test(l)) return employerInFull(P.current_company || P.company || '');
    // "role" appears inside eligibility questions ("...of this role?").
    // A question put to you ("This role is hybrid. Are you able to work
    // from our office?") is not a title field (25 Nov: it got the title).
    // "Earliest start date if you were offered the position" and "Role
    // Description" name the position but ask for a date or duties: they
    // got the job title (Workday, 9 Dec 2026).
    if (/job.?title|current.?title|\btitle\b|\bposition\b|\brole\b/.test(l) && !/company|authoriz|authoris|eligib|sponsor|apply|hear|why|availab/.test(l)
        && !/\b(?:are|can|could|will|would|do|did|have|is) you\b/.test(l)
        // "What is your expected yearly salary for the role?" got the title
        // typed into the salary box (n8n, Nium, Blueground, 24 Dec 2026).
        && !/salary|salaries|compensation|remunerat|\b(?:pay|wage|earn)\b/.test(l)
        && !/\b(?:start|starting|earliest|availab|offered|notice|date|description|describe|duties|responsibilit|summary|incorporat)\b/.test(l)) {
      return P.current_title || P.title || '';
    }

    // --- standard screening answers ----------------------------------
    if (/years .*(experience|exp)|experience .*years|how many years|\byear\b.*\bexperience\b|\bexperience\b.*\byear\b/.test(l)) {
      const subjectOf = _skillSubject(l);
      // Years WITH A SKILL are the years of the roles that used it, where
      // the profile says which roles did; the whole career otherwise.
      const total = subjectOf ? _skillYears(P, subjectOf) : _totalYears(P);
      const threshold = _yearsThreshold(l);
      // "Years of experience with Kubernetes" asks about one tool, not a
      // career. Answering the career total claims years of something the
      // candidate may never have touched -- a false answer to a scored
      // screening question, and grounds for withdrawing an offer later.
      // _skillSubject/_profileMentions are the same pair the yes/no path
      // already uses for "do you have experience with X".
      // EVERY YEARS QUESTION DEFAULTS TO 7, as the owner chose: a skill,
      // the career, "relevant" experience, a threshold or a range. A
      // number the profile shows that is HIGHER than 7 is used instead;
      // a profile default_skill_years replaces 7.
      const base = parseFloat(P.default_skill_years != null && P.default_skill_years !== '' ? P.default_skill_years : DEFAULTS.skillYears);
      const subject = _skillSubject(l);
      // Your own total, typed into the profile, is used as you wrote it.
      const stated = !subject && P.years != null && P.years !== '' && !isNaN(parseFloat(P.years)) ? parseFloat(P.years) : null;
      // A skill the profile does not show takes the default, not the career.
      const known = subject && !_profileMentions(P, subject) ? null : (total != null && !isNaN(total) ? total : null);
      const n = stated != null ? stated : (known != null && known > base ? known : base);
      // "Do you have 5+ years?" is a Yes/No field. Writing a number into
      // it fails validation or leaves it unset, which scores as
      // "requirement not met".
      // A Yes that names a skill or a job your CV does not show is yours to
      // give (26 Dec 2026); the number box above keeps its default.
      if (threshold != null) return n < threshold ? 'No' : claimBacked(raw, P) === false ? '' : 'Yes';
      return String(n);
    }
    // "WHAT IS YOUR ELIGIBILITY TO WORK IN IRELAND/ENGLAND?" (Fenergo on
    // Workable, 13 Dec 2026) asks for a sentence, not Yes/No. Nothing
    // answered it, so a paragraph about ranking models from the CV went
    // in. One sentence per country named, from the profile.
    if (_FREE_ELIGIBILITY.test(l)) {
      const tail = (String(label).split(/to (?:live and )?work\s+(?:in|for)\s+/i)[1] || '').replace(/[?*:.]+\s*$/, '');
      const parts = tail ? tail.split(/\s*(?:\/|,|&|\band\b|\bor\b)\s*/i).map((x) => x.replace(/^the\s+/i, '').trim()).filter(Boolean) : [];
      const named = parts.map((n) => ({ n, a: authorisedForQuestion('to work in ' + n, P) })).filter((x) => x.a);
      if (!named.length) {
        const a = authorisedForQuestion(label, P);
        if (a === 'Yes') return 'I have the full right to work in ' + ((P._jobLocation && ISO2_NAMES[jobCountry(P._jobLocation)]) || 'this country') + ' and do not need visa sponsorship.';
        if (a === 'No') return 'I would need visa sponsorship to work in this country.';
      } else {
        const the = (n) => /^(?:uk|us|usa|u\.s\.?|u\.k\.?|united (?:states|kingdom|arab emirates)|netherlands|uae|czech republic|philippines)$/i.test(n) ? 'the ' + n : n;
        named.forEach((x) => { x.n = the(x.n); });
        const yes = named.filter((x) => x.a === 'Yes').map((x) => x.n), no = named.filter((x) => x.a === 'No').map((x) => x.n);
      const list = (xs) => xs.length > 1 ? xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1] : xs[0];
        const out = [];
        if (yes.length) out.push('I have the full right to work in ' + list(yes) + ' and do not need visa sponsorship' + (no.length ? ' there' : '') + '.');
        if (no.length) out.push('I would need visa sponsorship to work in ' + list(no) + '.');
        if (out.length) return out.join(' ');
      }
    }
    // A PROFESSIONAL HEADLINE (Workable, required): the current title and
    // employer, as on LinkedIn. It was left empty and blocked Submit.
    if (/^(?:professional )?headline$/.test(l)) {
      const t = P.headline || P.current_title || P.title || '';
      const c = P.current_company || P.company || '';
      return P.headline || (t && c ? t + ' at ' + c : t);
    }
    if (/authoriz|authoris|legally .*(work|entitled)|eligible to work|rights? to work|\bwork(?:ing)? rights?\b|work .*(right|permit).*(yes|no)?/.test(l)) {
      const byCountry = authorisedForQuestion(label, P);
      return byCountry || P.work_authorized || DEFAULTS.authorized;
    }
    if (/sponsor|visa|immigration|work.?permit/.test(l)) {
      // Sponsorship is the same fact asked the other way round.
      const byCountry = authorisedForQuestion(label, P);
      if (byCountry) return byCountry === 'Yes' ? 'No' : 'Yes';
      return P.sponsorship || DEFAULTS.sponsorship;
    }
    if (/relocat|willing to move/.test(l)) return DEFAULTS.relocation;
    if (/remote|work from home|hybrid|on.?site/.test(l)) return DEFAULTS.remote;
    // "Please share your availability conflicts" is about holidays, not notice.
    if (/\b(?:conflicts?|clash(?:es)?)\b/.test(l) && !/notice/.test(l)) return '';
    if (/notice.?period|how soon|when can you start|available .*start|start.?date|availab/.test(l)) {
      return P.notice_period || DEFAULTS.availability;
    }
    // What you earn now is not what you expect: never the expected figure.
    if (/current (?:compensation|salary|pay|ctc|base|package)|present (?:salary|compensation)/.test(l)) return _salary(P.current_salary || P.current_compensation);
    // "On a scale of 1-10, how would you rate your proficiency in Unix" is a
    // self-rating, not pay: it got "60,000" on Virtu/Greenhouse (4 Dec).
    // A RATING FROM YOUR OWN EVIDENCE (4 Dec 2026, Max: the "needs your
    // answer" card kept stopping on it). Every tool the question names is
    // in your profile: 8 of 10 (4 of 5). Some of them: 7 (4 of 5). None,
    // or a question that names nothing: left for you, never guessed.
    if (/scale of|\b1\s*(?:-|–|to)\s*(?:5|10)\b|rate your|rate each|how would you rate|out of (?:5|10)\b/.test(l)) return _selfRating(raw, p);
    // "Which currency?" and "hourly or monthly?" ask for the currency and
    // the unit, not an amount (8 Dec 2026, as LazyApply).
    if (_PAY.CURRENCY_Q.test(_PAY.norm(raw)) && !/\d/.test(raw)) return _PAY.currencyFor(P);
    if (_PAY.UNIT_Q.test(_PAY.norm(raw)) && /salary|compensation|pay|rate|remuneration/.test(l)) return 'Annual';
    if (/salary|compensation|desired pay|expected pay|\b(?:day|daily|hourly|contract|pay) rate\b|^rate\b/.test(l)) {
      const base = payAnswer(raw, P);
      const n = Number(String(base || '').replace(/[^\d.]/g, ''));
      // A range in two boxes: both the minimum and the maximum get the same figure.
      // One box asking for both (Hostaway, 26 Dec 2026: a bare "60000"): your
      // figure is the minimum, and no maximum is made up for you.
      if (n && /\bmin(?:imum)?\b.{0,12}\bmax(?:imum)?\b/i.test(raw)) {
        const cur = (_PAY && typeof _PAY.forQuestion === 'function' && (_PAY.forQuestion(raw, P) || {}).code) || 'EUR';
        return 'Minimum ' + n.toLocaleString('en-GB') + ' ' + cur + ', maximum open to discussion';
      }
      // "Please explain / tell us about your salary expectations": one plain sentence.
      if (n && /^(please )?(explain|describe|tell us (about|more about)|elaborate on)\b|\b(explain|elaborate|justify)\b/.test(l)) {
        const cur = (_PAY && typeof _PAY.forQuestion === 'function' && (_PAY.forQuestion(raw, P) || {}).code) || 'EUR';
        const per = /\b(month|monthly)\b/.test(l) ? 'per month' : /\b(hour|hourly)\b/.test(l) ? 'per hour' : /\b(day|daily)\b/.test(l) ? 'per day' : 'per year';
        return 'My expectation is ' + n.toLocaleString('en-GB') + (cur ? ' ' + cur : '') + ' gross ' + per + ', depending on the full package. I am happy to discuss it.';
      }
      return base;
    }
    if (HOW_HEARD.test(l) && !/open source/.test(l)) return P.how_heard || DEFAULTS.howHeard;
    // Pronouns are not a gender: "Preferred Pronouns" got "Male" (Ashby,
    // Paddle, 4 Dec 2026). Your saved pronouns, else the ones your gender
    // implies, else nothing.
    if (/pronoun/.test(l)) {
      if (P.pronouns) return P.pronouns;
      const g = String(P.gender || '').toLowerCase();
      return /^(?:male|man)$/.test(g) ? 'He/him' : /^(?:female|woman)$/.test(g) ? 'She/her' : DEFAULTS.gender;
    }
    if (/gender|\bsex\b/.test(l)) return P.gender || DEFAULTS.gender;
    // The other two EEO questions. Same reasoning as gender and
    // ethnicity: declining is one of the answers the form itself
    // offers, it asserts nothing, and the question is often required.
    if (/hispanic|latino|latinx/.test(l)) return DEFAULTS.ethnicity;
    if (/lgbt|sexual orientation|transgender/.test(l)) return P.lgbtq || DEFAULTS.gender;
    if (/ethnic|\brace\b|racial|heritage/.test(l)) return DEFAULTS.ethnicity;
    // The website saves it as veteran_status (a switch): read either (6 Nov).
    if (/veteran|military|armed forces/.test(l)) {
      const v = (P.veteran !== undefined && P.veteran !== null && P.veteran !== '') ? P.veteran : P.veteran_status;
      const yn = _pref(v, '');
      if (yn === 'No') return 'I am not a protected veteran';
      if (yn === 'Yes') return 'I identify as one or more of the classifications of a protected veteran';
      return (typeof v === 'string' && v.trim()) ? v : DEFAULTS.veteran;
    }
    // Your profile's "no" is an answer (Ashby, 4 Dec 2026): disability
    // false came out "I don't wish to answer".
    if (/disabilit|\b(?:are you|do you|registered|severely|considered)\b.{0,40}\bdisabled\b/.test(l)) return P.disability === false ? 'No' : P.disability === true ? 'Yes' : (P.disability || DEFAULTS.disability);
    // An age BRACKET is a voluntary question like gender: declining is one
    // of its own answers. A date of birth is never invented.
    if (/date of birth|\bdob\b|birth ?date/.test(l)) return P.date_of_birth || P.dob || '';
    if (/age (?:range|group|bracket|band)|^age$|^your age$/.test(l)) return P.age_range || DEFAULTS.gender;
    if (/\bage\b|over 18|at least 18|18 years|18 or older/.test(l)) return yesNoFor(raw, P);
    if (/convicted|criminal|felony/.test(l)) return _pref(P.criminal_record, '');
    if (/driv\w* licen[sc]e/.test(l)) return _pref(P.drivers_license, '');
    if (/security clearance/.test(l)) return _pref(P.security_clearance, 'No');
    if (/languages?|fluen/.test(l)) {
      const names = _languages(P).map((x) => x.label);
      return names.length ? names.join(', ') : (typeof P.languages === 'string' ? P.languages : '');
    }
    if (/skills/.test(l) && !/soft/.test(l)) return Array.isArray(P.skills) ? _skillNames(P.skills).slice(0, 12).join(', ') : (P.skills || '');
    // A box that asks for a letter gets the letter, greeting and all. A
    // box that asks about you ("Additional information", "Anything else")
    // gets its paragraphs only: "Dear Hiring Manager" and "Warm regards,
    // Maxmilliam Okafor" read as a pasted letter there (21 Dec 2026).
    if (/additional info|anything else/.test(l) && !/cover.?letter/.test(l)) return _letterProse(o.coverLetter || P._coverLetter || P.cover_letter);
    if (/cover.?letter|message to/.test(l)) return _letterBody(o.coverLetter || P._coverLetter || P.cover_letter);
    // "about your interest working there" is a message to the employer,
    // not "about you" (SmartRecruiters, 4 Dec 2026): it got the profile's
    // old letter, contact header and all.
    if (/interest (?:in )?working|let the company know|hiring team/.test(l)) return _letterBody(o.coverLetter || P._coverLetter || P.cover_letter);
    // "Summary" is your CV's summary, this job's when it was tailored
    // (Workable, 4 Dec 2026: it got the cover letter).
    if (/^summary\b|professional summary|\bprofile summary/.test(l)) {
      const m = /(?:^|\n)\s*(?:PROFESSIONAL SUMMARY|SUMMARY|PROFILE)\s*\n+([^\n]+(?:\n(?!\s*\n)[^\n]+)*)/i.exec(String(P._docText || ''));
      if (m && m[1].trim().length > 40) return m[1].replace(/\s+/g, ' ').trim();
      if (P.summary || P.professional_summary) return P.summary || P.professional_summary;
    }
    if (/summary|about (?:yourself|you)\b|\bbio\b/.test(l)) return P.summary || _letterProse(o.coverLetter || P._coverLetter || P.cover_letter);
    // Date range fields: require a date-shaped label. Bare \bto\b/\bfrom\b
    // matched any sentence containing those words ("authorized TO work").
    if (/^from$|from (date|month|year)|start (date|month)/.test(l) && !/salary|pay/.test(l)) {
      return P.work_start_year ? ('01/' + P.work_start_year) : '';
    }
    if (/^to$|to (date|month|year)|end (date|month)/.test(l) && !/salary|pay|email/.test(l)) {
      return P.work_end_year ? ('12/' + P.work_end_year) : '';
    }
    if (/agree|acknowledge|consent|certif|attest|confirm/.test(l)) return '';
    return '';
  }


  // ---- PAY ANSWERS (8 Dec 2026, the same rules as LazyApply 0.9.99) -------
  // A pay question gets your expected salary in the currency and unit it
  // asks for. Naming no currency, it follows the job's country when that
  // country has its own money (UK GBP, Poland PLN, Switzerland CHF, Sweden
  // SEK, Norway NOK, Denmark DKK, Iceland ISK, United States USD); Canada
  // and jobs placed in several countries keep yours. A US job answers the
  // bottom of its posted pay range, else 130,000 USD a year (74 an hour),
  // so a "higher than our range" knockout never rejects you. Hourly, daily
  // and monthly figures come from the yearly one (220 days of 8 hours).
  const _PAY = (function () {
    const norm = (s) => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9+ ]+/g, ' ').replace(/\s+/g, ' ').trim();
    const RATES = { EUR: 1, USD: 1.0865, GBP: 0.8367, PLN: 4.43, CHF: 0.9259, SEK: 11.214, NOK: 10.744, DKK: 7.4734, CZK: 24.387, HUF: 369.35, RON: 5.3491, ISK: 137, CAD: 1.5447, AUD: 1.6482, NZD: 2.0119, SGD: 1.4051, INR: 100.751, JPY: 174.31, ILS: 3.582, TRY: 55.4345, ZAR: 18.9007, HKD: 8.5116 };
    const CUR_NAMES = [
      ["EUR", /(\beur\b|€|\beuros?\b)/i], ["GBP", /(\bgbp\b|£|\bpounds?( sterling)?\b|\bsterling\b)/i], ["PLN", /(\bpln\b|\bzł|\bzl\b|\bzlot[yi]|\bzłot[yi])/i],
      ["USD", /(\busd\b|us\$|\bus dollars?\b|\$)/i], ["CHF", /(\bchf\b|\bswiss francs?\b)/i], ["SEK", /\bsek\b|\bswedish kron/i], ["NOK", /\bnok\b|\bnorwegian kron/i],
      ["DKK", /\bdkk\b|\bdanish kron/i], ["CZK", /\bczk\b|\bkč\b|\bczech kor/i], ["HUF", /\bhuf\b|\bforint/i], ["RON", /\bron\b|\blei\b|\bleu\b/i], ["CAD", /\bcad\b|\bcanadian dollars?\b|(?<![a-z])ca?\$/i],
      ["AUD", /\baud\b|\baustralian dollars?\b|(?<![a-z])a\$/i], ["ISK", /\bisk\b/i], ["NZD", /\bnzd\b/i], ["SGD", /\bsgd\b/i], ["INR", /\binr\b|₹/i], ["JPY", /\bjpy\b|¥/i], ["ILS", /\bils\b|₪/i], ["TRY", /\btry\b|₺/i], ["ZAR", /\bzar\b/i], ["HKD", /\bhkd\b/i],
    ];
    // The currency a text names, else "". Read on the raw text (symbols count).
    function currencyIn(text) {
      const raw = String(text || "");
      const hits = CUR_NAMES.filter(([, re]) => re.test(raw)).map(([c]) => c);
      // "$" inside "CA$" / "A$" / "US$" is that currency, not USD.
      const own = hits.filter((c) => c !== "USD" || !/(c|a|nz|s|hk)\$/i.test(raw) || /\busd\b|us\$/i.test(raw));
      if (own.length <= 1) return own[0] || "";
      return own.find((c) => c !== "EUR") || own[0]; // "in PLN (not EUR)": the one that is not the default
    }

    const CITY_COUNTRY = { london: "united kingdom", manchester: "united kingdom", edinburgh: "united kingdom", glasgow: "united kingdom", belfast: "united kingdom", birmingham: "united kingdom", leeds: "united kingdom", bristol: "united kingdom", cambridge: "united kingdom", oxford: "united kingdom", reading: "united kingdom", dublin: "ireland", cork: "ireland", galway: "ireland", limerick: "ireland", paris: "france", lyon: "france", toulouse: "france", neuilly: "france", berlin: "germany", munich: "germany", munchen: "germany", hamburg: "germany", frankfurt: "germany", cologne: "germany", manching: "germany", stuttgart: "germany", madrid: "spain", barcelona: "spain", amsterdam: "netherlands", rotterdam: "netherlands", eindhoven: "netherlands", brussels: "belgium", bruxelles: "belgium", tubize: "belgium", antwerp: "belgium", bucharest: "romania", warsaw: "poland", krakow: "poland", wroclaw: "poland", lisbon: "portugal", porto: "portugal", milan: "italy", rome: "italy", vienna: "austria", zurich: "switzerland", geneva: "switzerland", stockholm: "sweden", copenhagen: "denmark", oslo: "norway", helsinki: "finland", prague: "czechia", budapest: "hungary", athens: "greece", luxembourg: "luxembourg", "new york": "united states", "san francisco": "united states", seattle: "united states", austin: "united states", boston: "united states", chicago: "united states", "los angeles": "united states", toronto: "canada", vancouver: "canada", montreal: "canada" };
    const LOCAL_CUR = [
      ["GBP", /\b(united kingdom|great britain|england|scotland|wales|northern ireland|uk|gb|london|manchester|edinburgh|glasgow|belfast|birmingham|leeds|bristol|cambridge|oxford|reading|milton keynes|newcastle|sheffield|nottingham|liverpool|cardiff|southampton|aberdeen|leicester|coventry|brighton|york|bath|guildford|swindon|basingstoke)\b/],
      ["PLN", /\b(poland|polska|warsaw|warszawa|krakow|cracow|wroclaw|poznan|gdansk|gdynia|lodz|katowice|lublin|szczecin|bydgoszcz|bialystok|rzeszow|torun|sopot)\b/],
      ["CHF", /\b(switzerland|schweiz|suisse|svizzera|liechtenstein|vaduz|zurich|geneva|geneve|genf|ginevra|basel|bale|bern|berne|lausanne|lugano|zug|baar|lucerne|luzern|winterthur|st gallen|sankt gallen|schaffhausen|neuchatel|fribourg|rotkreuz|aarau|baden ch|biel|bienne|sion|chur|thalwil|schlieren|wallisellen|opfikon|kloten)\b/],
      ["SEK", /\b(sweden|sverige|stockholm|gothenburg|goteborg|malmo|uppsala|linkoping|lund|vasteras|orebro|umea|helsingborg|jonkoping|norrkoping|solna|kista|sundbyberg|lulea)\b/],
      ["NOK", /\b(norway|norge|oslo|bergen|trondheim|stavanger|kristiansand|tromso|drammen|fredrikstad|lysaker|fornebu|sandvika)\b/],
      ["DKK", /\b(denmark|danmark|copenhagen|kobenhavn|aarhus|odense|aalborg|esbjerg|lyngby|kongens lyngby|ballerup|billund|bagsvaerd|hellerup|kastrup|soborg)\b/],
      ["ISK", /\b(iceland|island is|reykjavik)\b/],
    ];
    const CUR_COUNTRY = { GBP: "united kingdom", PLN: "poland", CHF: "switzerland", SEK: "sweden", NOK: "norway", DKK: "denmark", ISK: "iceland", USD: "united states" };
    const US_STATES = "alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|west virginia|wisconsin|wyoming|washington state|washington dc|washington d c|district of columbia";
    const US_PLACES = "united states|united states of america|usa|u s a|u s|us|america|nyc|new york|san francisco|bay area|sf bay area|silicon valley|seattle|austin|boston|chicago|los angeles|san jose|san diego|palo alto|mountain view|menlo park|sunnyvale|santa clara|cupertino|redmond|bellevue|denver|boulder|atlanta|miami|dallas|houston|phoenix|philadelphia|pittsburgh|detroit|minneapolis|salt lake city|raleigh|durham|charlotte|nashville|portland|jersey city|brooklyn|manhattan|irvine|columbus|indianapolis|st louis|kansas city|tampa|orlando";
    // Two-letter state codes after a comma ("Cambridge, MA"). Left out: DE (Germany),
    // IN (India), MT (Malta), which more often mean the country.
    const US_CODE = /([a-z .'-]*),\s*(al|ak|az|ar|ca|co|ct|dc|fl|ga|hi|id|il|ia|ks|ky|la|me|md|ma|mi|mn|ms|mo|ne|nv|nh|nj|nm|ny|nc|nd|oh|ok|or|pa|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy)\b(?!\s*[a-z])/g;
    const CANADA = /\b(canada|ontario|quebec|british columbia|alberta|manitoba|saskatchewan|nova scotia|new brunswick|toronto|vancouver|montreal|ottawa|calgary|edmonton|waterloo|kitchener|mississauga|winnipeg)\b|,\s*(on|bc|qc|ab|mb|sk|ns|nb)\b(?!\s*[a-z])/;
    function localCurrency(place) {
      let raw = String(place == null ? "" : place).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
      if (!raw.trim() || CANADA.test(raw)) return "";
      // The US first: its place names would otherwise read as English cities
      // (New York, Cambridge MA, London KY, Birmingham AL).
      let us = false;
      raw = raw.replace(US_CODE, () => { us = true; return " ; "; });
      let p = " " + norm(raw) + " ";
      const usRe = new RegExp("\\b(" + US_STATES + "|" + US_PLACES + ")\\b", "g");
      p = p.replace(usRe, () => { us = true; return " "; });
      const hits = LOCAL_CUR.filter(([, re]) => re.test(p)).map(([c]) => c);
      if (us) hits.push("USD");
      if (hits.length !== 1) return "";
      // Also placed in another country ("Paris; London"): keep the user's own currency.
      const rest = " " + p.replace(/\bnorthern ireland\b/g, " ").replace(/\s+/g, " ").trim() + " ";
      const other = new Set(Object.entries(CITY_COUNTRY).filter(([city]) => rest.includes(" " + city + " ")).map(([, c]) => c).concat(Object.values(CITY_COUNTRY).filter((c) => rest.includes(" " + c + " "))));
      for (const c of other) if (c !== CUR_COUNTRY[hits[0]]) return "";
      return hits[0];
    }

    function unitIn(t) {
      const hour = /\b(hourly|per hour|an hour|hour rate|rate per hour|per hr|\/ ?h(ou)?r)\b/.test(t);
      const day = /\b(daily|per day|a day|day rate|rate per day|daily rate)\b/.test(t);
      const month = /\b(monthly|per month|a month|month)\b/.test(t);
      const year = /\b(annual\w*|yearly|per year|a year|per annum|p a|year|annum)\b/.test(t);
      if ([hour, day, month, year].filter(Boolean).length !== 1) return '';
      return hour ? 'hour' : day ? 'day' : month ? 'month' : 'year';
    }
    const PER_YEAR = { year: 1, month: 12, day: 220, hour: 1760 };
    const ROUND = { year: 1000, month: 100, day: 10, hour: 1 };
    const US_SALARY = 130000; // USD a year when a US job posts no range
    const PAY_RANGE = /(?:usd|us\$|\$)\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?\s*(k)?\s*(?:usd)?\s*(?:-|–|—|to|and)\s*(?:usd|us\$|\$)?\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?\s*(k)?([^.;\n$]{0,40})/gi;
    const UNIT_LIMIT = { year: [20000, 1000000], month: [1500, 80000], hour: [10, 500] };
    function payRanges(text) {
      const out = [];
      const raw = String(text || '');
      PAY_RANGE.lastIndex = 0;
      let m;
      while ((m = PAY_RANGE.exec(raw))) {
        let lo = Number(m[1].replace(/,/g, '')), hi = Number(m[3].replace(/,/g, ''));
        const k = m[2] || m[4];
        if (k && lo < 1000) lo *= 1000;
        if (k && hi < 1000) hi *= 1000;
        const t = String(m[5] || '').toLowerCase();
        const unit = /\b(hour|hourly|hr)\b|\/\s*h/.test(t) ? 'hour' : /\bmonth/.test(t) ? 'month' : /\b(year|annual\w*|annum|yr)\b/.test(t) ? 'year' : hi < 500 ? 'hour' : hi < 20000 ? 'month' : 'year';
        const [a, b] = UNIT_LIMIT[unit];
        if (!(lo >= a && hi <= b && hi >= lo && hi <= lo * 3.5)) continue;
        out.push({ lo: lo * PER_YEAR[unit], hi: hi * PER_YEAR[unit], unit });
      }
      return out;
    }
    function postedRange(text) {
      const r = payRanges(text);
      if (!r.length) return null;
      const lo = Math.max(...r.map((x) => x.lo)), hi = Math.min(...r.map((x) => x.hi));
      return lo <= hi ? { lo, hi } : { lo: r[0].lo, hi: r[0].hi };
    }
    let cache = { href: null, range: null };
    function jobPayOnPage() {
      try {
        if (typeof document === 'undefined' || !document.body) return null;
        if (cache.href === location.href) return cache.range;
        const el = document.querySelector('.pay-range, [class*="pay-range" i], [class*="payRange" i], [data-ui="job-salary"], [class*="salary" i], [class*="compensation" i]');
        let range = el ? postedRange(el.textContent) : null;
        if (!range) range = postedRange(String(document.body.innerText || document.body.textContent || '').slice(0, 300000));
        cache = { href: location.href, range };
        return range;
      } catch (e) { return null; }
    }
    function jobPlaceOnPage() {
      try {
        if (typeof document === 'undefined') return '';
        const el = document.querySelector('[data-ui="overview-location"], [data-ui="job-location"], [data-automation-id="locations"], .job__location, .location, [class*="job-location"], [data-qa="job-location"], .posting-categories .location, [class*="_location"]');
        let place = el ? el.textContent : '';
        if (!place) { const m = /\/job\/([^/]+)\//.exec(location.pathname); if (m) place = decodeURIComponent(m[1]).replace(/-+/g, ' '); }
        return String(place || '').trim();
      } catch (e) { return ''; }
    }
    // Your own figure: { amount, code, unit }. A bare figure is in euros.
    function own(P) {
      const text = String((P && (P.expected_salary || P.desired_salary || P.salary_expectation)) || '');
      const m = /\d[\d,. ]*\s*k?\b/i.exec(text);
      if (!m) return null;
      let n = Number(m[0].replace(/k/i, '').replace(/[,. ](?=\d{3}\b)/g, '').replace(/[^\d.]/g, ''));
      if (/k\s*$/i.test(m[0].trim())) n *= 1000;
      if (!n) return null;
      const unit = unitIn(norm(text)) || (n < 300 ? 'hour' : n < 12000 ? 'month' : 'year');
      const code = currencyIn(text) || String((P && (P.salary_currency || P.currency)) || '').toUpperCase() || 'EUR';
      return { amount: n, code: RATES[code] ? code : 'EUR', unit };
    }
    const CURRENCY_Q = /^(please )?(specify |indicate |state |select |choose )?(the |your )?(preferred |salary |payment )?currency\b|\bcurrency (of|for) (the |your )?(salary|expect\w*|compensation|pay|remuneration|rate)\b|\b(which|what) currency\b/;
    const UNIT_Q = /\b(hourly|monthly|annual\w*|yearly|daily|per (hour|month|year|annum|day))\s*(or|\/)\s*(hourly|monthly|annual\w*|yearly|daily|per (hour|month|year|annum|day))\b/;
    function place(P) { return String((P && P._jobLocation) || '') || jobPlaceOnPage(); }
    /**
     * Your pay for a question: { value, code, unit, why }. value is a plain
     * number in the question's unit and currency.
     */
    function forQuestion(question, P) {
      const me = own(P);
      if (!me) return null;
      const t = norm(question);
      const unit = unitIn(t) || me.unit;
      const local = localCurrency(place(P));
      const asked = currencyIn(question) || local || '';
      const code = asked || me.code;
      if (code === 'USD') {
        const range = postedRange(question) || (local === 'USD' || asked === 'USD' ? jobPayOnPage() : null);
        const usYear = range ? range.lo : (local === 'USD' ? (Number(String((P && P.expected_salary_usd) || '').replace(/[^\d.]/g, '')) || US_SALARY) : 0);
        if (usYear) {
          const r0 = ROUND[unit];
          let v = Math.max(r0, (range ? Math.ceil(usYear / PER_YEAR[unit] / r0) : Math.round(usYear / PER_YEAR[unit] / r0)) * r0);
          if (range) v = Math.min(Math.floor(range.hi / PER_YEAR[unit]), Math.max(Math.ceil(range.lo / PER_YEAR[unit]), v));
          return { value: v, code: 'USD', unit, why: range ? 'the bottom of the posted range' : 'the US figure for a job with no posted range' };
        }
      }
      let n = me.amount * PER_YEAR[me.unit] / PER_YEAR[unit];
      if (code !== me.code) {
        if (!RATES[code]) return null;
        n = n / RATES[me.code] * RATES[code];
      }
      const r = ROUND[unit] * (/^(HUF|JPY|ISK|INR)$/.test(code) ? (unit === 'hour' ? 100 : 10) : 1);
      return { value: Math.max(r, Math.round(n / r) * r), code, unit, why: code === me.code ? 'your expected salary' : 'your expected salary in the local currency' };
    }
    /** The currency a "Which currency?" question wants: the job's, else yours. */
    function currencyFor(P) { const me = own(P); return localCurrency(place(P)) || (me && me.code) || 'EUR'; }
    // "The range for this role is $150,000 - $190,000. Is that acceptable?" -> Yes.
    const RANGE_OK_Q = /\b(salary|compensation|pay|base|range|rate|remuneration|package|ote)\b.{0,200}\b(acceptable|accept|aligns?|aligned|in line|within|comfortable|okay|ok with|agree|work(s)? for you|meets?|fit|suits?)\b|\b(acceptable|aligns?|aligned|comfortable|okay|ok with|agree)\b.{0,200}\b(salary|compensation|pay|range|rate)\b/;
    const RANGE_NOT = /\b(above|exceed\w*|higher than|more than|below|less than|lower than|outside|negotiat\w*|current)\b/;
    function rangeOk(question, P) {
      const t = norm(question);
      if (!RANGE_OK_Q.test(t) || RANGE_NOT.test(t) || !/\b(range|salary|compensation|pay|rate|base)\b/.test(t)) return false;
      return localCurrency(place(P)) === 'USD' || payRanges(question).length > 0;
    }
    // The ad's own yearly pay, in its currency, against the pay you ask for.
    function adReaches(P) {
      const me = own(P);
      const text = String((P && P._jobText) || '');
      if (!me || !text) return false;
      const re = /(£|€)\s?(\d{2,3}(?:,\d{3})|\d{2,3}(?=\s?k))\s?(k)?\s*(?:-|–|—|to)\s*(?:£|€)?\s?(\d{2,3}(?:,\d{3})|\d{2,3}(?=\s?k))\s?(k)?/gi;
      let m;
      while ((m = re.exec(text))) {
        const hi = Number(m[4].replace(/,/g, '')) * (m[5] ? 1000 : 1), code = m[1] === '£' ? 'GBP' : 'EUR';
        if (hi < 20000 || hi > 1000000) continue;
        const mine = me.amount * PER_YEAR[me.unit];
        const want = code === me.code ? mine : (RATES[code] && RATES[me.code] ? mine / RATES[me.code] * RATES[code] : 0);
        return !!want && hi >= want;
      }
      return false;
    }
    return { adReaches, RATES, PER_YEAR, US_SALARY, currencyIn, unitIn, localCurrency, payRanges, postedRange, jobPayOnPage, forQuestion, currencyFor, rangeOk, CURRENCY_Q, UNIT_Q, norm };
  })();

  /** The text a pay box gets, '' when no figure is saved. */
  function payAnswer(question, p) {
    const P = normaliseProfile(p || {});
    const a = _PAY.forQuestion(question, P);
    const saved = _salary(P.expected_salary);
    // Nothing converted: your figure as you wrote it ("€75,000").
    if (a && a.why === 'your expected salary' && Number(saved.replace(/[^\d.]/g, '')) === a.value) return saved;
    return a ? String(a.value) : saved;
  }

  // A salary as the form wants it: the figure, without a currency code
  // ("GBP 75,000" or "75,000 GBP" is written 75,000).
  function _salary(v) {
    return String(v == null ? '' : v)
      .replace(/\b(?:GBP|EUR|USD|CAD|AUD|NZD|INR|CHF|SEK|NOK|DKK|PLN|SGD|AED)\b/gi, ' ')
      .replace(/\s{2,}/g, ' ').replace(/^[\s,;:/-]+|[\s,;:/-]+$/g, '').trim();
  }

  /**
   * Is this asking why the user wants the role, rather than what they
   * have done? Only the first kind can be answered from prose the user
   * has already written.
   */
  // "21 Mount Andrew Crescent, Lucan" beside a City box holding "Lucan"
  // (BambooHR, JazzHR and Paylocity, 26 Dec 2026): the street alone.
  function _streetAlone(P, o) {
    const a = String(P.address_line1 || P.address1 || P.address || '').trim();
    const city = String(P.city || '').trim();
    if (!o || !o.cityAskedApart || !city || !a.includes(',')) return a;
    const parts = a.split(/\s*,\s*/);
    while (parts.length > 1 && _lower(parts[parts.length - 1]) === _lower(city)) parts.pop();
    return parts.join(', ');
  }

  // The province an Irish county is in: BambooHR requires "Province" and has
  // no county box (DOCOsoft, 26 Dec 2026, left empty for you).
  const _IE_PROVINCE = { leinster: 'carlow dublin kildare kilkenny laois longford louth meath offaly westmeath wexford wicklow',
    munster: 'clare cork kerry limerick tipperary waterford', connacht: 'galway leitrim mayo roscommon sligo', ulster: 'cavan donegal monaghan' };
  function _irishProvince(county) {
    const c = _norm(county).replace(/\b(?:co|county)\b/g, '').trim();
    if (!c) return '';
    if (_IE_PROVINCE[c]) return c.charAt(0).toUpperCase() + c.slice(1);
    const hit = Object.keys(_IE_PROVINCE).find((k) => _IE_PROVINCE[k].split(' ').indexOf(c) !== -1);
    return hit ? hit.charAt(0).toUpperCase() + hit.slice(1) : '';
  }

  function _isMotivationQuestion(l) {
    // Naming a specific skill or tool makes it a claim, not a motivation.
    if (_skillSubject(l)) return false;
    // Anything with a factual answer of its own is not motivation, even
    // when it is phrased as an open question.
    if (/how many|how much|years? of|rate your|level of|proficien|certif|licen[sc]e|salary|compensation|notice period|start date|available/.test(l)) return false;
    // Nor is anything the extension answers AUTHORITATIVELY further down.
    // This rule runs early, so without these it wins over the rules that
    // own these fields: "Why do you require sponsorship?" came back as
    // the cover letter instead of the sponsorship answer, and so did
    // "Why are you authorized to work in the US?". Those two are the
    // polarity-critical fields this file warns about, and a cover letter
    // is not an answer to either. Relocation and travel are preferences
    // held in the profile. "Why are you leaving?" stays out because the
    // honest answer is the user's, not a marketing paragraph.
    if (/sponsor|visa|authoriz|authoris|eligib|work permit|relocat|commut|travel|criminal|convict|background check|drug|clearance|leaving/.test(l)) return false;
    // "interest in" is anchored to the job itself. Left open it would
    // swallow "what is your interest in Kubernetes", which is a claim.
    return /which (?:of (?:our|the) )?(?:\w+ )?values? .{0,40}resonat|resonates? (?:most )?with you|why (do|would|are|should) (you|we)\b|why this|why our|why us\b|why work|what (interests|attracts|excites|motivates|appeals)|what makes you|good fit|right fit|best fit|suitable for this|interest in (this|our|the) (role|position|job|company|team|opportunity|vacancy)|tell us (why|about your interest)/.test(l);
  }

  // ===================================================================
  // YES / NO QUESTIONS
  // -------------------------------------------------------------------
  // A Yes/No control can only accept "Yes" or "No". answerFor answers by
  // FIELD, which is right for a text input and useless here: "Are you able
  // to commute to this job's location?" resolves to "Dublin", no option
  // matches, the field stays empty, and the Easy Apply flow stops on it as
  // an unanswered required question. These rules answer the QUESTION.
  //
  // Two things this must never get wrong:
  //   POLARITY. "Do you require sponsorship?" and "Are you authorised to
  //   work here?" are opposites and both contain the word "work". A
  //   flipped answer is a lie told to an employer in the user's name, so
  //   sponsorship is tested first and the "without sponsorship" phrasing
  //   is inverted explicitly.
  //
  //   CLAIMS. A question about whether the user HAS a skill, a licence or
  //   a qualification is answered from the profile, never assumed. When
  //   the profile does not say, this returns '' and the flow stops and
  //   asks -- which is the correct outcome. Answering "Yes" to be helpful
  //   would be inventing a credential.
  // ===================================================================
  function _pref(v, dflt) {
    if (v === true) return 'Yes';
    if (v === false) return 'No';
    const s = String(v == null ? '' : v).trim().toLowerCase();
    if (/^(y|yes|true|1)$/.test(s)) return 'Yes';
    if (/^(n|no|false|0)$/.test(s)) return 'No';
    return dflt;
  }

  /** Does the profile evidence this skill/tool/language? */
  function _profileMentions(P, term) {
    const t = _norm(term);
    if (!t || t.length < 2) return false;
    const hay = _norm([
      Array.isArray(P.skills) ? _skillNames(P.skills).join(' ') : (P.skills || ''),
      P.summary || '', P.current_title || P.title || '',
      _languages(P).map((x) => x.label).join(' '), P.certifications || '', P.cover_letter || '',
      // The job's own tailored CV, when the form is filled for one: what
      // the employer receives, so the answers agree with it.
      P._docText || '',
    ].join(' '));
    return hay.indexOf(t) !== -1;
  }

  // The roles of "experience as X/Y" or "do you have X experience".
  // A FOLLOW-UP THAT DEPENDS ON THE QUESTION ABOVE ("If you answered yes to
  // the above question, please provide details.", "If yes, please explain",
  // "If so, please specify"). Asked on its own it has no answer, so a
  // required one stalled the step even when the answer above was No and
  // there was nothing to explain. The answer given just above decides:
  // the condition not met -> "N/A"; met -> left for you (no details are
  // ever invented). Returns '' when it is not such a follow-up.
  function _followUpCondition(label) {
    const l = String(label || '').replace(/[‘’“”"']/g, '').trim();
    const m = l.match(/^\s*if\s+(?:you\s+(?:have\s+)?(?:answered|selected|chose|chosen|ticked|checked|said|replied|responded)\s+)?(yes|no|so|applicable)\b/i)
      || l.match(/\bif\s+(?:you\s+)?(?:answered|selected|chose|ticked|checked|said)\s+(yes|no)\b.{0,40}\b(?:above|previous|prior|preceding|last)\b/i);
    if (!m) return '';
    const w = m[1].toLowerCase();
    return w === 'no' ? 'no' : 'yes';
  }
  function _currentAnswerOf(c) {
    try {
      const type = (c.type || '').toLowerCase();
      if (type === 'radio' && c.name) {
        const on = Array.prototype.find.call(_rootOf(c).querySelectorAll('input[type="radio"][name="' + escapeSelector(c.name) + '"]'), (r) => r.checked);
        return on ? String(optionTextFor(on) || on.value || '') : '';
      }
      if (type === 'checkbox') return '';
      if (c.tagName === 'SELECT') { const op = c.options[c.selectedIndex]; return op && op.value ? String(op.textContent || op.value) : ''; }
      return String(c.value || '');
    } catch (e) { return ''; }
  }
  function _followUpAnswer(el, label, controls, out) {
    const cond = _followUpCondition(label);
    if (!cond) return '';
    const list = Array.prototype.slice.call(controls || []);
    const at = list.indexOf(el);
    if (at <= 0) return '';
    const mine = String(label || '').trim().toLowerCase();
    for (let i = at - 1; i >= 0; i--) {
      const c = list[i];
      if (!c || !isVisible(c)) continue;
      const t = (c.type || '').toLowerCase();
      if (['hidden', 'file', 'submit', 'reset', 'image', 'password', 'button', 'checkbox'].includes(t)) continue;
      const q = String((t === 'radio' ? questionFor(c) : labelFor(c)) || '').trim().toLowerCase();
      if (!q || q === mine) continue;
      const a = _currentAnswerOf(c).trim();
      if (!a) return '';                      // the question above is still open: leave this one too
      const isNo = /^(?:no\b|none\b|n\/?a\b|not applicable|i do not|i don.?t|i have not|i haven.?t|never\b|decline|prefer not)/i.test(a);
      const isYes = /^(?:yes\b|i do\b|i have\b|i am\b|i will\b)/i.test(a);
      if (cond === 'yes' && isNo) return 'N/A';
      if (cond === 'no' && isYes) return 'N/A';
      // The condition is met. "If yes" after a skill or role question is
      // answered from your own CV bullets (_detailsFromCv); anything else
      // is left for you.
      if (out && cond === 'yes' && isYes) out.above = String((t === 'radio' ? questionFor(c) : labelFor(c)) || '');
      return '';
    }
    return '';
  }

  // ===================================================================
  // DETAILS FROM YOUR OWN CV (3.13.72)
  // -------------------------------------------------------------------
  // LinkedIn Easy Apply left these boxes blank (21 Dec 2026):
  //   "Describe your experience with AWS"
  //   "Briefly describe your relevant experience"
  //   "If you answered yes to the above question, please provide details"
  //     (after "Do you have experience with Kubernetes?" -> Yes)
  // JobAlchemy fills them with an AI call. Here every sentence is one of
  // your own CV bullets, word for word (keyword tags in brackets at the
  // end dropped): a skill question gets only bullets that NAME that
  // skill, a role question only bullets from a job with that title, and
  // nothing found means the box stays empty. Nothing is invented.
  // ===================================================================
  const _CV_GENERIC = new Set('experience experiences work working worked using use used tools tool technologies technology systems system platforms platform environment environments skills skill knowledge strong hands on with in of the and or a an any some solid proven relevant professional commercial practical'.split(' '));
  function _cleanBullet(b) {
    let s = String(b || '').replace(/\s+/g, ' ').trim();
    let prev;
    do { prev = s; const t = s.replace(/\s*\([^()]*\)\s*\.?\s*$/, ''); if (t.length >= 40) s = t; } while (s !== prev);
    s = s.replace(/[\s.;,]+$/, '');
    return s ? s + '.' : '';
  }
  function _cvEntries(P) {
    const out = [];
    const exp = P.professional_experience || P.professionalExperience || [];
    (Array.isArray(exp) ? exp : []).forEach((e, ei) => {
      if (!e) return;
      const bullets = Array.isArray(e.bullets) ? e.bullets : String(e.description || '').split(/\n+/);
      bullets.forEach((b, bi) => {
        const text = _cleanBullet(String(b || '').replace(/^[-•*▪◦]\s*/, ''));
        if (text) out.push({ company: String(e.company || '').trim(), title: String(e.title || '').trim(), dates: String(e.dateRange || '').trim(), text, order: ei * 100 + bi });
      });
    });
    return out;
  }
  function _mentions(text, term) {
    const t = String(term || '').trim();
    if (t.length < 2) return false;
    const esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    return new RegExp('(?:^|[^a-z0-9+#])' + esc + '(?:[^a-z0-9+#]|$)', 'i').test(String(text || ''));
  }
  const _lowerFirst = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
  function _bulletsProse(list, withRole) {
    let prev = null;
    return list.map((b) => {
      const t = b.text.replace(/\.+$/, '');
      const same = prev === b.company + '|' + b.title;
      prev = b.company + '|' + b.title;
      if (same) return 'I also ' + _lowerFirst(t) + '.';
      if (withRole && b.title) return 'As ' + b.title + (b.company ? ' at ' + b.company : '') + (b.dates ? ' (' + b.dates + ')' : '') + ', I ' + _lowerFirst(t) + '.';
      return (b.company ? 'At ' + b.company + ', I ' : 'I ') + _lowerFirst(t) + '.';
    }).join(' ');
  }
  function _fitText(text, max) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!max || t.length <= max) return t;
    let out = '';
    for (const x of t.split(/(?<=[.!?])\s+(?=[A-Z])/)) {
      if ((out ? out.length + 1 : 0) + x.length > max) break;
      out = out ? out + ' ' + x : x;
    }
    return out;                               // never half a bullet
  }
  function _boxMax(el) {
    const m = Number(el && el.maxLength);
    if (isFinite(m) && m > 0) return m;
    return el && el.tagName === 'TEXTAREA' ? 1000 : 300;
  }
  /** Bullets that name the skill, best first; [] when none does. */
  function _skillBullets(P, subject, n) {
    const entries = _cvEntries(P);
    const phrase = String(subject || '').trim();
    if (!phrase) return [];
    const tokens = phrase.split(/\s+/).filter((w) => w.length >= 2 && !_CV_GENERIC.has(w));
    const scored = entries.map((b) => {
      let s = _mentions(b.text, phrase) ? 10 : 0;
      if (!s && tokens.length > 1) for (const w of tokens) if (_mentions(b.text, w)) s += 1;
      return { b, s };
    }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.b.order - b.b.order);
    return scored.slice(0, n || 2).map((x) => x.b);
  }
  /** First bullet of each job whose title is the role asked about. */
  function _roleBullets(P, role, n) {
    const words = _norm(role).split(' ').filter((w) => w.length > 1 && !/^(a|an|the|role|roles|position|senior|junior|lead)$/.test(w));
    if (!words.length) return [];
    const seen = new Set();
    const out = [];
    for (const b of _cvEntries(P)) {
      const key = b.company + '|' + b.title;
      if (seen.has(key)) continue;
      const tt = ' ' + _norm(b.title) + ' ';
      if (words.every((w) => tt.indexOf(' ' + w.replace(/s$/, '')) !== -1)) { seen.add(key); out.push(b); }
      if (out.length >= (n || 2)) break;
    }
    return out;
  }
  function _skillOrRoleAnswer(question, P, max) {
    const l = String(question || '').toLowerCase().replace(/[^a-z0-9/ ]/g, ' ').replace(/\s+/g, ' ').trim();
    const skill = _skillSubject(l);
    if (skill) {
      const bs = _skillBullets(P, skill, 2);
      return bs.length ? _fitText(_bulletsProse(bs, false), max) : '';
    }
    const role = _roleSubject(l);
    if (role) {
      const bs = _roleBullets(P, role, 2);
      return bs.length ? _fitText(_bulletsProse(bs, true), max) : '';
    }
    return null;                              // neither: not this kind of question
  }
  /** "If yes, please provide details" after a skill/role question answered Yes. */
  function _detailsFromCv(aboveQuestion, el, P) {
    const got = _skillOrRoleAnswer(aboveQuestion, P, _boxMax(el));
    return got || '';
  }
  /**
   * A written experience question on LinkedIn (no tailored CV exists
   * there): a skill/role question from bullets that name it; a general
   * one ("Describe a time you led a team") through WrittenAnswers, as
   * the other job sites already do with the tailored CV.
   */
  function _experienceFromCv(label, el, P) {
    const W = global.WrittenAnswers;
    if (!W || !W.kindOf || W.kindOf(label) !== 'experience') return '';
    const max = _boxMax(el);
    const direct = _skillOrRoleAnswer(label, P, max);
    if (direct !== null) return direct;
    const entries = _cvEntries(P);
    if (!entries.length) return '';
    let cv = 'EXPERIENCE\n';
    let last = null;
    for (const b of entries) {
      const k = b.company + '|' + b.title;
      if (k !== last) { cv += [b.company, b.title, b.dates].join(' | ') + '\n'; last = k; }
      cv += '- ' + b.text + '\n';
    }
    try {
      const got = W.compose(label, { cv, cover: '', company: '' }, { max, required: false });
      return got && !/^\s*(?:dear|hello|hi)\b/i.test(got) ? got : '';
    } catch (e) { return ''; }
  }

  function _roleSubject(l) {
    let m = l.match(/\bexperience (?:working )?as (?:an? |the )?(.+)$/);
    if (!m) m = l.match(/^(?:do|have) you (?:have |had |got )?(?:any |some )?((?:[a-z0-9/]+ ){1,5}?)experience$/);
    if (!m) return '';
    const raw = m[1].replace(/\b(?:direct|hands on|prior|previous|professional|proven|relevant|practical|commercial|demonstrable|significant|strong|solid|real|any|some)\b/g, ' ');
    return raw.replace(/\s+/g, ' ').trim();
  }
  // The subject of "do you have experience with X" / "are you proficient
  // in X" -- what has to be checked against the profile before claiming it.
  function _skillSubject(l) {
    const m = l.match(/(?:experience (?:(?:do|have) you (?:have|had|got) )?(?:with|in|using|of)|proficien(?:t|cy) (?:with|in)|familiar with|worked with|knowledge of|skilled in|expertise (?:with|in))\s+(.+)$/);
    if (!m) return '';
    // "Have you worked with us before?" names the employer, not a skill.
    if (/worked with (?:us|(?:this|our) (?:company|organi[sz]ation|firm|business|employer|team))\b/.test(l)) return '';
    return m[1].replace(/\b(and|or|the|a|an|any|for|to|this|role|position|please|select|years?)\b/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }


  // ===================================================================
  // SPOKEN LANGUAGES, TIME ZONE, PLACES
  // ===================================================================
  const _LANG_NAMES = ['english', 'irish', 'spanish', 'german', 'french', 'italian', 'portuguese', 'dutch', 'flemish',
    'polish', 'czech', 'slovak', 'swedish', 'danish', 'norwegian', 'finnish', 'greek', 'turkish', 'arabic', 'hebrew',
    'russian', 'ukrainian', 'romanian', 'hungarian', 'bulgarian', 'croatian', 'serbian', 'lithuanian', 'latvian',
    'estonian', 'mandarin', 'cantonese', 'chinese', 'japanese', 'korean', 'hindi', 'urdu', 'bengali', 'punjabi',
    'tamil', 'telugu', 'malay', 'indonesian', 'vietnamese', 'thai', 'tagalog', 'filipino', 'swahili', 'yoruba',
    'igbo', 'hausa', 'persian', 'farsi', 'afrikaans'];
  const _langKey = (n) => (n === 'mandarin' ? 'chinese' : n === 'filipino' ? 'tagalog' : n === 'farsi' ? 'persian' : n);

  /** The languages the profile lists, each with its level if one is given. */
  function _languageLevel(P, name) {
    const x = _languages(P).find((y) => String(y.name).toLowerCase() === name);
    return x ? String(x.level || '').trim() : '';
  }
  function _languages(P) {
    const raw = P.languages != null && P.languages !== '' ? P.languages : (P.spoken_languages || '');
    const items = Array.isArray(raw) ? raw : String(raw || '').split(/[,;\n]+/);
    const out = [];
    for (const it of items) {
      let name = '', level = '';
      if (it && typeof it === 'object') {
        name = it.language || it.name || it.lang || '';
        level = it.proficiency || it.level || it.fluency || '';
      } else {
        const m = String(it || '').trim().match(/^([A-Za-z][A-Za-z ]*?)\s*(?:[(:\-–]\s*([^)]*)\)?)?$/);
        if (m) { name = m[1]; level = m[2] || ''; }
      }
      name = String(name).trim();
      if (!name) continue;
      out.push({ label: name, name: _langKey(name.toLowerCase()), level: String(level).trim().toLowerCase() });
    }
    return out;
  }
  function _languageIn(text) {
    const t = String(text || '').toLowerCase();
    for (const n of _LANG_NAMES) if (new RegExp('\\b' + n + '\\b').test(t)) return _langKey(n);
    return '';
  }

  const _TZ = {
    WET: ['IE', 'GB', 'UK', 'PT', 'IS'],
    CET: ['DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'LU', 'AT', 'CH', 'PL', 'CZ', 'SK', 'HU', 'SI', 'HR', 'SE', 'NO', 'DK', 'MT', 'RS'],
    EET: ['FI', 'EE', 'LV', 'LT', 'GR', 'CY', 'RO', 'BG', 'UA'],
  };
  function _tzOf(P) {
    const iso = _toIso(P.country || '');
    for (const k of Object.keys(_TZ)) if (_TZ[k].indexOf(iso) !== -1) return k;
    return '';
  }
  function _tzLabel(P) {
    const z = _tzOf(P);
    const city = P.city ? ' (' + _homeCity(P) + ')' : '';
    return z === 'WET' ? 'GMT' + city : z === 'CET' ? 'CET' + city : z === 'EET' ? 'EET' + city : '';
  }

  /**
   * Does the question name a place that is not where the applicant lives?
   * "Can you commute to our Dublin office?" does not for someone in Dublin;
   * "...to our London office?" does.
   */
  const _PLACE_STOP = /^(?:office|offices|the|our|this|a|an|headquarters|hq|hybrid|remote|monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekends?|yes|no|person|site|days?)$/i;
  function _namesOtherPlace(question, P) {
    const q = String(question || '');
    const mine = [P.city, _homeCity(P), P.state, P.country, _country(P)].filter(Boolean).map((x) => String(x).toLowerCase());
    const iso = countryInQuestion(question);
    if (iso && iso !== _toIso(P.country || '')) return true;
    const re = /\b(?:in|to|at|near|from|within|around)\s+(?:our\s+|the\s+)?([A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+)?)/g;
    let m;
    while ((m = re.exec(q))) {
      const place = m[1].split(/\s+/).filter((w) => !_PLACE_STOP.test(w)).join(' ');
      if (!place) continue;
      const low = place.toLowerCase();
      if (mine.some((x) => x.indexOf(low) !== -1 || low.indexOf(x) !== -1)) continue;
      return true;
    }
    return false;
  }

  // "Are you currently based in any of these countries?", "Do you live in
  // one of the following states?": Yes when the list names where you
  // live, No when a visible list does not. With no list to read, only the
  // case that cannot be wrong is answered: someone living in a country
  // with no states does not live in one of them.
  const _ASKS_RESIDENCE = /\b(?:based|live|living|reside|residing|located|resident)\b.{0,40}\b(?:(?:any|one|either) of (?:these|the following|the listed|those)|the following|these|listed)\b/;
  const _HAS_STATES = ['US', 'AU', 'IN', 'MX', 'BR', 'NG', 'MY', 'DE', 'AT', 'VE'];
  function _residenceAnswer(question, P) {
    const text = String(question || '');
    const home = _toIso(P.country || _country(P) || '');
    if (!home) return '';
    const flat = (s) => ' ' + String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
    const qEnd = text.indexOf('?');
    const asked = qEnd === -1 ? text : text.slice(0, qEnd);
    const tail = qEnd === -1 ? '' : text.slice(qEnd + 1);
    const all = flat(text), list = flat(tail);
    const asksStates = /\b(?:states?|provinces?|territor(?:y|ies))\b/i.test(asked);
    if (asksStates) {
      // Your own state named in the list.
      const state = String(P.state || '').trim();
      if (state && _HAS_STATES.indexOf(home) !== -1 && list.indexOf(flat(state)) !== -1) return 'Yes';
      if (_HAS_STATES.indexOf(home) === -1) return 'No';
      return state && list.trim() ? 'No' : '';
    }
    const names = [ISO2_NAMES[home]]
      .concat(Object.keys(_NAME_ALIASES).filter((k) => _NAME_ALIASES[k] === home))
      .concat(home === 'GB' ? ['UK'] : [])
      .filter(Boolean).map(flat);
    if (names.some((n) => all.indexOf(n) !== -1)) return 'Yes';
    if ((_EEA.indexOf(home) !== -1 || home === 'GB') && / (?:europe|european union|eu|eea|emea) /.test(list)) return 'Yes';
    // A visible list: one known place, or something that reads as a list.
    let known = 0;
    for (const iso of Object.keys(ISO2_NAMES)) if (list.indexOf(flat(ISO2_NAMES[iso])) !== -1) known++;
    const listed = known > 0 || (tail.match(/[,;\n•]/g) || []).length >= 2;
    return listed ? 'No' : '';
  }

  /** "Are you 18 or older?": the profile's answer, or what its history shows. */
  function _adult(P, age) {
    const flag = age > 18 ? (P.over_21 != null ? P.over_21 : '') : (P.over_18 != null ? P.over_18 : (P.is_over_18 != null ? P.is_over_18 : P.age_18_or_over));
    const v = _pref(flag, '');
    if (v) return v;
    const years = _totalYears(P);
    const career = (years != null && years >= 1) || !!P.current_company;
    if (age <= 18 && (P.degree || P.school || career)) return 'Yes';
    if (age <= 21 && (P.degree || (years != null && years >= 3))) return 'Yes';
    return '';
  }

  // ===================================================================
  // YES IS ONLY SAID FOR WHAT YOUR OWN CV SHOWS (Max, 26 Dec 2026)
  // -------------------------------------------------------------------
  // "Do you have hands-on experience with SIEM and EDR/XDR technologies?"
  // and "...at least 5 years as a Sales Engineer?" (BlueVoyant on JazzHR)
  // were answered Yes from a default, with neither on the CV. Now the thing
  // asked about is looked up in the profile: your roles, bullets, skills,
  // projects, education and certifications. There: Yes. Not there: the
  // question is left for you, never a No on your behalf. The tailored CV is
  // not evidence, because it carries the ad's own words. "How many years"
  // boxes keep their default (Max, 21 Dec 2026).
  // ===================================================================
  const _CLAIM_FILLER = new Set(('experience experiences experienced work works working worked use uses used using utilising utilizing usage tool tools tooling technology technologies'
    + ' system systems platform platforms environment environments skill skills knowledge strong solid proven relevant professional commercial practical hands on with in of the and or a an any some'
    + ' etc other others similarly equivalent comparable direct prior previous previously good excellent deep extensive demonstrable demonstrated significant real world day to daily basis both either all one more'
    + ' production software solution solutions product products application applications service services technical industry standard modern common popular framework frameworks library libraries language languages'
    + ' programming scripting concepts concept principles practices practice methodologies methodology techniques at for from by is are be your you this that these those following least role roles position capacity setting settings'
    + ' building developing creating writing implementing fast paced team teams large scale scalable complex enterprise level advanced high quality end new multiple various different as minimum years year plus').split(' '));
  const _claimNorm = (s) => _norm(String(s || '').replace(/\bC\+\+/gi, ' cpp ').replace(/\b([CF])#/gi, ' $1sharp ').replace(/(^|[^\w])\.NET\b/gi, '$1 dotnet ')
    .replace(/\b(node|react|vue|next|nuxt|angular|express)\.?js\b/gi, '$1js').replace(/\bCI\s*\/\s*CD\b/gi, 'cicd'))
    .replace(/\b(node|vue|next|nuxt|express) js\b/g, '$1js').replace(/\b(react|angular)js\b/g, '$1')
    .replace(/is(e|ed|es|ing|ation|ations)\b/g, 'iz$1').replace(/modell/g, 'model').replace(/\bpresales?\b/g, 'pre sales').replace(/\bpre sale\b/g, 'pre sales');
  // One thing under two names. Left: how a form writes it; right: what counts.
  const _CLAIM_SAME = [
    [/^(?:public )?cloud(?: computing| infrastructure| native| technolog\w+| providers?| architecture)?$/, /\b(?:aws|amazon web services|azure|google cloud|gcp)\b/],
    [/^(?:aws|amazon web services)(?: cloud)?$/, /\b(?:aws|amazon web services)\b/],
    [/^(?:gcp|google cloud(?: platform)?)$/, /\b(?:gcp|google cloud)\b/],
    [/^(?:microsoft |ms )?azure(?: cloud)?$/, /\bazure\b/],
    [/^(?:kubernetes|k8s)$/, /\b(?:kubernetes|k8s|eks|aks|gke)\b/],
    [/^(?:containers?|containeriz\w+)(?: orchestration)?$/, /\b(?:docker|kubernetes|eks)\b/],
    [/^(?:infrastructure (?:as )?code|iac)$/, /\b(?:terraform|cloudformation|pulumi|bicep)\b/],
    [/^devops$/, /\b(?:devops|cicd|terraform|github actions|argocd)\b/],
    [/^(?:cicd|continuous integration|continuous delivery|continuous deployment)(?: pipelines?)?$/, /\b(?:cicd|jenkins|github actions|gitlab ci|argocd)\b/],
    [/^(?:git|github|version control|source control)$/, /\b(?:git|github|gitlab)\b/],
    [/^(?:rest|restful|apis?|rest(?:ful)? apis?|api (?:design|development|integrations?))$/, /\b(?:apis?|fastapi|graphql)\b/],
    [/^(?:relational )?(?:databases?|rdbms)$/, /\b(?:sql|postgres\w*|mysql|mongodb)\b/],
    [/^nosql(?: databases?)?$/, /\b(?:nosql|mongodb|dynamodb|cassandra|redis)\b/],
    [/^(?:apache )?(?:spark|pyspark)$/, /\b(?:spark|pyspark)\b/],
    [/^(?:apache )?(?:airflow|kafka)$/, null],
    [/^(?:postgres|postgresql)$/, /\bpostgres\w*\b/],
    [/^big data$/, /\b(?:big data|spark|pyspark|hadoop)\b/],
    [/^(?:data|etl|elt)(?: \w+)? pipelines?$|^etl$|^data engineering$/, /\b(?:etl|elt|airflow|pyspark|data engineer\w*)\b/],
    [/^data (?:analysis|analytics)$|^analytics$/, /\b(?:data analyst|data analysis|analytics)\b/],
    [/^(?:development|engineering|coding|programming)$/, /\b(?:engineer|developer)\b/],
    [/^(?:monitoring|observability)(?: monitoring| observability)?$/, /\b(?:prometheus|grafana|datadog|observability)\b/],
    [/^(?:ai|artificial intelligence)$/, /\b(?:ai|artificial intelligence|machine learning)\b/],
    [/^(?:ml|machine learning)(?: models?)?$/, /\b(?:ml|machine learning)\b/],
    [/^(?:ai ml|ml ai)$/, /\bmachine learning\b/],
    [/^(?:nlp|natural language processing)$/, /\b(?:nlp|natural language processing)\b/],
    [/^(?:llms?|large models?|generative ai|gen ?ai)(?: llms?| models?)?$/, /\b(?:llms?|retrieval augmented generation|generative ai)\b/],
    [/^(?:rag|retrieval augmented generation)$/, /\b(?:rag|retrieval augmented generation)\b/],
    [/^(?:automated |unit |test )?(?:testing|tests|automation testing|test automation)$/, /\b(?:pytest|automated tests?|test coverage|unit tests?)\b/],
    [/^(?:agile|scrum)(?: (?:agile|scrum|delivery|development|ceremonies))?$/, /\b(?:agile|scrum)\b/],
    [/^stakeholders?(?: (?:management|engagement|communication))?$/, /\bstakeholders?\b/],
    [/^(?:mentoring|coaching)(?: \w+)?$/, /\bmentor\w*\b/],
    [/^(?:leadership|technical leadership|tech lead\w*)$/, /\b(?:leadership|technical lead)\b/],
    [/^(?:customer|client)(?: customer| client)? facing$/, /\b(?:clients?|customers?) (?:facing|ctos?)\b/],
    [/^sales$/, /\bsales (?:targets?|quotas?|representative|executive|manager|team lead)\b|\bsold\b/],
    [/^pre sales(?: (?:design|support|engineering|consulting|consultancy|architecture|activit\w+))*$/, /\bpre sales\b/],
  ];
  const _claimCache = new WeakMap();
  /** Each role line, bullet, skill, project and certificate of the profile, on its own. */
  function _claimEvidence(P) {
    if (P && typeof P === 'object' && _claimCache.has(P)) return _claimCache.get(P);
    const raw = [], titles = [];
    const add = (v) => {
      if (v == null || v === '' || typeof v === 'boolean') return;
      if (Array.isArray(v)) { v.forEach(add); return; }
      if (typeof v === 'object') {
        for (const k of Object.keys(v)) if (!/^id$|date|url|location|years?$|category|employment|company|employer|school|institution|issuer|level|proficiency/i.test(k)) add(v[k]);
        return;
      }
      String(v).split(/\n+|(?<=[a-z\d)])\.\s+(?=[A-Z])/).forEach((x) => { if (x.trim()) raw.push(x); });
    };
    const exp = P.professional_experience || P.professionalExperience || P.work_experience || P.workExperience || [];
    (Array.isArray(exp) ? exp : []).forEach((e) => { if (e && typeof e === 'object') titles.push(e.title || e.role || e.position || e.job_title || ''); });
    titles.push(P.current_title || P.title || '');
    add(exp);
    for (const k of ['skills', 'technical_skills', 'soft_skills', 'summary', 'headline', 'base_cv', 'achievements', 'certifications', 'education', 'current_title', 'title', 'field_of_study', 'major']) {
      add(k === 'skills' && typeof P[k] === 'string' ? P[k].split(/[,;\n|]/) : P[k]);
    }
    add(P.relevant_projects || P.relevantProjects || P.projects);
    const out = { raw, lines: raw.map((x) => ' ' + _claimNorm(x) + ' '), titles: titles.filter(Boolean).map((x) => ' ' + _claimNorm(x) + ' ') };
    if (P && typeof P === 'object') _claimCache.set(P, out);
    return out;
  }
  const _claimWords = (s) => _claimNorm(s).split(' ').filter((w) => w && !/^\d+$/.test(w) && !_CLAIM_FILLER.has(w));
  const _claimHas = (line, w) => {
    const st = w.length > 4 ? w.replace(/(?:ies|es|s|ing)$/, '') : w.length > 3 ? w.replace(/s$/, '') : w;
    return new RegExp(' ' + st + (st.length > 3 ? '(?:s|es|ies|y|ing|e|ed)?' : 's?') + ' ').test(line);
  };
  const _JOB_NOUN = /\b(?:engineer|architect|manager|analyst|developer|consultant|designer|administrator|scientist|director|officer|specialist|technician|recruiter|accountant|lead|owner|coordinator|executive|representative|advisor|tester|programmer|intern)s?$/;
  /** One named thing: true / false, or null when nothing is named. */
  function _claimAtom(text, P, asRole) {
    const ev = _claimEvidence(P);
    const words = _claimWords(text);
    if (!words.length) {
      // "programming", "software engineering" are the job itself.
      const n = _claimNorm(text);
      if (/\b(?:programming|scripting|software)\b/.test(n) && /\b(?:programming|scripting|engineering|development)\b/.test(n)) return ev.titles.some((t) => /engineer|developer|programmer/.test(t)) || ev.lines.some((x) => / (?:python|java|sql|javascript|typescript|csharp|cpp) /.test(x));
      return null;
    }
    // A job name ("Sales Engineer", "Solutions Architect") is a title you
    // held, never a word in a bullet about someone else.
    const full = _claimNorm(text).replace(/^(?:an?|the) /, '').replace(/ (?:role|position|capacity)$/, '');
    if (asRole && _JOB_NOUN.test(full)) {
      const want = full.split(' ').filter((w) => !/^(?:a|an|the|senior|junior|lead|principal|staff|as|equivalent|similar)$/.test(w));
      return ev.titles.some((t) => want.length && want.every((w) => _claimHas(t, w)));
    }
    const phrase = words.join(' ');
    for (const [ask, shows] of _CLAIM_SAME) if (shows && ask.test(phrase)) return ev.lines.some((x) => shows.test(x));
    if (phrase === 'go' || phrase === 'golang') return ev.raw.some((x) => /\bGo\b(?!\s+live)|\bgolang\b/.test(x));
    return ev.lines.some((x) => words.every((w) => _claimHas(x, w)));
  }
  /** "A, B or C": one is enough. "A, B and C": all. "A/B": either name. */
  function _claimList(text, P, any, asRole) {
    const t = String(text || '').replace(/\bCI\s*\/\s*CD\b/gi, 'CICD').replace(/\band\s*\/\s*or\b/gi, ' or ').replace(/\s+/g, ' ').trim();
    const fold = (xs, one) => { const v = xs.filter((x) => x !== null); return !v.length ? null : one ? v.some(Boolean) : v.every(Boolean); };
    const either = any || /\bor\b/i.test(t);
    return fold(t.split(either ? /\s*(?:,|;|\bor\b)\s*/i : /\s*(?:,|;|&|\band\b)\s*/i).map((g) =>
      fold(g.split(either && !any ? /\s*(?:&|\band\b)\s*/i : any ? /\s*(?:&|\band\b)\s*/i : /$^/).map((a) =>
        fold(a.split('/').map((x) => _claimAtom(x, P, asRole)), true)), any)), either);
  }
  /** What a yes/no question says you have done: { text, role } or null. */
  function _claimIn(question) {
    const q = _coreQuestion(question).replace(/[\u2018\u2019]/g, "'").replace(/\?.*$/, '').replace(/[\s*.:]+$/, '');
    if (/\bworked with (?:us|(?:this|our) (?:company|organi[sz]ation|firm|business|employer|team))\b/i.test(q)) return null;
    let m = /\bexperienc(?:e|ed)\s+(?:(?:working|serving|acting|employed)\s+)?as\s+(.+)$/i.exec(q);
    if (m) return { text: m[1], role: true };
    m = /(?:\bexperienc(?:e|ed)\s+(?:(?:do|have) you (?:have|had|got)\s+)?(?:working\s+)?(?:with|in|using|of|on|across)|\bproficien(?:t|cy)\s+(?:with|in)|\bfamiliar(?:ity)?\s+with|\bworked\s+with|\bknowledge\s+of|\bskilled\s+in|\bexpertise\s+(?:with|in))\s+(.+)$/i.exec(q);
    if (m) return { text: m[1], role: false };
    m = /\bexperience\s+((?:[a-z]+ing)\b.+)$/i.exec(q);
    if (m) return { text: m[1], role: false };
    // "5+ years of Kubernetes experience", "Do you have pre-sales experience"
    m = /\byears?'?\s+(?:of\s+)?(.+?)\s+experience$/i.exec(q) || /^(?:do|have) you (?:have |had |got )?(?:any |some )?(.+?)\s+experience$/i.exec(q);
    if (m && !/\byears?\b|\d/.test(m[1])) return { text: m[1], role: false };
    m = /\byears?'?\s+(?:working\s+)?as\s+(.+)$/i.exec(q);
    return m ? { text: m[1], role: true } : null;
  }
  /**
   * Does your own CV show what the question says you have done?
   * true / false; null when it names nothing that can be looked up.
   */
  function claimBacked(question, p) {
    const c = _claimIn(question);
    if (!c) return null;
    const P = normaliseProfile(p || {});
    const EX = /(?:\bsuch as|\be\.?\s?g\.?,?|\bfor example,?|\bfor instance,?|\blike)\s+(.+)$/i;
    let t = c.text, examples = '';
    // "(such as Sentinel, Defender or Purview)": the named ones decide.
    t = t.replace(/\(([^()]*)\)/g, (all, inner) => { const e = EX.exec(inner); if (e && !examples) examples = e[1]; return ' '; });
    const e = EX.exec(t);
    if (e) { if (!examples) examples = e[1]; t = t.slice(0, e.index); }
    if (examples) { const got = _claimList(examples.replace(/\s+(?:in|within|for|at|on|to)\s+(?:an?|the|your|our)\s+.*$/i, ''), P, true, c.role); if (got !== null) return got; }
    // "SIEM in production environments": the setting is looked up too, word
    // by word, so a named tool or trade in it is never skipped.
    const cut = /\s+(?:in|within|across|for|at|on|during|through|while|when|where|that|which|who|from|to)\s+/i;
    const at = cut.exec(t);
    let head = at ? t.slice(0, at.index) : t, rest = at ? t.slice(at.index + at[0].length) : '';
    const own = _claimList(head, P, false, c.role);
    if (own === false) return false;
    if (!rest) return own;
    const around = _claimWords(rest.replace(cut, ' '));
    const ev = _claimEvidence(P);
    if (own === null) return around.length ? _claimList(rest.replace(new RegExp(cut.source, 'gi'), ' '), P, false, c.role) : null;
    return around.every((w) => ev.lines.some((x) => _claimHas(x, w)));
  }
  /**
   * An answer saved for one skill is not the answer for another: "...with
   * Kafka in production?" and "...with Salesforce in production?" share most
   * of their words. True when both ask about the same thing, or neither
   * names one.
   */
  function sameClaim(a, b) {
    const of = (q) => { const c = _claimIn(q); return c ? _claimWords(c.text).sort().join(' ') : ''; };
    return of(a) === of(b);
  }

  // Your own answer, 29 Dec 2026: you are not bound by any confidentiality, patent, non-compete or
  // similar agreement. 'held' = the question asks whether you are bound by one, 'free' = whether you
  // are free of them, '' = anything else (being asked to SIGN one is another question).
  function agreementAsks(question) {
    const q = String(question || '').toLowerCase().replace(/[\u2019']/g, '').replace(/[^a-z0-9?]+/g, ' ').trim();
    if (!q || /^if\b/.test(q)) return '';
    const strong = /\bnon ?(compet\w*|solicit\w*)\b|\brestrictive covenants?\b|\bgarden leave\b|\bpost ?employment (restriction|obligation|covenant)s?\b/.test(q);
    const paper = /\b(agreements?|clauses?|covenants?|undertakings?|obligations?|contracts?|restrictions?|ndas?)\b/.test(q);
    const topic = /\b(ndas?|non ?disclosure|confidentiality|secrecy|trade secrets?|patents?|inventions?|intellectual property)\b/.test(q);
    const limits = paper && /\b((current|former|previous|past|prior|another|other|any|third) (or (current|former|previous|past|prior) )?(employers?|compan(y|ies)|organi[sz]ations?|part(y|ies)))\b/.test(q) &&
      /\b(restrict|prevent|limit|prohibit|impair|interfere|affect|conflict)(s|ed|ing)?\b/.test(q);
    if (!strong && !(topic && paper) && !limits) return '';
    if (/\b(sponsor\w*|visas?|work permit|right to work|authori[sz]\w*|experience|experienced|familiar\w*|knowledge|relatives?|holidays?|vacations?|exclude|prior inventions?)\b/.test(q)) return '';
    if (/\b(free (from|of)|not (currently |presently )?(bound|subject|(a )?party|restricted|under)|do not have any)\b/.test(q)) return /\bor (are |am )?not\b/.test(q) ? '' : 'free';
    if (/\b(willing|willingness|prepared|happy|comfortable|agree|consent|acknowledge|understand|have (you )?read|accept|able to sign|required to sign|sign (a|an|our|the|this))\b|^(would|will|can|could) you\b/.test(q)) return '';
    return /\b(bound|subject to|part(y|ies) to|signed|agreed to|entered into|under|restricted|restrict you|have|hold|covered by|obligated|obliged)\b/.test(q) ? 'held' : '';
  }
  function agreementAnswer(question, P) {
    const k = agreementAsks(question);
    if (!k) return '';
    const own = _pref(P.non_compete, 'No');
    return k === 'held' ? own : own === 'No' ? 'Yes' : own === 'Yes' ? 'No' : '';
  }
  function yesNoFor(question, p) {
    const P = normaliseProfile(p);
    const l = _coreQuestion(question).toLowerCase().replace(/[^a-z0-9/ ]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!l) return '';
    // Your own saved answer always wins.
    const saved = _pref(_savedAnswer(P, question), '');
    if (saved) return saved;
    if (yoursAlone(question)) return '';
    { const a = agreementAnswer(question, P); if (a) return a; }
    // ANALOG DEVICES ON WORKDAY (25 Dec 2026), three required questions left
    // blank:
    // "Are you less than 65 years old?": Yes while your career is shorter
    // than 40 years (or your date of birth says so).
    if (/\b(?:less than|under|younger than|below) (?:the age of )?6[0-9]\b|\b6[0-9] (?:years )?(?:or (?:younger|under)|and under)\b/.test(l)) {
      const lim = +((l.match(/\b(6[0-9])\b/) || [])[1] || 65);
      const dob = String(P.date_of_birth || P.dob || '');
      const y = +((dob.match(/\b(19|20)\d{2}\b/) || [])[0] || 0);
      if (y) return new Date().getFullYear() - y < lim ? 'Yes' : 'No';
      const years = _totalYears(P);
      return years != null && years < 40 ? 'Yes' : '';
    }
    // "Are you any of the following: US Citizen, Permanent resident of the
    // United States (Green Card), or, Protected person under 8 USC
    // 1324b(a)(3)?": export control asks about US citizenship or a green
    // card, not the right to work there. No unless your profile says you are
    // a US citizen or hold a green card.
    if (/\bus citizen|\bu s citizen|united states citizen|citizen of the united states|green card|1324b|protected (?:person|individual)/.test(l)
        && /citizen|green card|permanent resident/.test(l) && !/\b(?:cuba|iran|north korea|syria)\b/.test(l)) {
      if (_nations(P).indexOf('US') !== -1) return 'Yes';
      const mine = _norm([P.citizenship, P.nationality, P.green_card, P.us_status].filter(Boolean).join(' '));
      if (/\b(?:us|u s|usa|united states|american|green card|permanent resident)\b/.test(mine)) return 'Yes';
      return P.citizenship || P.nationality ? 'No' : '';
    }
    // "Do you have any commitments to another organization that might affect
    // your employment with Analog Devices?": No (your notice period is
    // answered where it is asked).
    if (/\b(?:commitments?|obligations?)\b.{0,30}\b(?:another|other|any other|a different) (?:organi[sz]ation|company|employer)\b.{0,60}\b(?:affect|impact|interfere|conflict|limit)/.test(l)) return _pref(P.other_commitments, 'No');
    // "Do you have any planned holidays, travel, or other commitments over the
    // next 6 weeks that might clash with interview scheduling?" (Zinc on
    // Pinpoint, 26 Dec 2026) was answered Yes. No unless you said otherwise.
    if (/^(?:do|will|did) you have\b/.test(l) && /\b(?:holidays?|vacations?|travel|leave|commitments?|time off|trips?)\b.{0,140}\b(?:clash|conflict|interfere|affect|impact|prevent)/.test(l)) return _pref(P.planned_time_off, 'No');
    // "Are you happy with the salary for this role?": Yes when the ad's own
    // range reaches the pay you ask for; otherwise the question is yours.
    if (/\b(?:happy|ok|okay|comfortable|satisfied|content)\b.{0,30}\b(?:with|about)\b.{0,40}\b(?:salary|compensation|pay|package|remuneration)\b/.test(l) && _PAY.adReaches(P)) return 'Yes';
    // A remote job's basics: "Do you have consistent internet access?",
    // "…access to power/electricity?", "…phone/mobile/cellular access"
    // (JumpCloud on Lever, 24 Dec 2026, all left blank). Yes, unless your
    // profile says otherwise.
    if (/^(?:do|will) you (?:have|currently have)\b/.test(l) && /\b(?:internet|broadband|wi ?fi|power|electricity|phone|mobile|cellular|computer|laptop)\b/.test(l)
        && /\b(?:access|connection|connectivity|reliable|consistent|stable)\b/.test(l) && !/\b(?:own|provide your own|company)\b.{0,20}\b(?:equipment|vehicle|car)\b|\bvehicle|\bcar\b/.test(l)) {
      return _pref(P.remote_setup, 'Yes');
    }
    // "Will you require a reasonable accommodation to complete the hiring
    // process, which may include in-person interviews?" was read as working
    // in person and answered Yes (Match Group, 24 Dec 2026).
    if (/\b(?:require|need|request)\w*\b.{0,30}\b(?:accommodations?|adjustments?)\b|\bare there any (?:reasonable )?(?:accommodations?|adjustments?)\b.{0,40}\b(?:provide|make|need)\b/.test(l) && !/essential|with or without/.test(l)) return _pref(P.needs_accommodation, /^yes/i.test(String(P.disability || '')) ? '' : 'No');
    // "Are you an EU citizen?"
    if (/^are you an? (?:eu|eea|european)(?: ?\/ ?eea)?(?: union)? (?:citizen|national)\b/.test(l)) {
      const codes = _citizenshipCodes(P);
      if (codes.some((c) => _EEA.indexOf(c) !== -1)) return 'Yes';
      return codes.length && !/\bor\b/.test(l) ? 'No' : '';
    }
    // "Are you a U.S. Citizen?" (LufCo on Breezy, 24 Dec 2026, left blank):
    // from the citizenship on your profile, and never guessed without one.
    {
      const m = l.match(/\bare you (?:currently )?an? ((?:[a-z]+ ){1,3})citizen\b(.*)$/)
        || (_nations(P).length ? l.match(/^are you (?:currently )?an? ((?:[a-z]+ ){1,3})national\b(.*)$/) : null);
      let c = m && !/\b(?:dual|senior|eu|eea|european)\b/.test(m[1]) ? countryInQuestion(m[1]) : '';
      // "Are you an Irish citizen?", "Are you a citizen of France?": from the
      // countries you are a citizen of, never from the whole EU.
      const own = _nations(P);
      if (own.length) {
        if (/^are you (?:currently )?(?:considered )?an? (?:us|u s|united states) person\b/.test(l) && own.indexOf('US') !== -1) return 'Yes';
        const of = l.match(/^are you (?:currently )?(?:an? )?(?:citizen|national) of (?:the )?((?:[a-z]+ ?){1,3})$/)
          || l.match(/^do you (?:currently )?(?:hold|have) (?:an? )?((?:[a-z]+ ){1,3})(?:citizenship|nationality|passport)$/);
        // "Are you a UK or Irish citizen?": either one will do.
        if (m && /\bor\b/.test(m[1]) && _citizenshipCodes({ citizenship: m[1] }).some((x) => own.indexOf(x) !== -1)) return 'Yes';
        const asked = (m && !/\b(?:dual|senior|eu|eea|european)\b/.test(m[1]) && _citizenshipCodes({ citizenship: m[1] })[0]) || c || (of && (_citizenshipCodes({ citizenship: of[1] })[0] || countryInQuestion(of[1]))) || '';
        if (asked && asked !== 'EU') {
          if (own.indexOf(asked === 'UK' ? 'GB' : asked) !== -1) return 'Yes';
          return m && /\bor\b/.test(m[2]) ? '' : 'No';
        }
      }
      const codes = c ? _citizenshipCodes(P) : [];
      if (codes.length) {
        if (codes.indexOf(c) !== -1) return 'Yes';
        return !/\bor\b/.test(m[2]) || authorisedForQuestion(m[1], P) === 'No' ? 'No' : '';
      }
    }
    // "Would you like to be considered for other positions?" (ClearCompany).
    if (/^would you like to be considered for (?:any )?(?:other|future|additional|similar) (?:positions?|roles?|jobs?|openings?|opportunities)\b/.test(l)) return 'Yes';
    // "Do you have a notice period at your current job?"
    if (/^do you (?:currently )?have (?:a|any) notice period\b/.test(l) && P.notice_period) {
      const d = _days(P.notice_period);
      return d == null ? '' : (d > 0 ? 'Yes' : 'No');
    }
    // "Are you based / do you live in Latin America?" (ioet on Teamtailor).
    {
      const m = l.match(/\b(?:based|located|living|live|reside|residing)\b.{0,4}\bin (?:the )?(latin america|latam|south america|central america|north america|asia|apac|africa|middle east|mena)\b/);
      const at = _toIso(P.country || '');
      if (m && at && !/relocat|willing|\bmove\b/.test(l)) {
        if (_EEA.indexOf(at) !== -1 || at === 'GB' || at === 'CH') return 'No';
        if (at === 'US' || at === 'CA') return m[1] === 'north america' ? 'Yes' : 'No';
      }
    }
    // "Do you currently work for Gopuff?", "Are you an employee of Lyra?"
    {
      const m = String(question).match(/^\s*(?:do you (?:currently |presently )?work (?:for|at)|are you (?:currently |presently )?an? (?:current )?employee of)\s+([A-Z][\w&.-]*)/);
      const co = m ? _norm(m[1]) : '';
      const exp = P.professional_experience || P.professionalExperience || [];
      if (co && _norm(P._company || '').indexOf(co) === 0 && Array.isArray(exp) && exp.length) return exp.some((j) => sameEmployer((j && (j.company || j.employer)) || '', co)) ? 'Yes' : 'No';
    }
    // Where you LIVE, asked together with the commute: "Are you located in
    // the tri-state area and able to commute into the NYC office?" was Yes
    // for someone in Dublin (Ro, 24 Dec 2026).
    {
      const home = _toIso(P.country || '');
      const where = countryInQuestion(question) || jobCountry(P._jobLocation || '');
      if (home && /\bare you (?:currently |presently )?(?:located|based|living) (?:in|within|near)\b/.test(l) && /\b(?:and|to) (?:able|can|commut|work)/.test(l) && !/\bor\b.{0,40}\b(?:relocat|move|willing|able|commut)/.test(l) && where && where !== home && where !== 'EU') return 'No';
      if (/\blive in the (?:city|town) where (?:this|the) (?:role|job|position)\b/.test(l) && P.city && P._jobLocation) return _namesHome(P._jobLocation, P) ? 'Yes' : 'No';
      if (home && /^are you (?:currently )?(?:based|located|living) in an? eu\b.{0,20}\btime ?zone\b/.test(l)) return _EEA.indexOf(home) !== -1 || home === 'GB' || home === 'CH' ? 'Yes' : '';
      if (home && /^are you (?:currently )?(?:a resident of|based in|located in|living in) (?:the )?(?:nyc|new york|bay area|san francisco|california|greater toronto|asia|apac)\b/.test(l) && !/\bor\b|relocat/i.test(String(question))) {
        const at = /asia|apac/.test(l) ? null : (/toronto/.test(l) ? 'CA' : 'US');
        if (at) return home === at ? '' : 'No';
        return _EEA.indexOf(home) !== -1 || ['GB', 'CH', 'US', 'CA'].indexOf(home) !== -1 ? 'No' : '';
      }
    }
    // "Do you have a Juris Doctor (JD) degree?" was Yes for any degree
    // (Coinbase, 23 Dec 2026): Yes only when your education names a law one.
    if (/\bjuris doctor\b|\bj ?d degree\b|\blaw degree\b/.test(l)) {
      const ed = _norm(JSON.stringify([P.education || '', P.degree || '', P.field_of_study || '']));
      return /\bjuris\b|\bllb\b|\bllm\b|\blaws?\b/.test(ed) ? 'Yes' : (P.degree || (Array.isArray(P.education) && P.education.length) ? 'No' : '');
    }
    // "Are you currently still employed with this company?" (Squarespace).
    if (/\b(?:still|currently) (?:still )?(?:employed|working) (?:with|by|at|for) (?:this|that) (?:company|employer|organi[sz]ation)\b/.test(l)) {
      const st = _pref(P.currently_employed, '');
      if (st) return st;
      const exp = P.professional_experience || P.professionalExperience || [];
      const j = Array.isArray(exp) ? exp[0] : null;
      if (!j) return '';
      const when = [j.dates, j.end_date, j.endDate, j.end, j.duration, j.period].filter(Boolean).join(' ');
      if (j.current === true || j.is_current === true || /\b(?:present|current|now|ongoing|to date)\b/i.test(when)) return 'Yes';
      return /\d{4}/.test(String(j.end_date || j.endDate || j.end || '')) ? 'No' : '';
    }
    // "Will you require the support of HubSpot to maintain that
    // authorization?", "...our assistance with work authorization?": the
    // sponsorship question without the word (US jobs got No).
    if (/\b(?:require|need)\b.{0,60}\b(?:support|assistance|help)\b.{0,60}\bauthori[sz]ation\b/.test(l) && !/sponsor|visa/.test(l)) {
      const ok = authorisedForQuestion(question, P);
      return ok ? (ok === 'Yes' ? 'No' : 'Yes') : (countryInQuestion(question) ? '' : _pref(P.sponsorship_required, ''));
    }
    // "Are you willing to relocate to Dublin?" when Dublin is home.
    if (/\brelocat\w*\b/.test(l) && P.city && [P.city, _homeCity(P)].some((c) => _lower(c).length > 2 && l.indexOf('to ' + _lower(c)) !== -1) && !/\b(?:from|outside)\b/.test(l)) return 'Yes';
    // "Have you been employed, or otherwise engaged, by an Asana entity in the past?"
    if (/^have you (?:ever |previously )?been employed\b.{0,40}\bby an? [a-z0-9 ]{2,30}(?:entity|affiliate|subsidiary)\b/.test(l)) {
      const st = _pref(P.worked_here_before, '');
      if (st) return st;
      const co = _norm(P._company || '');
      const exp = P.professional_experience || P.professionalExperience || [];
      return co && Array.isArray(exp) && exp.some((j) => sameEmployer((j && (j.company || j.employer)) || '', co) || _norm((j && (j.company || j.employer)) || '').indexOf(co) !== -1) ? 'Yes' : 'No';
    }
    // "Are you also a citizen of another country?", "...of more than one
    // country?", "Do you hold dual citizenship?" (NGC on Workday, 9 Dec
    // 2026: left empty). No, unless the profile names a second one.
    if (/\bcitizen(?:ship)? of (?:another|any other|more than one|other|a second|multiple)\b|\b(?:dual|second|additional|multiple|other) (?:citizenship|nationality|citizen|national)\b|\b(?:more than one|two or more|multiple) (?:citizenships?|nationalit(?:y|ies)|passports?)\b/.test(l)) {
      const extra = P.additional_citizenship || P.second_citizenship || P.dual_citizenship || '';
      return _nations(P).length > 1 || (extra && !/^(?:no|none|n\/?a|false)$/i.test(String(extra))) ? 'Yes' : 'No';
    }
    // "The range for this role is $150,000 - $190,000. Is that acceptable?"
    // Yes: your answer sits at the bottom of that range (8 Dec 2026).
    if (_PAY.rangeOk(question, P)) return 'Yes';

    // EXPORT CONTROL (before residence: "resident of Iran, Cuba..." is no
    // question about where you live; Workday, 6 Dec 2026):
    // "Are you a citizen, national or permanent resident of
    // Cuba, Iran, North Korea, Syria, or the Crimea, DNR or LNR regions of
    // Ukraine?" (Salesforce on Workday, SmartRecruiters). No, unless your
    // citizenship or country is one of them.
    if (/\b(?:cuba|iran|north korea|syria|crimea|donetsk|luhansk|dnr|lnr|sanctioned (?:country|countries))\b/.test(l)
        && /citizen|national|resident|residency|reside|live|born/.test(l)) {
      const mine = _norm([P.citizenship, P.nationality, P.country, P.state].filter(Boolean).join(' '));
      return /\b(?:cuba|cuban|iran|iranian|north korea|syria|syrian|crimea|donetsk|luhansk|dprk)\b/.test(mine) ? '' : 'No';
    }
    // YOUR EMPLOYER'S TIES TO THE HIRING COMPANY (Dell on Oracle, 6 Dec
    // 2026): "Is your current employer a reseller of Dell?", "...has a
    // relationship with Dell involving the delivery of services?", "Are
    // Dell personnel on site at your employer's facilities?". The last
    // one read as a question about working on site and was answered Yes.
    // No, unless the hiring company is in your own work history (then it
    // is yours to answer).
    if (/\b(?:your|my) (?:current |present |previous |past |former )?employer\b/.test(l)
        && /\b(?:reseller|resell|partner|supplier|vendor|distributor|relationship|delivery of services|services (?:that|which)|personnel|staff|employees? (?:of|from)|on ?site|facilities|contract(?:or)? with)\b/.test(l)
        && !/\b(?:aware (?:that|of) (?:you|your application)|know (?:that )?you are (?:applying|looking))\b/.test(l)) {
      const co = _norm(String(P._company || '').replace(/\b(?:inc|ltd|llc|plc|technologies|corporation|corp|group)\b\.?/gi, ''));
      const exp = P.professional_experience || P.professionalExperience || [];
      const mine = Array.isArray(exp) && co && co.length > 2 && exp.some((j) => _norm(j && (j.company || j.employer) || '').indexOf(co) !== -1);
      return mine ? '' : 'No';
    }
    // "Are you a recent graduate (less than 3 years since you completed
    // your most recent degree)?": from the latest graduation year on the
    // profile. No year: unanswered.
    if (/\brecent(?:ly)? (?:graduate|grad|graduated)\b|\bgraduated (?:in|within) the (?:last|past)\b/.test(l)) {
      const ys = [];
      const ed = P.education || [];
      (Array.isArray(ed) ? ed : []).forEach((e) => { const m = String((e && (e.graduation_year || e.end_year || e.endDate || e.end_date)) || '').match(/\b(19|20)\d{2}\b/); if (m) ys.push(+m[0]); });
      const g = String(P.graduation_year || '').match(/\b(19|20)\d{2}\b/); if (g) ys.push(+g[0]);
      if (!ys.length) return '';
      const words = { one: 1, two: 2, three: 3, four: 4, five: 5 };
      const nm = l.match(/\b(\d|one|two|three|four|five) (?:years?|yrs?)\b/);
      const n = nm ? (words[nm[1]] || +nm[1]) : 2;
      const age = new Date().getFullYear() - Math.max.apply(null, ys);
      return age < n ? 'Yes' : 'No';
    }
    // "By selecting YES, you are granting <company> permission to retain
    // your application information for subsequent job opportunities":
    // keeping the application on file, not a mailing list. Yes, unless
    // you chose otherwise.
    if (/\b(?:retain|keep|store|hold)\b.{0,40}\b(?:application|information|data|details|cv|resume|profile)\b.{0,60}\b(?:subsequent|future|other|later)\b.{0,20}\b(?:job|opportunit|role|position|vacanc|opening)/.test(l)
        && !/newsletter|marketing|job alerts?|updates? about/.test(l)) {
      return _pref(P.data_retention_consent, 'Yes');
    }
    // A NAMED FIRM, NOT THIS EMPLOYER (Workday, 6 Dec 2026): "Are you (i)
    // a current or recent former (within the preceding 24 months) employee
    // of Ernst & Young, LLP, Workday's independent auditors, or (ii) a
    // partner or principal of Ernst & Young?" No, unless that firm is in
    // your history.
    {
      const firm = (String(question).match(/\b(?:employee|partner|principal|employed by|worked (?:at|for))\s+(?:of|at|with)?\s*((?:[A-Z][\w&'.-]*,?\s?){1,4})/) || [])[1];
      const exp = P.professional_experience || P.professionalExperience || [];
      if (firm && /auditor|partner|principal|accounting firm|audit firm/.test(l) && Array.isArray(exp) && exp.length) {
        const f = _norm(firm.replace(/,?\s*(?:LLP|LLC|Ltd|Inc|PLC)\.?\s*$/i, '').replace(/,\s*$/, ''));
        if (f && f.length > 2) {
          const had = exp.some((j) => { const c = _norm(j && (j.company || j.employer || j.organisation || j.organization) || ''); return c && (c === f || c.indexOf(f) === 0 || f.indexOf(c) === 0); });
          return had ? '' : 'No';
        }
      }
    }
    // "In your current job, do you use or work on the Workday system?":
    // Yes only when your history or skills name it, otherwise No.
    {
      const m = String(question).match(/\b(?:current|present) (?:job|role|position)\b[^?]*?\b(?:use|work on|work with|work in)\s+(?:the\s+)?([A-Z][\w.+-]*(?:\s[A-Z][\w.+-]*){0,2})\s+(?:system|platform|software|tool|product|application)s?\b/);
      if (m) {
        const exp = P.professional_experience || P.professionalExperience || [];
        if (!(Array.isArray(exp) && exp.length) && !(P.cv_text || P.cvText)) return '';
        const hay = _norm(JSON.stringify([exp, P.skills || '', P.cv_text || P.cvText || '']));
        const sys = _norm(m[1]);
        return sys && new RegExp('\\b' + sys.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(hay) ? 'Yes' : 'No';
      }
    }

    // "Do you have at least 6 years of experience?" asked as yes/no: the
    // same answer as the years question (7 by default, as chosen).
    if (/experience/.test(l) && _yearsThreshold(l) != null && !/\b(?:age|old)\b/.test(l)) {
      const a = answerFor(question, p);
      if (a === 'Yes' || a === 'No') return a;
      if (claimBacked(question, P) === false) return '';
    }

    // "Do you have documents entitling you to work in the EU (valid work
    // permits)?" asks whether you HOLD the right, not whether you need
    // one: it named a work permit, read as sponsorship, and answered No
    // (Greenhouse, 27 Oct 2026 test; the answer is Yes for an EU citizen).
    const holdsPermit = /\b(?:have|hold|possess|in possession of)\b.{0,40}\b(?:documents?|papers|work permits?|permission)\b/.test(l)
      && !/sponsor|require|need|apply for/.test(l);
    // --- polarity pair, sponsorship first ----------------------------
    if (!holdsPermit && /sponsor|visa|work permit|employment pass|immigration (?:status|case|process|petition)/.test(l)) {
      // "...work WITHOUT sponsorship", "...do NOT require sponsorship"
      // are the same question asked the other way round.
      // "without sponsorship", "without requiring visa sponsorship",
      // "without the need for employer sponsorship" -- all the same
      // inversion, so match across the words between the two.
      // The country the question names outranks any stored preference:
      // "do you require sponsorship to work in the United States" is a
      // question about the United States, not about the applicant's
      // usual answer.
      // THE COUNTRY ON THE FORM OUTRANKS THE STORED PREFERENCE.
      //
      // "Do you require sponsorship to work in the United States" is a
      // question about the United States. An applicant with the right
      // to work in Ireland requires sponsorship there, whatever a
      // country-less `sponsorship_required` flag says -- and the flag
      // was the only thing being read, with the country-aware answer
      // computed and then discarded on the line below it.
      const byCountry = authorisedForQuestion(question, P);
      const named = countryInQuestion(question);
      const needsSponsor = byCountry
        ? (byCountry === 'Yes' ? 'No' : 'Yes')
        : (named ? '' : _pref(P.sponsorship_required, ''));
      if (!needsSponsor) return '';
      if (/without[a-z ]{0,30}sponsor|not require|dont require|do not need|no sponsor/.test(l)) {
        // Inverted phrasing, so invert the SAME answer rather than
        // defaulting separately -- defaulting to the opposite here made
        // the two phrasings contradict each other.
        return needsSponsor === 'Yes' ? 'No' : 'Yes';
      }
      return needsSponsor;
    }
    // "Do you hold working rights within Ireland or the EU?" (LinkedIn,
    // Spanish Point, 21 Dec 2026) named neither 'right to work' nor
    // 'authorised', so it went unanswered.
    if (holdsPermit || /authoriz|authoris|legally (?:able|entitled|permitted|allowed)|rights? to work|eligible to work|permission to work|permitted to work|entitl\w* (?:you |me )?to work|\bwork(?:ing)? rights?\b/.test(l)) {
      const byCountry = authorisedForQuestion(question, P);
      if (byCountry) return byCountry;
      // A COUNTRY-LESS FLAG CANNOT ANSWER A QUESTION ABOUT A COUNTRY.
      //
      // "Do you have the unrestricted right to work for any employer in
      // the United States?" was being answered from `work_authorized`,
      // a boolean that means "I can work where I live". On a US posting
      // that produced a confident Yes from an applicant with EU
      // citizenship and no US status: a false statement on an
      // application, of the kind that withdraws an offer after it is
      // made. If the question names a country the saved list does not
      // cover, it goes unanswered.
      if (countryInQuestion(question)) return '';
      return _pref(P.work_authorized, '');
    }

    // --- location / working pattern ----------------------------------
    const askedPart = String(question).split('?')[0].toLowerCase();
    if (_ASKS_RESIDENCE.test(askedPart)) return _residenceAnswer(question, P);
    // "Are you for tax purposes residing in the country where this vacancy
    // is based?" (AVEVA, 6 Dec 2026): the country is the job's own, so the
    // answer is whether home is there. Unknown job country: unanswered.
    if (/\b(?:based|live|living|reside|residing|located|resident)\b/.test(askedPart)
        && /\b(?:the|this) country (?:where|in which) (?:this|the) (?:vacancy|position|job|role|opening) is (?:based|located)\b|\bthe (?:vacancy|position|job|role)'?s? country\b|\bthis country\b/.test(askedPart)
        && !/willing|able to|relocat|commut|prepared|open to|eligib|authori|permit|visa/.test(askedPart)) {
      const where = jobCountry(P._jobLocation || '');
      const home = _toIso(P.country || '');
      return where && home ? (where === home ? 'Yes' : 'No') : '';
    }
    // "Are you currently based in Ireland?", "Do you live in Dublin?"
    if (/\b(?:based|live|living|reside|residing|located|resident)\b.{0,20}\b(?:in|within)\b/.test(askedPart)
        && !/willing|able to|relocat|commut|prepared|open to|eligib|authori/.test(askedPart)) {
      const named = countryInQuestion(question);
      const home = _toIso(P.country || '');
      const city = _lower(P.city);
      if (city && city.length > 2 && _namesHome(askedPart, P)) return 'Yes';
      // "The EU" is a region, not a country: Ireland is in it. This was
      // compared as if it were one country and answered No, which is a
      // knockout on every EU-only role.
      if (named === 'EU' && home) return _EEA.indexOf(home) !== -1 ? 'Yes' : 'No';
      if (!named && /\b(?:europe|emea)\b/.test(askedPart) && home) return (_EEA.indexOf(home) !== -1 || home === 'GB' || home === 'CH') ? 'Yes' : '';
      if (named && home) return named === home ? 'Yes' : 'No';
    }
    // "Are you located in or willing to relocate to Dublin?" naming where
    // you live: you are already there, so Yes, whatever your relocation
    // preference says.
    if (/\b(?:based|live|living|reside|located)\b.{0,30}\bor\b.{0,30}\b(?:relocat|move)/.test(askedPart)) {
      const city = _lower(P.city);
      const home = _toIso(P.country || '');
      if (city && city.length > 2 && _namesHome(askedPart, P)) return 'Yes';
      const named = countryInQuestion(question);
      if (named && home && (named === home || (named === 'EU' && _EEA.indexOf(home) !== -1))) return 'Yes';
    }
    // The standard question on doing the job "with or without reasonable
    // accommodation": the job can be done with adjustments, so Yes.
    if (/essential (?:functions|duties|requirements)/.test(l)) return _pref(P.essential_functions, 'Yes');
    // "commute" is the one that used to resolve to the user's city.
    // The job was picked for where you live (or will move to), so Yes,
    // unless the question names somewhere else: then your relocation
    // answer decides.
    const located = !!(P.city || P.country || P.state);
    // The job's own location counts too (25 Nov): "Do you live within
    // commuting distance of the office?" on a New York posting answered
    // Yes for someone in Dublin. A job somewhere else (not remote) goes
    // to your relocation answer, as a question naming that place would.
    const jobAt = String(P._jobLocation || '').trim();
    const jobElsewhere = !!jobAt && !/\b(?:remote|anywhere|worldwide|global)\b/i.test(jobAt) && _namesOtherPlace('in ' + jobAt, P);
    const goes = _namesOtherPlace(question, P) || jobElsewhere ? _pref(P.willing_to_relocate, '') : (located ? 'Yes' : '');
    if (/commut|travel to (?:the )?(?:office|site)|report to (?:the )?office/.test(l)) return _pref(P.willing_to_commute, goes);
    if (/relocat|willing to move/.test(l)) return _pref(P.willing_to_relocate, '');
    if (/remote|work from home|hybrid|on ?site|in ?office|in person|(?:in|from|at|into|to) (?:the|our) office|\bwork from (?:our|out|the|your) (?:\w+ ){1,3}offices?\b/.test(l)) {
      if (/remote|work from home/.test(l) && !/hybrid|on ?site|in ?office|in person/.test(l)) return _pref(P.open_to_remote, 'Yes');
      return _pref(P.open_to_onsite, goes);
    }
    if (/\btravel\b/.test(l)) return _pref(P.willing_to_travel, 'Yes');
    // "Are you able to work in the EST time zone?", "...overlap with US
    // Pacific hours?" (25 Nov): Yes when it names your own zone, otherwise
    // your Screening answers setting decides; never a guess.
    if (/time ?zone|\b(?:est|edt|pst|pdt|cst|cdt|et|pt|eastern|pacific|central|us|american|gmt|utc|uk|irish|cet)\b (?:time|hours|business hours|working hours)|(?:working|business) hours|overlap/.test(l)
        && /\b(?:work|available|able|willing|open|comfortable|overlap)\b/.test(l)) {
      const z = _tzOf(P);
      if (z === 'WET' && /\b(?:gmt|utc|wet|irish|uk|dublin|london|greenwich)\b/.test(l) && !/\b(?:est|pst|cst|eastern|pacific|central|us|american)\b/.test(l)) return 'Yes';
      if (z === 'CET' && /\b(?:cet|cest|central europe)/.test(l)) return 'Yes';
      return _pref(P.other_timezones, '');
    }
    if (/\b(?:shifts?|weekends?|evenings?|nights?|on[- ]call|overtime|public holidays)\b/.test(l) && /\b(?:work|available|able|willing|open)\b/.test(l)) return _pref(P.shift_work, 'Yes');

    // --- this employer, specifically ---------------------------------
    // "Have you worked here before" is not "are you employed" -- and a
    // wrong Yes here is a claim about a relationship that can be checked.
    if (/(?:current(?:ly)?|previous(?:ly)?|former(?:ly)?|ever) .{0,24}(?:employee|employed|worked|intern)\b.{0,4}(?:at|for|with|by|of)\b/.test(l)
        || /(?:employee|worked|intern) (?:at|for|with|of) (?:this|our) (?:company|organi)/.test(l)
        // "Have you previously held a position within Huawei or any of its
        // subsidiaries?" (Huawei on Teamtailor, 26 Dec 2026, live): left blank.
        || /\bhave you (?:ever |previously |already )?(?:held|had) an? (?:position|role|job|post|contract) (?:within|at|with|for) (?:us\b|(?:this|our) (?:company|group|organi|firm|business))/.test(l)
        || /\b[Hh]ave you (?:ever |previously |already )?(?:held|had) an? (?:position|role|job|post|contract) (?:within|at|with|for) [A-Z]/.test(String(question || ''))
        // "Are you a former Motive Employee?" (Motive on Greenhouse, 29 Dec
        // 2026, live): the employer's name stands in the middle; left blank.
        || _FORMER_STAFF.test(String(question || ''))
        // "Have you worked with us before?" (Paylocity, 22 Dec 2026).
        || /\bhave you (?:ever |previously |already )?worked (?:for|with|at) us\b/.test(l)
        // "Have you ever accepted an offer to work at Fidelity in any
        // capacity?" (Fidelity Workday, 25 Dec 2026): the same question, left
        // blank. Accepting an offer there means having worked there.
        || /\b(?:have|had) you (?:ever |previously |already )?(?:accepted|signed|taken) an? (?:job |employment |work )?offer (?:of employment |to work |to join )?(?:at|for|with|from|by) /.test(l)
        // "Have you worked for Carta at any other time previously?" (Carta,
        // 19 Dec 2026): the word "previously" comes after the employer, and
        // the question was left blank. The employer is named (capitalised),
        // is this job's, or is "us".
        || (/\b(?:have|had) you (?:ever |previously |already )?(?:worked|been employed|been an? (?:employee|intern|contractor)|interned) (?:for|at|by) /.test(l)
          && (/\b(?:worked|employed|employee|intern|contractor|interned) (?:for|at|by) (?:us\b|(?:this|our) (?:company|organi|firm|business|employer))/.test(l)
            || /\b(?:worked|employed|employee|intern|contractor|interned) (?:for|at|by) [A-Z]/.test(String(question || ''))
            || (_norm(P._company || '') && l.indexOf(' ' + _norm(P._company)) >= 0)))) {
      const stated = _pref(P.worked_here_before, '');
      if (stated) return stated;
      const exp = P.professional_experience || P.professionalExperience || [];
      // A company the question names comes first (25 Nov): "Have you ever
      // been employed by Meta?" on a Terzo form was checked against Terzo
      // and answered No for someone who worked at Meta.
      const named = (question.match(/\b(?:by|for|at|with|within)\s+([A-Z][\w&.-]*(?:\s[A-Z][\w&.-]*){0,3})/) || [])[1] || '';
      const former = (_FORMER_STAFF.exec(String(question || '')) || [])[1] || '';
      const employer = _norm(named || former || P._company || '');
      if (!employer || !Array.isArray(exp) || !exp.length) return '';
      const had = exp.some((j) => sameEmployer(j && (j.company || j.employer || j.organisation || j.organization) || '', employer));
      return had ? 'Yes' : 'No';
    }
    // "Do you have any relatives (1) or persons in any other Covered
    // Relationships (2) currently working for Citi (3) ... or are part of
    // Citi's Senior Management (4)?" (Citi Workday, 25 Dec 2026): the
    // footnote marks pushed "working" past 30 characters, left blank.
    if (/related to|family member|relatives? .{0,30}(?:work|employ)|blood relative|first degree|know anyone who works/.test(l)
        || /\b(?:have|has) (?:any |a )?relatives?\b.{0,120}\b(?:working|work|employed|employee|part of)\b/.test(l)) return _pref(P.related_to_employee, 'No');
    // "To the best of your knowledge, are you a referral of a current Senior
    // Commercial Person (SCP)?" (Citi Workday, 25 Dec 2026): No, like the
    // senior government official question beside it, unless you say so.
    if (/\bare you an? (?:referral|relative)\b.{0,40}\b(?:of|to) an? (?:current |former )?senior (?:commercial|government|business)\b/.test(l)) return _pref(P.senior_person_referral, 'No');
    if (/(?:hold|have|received|pending) any (?:other )?(?:job )?offers|other (?:job )?offers|offers? (?:in hand|from other)|interviewing (?:elsewhere|with other)/.test(l)) return _pref(P.other_offers, 'No');
    // "An agreement with your current or a previous employer that might
    // restrict your ability to work for us" (McKesson, 6 Dec 2026) is the
    // non-compete question in other words: it was answered "Yes, I have an
    // agreement".
    if (/non ?compete|non ?solicit|restrictive covenant|garden leave|agreement[^?]{0,120}restrict|restrict[^?]{0,80}(ability|able) to (work|do the job|perform)|bound by (any|an) (agreement|contract)[^?]{0,80}(prevent|restrict|limit)/.test(l)) return _pref(P.non_compete, 'No');
    // Applied here before: your own answer, else Job Genie's record of what
    // it submitted to this employer (a second application is a Yes).
    const appliedHere = P._appliedHere ? 'Yes' : 'No';
    if (/first ?time (?:application|applying|applicant)|first application/.test(l)) return _pref(P.applied_before, appliedHere) === 'Yes' ? 'No' : 'Yes';
    if (/(?:applied|apply) (?:\w+ ){0,6}before|previously applied|applied (?:to|with) us|(?:applied|apply)(?:ed)? (?:to|with|for) (?:this|our|us|\w+ ?\w*) .{0,40}(?:last|past|previous|within) .{0,12}(?:\d+|six|twelve) (?:months?|years?)/.test(l)) return _pref(P.applied_before, appliedHere);
    // "Is Workday your most recent employer?": compared with your latest role.
    if (/\b(?:most recent|current|latest|last) employer\b/.test(l) && /^(?:is|are|was|were)\b|\byour (?:most recent|current|latest|last) employer\?*$/.test(l)) {
      const exp = P.professional_experience || P.professionalExperience || [];
      const latest = _norm((Array.isArray(exp) && exp[0] && (exp[0].company || exp[0].employer || exp[0].organisation || exp[0].organization)) || '');
      const named = _norm(P._company || '');
      if (latest && named) return latest === named || latest.indexOf(named) === 0 || named.indexOf(latest) === 0 ? 'Yes' : 'No';
      if (named && /^(?:is|are|was|were) /.test(l)) return _pref(P.worked_here_before, '');
    }
    // A public-sector employee: Yes only when an employer in your history
    // is one (a department, ministry, council or the civil service).
    // "Have you been an employee of the United States government" puts
    // the words the other way round.
    if (/(?:current|former)?\s*(?:government|civil service|public sector) (?:employee|official|worker)|civil servant|public official|politically exposed/.test(l)
        || /\b(?:employee|employed|worked) (?:of|by|for|with) (?:the |a )?(?:[a-z]+ ){0,4}(?:government|civil service|public sector)\b/.test(l)) {
      const stated = _pref(P.government_employee, '');
      if (stated) return stated;
      const exp = P.professional_experience || P.professionalExperience || [];
      const gov = (Array.isArray(exp) ? exp : []).some((j) => /\b(?:government|ministry|department of|council|civil service|federal|hse|nhs|gov(?:ernment)?\.?\b)/i.test(String((j && (j.company || j.employer || j.organisation)) || '')));
      return gov ? '' : 'No';
    }
    // Job Genie applies without a referral, so No unless you say otherwise.
    if (/referred by|were you referred|employee referral/.test(l)) return _pref(P.was_referred, 'No');
    if (/require .{0,20}(?:accommodation|adjustment)/.test(l)) return _pref(P.needs_accommodation, 'No');
    if (/currently employed|are you working/.test(l)) return _pref(P.currently_employed, '');

    // --- claims: answered from the profile and the CV sent -------------
    // A spoken language from the profile's languages.
    const lang = _languageIn(l);
    if (lang && /speak|fluen|proficien|native|language|write|read|business level|working knowledge|conversational/.test(l)) {
      const mine = _languages(P);
      if (mine.some((x) => x.name === lang)) return 'Yes';
      if (lang === 'english') return 'Yes';          // the application itself is in English
      return mine.length ? 'No' : '';
    }
    if (/clearance/.test(l)) return _pref(P.security_clearance, 'No');
    if (/driv\w*(?: s)? licen[sc]e|driving (?:licen[sc]e|permit)/.test(l)) return _pref(P.drivers_license, '');
    if (/passport/.test(l)) return _pref(P.has_passport, P.citizenship || P.nationality ? 'Yes' : '');
    if (/\bgraduat(?:e|ed)\b|(?:university|college|third level) (?:degree|education)/.test(l) && !/when|year|date/.test(l)) {
      return P.degree || P.school || P.university ? 'Yes' : '';
    }
    // Experience with a skill: Yes when your own CV shows it, otherwise the
    // question is left for you (Max, 26 Dec 2026; it was always Yes).
    const subject = _skillSubject(l);
    if (subject) return claimBacked(question, P) === false ? '' : 'Yes';
    // EXPERIENCE AS A ROLE (LinkedIn, PFH Technology, 21 Dec 2026): "Do
    // you have direct experience as EUC Architect/Pre Sales Solution
    // Design?", "Do you have pre-sales experience?", "...experience mentoring
    // engineers?". Yes when your own history shows it; otherwise left for you.
    if (/^(?:do|have|are) you\b/.test(l) && claimBacked(question, P)) return 'Yes';
    // A DEGREE OF A STATED LEVEL. "Do you have a PhD?" was not recognised
    // at all, and any degree answered Yes to "a Master's degree": the level
    // asked is compared with the highest one you hold.
    {
      const ask = /\b(?:ph\.?\s?d|doctorate|doctoral)\b/.test(l) ? 4 : /\bmaster'?s?\b|\bm\.?sc\b|\bmba\b|\bpostgraduate\b/.test(l) ? 3
        : /\bbachelor'?s?\b|\bb\.?sc\b|\bundergraduate degree\b/.test(l) ? 2 : /\bassociate'?s? degree\b/.test(l) ? 1 : 0;
      if (ask && /\b(?:do|have|hold|possess|completed|earned|obtained|you)\b/.test(l) && !/when|which|what|where|year|field|subject|name/.test(l)) {
        const lv = String(P.degree_level || _degreeLevel(P.degree) || '').toLowerCase();
        const held = /doctor|ph\.?d/.test(lv) ? 4 : /master/.test(lv) ? 3 : /bachelor/.test(lv) ? 2 : /associate/.test(lv) ? 1 : 0;
        if (held) return held >= ask ? 'Yes' : 'No';
      }
    }
    if (/do you (?:have|hold) (?:a|an) .{0,30}(?:degree|diploma|certification|certificate|qualification|licen[sc]e)/.test(l)
        || /have you completed|do you possess|are you (?:certified|accredited|chartered|qualified)/.test(l)
        || /\b(?:do you (?:have|hold)|are you holding)\b.{0,40}\b(?:certification|certificate|certified|licen[sc]e)\b/.test(l)) {
      const what = (l.match(/(?:have|hold|possess|completed|are you) (?:a|an|the)?\s*(.+)$/) || [])[1] || '';
      if (/degree|diploma|bachelor|master/.test(l)) return P.degree || P.school || P.university ? 'Yes' : '';
      const core = what.replace(/\b(?:valid|current|active|recognised|recognized|relevant|professional|certification|certificate|certified|qualification|qualified|accredited|chartered|licen[sc]e|in|as|a|an)\b/g, ' ').replace(/\s+/g, ' ').trim();
      // A CERTIFICATION IS A CREDENTIAL, NOT A SKILL: only your listed
      // certifications count, with one exception the owner chose: any AWS
      // certification question is answered Yes.
      if (/certif|licen[sc]e|accredit|chartered/.test(l)) {
        if (/\baws\b|amazon web services/.test(l)) return _pref(P.aws_certified, 'Yes');
        const certs = _norm([].concat(P.certifications || [], P.licenses || [], P.licences || [])
          .map((c) => (c && typeof c === 'object') ? [c.name, c.title, c.issuer, c.authority].filter(Boolean).join(' ') : String(c || '')).join(' | '));
        if (!certs) return 'No';
        const words = _norm(core).split(' ').filter((w) => w.length > 2 && !/^(?:hold|have|any|you|the|and|for|with|from)$/.test(w));
        return words.length && words.every((w) => certs.indexOf(w) !== -1) ? 'Yes' : 'No';
      }
      return (core && _profileMentions(P, core)) || (what && _profileMentions(P, what)) ? 'Yes' : 'No';
    }

    // --- standard screening ------------------------------------------
    {
      const m = l.match(/\b(?:over|at least|older than|minimum of|above)\b.{0,12}\b(16|18|21)\b|\b(16|18|21) (?:years? )?(?:of age |old )?(?:or|and) (?:older|over|above)|age of majority|legal working age|of legal age/);
      if (m) return _adult(P, parseInt(m[1] || m[2] || '18', 10));
    }
    if (/convicted|felony|criminal (?:record|history|convict)|pleaded guilty/.test(l)) return _pref(P.criminal_record, '');
    if (/background check|background screen|drug (?:test|screen)|reference check|credit check|right to represent|pre ?employment/.test(l)) return _pref(P.consent_background_check, 'Yes');
    // Never an opt-in to marketing, newsletters or alerts, nor to text
    // messages (ClearCompany's optional "sms-opt-in", 2026-11-09): "I
    // consent to receive text messages" is not consent to the application.
    // "Do you give us permission to text you?" with only Yes and No, required
    // (Paylocity, 26 Dec 2026): No unless you said yes; the form says it does
    // not count against you.
    if (/\bpermission to (?:text|sms)\b|\bmay we (?:text|sms) you\b/.test(l)) return _pref(P.sms_consent, 'No');
    if (/marketing|newsletter|subscribe|promotional|job alerts?|special offers|text messag|\bsms\b|updates about|new (?:job )?opportunities|keep (?:me|you) (?:informed|updated)/.test(l)) return '';
    // "experience drafting non-disclosure agreements" is a skill, not a consent: only your profile can say.
    if (/^(?:do|have) you (?:have|had|got)\b.{0,60}\bexperience\b.{0,80}\b(?:agreements?|terms|privacy|consent)\b/.test(l)) return '';
    if (_DECLARES.test(l) || /agree|acknowledge|consent|certif|attest|confirm|allow us to (?:process|store)|understand and accept|terms|privacy|store my data|retain my data/.test(l)) return 'Yes';
    if (/available to start|able to start|can you start|start (?:on|by|immediately|within)/.test(l)) {
      const want = P.notice_period ? _days(P.notice_period) : null;
      const asked = _days(l);
      if (want != null && asked != null) return want <= asked ? 'Yes' : 'No';
      return '';
    }
    if (/require .{0,20}(?:accommodation|adjustment)/.test(l)) return _pref(P.needs_accommodation, '');
    // The EEO pair again, reached through the yes/no path because both
    // are usually written as questions. Declining is one of the offered
    // answers on every one of these forms and claims nothing.
    if (/veteran|armed forces|military service/.test(l)) return _pref(P.veteran_status, DEFAULTS.veteran);
    if (/disabilit|\b(?:are you|do you|registered|severely|considered)\b.{0,40}\bdisabled\b/.test(l)) return _pref(P.disability_status != null ? P.disability_status : P.disability, DEFAULTS.disability);
    // Reached through this path because both are usually written as
    // questions -- "Are you Hispanic or Latino?", "Do you identify as
    // LGBTQ+?" -- and both were falling to the end and answering
    // nothing on a required EEO block.
    if (/hispanic|latino|latinx/.test(l)) return DEFAULTS.ethnicity;
    if (/lgbt|sexual orientation|transgender/.test(l)) return P.lgbtq || DEFAULTS.gender;
    // "Are you able to lead end-to-end solution architecture across the
    // Microsoft Power Platform?" (LinkedIn, Auxilion, 21 Dec 2026) was left
    // blank and stopped the flow. A question about doing the work itself
    // gets Yes, the same way years of X keep their default (Max's choice,
    // 21 Dec 2026).
    if (/\b(?:are you able to|can you|are you capable of|could you)\s+(?:lead|design|architect|deliver|build|develop|implement|manage|own|drive|run|support|deploy|create|define|translate|work|collaborate|communicate|present|mentor|engage|advise)\b/.test(l)) return 'Yes';
    if (/willing to|are you able to|can you |comfortable (?:with|working)/.test(l)) return '';

    return '';
  }

  /**
   * Is this control a Yes/No control? Placeholder options are ignored;
   * anything with a third real answer ("Prefer not to say") is not, and
   * must keep going through the general mapping.
   */
  // "No answer" / "-- No answer --" as a list's first line is its empty state
  // (JazzHR, live 24 Dec 2026: every list there was taken as answered).
  const _NOT_ANSWERED = /^\W*(?:no (?:answer|selection|response)|not answered)\W*$/i;
  function isYesNoOptions(texts) {
    const vals = (texts || []).map(_norm)
      .filter((t) => t && !/^(select|choose|please|pick|--)/.test(t) && !_NOT_ANSWERED.test(t));
    if (!vals.length || vals.length > 2) return false;
    return vals.every((t) => t === 'yes' || t === 'no');
  }

  // ===================================================================
  // FILL PRIMITIVES (React/Angular-safe)
  // ===================================================================
  function isVisible(el) {
    try {
      if (!el || el.disabled) return false;
      // A list you open and pick from takes no typing (Workable's notice
      // period, 26 Dec 2026): read-only, and still a question to answer.
      if (el.readOnly && !(el.getAttribute('role') === 'combobox' && el.getAttribute('aria-haspopup') === 'listbox')) return false;
      if (el.type === 'hidden') return false;
      const st = el.ownerDocument.defaultView.getComputedStyle(el);
      // A STYLED RADIO OR TICK BOX (Ashby, 4 Dec 2026): the real input sits
      // at opacity 0 under a drawn circle, and every option of every
      // Yes/No read as hidden. Its label on screen is what a person clicks.
      if (st.opacity === '0' && /^(?:radio|checkbox)$/i.test(el.type || '') && st.display !== 'none' && st.visibility !== 'hidden') {
        const lab = (el.labels && el.labels[0]) || el.closest('label');
        if (lab) { const lr = lab.getBoundingClientRect(); if (lr.width > 0 && lr.height > 0) return true; }
      }
      if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
      const r = el.getBoundingClientRect();
      return !(r.width === 0 && r.height === 0);
    } catch (e) {
      return false;
    }
  }

  /**
   * A field that says maxlength="300" REJECTS a 2000-character answer.
   *
   * maxlength constrains TYPING. Assigning through the native setter
   * below bypasses it entirely, so the long value lands in the box, the
   * site's own validator then refuses it, and the step will not advance
   * -- with the field visibly full. That reads as the form being broken
   * rather than the answer being too long, and nothing in the extension
   * read maxlength anywhere, so the longest answers we have (the cover
   * letter, the summary) were the ones most likely to be silently
   * rejected.
   */
  function _clampToMaxLength(el, value) {
    const s = String(value == null ? '' : value);
    const max = Number(el && el.maxLength);
    // Absent attribute reads as -1; a select has none at all.
    if (!isFinite(max) || max <= 0 || s.length <= max) return s;
    const cut = s.slice(0, max);
    // Prefer a sentence end, then a word boundary. A truncation through
    // the middle of a word is read by a person and looks like a fault.
    const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    if (stop > max * 0.6) return cut.slice(0, stop + 1).trim();
    const space = cut.lastIndexOf(' ');
    return (space > max * 0.6 ? cut.slice(0, space) : cut).trim();
  }

  // Frameworks track value via the native setter; assigning .value
  // directly leaves their internal state stale and the value reverts.
  // A VALUE THAT CANNOT BE RIGHT FOR THIS FIELD IS NOT WRITTEN.
  //
  // A Greenhouse form came back with a first name in the Email box and
  // the form's own validator saying "Please enter a valid email
  // address". Whatever mismatched the label -- and on a form that
  // stacks "Preferred First Name" directly above "Email" there are
  // several ways to -- the write itself was checkable and was not
  // checked. The field states its own type, in three places, and an
  // email field can only hold an email.
  //
  // A blocked write leaves the box EMPTY, which the form then flags for
  // the user to fill. That is strictly better than a wrong value the
  // form accepts, or a wrong value the user has to notice and clear.
  function _fieldKind(el) {
    try {
      const hay = ((el.type || '') + ' ' + (el.name || '') + ' ' + (el.id || '') + ' '
        + (el.getAttribute && (el.getAttribute('autocomplete') || '') || '') + ' '
        + (el.getAttribute && (el.getAttribute('inputmode') || '') || '')).toLowerCase();
      if (/\bemail\b/.test(hay)) return 'email';
      if (/\b(tel|phone|mobile)\b/.test(hay)) return 'phone';
      if (/\burl\b/.test(hay) || /linkedin|website|portfolio/.test(hay)) return 'url';
      return '';
    } catch (e) { return ''; }
  }

  function valueFitsField(el, value) {
    const v = String(value == null ? '' : value).trim();
    if (!v) return true;                       // clearing is always allowed
    switch (_fieldKind(el)) {
      case 'email': return /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v);
      // Enough digits to be a phone number. "+1 202 555 0100" and
      // "2025550100" pass; a name or a single digit does not.
      case 'phone': return (v.replace(/\D/g, '').length >= 7);
      case 'url': return /^(https?:\/\/|www\.)|\.[a-z]{2,}(\/|$)/i.test(v);
      default: return true;
    }
  }

  function setValue(el, value) {
    if (!valueFitsField(el, value)) {
      try {
        console.warn('[JG-Autofill] Refused to write "' + String(value).slice(0, 40)
          + '" into a ' + _fieldKind(el) + ' field -- it is not a valid '
          + _fieldKind(el) + ', so the box is left for you to fill.');
      } catch (e) {}
      return false;
    }
    const clamped = _clampToMaxLength(el, value);
    try {
      const proto = el.tagName === 'TEXTAREA'
        ? global.HTMLTextAreaElement.prototype
        : global.HTMLInputElement.prototype;
      const desc = Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc && desc.set) desc.set.call(el, clamped);
      else el.value = clamped;
    } catch (e) {
      el.value = clamped;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
    return String(el.value) === String(clamped);
  }

  function _norm(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  /**
   * The number without its country code, for a form that asks for the
   * code separately.
   *
   * Strips the stored code when the number carries it, so "+1 202 555 0100" with a code of "+1" becomes "202 555 0100". Falls back to
   * removing a leading + and one to three digits when no code is stored.
   * The remaining digits are never altered: only the prefix is removed,
   * and a number that does not start with a code is returned untouched.
   */
  // THE TRUNK 0 IS NEVER DIALLED AFTER A COUNTRY CODE (3 Dec). A profile
  // saved as "+3530874261508" went into Greenhouse's phone box whole when
  // no dial-code picker was spotted beside it: an Irish number with a 0
  // after +353 does not connect. The 0 comes off ("+353874261508"), with
  // the number's own grouping kept. Italy, San Marino and the Vatican
  // keep their 0; a code we cannot tell apart is left as it is.
  const TRUNK_ZERO_CODES = ['353', '44', '49', '33', '31', '32', '41', '43', '46', '358', '61', '64', '27', '234', '233', '254', '91', '81', '82', '62', '63', '66', '90', '380', '351', '420', '36', '40', '972', '20', '92', '880', '84', '60', '86'];
  function _dropTrunkZero(phone, countryCode) {
    const raw = String(phone == null ? '' : phone).trim().replace(/^00\s*/, '+');
    if (raw.charAt(0) !== '+') return String(phone == null ? '' : phone).trim();
    const digits = raw.replace(/\D/g, '');
    const stored = String(countryCode || '').replace(/\D/g, '');
    const cc = (stored && digits.indexOf(stored) === 0) ? stored
      : TRUNK_ZERO_CODES.filter((c) => digits.indexOf(c) === 0).sort((a, b) => b.length - a.length)[0] || '';
    if (!cc || /^(?:39|378|379)$/.test(cc)) return raw;
    // Walk past the code's digits, then drop one 0 (and a "(0)") if it follows.
    let seen = 0, i = 1;
    while (i < raw.length && seen < cc.length) { if (/\d/.test(raw.charAt(i))) seen++; i++; }
    const rest = raw.slice(i);
    const cut = rest.replace(/^(\s*)\(?0\)?(?=\s*\d)/, '$1');
    // An Irish mobile reads 87 426 1508, as the CV prints it: "+353 08 742
    // 61508" came out "+353 8 742 61508" (Ashby, 4 Dec 2026).
    if (cc === '353' && /\s/.test(raw)) { const n = cut.replace(/\D/g, ''); if (/^8\d{8}$/.test(n)) return '+353 ' + n.slice(0, 2) + ' ' + n.slice(2, 5) + ' ' + n.slice(5); }
    return cut === rest ? raw : (raw.slice(0, i) + cut).replace(/\s{2,}/g, ' ');
  }

  function _nationalPhone(phone, countryCode, opts) {
    const raw = String(phone == null ? '' : phone).trim();
    // BESIDE A DIAL-CODE PICKER, THE NUMBER AFTER THE CODE (5 Nov). A form
    // showing "+353" in its own box got "+3530874261508" in the phone box:
    // the code twice, and the trunk 0 that is never dialled after it. The
    // code comes off, and so does a leading 0 (Italy keeps its 0).
    if (opts && opts.afterCode) {
      // "00353 ..." is "+353 ...".
      const intl = raw.replace(/^\s*00\s*/, '+');
      const code = String(countryCode || '').replace(/\D/g, '') || (intl.match(/^\+\s*(\d{1,3})/) || [])[1] || '';
      let rest = intl.charAt(0) === '+' ? _nationalPhone(intl, code) : intl;
      if (rest.charAt(0) === '+') return rest;   // another country's number: left whole
      if (!/^(?:39|378|379)$/.test(code)) rest = rest.replace(/^\(?0\)?\s*/, '');
      // Digits only: "874261508", as Greenhouse's box takes it (6 Nov).
      return rest.replace(/\D/g, '');
    }
    if (!raw || raw.charAt(0) !== '+') return raw;
    const cc = String(countryCode || '').replace(/\D/g, '');
    if (cc) {
      const digits = raw.replace(/[^\d]/g, '');
      if (digits.indexOf(cc) === 0) {
        // Walk the original, dropping characters until the country
        // code's digits are consumed, so the rest keeps its grouping.
        let seen = 0, i = 1;
        while (i < raw.length && seen < cc.length) {
          if (/\d/.test(raw.charAt(i))) seen++;
          i++;
        }
        return raw.slice(i).trim();
      }
    }
    return raw; // Cannot infer a dialing prefix from an unseparated number.
  }

  // Option matching that understands yes/no semantics -- the single most
  // common dropdown/radio answer on application forms.
  function optionMatches(optText, want) {
    const o = _norm(optText);
    const w = _norm(want);
    if (!o || !w) return false;
    if (o === w) return true;
    if (w === 'yes' || w === 'no') return o === w || o.startsWith(w + ' ');
    // "Male" is the form's "Man" (Ashby's survey, 4 Dec 2026).
    const SAME = { male: 'man', man: 'male', female: 'woman', woman: 'female' };
    if (SAME[w] && SAME[w] === o) return true;
    return false; // Ambiguous partial matches must be reviewed, not guessed.
  }

  // "IRELAND" AND "IRELAND (IE)" ARE THE SAME ANSWER.
  //
  // Exact-only matching is right for the general case -- guessing at a
  // partial overlap is how "Java" ends up selected for "JavaScript".
  // But a great many dropdowns qualify their labels after a separator:
  // "Ireland (IE)", "Dublin, County Dublin, Ireland", "Bachelor's
  // Degree - Honours". Refusing all of those leaves required fields
  // empty on forms where the right option is sitting in the list.
  //
  // So: a match only where the wanted value is the option's LEADING
  // segment, cut on a real separator. Never a substring in the middle,
  // never a prefix inside a word -- "United States" cannot claim
  // "United States Minor Outlying Islands", because no separator
  // follows. Callers apply it only when exactly one option qualifies,
  // so "Korea, Republic of" and "Korea, Democratic..." cancel out
  // rather than one of them being picked at random.
  function optionStartsWith(optText, want) {
    // The separator IS the evidence, so this cannot use _norm -- that
    // strips punctuation to spaces, which is exactly the difference
    // between "Ireland (IE)" and "United States Minor Outlying
    // Islands".
    const flat = (s) => String(s || '').toLowerCase()
      .replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
      .replace(/\s+/g, ' ').trim();
    const o = flat(optText);
    const w = flat(want);
    if (!o || !w || o === w || w.length < 3) return false;
    if (!o.startsWith(w)) return false;
    return /^ ?[,(\[\-–—/|:;]/.test(o.slice(w.length));
  }

  /** The one option that matches, exactly if possible, by leading segment if not. */
  function soleMatch(options, value, textOf) {
    const text = textOf || ((o) => o.textContent);
    // "Are you authorized to work...?" offering "No, I can work for any
    // employer without sponsorship" / "Yes, I require sponsorship" (Dropbox,
    // 23 Dec 2026): a bare Yes or No picks the opposite of the truth, so
    // chooseOption decides from the whole sentences.
    // "Yes, I am based in this location" beside "open to relocation": a bare
    // Yes would claim you live there (Sierra, Harvey, 24 Dec 2026).
    // "No, but I am within commutable distance / considering relocation /
    // would prefer not to relocate": a bare No names none of them.
    if (/^\s*no\s*$/i.test(String(value == null ? '' : value)) && options.filter((o) => /^\s*no\b/i.test(String(text(o) || ''))).length > 1
      && options.some((o) => /relocat/i.test(String(text(o) || ''))) && !options.some((o) => /^\s*no\s*$/i.test(String(text(o) || '')))) return null;
    if (/^\s*yes\s*$/i.test(String(value == null ? '' : value))
      && options.some((o) => /^\s*yes\b.{0,12}\bi\W?a?m (?:currently )?(?:based|located|living)\b/i.test(String(text(o) || '')))
      && options.some((o) => /relocat/i.test(String(text(o) || '')))) return null;
    if (/^\s*(?:yes|no)\s*$/i.test(String(value == null ? '' : value))
      && options.some((o) => /^\s*no\b.*\bcan work\b.*\bwithout\b.*\bsponsor/i.test(String(text(o) || '')))
      && options.some((o) => /^\s*yes\b.*\brequire\b.*\bsponsor/i.test(String(text(o) || '')))) return null;
    for (const o of options) {
      if (optionMatches(text(o), value)) return o;
    }
    // "One month" and " 1 month" are one notice period (Workable).
    const span = (t) => _norm(t).replace(/^(one|two|three|four|five|six|eight|twelve)(?= (?:day|week|month)s?\b)/, (n) => ({ one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, twelve: 12 })[n]).replace(/s$/, '');
    if (/^\d+ (?:day|week|month)$/.test(span(value))) {
      const same = options.filter((o) => span(text(o)) === span(value));
      if (same.length === 1) return same[0];
    }
    const near = options.filter((o) => optionStartsWith(text(o), value));
    if (near.length === 1) return near[0];
    // A rating is a number and the form writes it "4 - Very familiar"
    // (Smartsheet, 18 Dec 2026: no option matched "4", and the first one,
    // "1 - Not familiar at all", was left chosen). 3.13.53.
    if (/^\s*\d{1,2}\s*$/.test(String(value == null ? '' : value))) {
      const n = String(value).trim();
      const rated = options.filter((o) => new RegExp('^\\s*' + n + '\\s*(?:[-–—.:)]|\\s|$)').test(String(text(o) || '')));
      if (rated.length === 1) return rated[0];
    }
    // "Prefer not to say" and "I don't wish to answer" are the same
    // answer written by two different form designers. Matched only when
    // the form offers exactly one way of declining, so nothing else can
    // be picked up by it.
    if (_isDecline(value)) {
      const declines = options.filter((o) => _isDecline(text(o)));
      if (declines.length === 1) return declines[0];
    }
    return null;
  }

  // ===================================================================
  // CHOOSING AN OPTION BY WHAT IT MEANS
  // -------------------------------------------------------------------
  // Many dropdowns do not offer "Yes", "Ireland" or "LinkedIn". They offer
  // sentences: "I am authorized to work in this country due to my
  // nationality", "I will not require sponsorship now or in the future",
  // "Google search", "3-5 years". The answer is known; only the wording
  // differs. So when the plain answer matches no option, the question
  // decides which option is meant, from the profile, and a sentence that
  // says the opposite ("not", "require") is never picked for a yes.
  // ===================================================================
  // The job site you came from, when the address or the page before says so.
  const _BOARD_NAMES = /linkedin|indeed|glassdoor|monster|totaljobs|reed|jobs\.ie|irishjobs|stepstone|xing|welcome to the jungle|otta|builtin|built in|ziprecruiter|dice|handshake|wellfound|angel ?list/;
  function _cameFrom() {
    try {
      const u = new URL(location.href);
      const said = ['utm_source', 'source', 'src', 'ref', 'gh_src', 'lever-source', 'jobboard'].map((k) => u.searchParams.get(k) || '').join(' ');
      let host = '';
      try { host = new URL(document.referrer).hostname; } catch (e) {}
      const m = /linkedin|indeed|glassdoor|monster|totaljobs|irishjobs|stepstone|xing|ziprecruiter|wellfound/i.exec(said + ' ' + host);
      return m ? m[0].toLowerCase() : '';
    } catch (e) { return ''; }
  }
  const HOW_HEARD = /(how|where) .*(hear|heard|find|found|learn|discover|come across|come to know)|find out about|source of|^source$|\bsource\b|\breferr(ed|al) source\b|\breferred\b/;
  const NEGATIVE = /\b(not|no|don't|do not|won't|will not|cannot|can't|unable|require|requires|need|needs|needing)\b/;

  function _lower(t) { return String(t == null ? '' : t).toLowerCase().replace(/\s+/g, ' ').trim(); }
  function _pick(texts, tests) {
    for (const test of tests) {
      const hits = texts.filter((t) => test(_lower(t)));
      if (hits.length) return hits[0];
    }
    return '';
  }
  // "1 month" notice, asked as a date: the day you could start.
  function _isoDay(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function _typedDateFormat(el) {
    try {
      const t = ((el.getAttribute('placeholder') || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('aria-describedby') && /date/i.test(el.getAttribute('aria-describedby')) ? '' : '')).toLowerCase();
      if (/mm\s*\/\s*dd\s*\/\s*yyyy/.test(t)) return 'mdy';
      if (/dd\s*\/\s*mm\s*\/\s*yyyy/.test(t)) return 'dmy';
      if (/yyyy\s*-\s*mm\s*-\s*dd/.test(t)) return 'iso';
      if (/^artdeco-date/i.test(el.getAttribute('name') || '') || el.closest('[data-test-date-form-component]')) return 'mdy';
    } catch (e) {}
    return '';
  }
  function _asTypedDate(fmt, iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return '';
    return fmt === 'mdy' ? m[2] + '/' + m[3] + '/' + m[1] : fmt === 'dmy' ? m[3] + '/' + m[2] + '/' + m[1] : iso;
  }
  function _numericBox(el) {
    try {
      if (String(el.type || '').toLowerCase() === 'number') return true;
      if (/-numeric$/i.test(el.id || '')) return true;
      return /^(?:numeric|decimal)$/i.test(el.getAttribute('inputmode') || '');
    } catch (e) { return false; }
  }
  // "60,000" -> "60000", "60k" -> "60000", "7 years" -> "7". No number, no answer.
  function _asNumber(v) {
    const s = String(v).replace(/(\d)[,\u00a0 ](?=\d{3}\b)/g, '$1');
    const m = s.match(/(\d+(?:\.\d+)?)\s*(k\b)?/i);
    if (!m) return '';
    const n = parseFloat(m[1]) * (m[2] ? 1000 : 1);
    return String(Math.round(n * 100) / 100);
  }

  function _startDate(label, value, profile) {
    // The date you sign a self-identification form on is today.
    if (/^\s*(?:today'?s )?date\s*\*?\s*$|signature date|date signed|today'?s date/i.test(String(label || ''))) return _isoDay(new Date());
    if (!/start|available|availability|join|commence/i.test(String(label || ''))) return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? value : '';
    const P = normaliseProfile(profile || {});
    const days = _days(P.notice_period || value || '');
    if (days == null) return '';
    const d = new Date(Date.now() + days * 86400000);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function _days(t) {
    const s = _lower(t);
    if (/immediate|right away|asap|now\b|no notice|\b0 days|none/.test(s)) return 0;
    const m = s.match(/(\d+(?:\.\d+)?)\s*(day|week|wk|month|mo)/);
    if (!m) return null;
    const n = parseFloat(m[1]);
    return /day/.test(m[2]) ? n : /w/.test(m[2]) ? n * 7 : n * 30;
  }
  function _yearsRange(t) {
    const s = _lower(t);
    let m = s.match(/(\d+)\s*(?:-|to|–)\s*(\d+)/);
    if (m) return [parseInt(m[1], 10), parseInt(m[2], 10)];
    m = s.match(/(\d+)\s*\+|more than (\d+)|over (\d+)|at least (\d+)/);
    if (m) return [parseInt(m[1] || m[2] || m[3] || m[4], 10), 99];
    m = s.match(/less than (\d+)|under (\d+)|fewer than (\d+)/);
    if (m) return [0, parseInt(m[1] || m[2] || m[3], 10) - 0.01];
    m = s.match(/^(\d+)\s*years?$/);
    if (m) return [parseInt(m[1], 10), parseInt(m[1], 10)];
    return null;
  }

  // Money in an option: "€50,000 - €70,000", "50k-70k", "Under €50,000", "Over 90k".
  function _moneyNums(t) {
    const out = [];
    for (const m of String(t || '').matchAll(/(\d[\d,.]*)\s*(k\b)?/gi)) {
      let n = parseFloat(m[1].replace(/,/g, ''));
      if (!isFinite(n)) continue;
      if (m[2]) n *= 1000;
      if (n >= 1000) out.push(n);
    }
    return out;
  }
  function _moneyOf(t) { const n = _moneyNums(t); return n.length ? n[0] : null; }
  function _moneyRange(t) {
    const s = _lower(t), n = _moneyNums(t);
    if (!n.length) return null;
    if (/under|less than|below|up to|<|fewer/.test(s)) return [0, n[0] - 0.01];
    if (/over|more than|above|\+|>|or more/.test(s) && n.length === 1) return [n[0], Infinity];
    if (n.length >= 2) return [Math.min(n[0], n[1]), Math.max(n[0], n[1])];
    return [n[0], n[0]];
  }

  /**
   * The option text that answers `question` for this profile, or ''.
   * texts: the option labels. wanted: the plain answer, if one exists.
   */
  const _BIRTH_PLACE = /\b(?:country|city|town|place|state|county|region) (?:of|in which you were) (?:your )?(?:birth|born)\b|\bbirth ?(?:country|place|city|town)\b|\b(?:where|which (?:country|city|town)|what (?:country|city|town)) (?:were|was) you born\b/;
  function chooseOption(question, texts, profile, wanted) {
    const opts = (texts || []).map(String).filter((t) => t.trim() && !/^(select|choose|please select|--|none selected)/i.test(t.trim()) && !_NOT_ANSWERED.test(t));
    // German forms ask "Are you severely disabled?" with only "Disabled" and
    // "No selection" (Isar Aerospace, live 29 Dec 2026): here that is an answer.
    if (/\bdisabled\b|disabilit/i.test(question || '') && (/^\s*no\s*$/i.test(wanted || '') || _isDecline(wanted)) && opts.length === 1 && /^\s*(?:severely )?disabled\s*$/i.test(opts[0])) {
      return (texts || []).map(String).find((t) => _NOT_ANSWERED.test(t)) || '';
    }
    if (!opts.length) return '';
    const P = normaliseProfile(profile || {});
    const q = _lower(_coreQuestion(question));
    const w = _lower(wanted);
    if (agreementAsks(question)) {
      const a = _lower(yesNoFor(question, P)), hit = a ? opts.filter((t) => new RegExp('^\\s*' + a + '\\b', 'i').test(t)) : [];
      if (hit.length) return hit.length === 1 ? hit[0] : '';
    }
    // Your declaration, on a Yes/No list.
    if (_DECLARES.test(question || '') && !yoursAlone(question)) {
      const yes = opts.filter((t) => /^\s*(?:yes|i (?:agree|confirm|declare|accept|acknowledge)|agree|confirm|accept)\b/i.test(t) && !/\bnot\b/i.test(t));
      if (yes.length === 1) return yes[0];
    }
    // Where you were born, unless your profile says: never your home country.
    if (_BIRTH_PLACE.test(q)) return w ? opts.find((t) => _lower(t) === w || (_toIso(t) && _toIso(t) === _toIso(wanted))) || '' : '';
    // EXPORT CONTROL FOLLOW-UPS (Fin, 13 Dec): "Do you hold an ADDITIONAL
    // citizenship ... that is NOT Iran, Cuba...?" and "In which country did
    // you obtain citizenship first?" offering N/A, Iran..., The additional
    // country. Not a national of any of them: N/A, however many citizenships
    // you hold. The form's own note says "If you answered No to above
    // question(s), choose N/A here" (28 Dec 2026).
    if (/\b(?:iran|cuba|north korea|syria)\b/.test(q + ' ' + _lower(opts.join(' '))) && /citizen|national|residen/.test(q) && /\b(?:additional|which country|what country|first)\b/.test(q)) {
      const mine = _lower([P.citizenship, P.nationality, P.country].filter(Boolean).join(' '));
      const na = opts.find((t) => /^\s*(?:n\/?a|not applicable)\b/i.test(t));
      if (na && !/\b(?:iran|cuba|north korea|syria)/.test(mine) && !_nations(P).some((c) => /^(?:IR|CU|KP|SY)$/.test(c))) return na;
    }
    // Do you live there, or would you move? Both are on offer: your home and
    // your relocation answer decide, never a bare Yes.
    if (opts.some((t) => /relocat/i.test(t)) && opts.some((t) => /\b(?:based|located|living|live)\b/i.test(t) || /^\s*yes\s*$/i.test(t)) && /\b(?:office|location|based|located|live|city|hub)\b/.test(q) && !/relocat/.test(q)) {
      const city = _lower(P.city);
      if (city && city.length > 2 && P._jobLocation) {
        if (_namesHome(P._jobLocation + ' ' + q, P)) {
          const here = _pick(opts, [(t) => /^yes\b/.test(t) && !/relocat/.test(t), (t) => /\b(?:based|live|located)\b/.test(t) && !/\bnot\b|relocat/.test(t)]);
          if (here) return here;
        } else {
          const move = _pref(P.willing_to_relocate, '');
          const go = move === 'Yes' ? opts.find((t) => /relocat/i.test(t) && !/(?:prefer|rather|not|n't|unable)\b[^,.]{0,20}\brelocat/i.test(t.replace(/not (?:currently )?(?:based|located|in)\b[^,.]*/i, ''))) : '';
          return go || '';
        }
      }
    }
    // "What is your level of English?": your saved level, else fluent (the
    // whole application is in English). Another language: only what you list.
    if (/\b(?:level|proficien\w*|fluen\w*|skills?|speak\w*)\b/.test(q) && !/programming/.test(q)) {
      const lang = _languageIn(q.replace(/[^a-z ]/g, ' '));
      if (lang) {
        const list = _languages(P);
        const lvl = _lower(_languageLevel(P, String(lang).toLowerCase()));
        if (lang === 'english' || lvl) {
          const r = /native|bilingual|mother/.test(lvl) ? [(t) => /native|bilingual/.test(t)] : [];
          const top = !lvl || /native|fluent|full|c2|bilingual/.test(lvl);
          const hit = _pick(opts, top ? r.concat([(t) => /fluent|full professional|\bc2\b/.test(t) && !/\bnot\b/.test(t), (t) => /\bc1\b|advanced|professional/.test(t), (t) => /native/.test(t)])
            : [(t) => t.indexOf(lvl) !== -1]);
          if (hit) return hit;
        } else if (list.length) {
          const none = _pick(opts, [(t) => /^(?:no proficiency|none|not at all|no knowledge)\b/.test(t)]);
          if (none) return none;
        }
      }
    }
    // "Current Location" offering countries (Australia ... Ireland ...):
    // your country. A city answer ("Dublin") matched none of them.
    if (/^(?:current |your |present )?(?:location|country|country of residence|where (?:are you (?:currently )?(?:based|located|living)|do you (?:currently )?live))\b/.test(q)) {
      const home = _toIso(P.country || '');
      const bareC = (t) => _lower(t).replace(/\s*\(.*\)$/, '').trim();
      const own = home && opts.find((t) => _toIso(bareC(t)) === home);
      if (own) return own;
    }
    // "Please confirm your preferred method of communication": the plain
    // email option (Dell on Oracle offers Email / Email SMS / Email
    // WhatsApp), or your saved preference when one names a channel.
    if (/prefer\w* (?:method|mode|way|channel|means) of (?:communication|contact)|how (?:would you|do you|should we)\b.{0,30}\b(?:contact|communicat|reach)/.test(q)) {
      const want = _lower(P.preferred_contact_method || P.contact_preference || 'email');
      const exact = opts.find((t) => _lower(t).trim() === want);
      if (exact) return exact;
      const starts = opts.filter((t) => _lower(t).indexOf(want) === 0).sort((a, b) => a.length - b.length)[0];
      return starts || '';
    }
    // "Would you consider relocating?" with "I am local to where the job
    // is posted" among the answers (Workday): the true answer that keeps
    // you in, when the job is in your city. Picked before a plain Yes.
    if (/relocat|willing to move/.test(q)) {
      const city = _lower(P.city);
      const local = opts.find((t) => /\b(?:i am|i'm|already)\b.{0,20}\b(?:local|based|living|live)\b|\blocal to\b/i.test(t) && !/\bnot\b/i.test(t));
      if (local && city && city.length > 2 && _namesHome(P._jobLocation, P)) return local;
    }
    // Contact about other roles, marketing, talent community: always the
    // "No, please do not contact me" side (Salesforce on Workday).
    if (opts.length >= 2 && opts.every((t) => /contact|opportunit|marketing|newsletter|talent (?:community|network|pool)|job alerts?|keep (?:me|you) (?:informed|updated)/i.test(t))) {
      const no = _pick(opts, [(t) => /^no\b|\b(?:do not|don't|not)\b.{0,20}\b(?:contact|send|subscribe|inform|keep)/.test(t)]);
      if (no) return no;
    }
    const direct = w && soleMatch(opts.map((t) => ({ textContent: t })), wanted);
    if (direct) return direct.textContent;

    // Your subject is not on the list: the broader one it belongs to,
    // named exactly, else the list's own "Other".
    if (_FIELD_Q.test(q) && w) {
      for (const f of _fieldFallbacks(wanted)) {
        const hit = opts.find((t) => _sameSubject(t, f));
        if (hit) return hit;
      }
      const other = opts.find((t) => /^\s*other\b/i.test(t) && !/please specify.*\b(?:not|never)\b/i.test(t));
      if (other) return other;
      return '';
    }

    // "Which of these countries are you based in?" with the places as the
    // choices: yours, or the "none of these" choice when yours is not there.
    if (_ASKS_RESIDENCE.test(q.split('?')[0]) || /^(?:which|what|in which) (?:of (?:these|the following) )?(?:country|countries|state|states)\b.{0,30}\b(?:based|live|reside|located)\b/.test(q)) {
      const home = _toIso(P.country || '');
      const state = _lower(P.state), city = _lower(P.city);
      // "No" is an answer, not Norway.
      const bare = (t) => (/^(?:yes|no)$/i.test(String(t).trim()) ? '-' : _lower(t).replace(/\s*\(.*\)$/, '').replace(/^republic of /, '').trim());
      const place = (t) => !!ISO2_NAMES[_toIso(bare(t))] || !!_REGION_COUNTRY[bare(t)];
      const own = opts.find((t) => (home && _toIso(bare(t)) === home) || (city && bare(t) === city) || bare(t) === _lower(_homeCity(P)) && !!city || (state && bare(t) === state));
      if (own) return own;
      if (home && opts.some(place)) {
        const none = _pick(opts, [(t) => /none of (?:these|the above)|not listed|\bother\b|outside|elsewhere|not applicable|\bn\/a\b|i do not|i don't|neither|\bno\b/.test(t)]);
        if (none) return none;
      }
    }

    // Where did you hear about this role?
    if (HOW_HEARD.test(q) && !/open source/.test(q)) {
      const own = _lower(P.how_heard), from = _cameFrom();
      // A site is named only when you came from it: "Glassdoor" was picked
      // because it is a job board (Real Chemistry, 29 Dec 2026).
      const named = (t) => _BOARD_NAMES.test(t);
      return _pick(opts, [
        (t) => !!own && (t === own || t.startsWith(own) || own.startsWith(t)),
        (t) => !!from && t.replace(/[^a-z]/g, '').includes(from),
        (t) => /google|search engine|web search|online search|internet search|internet/.test(t),
        (t) => !named(t) && /job (board|site|posting|search)|jobs board|online job/.test(t),
        (t) => /job (board|site)|jobs board/.test(t),
        (t) => /company('s)? (website|site|careers?)|careers? (page|site|website)|our website/.test(t),
        (t) => /^other\b|\bother\b/.test(t),
        (t) => /linkedin/.test(t),
        (t) => named(t),
      ]);
    }

    const allowed = authorisedCountries(P);
    const home = _toIso(P.country || '');
    // "What is your current visa or immigration status?" is about where you live now.
    const iso = countryInQuestion(question) || (/(country|where) (where |in which )?you (live|reside|are based)|your country|country of residence|this country|current country|(visa|immigration|residency|residence|citizenship|work) status|(?:work )?authori[sz]ation status|right to work status|work permit status|immigration (?:permission|stamp|category)|(?:existing|current) (?:permission|permit|visa)/.test(q) ? home : '')
      // "...in the country in which this role is located?": the job's own
      // country, as authorisedForQuestion reads it (Fin, 13 Dec).
      || (/authori[sz]|right to work|eligib|entitled to work|work permit|permission to work|sponsor|\bvisa\b/.test(q) && P._jobLocation ? jobCountry(P._jobLocation) : '');
    const citizen = _citizenshipCodes(P);
    const byNationality = !!iso && (citizen.indexOf(iso) !== -1 || (_EEA.indexOf(iso) !== -1 && citizen.some((c) => _EEA.indexOf(c) !== -1))
      || ((iso === 'IE' || iso === 'GB') && citizen.some((c) => c === 'IE' || c === 'GB' || c === 'UK')));
    // Nothing on file about where you may work is unknown, not "no".
    const authorised = iso && (allowed.length || citizen.length) ? allowed.indexOf(iso) !== -1 : null;

    // Sponsorship: asked the other way round.
    if (/sponsor/.test(q)) {
      if (authorised === null) return '';
      return authorised
        ? _pick(opts, [(t) => /\b(no|not|don't|do not|won't|will not)\b.*\b(require|need|sponsor)/.test(t) || /no sponsorship|not required/.test(t), (t) => /\b(?:i am|i'm|already) (?:eligible|authori[sz]ed|entitled)\b/.test(t) && !/\bnot\b/.test(t), (t) => /^no\b/.test(t)])
        : _pick(opts, [(t) => /\b(require|need)\b/.test(t) && !/\b(not|don't|do not|won't|will not)\b/.test(t), (t) => /^yes\b/.test(t)]);
    }

    // Work authorisation, however the options put it.
    // "Which of the following best describes your existing immigration
    // permission?" (Fidelity Workday, 25 Dec 2026: Irish / EEA / EU / UK
    // Passport Holder, Stamp 4, Critical Skills...): answered "No" and left blank.
    if (/authori[sz]|right to work|eligib|legally|entitled to work|work permit|work status|immigration status|immigration (?:permission|stamp|category)|(?:existing|current) (?:permission|permit) to|visa (?:situation|status)|permission to work/.test(q) && !/\bexperience\b/.test(q)) {
      if (authorised === null) return '';
      // ANOTHER COUNTRY'S CITIZENSHIP IS NEVER YOURS. "U.S. Citizen/Permanent
      // Resident" was picked for an Irish citizen on a Dublin job (JazzHR's
      // standard list, 24 Dec 2026). Nor is "I have an ongoing application".
      for (let i = opts.length - 1; i >= 0; i--) {
        const t = _lower(opts[i]);
        const c = !/citizen|permanent resident|national of/.test(t) ? '' : countryInQuestion(opts[i])
          || (_citizenshipCodes({ citizenship: (t.match(/([a-z]+) (?:citizen|national)\b/) || [])[1] || '' }).find((x) => ISO2_NAMES[x]) || '');
        if ((c && c !== 'EU' && citizen.indexOf(c) === -1 && allowed.indexOf(c) === -1)
          || (byNationality && /\bnon[- ]?citizen\b/.test(t))
          || /\b(?:ongoing|pending|in progress)\b.*\b(?:application|permit|visa)|\b(?:application|permit|visa)\b.*\b(?:ongoing|pending|in progress)\b/.test(t)) opts.splice(i, 1);
      }
      if (!opts.length) return '';
      if (opts.some((x) => /\bcan work\b.*\bwithout\b.*\bsponsor/i.test(x)) && opts.some((x) => /\brequire\b.*\bsponsor/i.test(x))) {
        return authorised ? _pick(opts, [(t) => /\bcan work\b.*\bwithout\b.*\bsponsor/.test(t)]) : _pick(opts, [(t) => /\brequire\b.*\bsponsor/.test(t) && !/\bwithout\b/.test(t)]);
      }
      if (!authorised) return _pick(opts, [(t) => NEGATIVE.test(t) && /authori[sz]|eligib|right|permit|sponsor|visa/.test(t), (t) => /^no\b/.test(t), (t) => /\b(?:seeking|require|need)\b.*\b(?:authori[sz]ation|sponsorship|visa|permit)\b/.test(t)]);
      const positive = (t) => !NEGATIVE.test(t.replace(/\bno (sponsorship|visa)\b/g, '')) || /^yes\b/.test(t);
      // "U.S. Citizen" and "Irish citizen" on one list: the one that lets you
      // work where the job is, not the first (28 Dec 2026).
      const gives = (t) => (/citizen|national|passport/.test(t) && _citizenshipCodes({ citizenship: (t.match(/([a-z]+) (?:citizen|national|passport)\b/) || [])[1] || '' })[0]) || (/citizen/.test(t) && countryInQuestion(t)) || '';
      const EU = (c) => _EEA.indexOf(c) !== -1;
      return _pick(opts, [
        ...[jobCountry(P._jobLocation || ''), iso].filter(Boolean).flatMap((at) => [
          (t) => positive(t) && gives(t) === at && citizen.indexOf(at) !== -1,
          (t) => positive(t) && citizen.indexOf(gives(t)) !== -1 && ((EU(at) && EU(gives(t))) || (at === 'GB' && gives(t) === 'IE')),
        ]),
        (t) => byNationality && positive(t) && /nationality|citizen|national of|passport|by birth|eu\/eea|eea|european union/.test(t),
        (t) => byNationality && positive(t) && /authori[sz]ed|eligible|right to work|entitled|permitted/.test(t) && !/permit|visa|stamp|residence card|green card|sponsor/.test(t),
        (t) => !byNationality && positive(t) && /permit|visa|stamp|residence|green card|permanent resident/.test(t),
        (t) => positive(t) && /authori[sz]ed|eligible|right to work|entitled|permitted/.test(t),
        (t) => /^yes\b/.test(t),
      ]);
    }

    // Relocation.
    if (/relocat|willing to move|move to/.test(q) && P.willing_to_relocate != null && P.willing_to_relocate !== '') {
      const yes = P.willing_to_relocate === true || /^(yes|true|y)$/i.test(String(P.willing_to_relocate));
      return yes ? _pick(opts, [(t) => /^yes\b|willing|open to/.test(t) && !/\bnot\b/.test(t)])
        : _pick(opts, [(t) => /^no\b|not willing|\bnot\b/.test(t)]);
    }

    // Notice period / start date: the nearest option to the profile's.
    if (/notice|start|available|availability|join/.test(q) && P.notice_period) {
      const want = _days(P.notice_period);
      if (want != null) {
        let best = '', gap = Infinity;
        for (const t of opts) {
          const d = _days(t);
          if (d == null) continue;
          const g = Math.abs(d - want) + (d < want ? 0.5 : 0);   // never promise sooner than true, on a tie
          if (g < gap) { gap = g; best = t; }
        }
        if (best) return best;
      }
    }

    // Consent: the agreeing option, never a marketing opt-in.
    if (/consent|agree|acknowledge|privacy|terms|gdpr|data (?:protection|processing|storage)|store (?:my|your) data|retain (?:my|your)|background check|drug (?:test|screen)|reference check/.test(q)
        && !/^(?:do|have) you (?:have|had|got)\b.{0,60}\bexperience\b/.test(q)
        && !/marketing|newsletter|subscribe|promotional|job alerts?|updates about|new (?:job )?opportunities|keep (?:me|you) (?:informed|updated)/.test(q)) {
      const hit = _pick(opts, [(t) => /^(?:yes|i agree|i consent|i accept|i acknowledge|i understand|agree|accept|consent|acknowledged?)\b/.test(t) && !/\b(?:not|don't|do not|decline|disagree)\b/.test(t)]);
      if (hit) return hit;
    }

    // Which office: the one in your city, or your country.
    if (/which office|office location|preferred (?:office|location)|work location|location preference|which location/.test(q)) {
      const city = _lower(_homeCity(P)), home = _toIso(P.country || '');
      // THE ROLE'S OWN OFFICE FIRST (Fidelity Workday, 25 Dec 2026): "your
      // scheduled week is tied to the location listed for this role ...
      // select which office location you are applying to" offered Galway and
      // Dublin; you live in Lucan, so neither matched and Galway was taken
      // for a Dublin job. A place an option names (its capitalised words)
      // that the job's location names wins, then your city or county.
      const placesOf = (raw) => (String(raw).match(/[A-Z][a-zA-Z\u00C0-\u017F'-]{2,}/g) || [])
        .filter((w, i, a) => !(i === 0 && String(raw).trim().indexOf(w) === 0) && !/^(Yes|No|Not|The|This|Office|Location|Hybrid|Remote|Onsite|On-site|Requirement|Select|None|Other|Please|Prefer)$/.test(w));
      const inText = (txt, w) => !!txt && new RegExp('\\b' + w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(txt);
      // A remote job's location (zerohash, "New York, NY, US - Remote") is
      // where the team sits, not an office you would go to: not used here.
      const jobLoc = /\bremote\b/i.test(String(P._jobLocation || '')) ? '' : _lower(P._jobLocation || '');
      const county = _lower(P.county || P.state || '').replace(/^co\.?\s+|^county\s+/, '');
      const byPlace = (txt) => { if (!txt) return ''; const hits = opts.filter((t) => placesOf(t).some((w) => inText(txt, w))); return hits.length === 1 ? hits[0] : ''; };
      const placed = byPlace(jobLoc) || byPlace(city) || byPlace(county);
      if (placed) return placed;
      const isoOf = (t) => { const parts = t.replace(/\s*\(.*\)$/, '').split(/\s*,\s*/); return _toIso(parts[parts.length - 1]) || _toIso(t); };
      const hit = _pick(opts, [(t) => !!city && t.indexOf(city) !== -1, (t) => !!home && (_toIso(t.replace(/\s*\(.*\)$/, '')) === home || isoOf(t) === home)]);
      if (hit) return hit;
      // None in your city or country (zerohash on Breezy, 25 Dec 2026: New
      // York, Chicago, London, Amsterdam for someone in Dublin; a required
      // list left empty): the nearest office in a country you can work in.
      const NEAR = ['IE', 'GB', 'NL', 'BE', 'LU', 'FR', 'DE', 'DK', 'CH', 'AT', 'ES', 'PT', 'IT', 'SE', 'NO', 'FI', 'PL', 'CZ'];
      if (NEAR.indexOf(home) !== -1) {
        const ok = authorisedCountries(P);
        const can = (iso) => ok.has ? ok.has(iso) || (iso === 'GB' && ok.has('UK')) : [].concat(ok).indexOf(iso) !== -1;
        const near = opts.map((t) => ({ t, iso: isoOf(t) })).filter((x) => NEAR.indexOf(x.iso) !== -1 && can(x.iso))
          .sort((x, y) => NEAR.indexOf(x.iso) - NEAR.indexOf(y.iso))[0];
        if (near) return near.t;
      }
    }
    // Remote, hybrid or on-site: your saved preference, else hybrid, the
    // arrangement that fits either way.
    if (/work(?:ing)? (?:arrangement|model|setup|style|preference|mode)|workplace (?:type|preference)|remote,? hybrid|prefer to work|working pattern/.test(q)) {
      const want = _lower(P.work_mode || P.preferred_work_arrangement || P.workplace_preference || 'hybrid');
      const hit = _pick(opts, [(t) => t.indexOf(want) !== -1, (t) => /hybrid|flexible/.test(t)]);
      if (hit) return hit;
    }

    // Highest degree, however the options spell it.
    if (/degree|education|qualification/.test(q) && !/field|subject|major|discipline|school|institution|university name|college name|grade|gpa|year/.test(q)) {
      const level = _lower(P.degree_level || _degreeLevel(P.degree || '') || '');
      const tests = /doctor|phd/.test(level) ? [/ph\.?\s?d|doctor/]
        : /master/.test(level) ? [/master|\bm\.?sc\b|\bm\.?a\b|\bmba\b|\bm\.?eng\b|postgrad|level 9/]
        : /bachelor/.test(level) ? [/bachelor|\bb\.?sc\b|\bb\.?a\b|\bb\.?eng\b|\bb\.?s\b|undergrad|honours degree|level 8|university degree|^degree$/]
        : /higher diploma/.test(level) ? [/higher diploma|level 8/]
        : /associate/.test(level) ? [/associate|level 6|level 7/]
        : /diploma/.test(level) ? [/diploma/]
        : /high school/.test(level) ? [/high school|secondary|leaving cert|\bged\b|a[- ]levels?/] : [];
      const hit = _pick(opts, tests.map((re) => (t) => re.test(t) && !/\bsome\b|incomplete|in progress|currently|studying/.test(t)));
      if (hit) return hit;
    }

    // Salary as ranges: the one holding your expected salary.
    // The figure is the one a pay box would get (local currency, US range).
    if (/salary|compensation|remuneration|pay\b|package/.test(q) && P.expected_salary) {
      const pa = _PAY.forQuestion(question, P);
      const n = pa ? (pa.unit === 'year' ? pa.value : pa.value * _PAY.PER_YEAR[pa.unit]) : _moneyOf(P.expected_salary);
      if (n != null) {
        const hit = opts.find((t) => { const r = _moneyRange(t); return r && n >= r[0] && n <= r[1]; });
        if (hit) return hit;
      }
    }

    // Spoken languages: which you speak, and how well.
    if (/language|speak|fluen|proficien/.test(q)) {
      const mine = _languages(P);
      const named = _languageIn(q);
      if (named) {
        const me = mine.find((x) => x.name === named) || (named === 'english' ? { level: _TZ.WET.indexOf(home) !== -1 || ['US', 'CA', 'AU', 'NZ'].indexOf(home) !== -1 ? 'native' : 'fluent' } : null);
        if (me) {
          const lv = me.level || 'fluent';
          const order = /native|mother|first|bilingual|c2/.test(lv)
            ? [/native|bilingual|mother tongue|first language|\bc2\b/, /fluent|full professional|advanced|\bc1\b|proficient|expert/]
            : /fluent|full|advanced|c1|proficient/.test(lv)
              ? [/fluent|full professional|advanced|\bc1\b|proficient/, /professional|upper|\bb2\b/]
              : /basic|beginner|elementary|a1|a2/.test(lv)
                ? [/basic|beginner|elementary|limited|\ba[12]\b/]
                : [/professional working|intermediate|conversational|\bb[12]\b/, /fluent|full professional/];
          const hit = _pick(opts, order.map((re) => (t) => re.test(t) && !/\bno\b|none|not/.test(t)));
          if (hit) return hit;
        } else if (mine.length) {
          // A LANGUAGE YOU DO NOT SPEAK (LinkedIn, "proficiency in Dutch"):
          // the list was left on "Select an option" and the step refused.
          // The honest answer is the list's own "None".
          const none = opts.find((t) => /^\s*(?:none|no proficiency|not proficient|i do not speak (?:it|this language))\s*$/i.test(t));
          if (none) return none;
        }
      } else if (mine.length) {
        const ranked = mine.slice().sort((a, b) => (/native|mother|first|bilingual/.test(b.level) ? 1 : 0) - (/native|mother|first|bilingual/.test(a.level) ? 1 : 0));
        for (const x of ranked) {
          const hit = opts.find((t) => _languageIn(t) === x.name);
          if (hit) return hit;
        }
      }
    }

    // Time zone, from where you live.
    if (/time ?zone/.test(q)) {
      const z = _tzOf(P);
      const city = _lower(_homeCity(P));
      const tests = [(t) => !!city && t.indexOf(city) !== -1];
      if (z === 'WET') tests.push((t) => /\b(?:gmt|utc|wet|greenwich)\b(?!\s*[+-]\s*0?[1-9])|dublin|london|lisbon|irish|british/.test(t));
      if (z === 'CET') tests.push((t) => /\bcet\b|\bcest\b|central europe|(?:gmt|utc)\s*\+\s*0?1\b|berlin|paris|madrid|rome|amsterdam|brussels|vienna|warsaw/.test(t));
      if (z === 'EET') tests.push((t) => /\beet\b|\beest\b|eastern europe|(?:gmt|utc)\s*\+\s*0?2\b|helsinki|athens|bucharest|sofia|riga|vilnius|tallinn/.test(t));
      const hit = _pick(opts, tests);
      if (hit) return hit;
    }

    // Employment type: your preference, or full time.
    if (/employment type|job type|type of (?:employment|role|position|contract|work)|contract type|work type|preferred (?:employment|contract)/.test(q)) {
      const want = _lower(P.employment_type || P.job_type || 'full-time').replace(/[\s-]+/g, ' ');
      const hit = _pick(opts, [(t) => t.replace(/[\s-]+/g, ' ').indexOf(want) !== -1, (t) => /full[\s-]?time|permanent/.test(t)]);
      if (hit) return hit;
    }

    // Years of experience given as ranges.
    if (/years?/.test(q) && /experience/.test(q)) {
      // A number the plain answer already worked out (it knows skill-specific
      // years); the whole career only when the question is about the whole
      // career, never for "years of Kubernetes".
      const general = /years of (total |overall |professional |work |relevant |industry )?experience\??$|how many years of (total |overall |professional |work |relevant )?experience do you have\??$|total (years of )?experience/.test(q);
      const n = /^\d+(\.\d+)?$/.test(w) ? parseFloat(w) : (general ? _totalYears(P) : null);
      if (n != null) {
        const hit = opts.find((t) => { const r = _yearsRange(t); return r && n >= r[0] && n <= r[1]; });
        if (hit) return hit;
      }
    }

    // A country written another way: "Republic of Ireland", "Ireland (IE)".
    if (w && /country|nationality|citizenship|location|where/.test(q)) {
      const code = _toIso(wanted);
      const hit = opts.find((t) => _toIso(t) === code || _toIso(t.replace(/^republic of /i, '').replace(/\s*\(.*\)$/, '')) === code);
      if (hit) return hit;
      // "Irish" for Ireland, in a list of nationalities.
      const nat = /nationality|citizenship/.test(q) && code ? opts.find((t) => { const c = _citizenshipCodes({ citizenship: t }); return c.length === 1 && c[0] === code; }) : '';
      if (nat) return nat;
    }

    // The same answer in more words: the one option that shares most of them.
    if (w && w.length > 2) {
      const want = new Set(w.split(/[^a-z0-9]+/).filter((x) => x.length > 2));
      let best = '', score = 0, tie = false;
      for (const t of opts) {
        const words = _lower(t).split(/[^a-z0-9]+/).filter((x) => x.length > 2);
        if (!words.length) continue;
        let both = 0;
        for (const x of words) if (want.has(x)) both++;
        const sc = both / (new Set(words).size + want.size - both);
        if (sc > score) { score = sc; best = t; tie = false; } else if (sc === score && sc > 0) tie = true;
      }
      if (best && score >= 0.5 && !tie) return best;
    }
    return '';
  }

  function fillSelect(el, value, question, profile) {
    if (!el.options || !el.options.length) return false;
    // Skip if a real (non-placeholder) option is already chosen.
    const cur = el.options[el.selectedIndex];
    if (cur && cur.value && _clean(cur.textContent) && !/select|choose|^--|please/i.test(cur.textContent || '') && !_NOT_ANSWERED.test(cur.textContent || '')) return false;
    const choosable = Array.prototype.slice.call(el.options)
      .filter((opt) => !opt.disabled && !(opt.parentElement && opt.parentElement.disabled) && opt.value
        && _clean(opt.textContent) && !_NOT_ANSWERED.test(opt.textContent));
    // Exact on the label, then exact on the value, then -- only when
    // one option qualifies -- the leading-segment rule that lets
    // "Ireland" select "Ireland (IE)".
    let best = (value && (soleMatch(choosable, value)
      || soleMatch(choosable, value, (opt) => opt.value))) || null;
    if (!best && question) {
      const text = chooseOption(question, choosable.map((o) => o.textContent), profile, value);
      best = text ? choosable.find((o) => o.textContent === text) || null : null;
    }
    if (!best) return false;
    const proto = el.ownerDocument.defaultView.HTMLSelectElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, best.value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return el.value === best.value;
  }

  // A SELECT DRAWN AS SOMETHING ELSE. chosen.js (softgarden, older
  // JazzHR and many company sites) and select2 hide the real <select> and
  // show their own box beside it. The real select is still what the form
  // sends, so it is filled; the box beside it is then brought in line.
  function _enhancedUi(sel) {
    try {
      for (let n = sel.nextElementSibling, i = 0; n && i < 2; n = n.nextElementSibling, i++) {
        const c = String(n.className || '');
        if (/\bchosen-container\b|\bselect2-container\b/.test(c)) {
          const r = n.getBoundingClientRect();
          return r.width > 0 || r.height > 0 ? n : null;
        }
      }
    } catch (e) {}
    return null;
  }
  // chosen.js opens on mousedown and takes a row on mouseup; each row
  // carries data-option-array-index, the option's index in the select.
  // select2 follows the select's own change event, already sent.
  function _syncEnhancedUi(sel) {
    const box = _enhancedUi(sel);
    if (!box || !/\bchosen-container\b/.test(String(box.className || ''))) return;
    try {
      const opener = box.querySelector('.chosen-single, .chosen-choices') || box;
      opener.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
      const row = box.querySelector('.chosen-results li[data-option-array-index="' + sel.selectedIndex + '"]');
      if (row) {
        row.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
        row.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, button: 0 }));
      }
      // The box shows the answer even where chosen did not take the row.
      const shown = box.querySelector('.chosen-single > span');
      const opt = sel.options[sel.selectedIndex];
      if (shown && opt && shown.textContent !== opt.textContent) shown.textContent = opt.textContent;
      if (/\bchosen-with-drop\b/.test(String(box.className || ''))) box.classList.remove('chosen-with-drop', 'chosen-container-active');
    } catch (e) {}
  }
  /** Options a person could pick (not the "Select..." line). */
  function _realOptions(sel) {
    return Array.prototype.filter.call(sel.options || [], (op) => op.value && !op.disabled).length;
  }

  function _isLeverLocation(el) {
    return !!(el && el.tagName === 'INPUT' && (el.getAttribute('data-qa') === 'location-input' || el.id === 'location-input')
      && el.ownerDocument.querySelector('.dropdown-results'));
  }
  const _ISO3 = { ireland: 'IRL', 'united kingdom': 'GBR', uk: 'GBR', 'united states': 'USA', usa: 'USA', germany: 'DEU', france: 'FRA', spain: 'ESP', netherlands: 'NLD', canada: 'CAN', india: 'IND', nigeria: 'NGA', portugal: 'PRT', poland: 'POL', italy: 'ITA' };
  async function _leverLocation(el, profile) {
    const P = (profile && profile.profile) || profile || {};
    const city = String(_homeCity(P) || '').trim();
    const country = String(_country(P) || P.country || '').trim();
    if (!city) return false;
    const doc = el.ownerDocument;
    const d = Object.getOwnPropertyDescriptor(global.HTMLInputElement.prototype, 'value');
    try { el.focus(); } catch (e) {}
    let v = '';
    for (const ch of city) {
      el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: ch }));
      el.dispatchEvent(new KeyboardEvent('keypress', { bubbles: true, key: ch }));
      v += ch; if (d && d.set) d.set.call(el, v); else el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: ch }));
      await new Promise((r) => setTimeout(r, 70));
    }
    const until = Date.now() + 5000;
    let opts = [];
    while (Date.now() < until) {
      opts = Array.from(doc.querySelectorAll('.dropdown-results .dropdown-location, .dropdown-results > *')).filter((o) => _clean(o.textContent));
      if (opts.length) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    if (!opts.length) return false;
    const iso = _ISO3[country.toLowerCase()] || '';
    const low = (o) => _clean(o.textContent).toLowerCase();
    const pick = opts.find((o) => low(o).startsWith(city.toLowerCase()) && ((iso && new RegExp('\\b' + iso.toLowerCase() + '$').test(low(o))) || (country && low(o).includes(country.toLowerCase()))))
      || opts.find((o) => (iso && new RegExp('\\b' + iso.toLowerCase() + '$').test(low(o))) || (country && low(o).includes(country.toLowerCase())));
    if (!pick) return false;
    pick.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    pick.click();
    await new Promise((r) => setTimeout(r, 250));
    return !!String(el.value || '').trim();
  }

  function fillRadioGroup(doc, name, value, question, profile) {
    if (!name) return false;
    const group = doc.querySelectorAll('input[type="radio"][name="' + escapeSelector(name) + '"]');
    if (!group.length) return false;
    for (const r of group) if (r.checked) return false;   // already answered
    const usable = Array.prototype.filter.call(group, (r) => !r.disabled && isVisible(r));
    for (const r of usable) {
      const t = optionTextFor(r) || r.value;
      if (value && optionMatches(t, value)) return _choose(r);
    }
    if (question) {
      const texts = usable.map((r) => optionTextFor(r) || r.value);
      const text = chooseOption(question, texts, profile, value);
      const r = text ? usable[texts.indexOf(text)] : null;
      if (r) return _choose(r);
    }
    return false;
  }

  // A site's own button row can swallow a click on the hidden radio and leave
  // it unticked (ClearCompany, live 24 Dec 2026): then its label is pressed,
  // as a person would.
  function _choose(r) {
    r.click();
    const lab = !r.checked && r.closest && r.closest('label');
    if (lab) lab.click();
    return r.checked;
  }

  // ONE ENTRY OF A WORK OR EDUCATION HISTORY (Breezy, zerohash, live 25 Dec
  // 2026): its Company, Title, Summary and dates sit in one list item under
  // a "Start date" label, and every box was read as that label: Meta became
  // "1 month" and each degree started on the day you could. An entry has
  // its own filler (the history engines); the general one leaves it alone.
  // An entry: a company and a title, or a school and a field of study, with
  // dates, and a Delete control or a twin beside it.
  function _historyEntry(el) {
    const name = (x) => [x.getAttribute('placeholder'), x.getAttribute('aria-label'), x.getAttribute('ng-model'), x.getAttribute('name'), x.id].filter(Boolean).join(' ');
    let node = el.parentElement;
    for (let i = 0; node && i < 4; i++, node = node.parentElement) {
      if (/^(?:FORM|BODY)$/.test(node.tagName)) break;
      const f = Array.prototype.slice.call(node.querySelectorAll('input:not([type="hidden"]), textarea, select'));
      if (f.length < 3) continue;
      if (f.length > 12) break;
      const names = f.map(name).join(' | ');
      const job = /\b(?:company|employer|organi[sz]ation)/i.test(names) && /\b(?:title|position|role)\b/i.test(names);
      const school = /\b(?:school|university|college|institution)/i.test(names) && /field.?of.?study|\bdegree\b|\bmajor\b|discipline|qualification/i.test(names);
      // One entry only: a wider box holding several (or the whole section,
      // with the location list beside it) is not one.
      const many = (re) => f.filter((x) => re.test(name(x)) && x.type !== 'date').length > 1;
      if ((job && school) || many(/\b(?:company|employer)/i) || many(/\b(?:school|university|college|institution)/i)) break;
      const dated = f.some((x) => x.type === 'date') || /\b(?:start|end|from|to)\b.{0,12}\b(?:date|month|year)\b/i.test(node.textContent || '');
      if (!(job || school) || !dated) continue;
      const del = Array.prototype.some.call(node.querySelectorAll('a, button, [role="button"]'), (b) => /^(?:delete|remove)(?: (?:position|job|entry|education|school))?$/i.test(_clean(b.textContent || b.getAttribute('aria-label') || '')));
      const twin = node.parentElement && Array.prototype.filter.call(node.parentElement.children, (c) => c !== node && c.tagName === node.tagName && c.className === node.className).length > 0;
      if (del || twin) return true;
    }
    return false;
  }

  function _pastEmployerDetail(el, label) {
    // Your expected pay is not what a past job paid, and your town is not
    // your university's (Paylocity, 26 Dec 2026, live: "60000" as Meta's
    // starting and ending salary, "Lucan" as Imperial College's city).
    if (/^(?:starting|ending|beginning|final|last|previous|current) (?:salary|pay|wage)\b/i.test(_clean(label)) && /history|previous/i.test((el.id || '') + ' ' + (el.name || ''))) return true;
    if (/^educationHistory\.(?:city|state|zip)/i.test(el.id || '')) return true;
    if (!/phone|address|street|\bcity\b|\btown\b|\bcounty\b|\bstate\b|province|locality|administrative area|zip|post(?:al)? ?code|^country|start date|end date/i.test(label)) return false;
    let node = el;
    for (let i = 0; node && i < 14; i++, node = node.parentElement) {
      const t = (node.id || '') + ' ' + (typeof node.className === 'string' ? node.className : '') + ' ' + (node.getAttribute && node.getAttribute('name') || '');
      if (/work-?_?history/i.test(t)) return true;
      if (/^(?:FORM|BODY)$/.test(node.tagName)) break;
    }
    return false;
  }

  /** One whole mouse press, as a person's click arrives. */
  function _press(el) {
    const w = el.ownerDocument.defaultView || window;
    const o = { bubbles: true, cancelable: true, button: 0, detail: 1, view: w };
    const P = w.PointerEvent || w.MouseEvent;
    el.dispatchEvent(new P('pointerdown', o)); el.dispatchEvent(new w.MouseEvent('mousedown', o));
    try { el.focus(); } catch (e) {}
    el.dispatchEvent(new P('pointerup', o)); el.dispatchEvent(new w.MouseEvent('mouseup', o));
    el.dispatchEvent(new w.MouseEvent('click', o));
  }

  // THE CURRENCY AND PERIOD BESIDE A PAY BOX (Manatal, live 24 Dec 2026):
  // both lists start on their first line, so 100000 went in as Barbados
  // dollars an hour. They are set to what the figure was worked out in.
  // Only while the list still stands where the site put it.
  function _payList(el, label, profile) {
    if (!/salary|compensation|\bpay\b|\brate\b|remuneration|currency/i.test(label + ' ' + el.id + ' ' + el.name)) return false;
    const opts = Array.prototype.filter.call(el.options, (o) => _clean(o.text));
    const stock = Math.max(0, Array.prototype.findIndex.call(el.options, (o) => o.defaultSelected));
    if (opts.length < 2 || el.selectedIndex !== stock || /^\W*(?:select|choose|please)/i.test(opts[0].text)) return false;
    const isUnit = opts.every((o) => /^(?:an? |per )?(?:hour|hourly|day|daily|week|weekly|bi-?weekly|month|monthly|year|yearly|annual|annually|annum)$/i.test(_clean(o.text)));
    const isCur = !isUnit && opts.length > 5 && opts.filter((o) => _PAY.currencyIn(o.text) || /\b(?:dollar|euro|pound|franc|kron[ae]|peso|rupee|dinar|real|yen)\b/i.test(o.text)).length > opts.length / 3;
    if (!isUnit && !isCur) return false;
    const a = _PAY.forQuestion(label, normaliseProfile(profile || {}));
    if (!a) return false;
    const hit = isUnit
      ? opts.find((o) => ({ hour: /hour/i, day: /^(?:an? |per )?(?:day|daily)/i, week: /^(?:per )?week/i, month: /month/i, year: /year|annual|annum/i }[a.unit] || /$^/).test(o.text))
      : opts.find((o) => _PAY.currencyIn(o.text) === a.code);
    if (!hit || hit.selected) return false;
    el.value = hit.value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  // The site's own starting country, not an answer: Pinpoint opens every form
  // on "United Kingdom" (live, 24 Dec 2026), and a Dublin address went in
  // under it. Only a plain Country list whose address lines are still empty.
  function _defaultCountry(el, has, value, question) {
    if (!/^country(?: of residence)?$/i.test(_clean(question)) || !value) return false;
    const mine = _toIso(value), now = _toIso(has);
    if (!mine || !now || mine === now) return false;
    let node = el.parentElement;
    for (let i = 0; node && i < 8; i++, node = node.parentElement) {
      const lines = Array.prototype.filter.call(node.querySelectorAll('input'), (x) => x !== el && /address|town|city|post.?code|zip/i.test(x.id + ' ' + x.name) && !/country/i.test(x.name + x.id));
      if (lines.length) return lines.every((x) => !String(x.value || '').trim());
    }
    return false;
  }

  // A LIST THAT TAKES SEVERAL CITIZENSHIPS GETS ALL OF YOURS (Isar Aerospace,
  // live 29 Dec 2026): "Select your citizenship(s) (both present and past)"
  // sits above a declaration that it is complete, and only "Ireland" went in.
  // Only a control that shows its picks as chips takes more than one.
  async function _everyCitizenship(el, options) {
    try {
      const q = _lower(options.question || '');
      if (!/citizenship|nationalit/.test(q) || /\b(?:birth|born|primary|main|first|second|secondary|additional|dual|other)\b/.test(q)) return;
      const box = el.tagName === 'INPUT' && el.closest('[class*="value-container" i], [class*="control" i]');
      if (!box) return;
      const codes = (t) => _citizenshipCodes({ citizenship: String(t || '').replace(/\s+/g, ' ').trim() });
      const chips = () => Array.prototype.map.call(box.querySelectorAll('[class*="multi-value__label" i]'), (c) => codes(c.textContent)[0] || '?');
      if (!chips().length) return;
      const mine = _nations(normaliseProfile(options.profile || {}));
      // A country you did not list was chosen by you: the box is yours.
      if (mine.length < 2 || chips().some((c) => mine.indexOf(c) === -1)) return;
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const root = (el.closest('[class*="select__control" i]') || box).parentElement;
      // Greenhouse draws the open list at the end of the page, not under the box.
      const OPT = '[id^="react-select-"][id*="-option-"], [class*="select__option" i]';
      const list = () => {
        const own = Array.prototype.filter.call(root.querySelectorAll(OPT), isVisible);
        return own.length || el.getAttribute('aria-expanded') !== 'true' ? own : Array.prototype.filter.call(el.ownerDocument.querySelectorAll(OPT), isVisible);
      };
      for (const iso of mine) {
        if (chips().indexOf(iso) !== -1) continue;
        if (options.shouldContinue && !options.shouldContinue()) return;
        let hit = null;
        for (let i = 0; i < 12 && !hit; i++) {
          if (!list().length && i % 4 === 0) {
            try { el.focus(); } catch (e) {}
            // The whole press: with mousedown alone Greenhouse's list stays shut.
            for (const type of ['mousedown', 'mouseup']) el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
          }
          await wait(80);
          hit = list().find((o) => { const c = codes(o.textContent); return c.length === 1 && c[0] === iso; }) || null;
        }
        if (!hit) continue;
        hit.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        hit.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
        hit.click();
        for (let i = 0; i < 6 && chips().indexOf(iso) === -1; i++) await wait(60);
      }
      if (el.getAttribute('aria-expanded') === 'true' && typeof el.blur === 'function') { el.blur(); await wait(60); }
    } catch (e) {}
  }

  // Custom (non-<select>) dropdowns: LinkedIn/Ashby/Greenhouse render a
  // button + listbox. Open it, pick the matching option, and bail out
  // cleanly if the listbox never appears.
  async function fillCustomDropdown(el, value, options = {}) {
    try {
      const doc = el.ownerDocument;
      const isInput = el.tagName === 'INPUT';
      const previous = el.value || '';
      if (previous || el.getAttribute('aria-disabled') === 'true') return false;
      // ALREADY ANSWERED, ONLY ITS SEARCH BOX IS EMPTY (Greenhouse, Tigera,
      // 4 Dec 2026): a second pass typed "Yes" again beside the chosen "Yes"
      // chip, found no options left, and the text stayed with the list open.
      try {
        const cont = isInput && typeof el.closest === 'function' ? el.closest('[class*="value-container" i], [class*="control" i]') : null;
        const chip = cont && cont.querySelector('[class*="multi-value__label" i], [class*="single-value" i]');
        const has = chip ? String(chip.textContent || '').trim() : '';
        if (has && !_defaultCountry(el, has, value, options.question)) {
          await _everyCitizenship(el, options);
          return true;
        }
      } catch (e) {}
      const question = options.question || '';
      const profile = options.profile || null;
      if (!isInput && value && _clean(el.textContent) === _clean(value)) return true;   // already shows your answer
      el.click();
      try { el.focus(); } catch (e) {}
      // Many widgets open on the mouse sequence or ArrowDown, not click().
      for (const type of ['mousedown', 'mouseup']) {
        try { el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true })); } catch (e) {}
      }
      // Not on react-widgets (Paylocity, 22 Dec 2026): there ArrowDown picks
      // the next answer, so a question left for you turned to "Yes".
      if (!/\brw-dropdown-?list\b/.test(String(el.className || ''))) {
        try { el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', bubbles: true })); } catch (e) {}
      }
      // THE SUGGESTIONS DO NOT ARRIVE IN 350 MILLISECONDS.
      //
      // Greenhouse's Location field, and every other typeahead backed
      // by a geo or skills API, fetches its list over the network after
      // the first keystroke. One fixed sleep read the listbox before it
      // existed, found nothing, and fell through to the revert below --
      // which is how a required Location came out empty, flagged
      // "Please enter your location", on a form the extension had
      // otherwise filled correctly.
      //
      // The listbox is usually rendered at body level and tied to the
      // control by aria-controls/aria-owns, so the control's own
      // subtree holds nothing. The referenced box is preferred, but the
      // document-wide fallback now runs whether or not aria-controls is
      // present: plenty of widgets name a wrapper that stays empty
      // until the fetch lands and render the real list in a portal.
      const listOptions = () => {
        let found = [];
        const owns = el.getAttribute('aria-controls') || el.getAttribute('aria-owns');
        if (owns) {
          for (const id of owns.split(/\s+/)) {
            const rn = typeof el.getRootNode === 'function' ? el.getRootNode() : doc;
            const box = (rn && typeof rn.getElementById === 'function' && rn.getElementById(id)) || doc.getElementById(id);
            if (box) found.push(...box.querySelectorAll('[role="option"], li, [class*="option" i]'));
          }
        }
        // The widget's own open list, before any list left open elsewhere.
        if (!found.length && isInput && typeof el.closest === 'function') {
          const ctl = el.closest('[class*="select__control" i]');
          if (ctl && ctl.parentElement) found = Array.prototype.slice.call(ctl.parentElement.querySelectorAll('[id^="react-select-"][id*="-option-"], [class*="select__option" i]'));
        }
        if (!found.length) {
          found = Array.prototype.slice.call(
            doc.querySelectorAll('[role="option"], li[role="option"], [class*="option" i][role], [id^="react-select-"][id*="-option-"]'));
        }
        // A list drawn inside components (SmartRecruiters' City, 4 Dec 2026):
        // its options are in shadow roots the page-level search cannot see.
        if (!found.length && typeof el.getRootNode === 'function' && el.getRootNode() !== doc) {
          found = deepQueryAll(doc, '[role="option"]', 200);
        }
        return found.filter((o) => isVisible(o) && o.getAttribute('aria-disabled') !== 'true');
      };
      // An option whose words sit in a <slot> reads empty from inside its
      // component: its host carries them ("Dublin, Leinster, Ireland").
      const optText = (o) => {
        const own = String(o.textContent || '').replace(/\s+/g, ' ').trim();
        if (own) return own;
        try { const h = o.getRootNode().host; return h ? String(h.textContent || '').replace(/\s+/g, ' ').trim() : ''; } catch (e) { return ''; }
      };

      // READ THE LIST FIRST. The dropdown is opened and every option it
      // offers is read, then the one that answers the question is picked:
      // typing the answer first filtered away the very option meant
      // ("Yes" hides "I am authorized to work in this country due to my
      // nationality"). Typing is kept for search-as-you-type boxes that
      // list nothing until something is typed.
      const pickFrom = (list) => {
        if (!list.length) return null;
        const exact = value ? soleMatch(list, value, optText) : null;
        if (exact) return exact;
        // "Dublin" offers Dublin in Ireland and five Dublins in the US: the
        // one in your country (SmartRecruiters, Lever, 4 Dec 2026).
        if (value && /city|location|town|where .*(?:live|based)/i.test(question || '')) {
          const P = (profile && profile.profile) || profile || {};
          const ctry = String(_country(P) || P.country || '').toLowerCase();
          const head = String(value).split(',')[0].trim().toLowerCase();
          const same = list.filter((o) => optText(o).toLowerCase().startsWith(head));
          const home = ctry ? same.filter((o) => optText(o).toLowerCase().includes(ctry)) : [];
          if (home.length) return home[0];
          // A place that is not yours is never picked to fill the box:
          // Ashby's suggestions put "Lucan Heights" in Cohere's Location and
          // "Lucan, Dublin" in ElevenLabs' (24 Dec 2026). With no option
          // for your city in your country, the box waits for more letters
          // or for you.
          if (!/^(?:yes|no)$/i.test(String(value).trim())) {
            if (same.length && !ctry) return same[0];
            // A list of countries, not of cities (Fin's "Current Location",
            // 27 Dec 2026): yours, by its whole name. "Lucan, Dublin" was
            // typed instead, nothing matched, and the required box stayed empty.
            const iso = ctry ? _toIso(ctry) : '';
            return (iso && list.find((o) => _toIso(optText(o).toLowerCase().replace(/\s*\(.*\)$/, '').trim()) === iso)) || null;
          }
        }
        if (!question) return null;
        const texts = list.map(optText);
        const text = chooseOption(question, texts, profile, value);
        return text ? list[texts.indexOf(text)] : null;
      };

      let opts = [];
      let chosen = null;
      let typed = false;
      let pressed = false;
      const deadline = Date.now() + 2500;
      do {
        await new Promise((r) => setTimeout(r, 120));
        if (options.shouldContinue && !options.shouldContinue()) {
          if (isInput) setValue(el, previous);
          el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          return false;
        }
        opts = listOptions();
        chosen = pickFrom(opts);
        if (chosen) break;
        // A button list that answers only a whole mouse press (BambooHR's
        // Country and State, live 24 Dec 2026): click() alone never opened it.
        if (!isInput && !pressed && !opts.length && el.getAttribute('aria-expanded') === 'false' && Date.now() > deadline - 2100) {
          pressed = true;
          _press(el);
        }
        // Nothing listed yet (or nothing that answers it): a typeahead
        // needs a few letters. The answer's first word is enough to bring
        // up its options without filtering out a longer wording of it.
        if (!typed && isInput && !el.readOnly && value && Date.now() > deadline - 1900) {
          const probe = /^(yes|no)$/i.test(value) ? value : (String(value).split(/\s+/)[0].replace(/[,;:.]+$/, '') || String(value).split(/\s+/)[0]);
          setValue(el, probe);
          el.dispatchEvent(new KeyboardEvent('keydown', { key: probe.slice(-1), bubbles: true }));
          el.dispatchEvent(new KeyboardEvent('keyup', { key: probe.slice(-1), bubbles: true }));
          typed = true;
        }
      } while (Date.now() < deadline);

      // A subject list that searches as you type: the broader subjects your
      // own one belongs to, each searched in turn.
      const fixedSubject = _FIELD_Q.test(_lower(_coreQuestion(question)));
      if (!chosen && isInput && value && fixedSubject) {
        for (const f of _fieldFallbacks(value).concat(['Other'])) {
          setValue(el, f);
          el.dispatchEvent(new KeyboardEvent('keydown', { key: f.slice(-1), bubbles: true }));
          el.dispatchEvent(new KeyboardEvent('keyup', { key: f.slice(-1), bubbles: true }));
          typed = true;
          const until = Date.now() + 900;
          while (!chosen && Date.now() < until) {
            await new Promise((r) => setTimeout(r, 120));
            const list = listOptions();
            chosen = list.find((o) => _sameSubject(optText(o), f)) || pickFrom(list);
          }
          if (chosen) break;
        }
      }

      // Still nothing: the whole answer, as the old path did, so a
      // free-text typeahead (Location) keeps the applicant's own value.
      if (!chosen && isInput && value && !fixedSubject) {
        setValue(el, value);
        el.dispatchEvent(new KeyboardEvent('keydown', { key: value.slice(-1), bubbles: true }));
        el.dispatchEvent(new KeyboardEvent('keyup', { key: value.slice(-1), bubbles: true }));
        typed = true;
        const until = Date.now() + 1500;
        while (!chosen && Date.now() < until) {
          await new Promise((r) => setTimeout(r, 120));
          chosen = pickFrom(listOptions());
        }
      }

      if (chosen) {
        // THE ROW IS NOT THE BUTTON (LinkedIn, live 20 Dec 2026): each
        // suggestion is a role=option row holding a role=button, and the
        // handler sits on the button. A click on the row went nowhere.
        const hit = (chosen.querySelector && chosen.querySelector('[role="button"], button')) || chosen;
        for (const type of ['mousedown', 'mouseup']) {
          try { hit.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true })); } catch (e) {}
        }
        if (pressed) _press(hit); else hit.click();
        await new Promise((r) => setTimeout(r, 120));
        // A widget that reports its own state is believed. One that
        // reports nothing is judged on what the control now shows: a
        // click that put the value into the box IS the selection, and
        // demanding aria-selected as well threw those away.
        const picked = (chosen.textContent || '').replace(/\s+/g, ' ').trim();
        // THE SEARCH TEXT IS NOT THE ANSWER (3 Dec). On Greenhouse's
        // "Are you authorised to work in Ireland?" (Tigera, live) the "Yes"
        // chip was chosen and the "Yes" typed to search stayed in the box
        // beside it, with "No options" open. Once the widget shows the
        // choice outside its input, the leftover search text is cleared.
        // Still there live on 4 Dec: the clean-up waited on "typed", and a
        // synthetic Escape leaves react-select's menu open. Any leftover
        // text beside a chip that shows the choice goes, and a real blur
        // closes the menu with the choice kept.
        try {
          if (isInput && String(el.value || '').trim() && picked) {
            const cont = typeof el.closest === 'function' ? el.closest('[class*="value-container" i], [class*="control" i], [class*="multi" i]') : null;
            const chip = cont && cont.querySelector('[class*="multi-value__label" i], [class*="single-value" i], [class*="chip" i], [class*="tag" i]');
            if (chip && _lower(chip.textContent || '').includes(_lower(picked).slice(0, 20))) {
              const d = Object.getOwnPropertyDescriptor(global.HTMLInputElement.prototype, 'value');
              if (d && d.set) d.set.call(el, ''); else el.value = '';
              el.dispatchEvent(new Event('input', { bubbles: true }));
              await new Promise((r) => setTimeout(r, 60));
            }
          }
          if (isInput && el.getAttribute('aria-expanded') === 'true' && typeof el.blur === 'function') { el.blur(); await new Promise((r) => setTimeout(r, 60)); }
        } catch (e) {}
        const shown = isInput ? (el.value || ((typeof el.closest === 'function' && el.closest('[class*="value-container" i], [class*="control" i]')) || {}).textContent || '') : el.textContent;
        if (chosen.getAttribute('aria-selected') === 'true'
          || el.getAttribute('aria-expanded') === 'false'
          || (fixedSubject && picked && _lower(shown).includes(_lower(picked).slice(0, 20)))
          || optionMatches(shown, value) || optionStartsWith(shown, value)
          || (picked && _lower(shown).includes(_lower(picked).slice(0, 20)))) {
          await _everyCitizenship(el, options);
          return true;
        }
      }

      // NOTHING MATCHED, AND AN EMPTY REQUIRED FIELD IS NOT THE SAFER ANSWER.
      //
      // Wiping the box was meant to stop uncommitted filter text
      // passing for a selection. On a free-text typeahead -- which is
      // what a Location field is -- the typed value IS the answer: it
      // came from the saved profile, it is the applicant's own city,
      // and blanking it turns a filled form into one that will not
      // submit. Enter goes first, so a widget holding a highlighted
      // suggestion commits it; the value is then left in place and the
      // field blurred.
      //
      // A combobox that is not an input has no such answer to leave --
      // typed text means nothing there -- so it is still reverted, and
      // so is a box holding anything other than what we typed.
      if (isInput && !fixedSubject && String(el.value || '').trim() && optionMatches(el.value, value)) {
        el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.dispatchEvent(new Event('blur', { bubbles: true }));
        return true;
      }
      if (isInput) setValue(el, previous);
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return false;
    } catch (e) {
      return false;
    }
  }

  /**
   * Fill every fillable control inside `root`.
   * Honest by construction: never overwrites a value the user already
   * entered, never ticks a checkbox that isn't an explicit consent, and
   * never clicks a submit control.
   */
  /** A value another autofill tool left in a box, which your answer replaces. */
  function _foreignLeftover(had, label, value, dial) {
    const h = String(had || '').trim(), l = String(label || '').toLowerCase(), v = String(value || '').trim();
    if (!h || !v || h === v) return false;
    const letterBox = /cover letter|motivation|why (?:are|do) you|why .*interest|tell us|about yourself|additional information|message/.test(l);
    if (!letterBox && /^(?:I am writing to apply|I'?m writing to apply|I am excited to apply|I'?m excited to apply|I am thrilled|Dear (?:Hiring|Sir|Madam|Recruit)|Dear [^\n,]{2,60} team,)/i.test(h)) return true;
    const contactBox = /e-?mail|phone|mobile|contact|address|name/.test(l);
    if (!contactBox && /@[\w-]+\.[a-z]{2,}/i.test(h) && /\+?\d[\d\s().-]{7,}\d/.test(h) && /\b[A-Z]{3,}\s+[A-Z]{3,}\b/.test(h)) return true;
    // "087 426 1508" beside a +353 picker: the trunk 0 the code replaces.
    if (dial && h.replace(/\D/g, '') === '0' + v.replace(/\D/g, '')) return true;
    // THE SITE'S CV PARSER IS NOT YOU (Workable, 4 Dec 2026): it wrote
    // "Roubaix, France, Dublin, D04 XY12, Ireland, Dublin, D04 XY12,
    // Ireland" into Address. A place repeated in it, or a place your
    // answer does not hold, is put right.
    if (/address|location|city/.test(l)) {
      const seg = h.split(/\s*,\s*/).map((x) => x.toLowerCase()).filter(Boolean);
      if (seg.length !== new Set(seg).size) return true;
      const mine = v.toLowerCase();
      if (seg.length >= 2 && seg.some((x) => x.length > 2 && !/\d/.test(x) && mine.indexOf(x) === -1)) return true;
    }
    return false;
  }

  /**
   * The dial code a picker next to this phone box shows ("+353"), or ''.
   * Looks at the box's own group, a few levels up, for a select, button or
   * combobox reading "+<1 to 4 digits>", or an intl-tel-input style flag
   * container. Text inside the phone box itself does not count.
   */
  // The picker's closed list of every country ("Afghanistan +93" first)
  // is not its value: read on Greenhouse (3 Dec) before a country was
  // chosen, it made +93 this number's code.
  function _inPickerList(x) {
    try { return !!(x.closest && x.closest('[role="listbox"], [role="option"], [role="dialog"], .iti__dropdown-content, .iti__country-list')); } catch (e) { return false; }
  }

  // An element's text without the closed list of countries inside it: the
  // picker's wrapper holds both its shown value and that list.
  function _ownText(x) {
    try {
      if (!x.querySelector || !x.querySelector('[role="listbox"], [role="option"], [role="dialog"], .iti__dropdown-content, .iti__country-list')) return x.textContent || '';
      const c = x.cloneNode(true);
      c.querySelectorAll('[role="listbox"], [role="option"], [role="dialog"], .iti__dropdown-content, .iti__country-list').forEach((n) => n.remove());
      return c.textContent || '';
    } catch (e) { return x.textContent || ''; }
  }

  // THE FLAG LIST THAT FOLLOWS THE NUMBER (Recruitee's PhoneInput, Hostaway, 26
  // Dec 2026, live): the number box holds the code itself ("+43"), and the
  // list turns to the number's own country. Worked as a list of its own, it
  // landed on Jamaica and wiped the number to "+1".
  function _flagOfPhoneBox(el) {
    if (!el || String(el.type || '').toLowerCase() === 'tel') return false;
    const box = el.closest && el.closest('.PhoneInput');
    const tel = box && box.querySelector('input[type="tel"]');
    return !!tel && tel !== el && /^\+/.test(String(tel.value || '').trim());
  }
  function _dialCodeBeside(el) {
    try {
      let box = el.parentElement;
      for (let up = 0; box && up < 6; up++, box = box.parentElement) {
        const others = Array.from(box.querySelectorAll('select, button, [role="combobox"], [aria-haspopup="listbox"], .iti__selected-dial-code, .selected-dial-code, .PhoneInputCountry, .flag-dropdown, [class*="ountry"], [class*="dial"], [class*="Dial"], input'))
          .filter((x) => x !== el && !x.contains(el) && !_inPickerList(x));
        for (const x of others) {
          let t = '';
          if (x.tagName === 'SELECT') t = (x.options && x.selectedIndex >= 0 && x.options[x.selectedIndex]) ? (x.options[x.selectedIndex].text + ' ' + x.value) : x.value;
          // Oracle's code picker is an input named "phoneNumber" holding
          // "+353" (Dell, 6 Dec 2026): skipped for its name, the number went
          // in as +353… beside it and Oracle said "Enter a valid number".
          else if (x.tagName === 'INPUT') { if (x.type === 'hidden' || x.type === 'tel' || (/phone|tel/i.test(x.name || '') && !/^\s*\+\d{1,4}\s*$/.test(x.value || ''))) continue; t = x.value; }
          else t = _ownText(x) || x.getAttribute('aria-label') || x.getAttribute('title') || '';
          const m = String(t || '').match(/(?:^|[^\d+])\+\s?(\d{1,4})(?!\d)/) || String(t || '').trim().match(/^\+?(\d{1,4})$/);
          if (m && x.tagName !== 'INPUT') return '+' + m[1];
          if (m && x.tagName === 'INPUT' && /^\s*\+\d{1,4}\s*$/.test(t)) return '+' + m[1];
        }
        // Any text in the group reading "+353" on its own: the picker's
        // shown value, whatever element or class holds it. GitLab's
        // Greenhouse form (6 Nov) matched none of the selectors above.
        try {
          const doc = box.ownerDocument;
          const walker = doc.createTreeWalker(box, 4 /* NodeFilter.SHOW_TEXT */);
          for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            if (el.contains(n)) continue;
            if (n.parentElement && _inPickerList(n.parentElement)) continue;
            const m = /^\s*(?:[A-Z]{2}\s+)?\+\s?(\d{1,4})\s*$/.exec(n.nodeValue || '');
            if (m) return '+' + m[1];
          }
        } catch (e) {}
        // Stop once the group holds another question: the dial code must be this field's.
        if (box.querySelectorAll('input:not([type="hidden"]), textarea').length > 3) break;
      }
    } catch (e) {}
    return '';
  }

  // PAYLOCITY'S COUNTRY STARTS ON "United States" (22 Dec 2026), whoever
  // applies, so an Irish address went in as a US one and a US state was then
  // required. The country is set to yours, then the state when it is a US one.
  // The list opens on the box inside, and its rows are role=listitem.
  async function _paylocityAddress(scope, profile) {
    if (!/(^|\.)paylocity\.com$/i.test(location.hostname)) return 0;
    const P = normaliseProfile(profile || {});
    const doc = (scope && scope.ownerDocument) || document;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const pick = async (part, want) => {
      const wrap = doc.getElementById('public-site-address-' + part + '-select-wrapper');
      const input = doc.getElementById('public-site-address-' + part);
      const shownNow = () => { const w = doc.getElementById('public-site-address-' + part + '-select-wrapper'); const v = w && w.querySelector('.input-select-input-single-value'); return v ? _clean(v.textContent) : ''; };
      if (!wrap || !input || !want || _lower(shownNow()) === _lower(want)) return 0;
      // Only the site's own starting value is replaced, never your choice.
      if (!/^(?:united states|select\b.*)?$/i.test(shownNow())) return 0;
      const box = wrap.querySelector('.pcty-input-select-input-container') || wrap;
      for (const type of ['mousedown', 'mouseup', 'click']) box.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
      input.focus();
      setValue(input, want);
      let row = null;
      for (let i = 0; i < 15 && !row; i++) {
        await wait(120);
        const list = doc.getElementById('public-site-address-' + part + '-dropdown-list-container');
        row = list && Array.prototype.find.call(list.querySelectorAll('[role="listitem"], [role="option"]'), (r) => _lower(_clean(r.textContent)) === _lower(want));
      }
      if (!row) { setValue(input, ''); input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); input.blur(); return 0; }
      for (const type of ['mousedown', 'mouseup', 'click']) row.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
      const boxes = () => Array.prototype.map.call(doc.querySelectorAll('input[id^="public-site-address-"]'), (x) => x.id).join();
      const before = boxes();
      for (let i = 0; i < 10 && boxes() === before; i++) await wait(120);
      return _lower(shownNow()) === _lower(want) ? 1 : 0;
    };
    let n = await pick('country', String(_country(P) || P.country || '').trim());
    if (/^united states/i.test(String(_country(P) || P.country || ''))) n += await pick('us-state', String(P.state || '').trim());
    return n;
  }

  // "Type a skill and press enter" (Paylocity, 26 Dec 2026, live): the list was
  // typed as one text that never became a skill. One at a time, each with
  // Enter: this job's CV skills first, else those on your profile.
  function _skillTags(scope, profile) {
    const boxes = Array.prototype.filter.call(scope.querySelectorAll('.react-tagsinput-input'), (e) => /\bskills?\b/i.test(String(e.placeholder || '') + ' ' + String(e.id || '')));
    if (!boxes.length) return 0;
    const row = (/^SKILLS\s*\n+([^\n]+)/m.exec(String((profile && profile._docText) || '')) || [])[1] || '';
    const fromCv = row.replace(/^[^,:]{2,40}:\s*/, '').split(/\s*,\s*/).map((x) => x.trim()).filter((x) => x && x.length < 40);
    const names = (fromCv.length > 3 ? fromCv : _skillNames((profile && profile.skills) || [])).slice(0, 12);
    let n = 0;
    for (const el of boxes) {
      const box = el.closest('.react-tagsinput');
      const have = () => (box ? box.querySelectorAll('.react-tagsinput-tag').length : 0);
      if (have() || !names.length) continue;
      for (const name of names) {
        setValue(el, name);
        for (const type of ['keydown', 'keyup']) el.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
      }
      if (have()) n++;
      setValue(el, '');
    }
    return n;
  }

  // THE EMPLOYER A FORM SAYS IS THE ONE ON THE CV (Max, 27 Dec 2026): the CV
  // prints "Meta Platforms Inc" and the Company box said "Meta". Letters and
  // written answers keep the short name. Same list as aiapply-format.js.
  const _FULL_CO = { meta: 'Meta Platforms Inc', accenture: 'Accenture plc', citi: 'Citigroup Inc', citibank: 'Citigroup Inc' };
  function employerInFull(c) {
    const k = String(c || '').trim();
    return _FULL_CO[k.toLowerCase()] || k;
  }

  // THE JOB IT ASKS ABOUT, WHOLE (Paylocity, 26 Dec 2026, live): the company and
  // the title went in and the dates, "Currently Working Here" and what you
  // did stayed empty. Only the entry that already names your own role.
  function _paylocityHistory(scope, profile) {
    if (!/(^|\.)paylocity\.com$/i.test(location.hostname)) return 0;
    const roles = [].concat((profile && (profile.professional_experience || profile.work_experience || profile.experience)) || []).filter((r) => r && typeof r === 'object');
    const doc = (scope && scope.ownerDocument) || document;
    const low = (v) => _clean(String(v || '')).toLowerCase();
    let n = 0;
    for (let i = 0; i < 10; i++) {
      const co = doc.getElementById('workHistory.companyName.' + i);
      if (!co) break;
      // The first entry is your latest job; any other only when it is named.
      const r = low(co.value) ? roles.find((x) => [low(x.company || x.employer), low(employerInFull(x.company || x.employer))].includes(low(co.value))) : roles[i];
      if (!r) continue;
      const put = (id, v) => { const el = doc.getElementById(id); if (el && v && !String(el.value || '').trim() && setValue(el, v)) { el.dispatchEvent(new Event('blur', { bubbles: true })); n++; } };
      const my = (v) => { const m = /^(\d{4})-(\d{2})/.exec(String(v || '')); return m ? m[2] + '/' + m[1] : ''; };
      const start = r.startDate || r.start_date || r.start, end = r.endDate || r.end_date || r.end;
      const now = r.current === true || /^(?:present|current|now)?$/i.test(String(end || '').trim());
      put('workHistory.companyName.' + i, employerInFull(r.company || r.employer));
      put('workHistory.position.' + i, String(r.title || r.position || ''));
      put('txt-workHistory-startDate-' + i, my(start));
      const box = doc.getElementById('workHistory.currentlyWorkingHere.' + i);
      if (now && start) { if (box && !box.checked) { box.click(); n++; } }
      else put('txt-workHistory-endDate-' + i, my(end));
      const did = [].concat(r.bullets || r.achievements || r.responsibilities || r.description || []).map((b) => String((b && b.text) || b || '').trim()).filter(Boolean).slice(0, 3).map((b) => (/[.!?]$/.test(b) ? b : b + '.')).join(' ');
      put('workHistory.responsibilities.' + i, did.slice(0, 900));
    }
    return n;
  }

  // THE ROLES A CAREERS SITE READ OUT OF YOUR CV (Breezy, zerohash, live 25
  // Dec 2026): it parses the uploaded PDF into Work History, and read
  // "Meta Platforms, Inc." as no company at all, "Citigroup (Citi)" as
  // "Citigroup Citi", and "Present" as this month. Each entry whose title
  // and start month match one of your roles gets that role's company, and
  // no end date when you are still there. Each box is set once: what you
  // change after that is yours.
  const _tidied = new WeakMap();
  function tidyParsedHistory(scope, profile) {
    const roles = ((profile && (profile.professional_experience || profile.work_experience || profile.experience)) || []).filter((r) => r && typeof r === 'object');
    if (!roles.length || !scope || !scope.querySelectorAll) return 0;
    const ym = (v) => { const m = /^(\d{4})-(\d{2})/.exec(String(v || '').trim()); return m ? m[1] + '-' + m[2] : ''; };
    const low = (v) => _clean(String(v || '')).toLowerCase();
    let changed = 0;
    const put = (el, v) => {
      if (!el || _tidied.has(el) || el.value === v) return;
      const proto = el.tagName === 'TEXTAREA' ? el.ownerDocument.defaultView.HTMLTextAreaElement.prototype : el.ownerDocument.defaultView.HTMLInputElement.prototype;
      const d = Object.getOwnPropertyDescriptor(proto, 'value');
      if (d && d.set) d.set.call(el, v); else el.value = v;
      el.dispatchEvent(new el.ownerDocument.defaultView.Event('input', { bubbles: true }));
      el.dispatchEvent(new el.ownerDocument.defaultView.Event('change', { bubbles: true }));
      _tidied.set(el, v); changed++;
    };
    for (const t of scope.querySelectorAll('input[ng-model="candidatePosition.title"]')) {
      const li = t.closest('li') || t.parentElement;
      if (!li || !t.value) continue;
      const co = li.querySelector('[ng-model="candidatePosition.company_name"]');
      const st = li.querySelector('[ng-model="candidatePosition.date_start"]');
      const en = li.querySelector('[ng-model="candidatePosition.date_end"]');
      const start = ym(st && st.value);
      const mine = roles.filter((r) => low(r.title || r.job_title) === low(t.value));
      const role = mine.length === 1 && !start ? mine[0] : mine.find((r) => start && ym(r.startDate || r.start_date) === start);
      if (!role) continue;
      const short = _clean(String(role.company || role.company_name || '')), company = employerInFull(short);
      if (co && company && _tidied.get(co) === undefined) {
        const c = low(co.value);
        if (!c || (c !== low(company) && c.indexOf(low(short)) !== -1)) put(co, company);
      }
      const end = String(role.endDate || role.end_date || '');
      const current = role.current === true || role.is_current === true || /present|current|now/i.test(end) || (!end && !!(role.startDate || role.start_date));
      if (en && current && en.value) put(en, '');
    }
    return changed;
  }

  async function fillContainer(root, profile, opts) {
    // LazyApply is filling this page (lazyapply-sync.js): never two at once.
    if (global.JGLazy && global.JGLazy.running()) return { filled: 0, alreadySet: 0, answerable: 0, lazyapply: true };
    const o = { ...(opts || {}) };
    const doc = (root && root.ownerDocument) || document;
    const scope = root || doc;
    const seenRadio = new Set();
    let filled = 0;
    // Counted so callers can tell "nothing to do" apart from "nothing
    // found". A step whose fields the site already prefilled reports
    // filled=0, which is success, not failure.
    let alreadySet = 0;
    let answerable = 0;
    let lastSelectAt = 0;

    // The country first: Paylocity then draws new address boxes ("Locality",
    // "Administrative Area"), and a list made before held the old ones
    // (Post Acute Analytics, 26 Dec 2026, live: three required boxes empty).
    try { filled += await _paylocityAddress(scope, profile); } catch (e) {}

    // PHONE LAST (3 Dec). Greenhouse's form (Tigera, live) checks the phone
    // against its Country picker: typed while Country was still empty, the
    // number was flagged "Phone is required" and Country "Select a
    // country", and both flags stayed after Country was set. Filled after
    // every other control, the country and its dial code are already in
    // place, and the number goes in after the code, as a person types it.
    const isPhoneBox = (el) => {
      try {
        if (String(el.type || '').toLowerCase() === 'tel') return true;
        if (el.tagName !== 'INPUT') return false;
        return /phone|mobile|cell|telephone/i.test(String(el.id || '') + ' ' + String(el.name || '') + ' ' + String(el.getAttribute('autocomplete') || ''));
      } catch (e) { return false; }
    };
    const controls = (() => {
      const all = deepQueryAll(scope, 'input, select, textarea, [role="combobox"], [aria-haspopup="listbox"]');
      const list = Array.prototype.slice.call(all);
      return list.filter((el) => !isPhoneBox(el)).concat(list.filter(isPhoneBox));
    })();

    // DOES THIS FORM ASK FOR THE COUNTRY CODE SEPARATELY?
    //
    // Workday does, and most enterprise forms do. When it has its own
    // control, the number field must NOT repeat it, or the form receives
    // +353 twice over. From a real application, with Country Phone Code
    // already set to Ireland (+353) and the number field filled from the
    // profile:
    //
    //   +1 202 555 0100
    //   Error: Enter a phone number in the valid format. The number
    //   isn't recognized. Verify the country phone code and number.
    //
    // A required field, rejected, on a form the user cannot submit. So
    // the number is passed to answerFor as national when, and only when,
    // the country code has somewhere else to go.
    // A DATE SPLIT INTO MONTH, DAY AND YEAR BOXES (Workday). Read as one
    // field, the month box got "1 month" typed into it. The boxes are
    // grouped and filled as one date further down.
    const _part = (el) => {
      const t = ((el.getAttribute('data-automation-id') || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('placeholder') || '')).toLowerCase();
      return /datesectionmonth|\bmonth\b|\bmm\b/.test(t) ? 'm' : /datesectionday|\bday\b|\bdd\b/.test(t) ? 'd' : /datesectionyear|\byear\b|\byyyy\b/.test(t) ? 'y' : '';
    };
    const dateGroups = new Map();
    for (const el of controls) {
      if (el.tagName !== 'INPUT' || (el.type && !/^(text|tel|number|)$/i.test(el.type))) continue;
      const part = _part(el);
      if (!part || !el.parentElement) continue;
      const g = dateGroups.get(el.parentElement) || {};
      g[part] = el;
      dateGroups.set(el.parentElement, g);
    }
    const datePart = new Set();
    for (const [box, g] of dateGroups) {
      if (Object.keys(g).length < 2) { dateGroups.delete(box); continue; }
      for (const el of Object.values(g)) datePart.add(el);
    }

    let hasCountryCodeField = false;
    for (const el of controls) {
      try {
        const l = String(labelFor(el) || '').toLowerCase();
        if (/country.?code|phone.?code|dial.?code|calling.?code/.test(l) && !_flagOfPhoneBox(el)) {
          hasCountryCodeField = true;
          break;
        }
      } catch (e) {}
    }
    if (hasCountryCodeField) o.hasCountryCodeField = true;
    {
      const named = (re) => controls.some((el) => { try { return re.test(_clean(labelFor(el))) && isVisible(el); } catch (e) { return false; } });
      if (named(/^\W*province\W*$/i) && !named(/\bcounty\b/i)) o.provinceAlone = true;
      if (named(/^\W*(?:city|town|town ?\/ ?city|locality)\W*$/i) && named(/^(?:post(?:al)?(?: ?code)?|zip(?: ?code)?|eircode)\b/i)) o.cityAskedApart = true;
      if (named(/^\W*(?:last ?name|surname|family ?name)\W*$/i) && !named(/^\W*(?:first|given) ?name\W*$|^\W*forename/i)) o.surnameAskedApart = true;
    }
    try { if (/(^|\.)paylocity\.com$/i.test(location.hostname)) o.compactPhone = true; } catch (e) {}

    try { filled += _paylocityHistory(scope, profile); } catch (e) {}
    try { filled += _skillTags(scope, profile); } catch (e) {}
    try {
      // "Have you worked with us before?": who "us" is, from the tab.
      if (/(^|\.)paylocity\.com$/i.test(location.hostname) && profile && !profile._company) {
        const co = String(document.title || '').split(' - ')[0].trim();
        if (co && co.length < 80) profile = Object.assign({}, profile, { _company: co });
      }
    } catch (e) {}

    for (const el of controls) {
      if (o.shouldContinue && !o.shouldContinue()) break;
      try {
        const type = (el.type || '').toLowerCase();
        // LinkedIn's Dec 2026 typeahead (Location (city)) is a bare input
        // with data-testid="typeahead-input" and aria-autocomplete="list":
        // no combobox role, so it was typed into as text and never picked.
        const customDropdown = el.getAttribute('role') === 'combobox' || el.getAttribute('aria-haspopup') === 'listbox'
          || (el.tagName === 'INPUT' && el.getAttribute('data-testid') === 'typeahead-input')
          || (el.tagName === 'INPUT' && /^(?:list|both)$/i.test(el.getAttribute('aria-autocomplete') || '') && _onLinkedIn());
        if (['hidden', 'file', 'submit', 'reset', 'image', 'password'].includes(type) || (type === 'button' && !customDropdown)) continue;
        // A list that is not searchable keeps its input at 1px, unseen
        // (react-select; Pinpoint's Gender, live 24 Dec 2026): the drawn
        // control is what has to be on the page.
        const drawnList = el.getAttribute('role') === 'combobox' && el.closest('[class*="select__control" i]');
        if (!isVisible(el) && !(drawnList && isVisible(drawnList)) && !(el.tagName === 'SELECT' && !el.disabled && _enhancedUi(el))) continue;
        if (datePart.has(el)) continue;           // filled as one date below

        // Radios must resolve the GROUP question; their own label is just
        // the option text ("Yes"/"No") and yields no answer.
        const label = _withListedPlaces(el, (type === 'radio') ? questionFor(el) : labelFor(el));
        if (!label) continue;
        if (isTrapField(el, label)) continue;     // a bot trap: never filled
        // A PAST EMPLOYER'S OWN DETAILS (Paylocity, live 24 Dec 2026): your
        // phone went in as Meta's, your home as Meta's address, and your
        // notice period as the day you started there.
        if (_pastEmployerDetail(el, label)) continue;
        if (_historyEntry(el)) continue;
        if (_flagOfPhoneBox(el)) continue;
        if (el.classList.contains('react-tagsinput-input')) continue;   // one entry at a time, above

        // A control that only offers Yes and No has to be answered as a
        // QUESTION, not as a field. Asked as a field, "are you able to
        // commute to this location?" resolves to the user's city, no
        // option matches, and the step stalls on a required question.
        let boolOpts = null;
        if (el.tagName === 'SELECT') {
          boolOpts = Array.prototype.map.call(el.options, (op) => op.textContent);
        } else if (type === 'radio' && el.name) {
          boolOpts = Array.prototype.map.call(
            _rootOf(el).querySelectorAll('input[type="radio"][name="' + escapeSelector(el.name) + '"]'),
            (r) => optionTextFor(r) || r.value
          );
        } else if (type === 'checkbox') {
          boolOpts = null;                       // a checkbox is its own consent path
        }

        let value = '';
        if (type === 'checkbox') {
          // answerFor leaves consent blank on purpose (it is not a field),
          // so the question answerer decides; the tick below still only
          // happens on Apply for me, and never on a marketing opt-in.
          value = yesNoFor(label, profile);
        } else if (boolOpts && isYesNoOptions(boolOpts)) {
          value = yesNoFor(label, profile);
          // Fall back only if the general mapping produces a usable
          // Yes/No; anything else would never match an option anyway.
          if (!value) {
            const generic = answerFor(label, profile, o);
            if (/^(yes|no)$/i.test(String(generic).trim())) value = generic;
          }
        } else {
          // A phone box with a dial-code picker beside it ("+353" with a
          // flag), whatever the picker's label says: "Country" on 5 Nov.
          const code = (type === 'tel' || /phone|mobile|cell|telephone/i.test(String(label || ''))) ? _dialCodeBeside(el) : '';
          value = answerFor(label, profile, code ? Object.assign({}, o, { dialCodeBeside: code }) : o);
          if (!value && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !_numericBox(el)))) {
            const fu = {};
            value = _followUpAnswer(el, label, controls, fu);
            if (!value && fu.above) value = _detailsFromCv(fu.above, el, profile);
            // LinkedIn has no tailored CV: written experience questions are
            // answered from the profile's own CV bullets (other sites keep
            // composing from the tailored CV in apply-engine / Workday).
            if (!value && !_followUpCondition(label) && _onLinkedIn()) value = _experienceFromCv(label, el, profile);
          }
        }
        // A choice control is answered from its own options even when no
        // plain answer exists: "Where did you hear about us?" offering
        // "Google search", or a work-authorisation question whose options
        // are sentences. Every option is read before one is picked.
        const isChoice = el.tagName === 'SELECT' || type === 'radio' || customDropdown;
        // A date box: the day you could start (today plus your notice
        // period), or today on a form you sign. Anything else is left.
        if (type === 'date') value = _startDate(label, value, profile);
        // A DATE TYPED AS TEXT (LinkedIn's "Earliest start date", mm/dd/yyyy):
        // "1 month" went in and the step was refused. The day you could
        // start, written the way the box asks for it.
        else if (el.tagName === 'INPUT' && _typedDateFormat(el)) value = _asTypedDate(_typedDateFormat(el), _startDate(label, value, profile));
        // A BOX THAT TAKES ONLY A NUMBER (LinkedIn marks it "-numeric"):
        // "60,000" was refused with "Enter a whole number larger than 0".
        else if (value && el.tagName === 'INPUT' && _numericBox(el)) value = _asNumber(value);
        // A month and a year asked, only the year known (Paylocity's Graduation
        // Date): "2021" is refused there, so it waits for you.
        if (value && el.tagName === 'INPUT' && /^mm\s*\/\s*yyyy$/i.test(String(el.getAttribute('placeholder') || '').trim()) && /^\d{4}$/.test(String(value).trim())) continue;
        if (!value && !isChoice) continue;
        if (value) answerable++;

        if (el.tagName === 'SELECT') {
          if (_payList(el, label, profile)) { filled++; continue; }
          // NO U.S. STATE FOR AN ADDRESS OUTSIDE THE U.S. (Jobvite, live 24
          // Dec 2026): the list's own way of saying so, when it has one.
          if (!el.value && /^(?:state|state ?\/ ?province|province)$/i.test(_clean(label))) {
            const at = _toIso((profile && profile.country) || '');
            const na = at && at !== 'US' && Array.prototype.find.call(el.options, (x) => x.value && /^(?:not applicable|n\/a|outside (?:the )?(?:us|u\.s\.|usa|united states).*|non[- ]us.*|international|not in (?:the )?us.*)$/i.test(_clean(x.text)));
            const own = _lower((profile && profile.state) || '');
            if (na && !(own && Array.prototype.some.call(el.options, (x) => _lower(_clean(x.text)) === own))) value = _clean(na.text);
          }
          // A LIST THAT FILLS AFTER ANOTHER CHOICE (the city once the
          // country is set, as on TRAFFIT; a state after a country). Asked
          // straight after, it is still empty: wait for its options.
          if (!_realOptions(el) && lastSelectAt && Date.now() - lastSelectAt < 8000) {
            const until = Date.now() + 2500;
            while (!_realOptions(el) && Date.now() < until) await new Promise((r) => setTimeout(r, 150));
          }
          if (fillSelect(el, value, label, profile)) {
            filled++; if (!value) answerable++;
            lastSelectAt = Date.now();
            _syncEnhancedUi(el);
          }
        } else if (type === 'radio') {
          if (el.name && !seenRadio.has(el.name)) {
            seenRadio.add(el.name);
            if (fillRadioGroup(_rootOf(el), el.name, value, label, profile)) { filled++; if (!value) answerable++; }
          }
        } else if (type === 'checkbox') {
          if (!value) continue;
          // Only affirmative consent boxes -- never opt-ins to marketing.
          if (o.allowConsent === true && !el.checked && /^(yes|true)$/i.test(String(value)) && (_DECLARES.test(label) || /agree|acknowledge|consent|certif|attest|confirm|terms|privacy|\baccept\b|allow us to (?:process|store)/i.test(label)) && !/marketing|subscribe|newsletter/i.test(label)) {
            // A drawn box (Workable's Privacy Notice, 4 Dec 2026) holds the
            // real input hidden inside it: the box is what takes the click.
            // Ticked on the drawn box already (the hidden input may still read
            // unticked): a second click would untick it.
            const drawn = el.closest && el.closest('[role="checkbox"]');
            if (drawn) { if (drawn.getAttribute('aria-checked') !== 'true') { drawn.click(); filled++; } }
            else { el.click(); filled++; }
          }
        } else if (customDropdown) {
          // Inputs included. An <input role="combobox"> is a typeahead --
          // LinkedIn's Easy Apply shape -- and a plain setValue types the
          // text without ever committing a selection, so the step stays
          // invalid and the flow stalls on a field that looks filled.
          if (String(el.value || '').trim()) { alreadySet++; continue; }
          if (await fillCustomDropdown(el, value, Object.assign({}, o, { question: label, profile }))) { filled++; if (!value) answerable++; }
        } else {
          if (!value) continue;
          // LEVER'S LOCATION SEARCHES ON KEYSTROKES (Jobgether, 4 Dec 2026):
          // the value set in one go showed nothing, and the box read empty.
          if (_isLeverLocation(el) && !String(el.value || '').trim()) {
            if (await _leverLocation(el, profile)) filled++;
            continue;
          }
          // A phone box beside a "+353" picker that already holds
          // "+3530874261508" (browser autofill or another tool, 5 Nov) has
          // the code twice. That value is put right; anything else typed
          // there is still left alone.
          const had = String(el.value || '').trim();
          // THE BOX HOLDS ONLY THE JOB COUNTRY'S CODE (Recruitee, 22 Dec 2026:
          // "+63" on a job in Manila): the site's own start, not a number.
          if (/^\+\s?\d{1,4}$/.test(had) && (type === 'tel' || isPhoneBox(el))) {
            // Whole, with its own code: the site's country follows the number.
            const whole = answerFor(label, profile, Object.assign({}, o, { hasCountryCodeField: false, dialCodeBeside: '' })) || value;
            if (setValue(el, whole)) filled++;
            continue;
          }
          const dial = had && (type === 'tel' || /phone|mobile|cell|telephone/i.test(String(label || ''))) ? _dialCodeBeside(el) : '';
          if (dial && had.replace(/[^\d+]/g, '').indexOf(dial) === 0 && had.replace(/\D/g, '') !== String(value).replace(/\D/g, '')) {
            if (setValue(el, value)) filled++;
            continue;
          }
          // ANOTHER TOOL'S LEFTOVERS, NOT YOUR INPUT (Align, 6 Nov). A box
          // opening with a stock letter line ("I am writing to apply to
          // Align46. 21 Mount Andrew Crescent"), your CV's header line in a
          // box that is not for contact details, or "087 426 1508" beside a
          // +353 picker is put right with your answer. Anything else typed
          // there is still left alone.
          if (had && _foreignLeftover(had, label, value, dial || ((type === 'tel' || /phone|mobile|cell|telephone/i.test(String(label || ''))) ? _dialCodeBeside(el) : ''))) {
            if (setValue(el, value)) filled++;
            continue;
          }
          if (had) { alreadySet++; continue; }  // respect user input
          if (setValue(el, value)) filled++;
        }
      } catch (e) { /* one bad field must never abort the pass */ }
    }

    // The split dates, each as one date: the day you could start, or
    // today on a form you sign. Any other date (employment history) is
    // left alone.
    for (const [box, g] of dateGroups) {
      try {
        const first = g.m || g.d || g.y;
        let question = '';
        for (let node = box, i = 0; node && i < 4 && !question; node = node.parentElement, i++) {
          const lab = node.querySelector && node.querySelector('label');
          if (lab && !box.contains(lab)) question = _clean(lab.textContent);
        }
        question = question || labelFor(first);
        const iso = _startDate(question, answerFor(question, profile, o), profile);
        if (!iso) continue;
        answerable++;
        const [y, m, d] = iso.split('-');
        let did = false;
        if (g.m && !String(g.m.value || '').trim()) did = setValue(g.m, m) || did;
        if (g.d && !String(g.d.value || '').trim()) did = setValue(g.d, d) || did;
        if (g.y && !String(g.y.value || '').trim()) did = setValue(g.y, y) || did;
        if (did) filled++;
      } catch (e) {}
    }

    // THE SAME DATE AS THREE LISTS: Day, Month, Year (Pinpoint, live 24 Dec
    // 2026: "What is the earliest date you are able to start?", required
    // and left blank).
    for (const d of controls) {
      try {
        if (d.tagName !== 'SELECT' || !/^\W*day\W*$/i.test((d.options[0] || {}).text || '') || d.value) continue;
        let box = d.parentElement, trio = [];
        for (let i = 0; box && i < 5 && trio.length < 3; i++, box = trio.length < 3 ? box.parentElement : box) trio = Array.prototype.slice.call(box.querySelectorAll('select'));
        const by = (re) => trio.find((s) => re.test((s.options[0] || {}).text || ''));
        const m = by(/^\W*month\W*$/i), y = by(/^\W*year\W*$/i);
        if (trio.length !== 3 || !m || !y || m.value || y.value) continue;
        const iso = _startDate(labelFor(d), '', profile);
        if (!iso) continue;
        answerable++;
        const [yy, mm, dd] = iso.split('-').map(Number);
        const month = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][mm - 1];
        const set = (s, want) => {
          const op = Array.prototype.find.call(s.options, (x) => x.value && want.some((v) => _clean(x.text).toLowerCase() === String(v).toLowerCase()));
          return !!op && fillSelect(s, _clean(op.text), '', profile);
        };
        const did = [set(y, [yy]), set(m, [month, month.slice(0, 3), mm, String(mm).padStart(2, '0')]), set(d, [dd, String(dd).padStart(2, '0')])];
        if (did.some(Boolean)) filled++;
      } catch (e) {}
    }

    // "PLEASE CHECK ONE OF THE BOXES BELOW": a voluntary self-identification
    // answered with checkboxes (Workday's disability page). Your saved
    // answer when there is one, else the decline option the form offers;
    // nothing else is ever ticked here.
    for (const grp of deepQueryAll(scope, 'fieldset, [role="group"]')) {
      try {
        const boxes = Array.prototype.filter.call(grp.querySelectorAll('input[type="checkbox"]'), (c) => isVisible(c));
        if (boxes.length < 2 || boxes.some((c) => c.checked)) continue;
        const opts = boxes.map((c) => _clean(labelFor(c) || c.value));
        const legend = grp.querySelector('legend');
        const topic = (legend ? _clean(legend.textContent) : '') + ' ' + opts.join(' ') + ' ' + (grp.getAttribute('data-automation-id') || '');
        if (!/disabilit|veteran|gender|ethnic|\brace\b|self.?identif|sexual|lgbt|pronoun/i.test(topic)) continue;
        const P = normaliseProfile(profile || {});
        const saved = /disabilit/i.test(topic) ? P.disability : /veteran/i.test(topic) ? (P.veteran || P.veteran_status) : '';
        let k = saved ? opts.findIndex((t) => optionMatches(t, saved) || optionStartsWith(t, saved)) : -1;
        if (k < 0) { const dec = opts.map((t, i) => (_isDecline(t) ? i : -1)).filter((i) => i >= 0); k = dec.length === 1 ? dec[0] : -1; }
        if (k < 0) continue;
        answerable++;
        boxes[k].click();
        filled++;
      } catch (e) {}
    }

    // "WHICH SCRIPTING LANGUAGES DO YOU HAVE EXPERIENCE WITH?" (4 Dec, Virtu
    // on Greenhouse): a checkbox list of tools. Every option your profile
    // names is ticked (Python, Bash); one it does not name is left for you.
    for (const grp of deepQueryAll(scope, 'fieldset, [role="group"]')) {
      try {
        const boxes = Array.prototype.filter.call(grp.querySelectorAll('input[type="checkbox"]'), (c) => isVisible(c) || isVisible(c.parentElement));
        if (boxes.length < 2 || boxes.some((c) => c.checked)) continue;
        const legend = grp.querySelector('legend');
        const q = legend ? _clean(legend.textContent) : '';
        if (!/experience (?:with|in|using)|have you used|do you (?:use|know)|familiar with|worked with|proficient in|skills? (?:do|have)|which (?:of the following )?(?:tools|languages|technologies|frameworks|platforms|programming|scripting|cloud)/i.test(q)) continue;
        if (/disabilit|veteran|gender|ethnic|\brace\b|self.?identif|sexual|pronoun|agree|consent|marketing/i.test(q)) continue;
        const ev = _toolEvidence(profile);
        if (!ev) continue;
        let ticked = 0;
        for (const c of boxes) {
          const name = _clean(labelFor(c) || '');
          if (!name || name.length > 40 || /^(?:none|other|n\/a)/i.test(name)) continue;
          const re = new RegExp('(?:^|[^a-z0-9+#])' + name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z0-9+#])');
          if (re.test(ev)) { c.click(); ticked++; }
        }
        if (ticked) { answerable++; filled++; }
      } catch (e) {}
    }

    // YES/NO ASKED WITH TWO BUTTONS.
    //
    // Ashby shows a Yes/No question as a pair of buttons over a hidden
    // checkbox. The loop above skips buttons, so every such question was
    // left blank, the site refused the application, and the job came back
    // as "Needs you". Each pair is answered exactly like a Yes/No radio
    // group: from the field's own question, and only with a real answer.
    const pressed = new Set();
    for (const box of deepQueryAll(scope, '[class*="yesno" i]')) {
      if (o.shouldContinue && !o.shouldContinue()) break;
      try {
        const buttons = Array.prototype.filter.call(box.querySelectorAll('button'), (b) => /^(yes|no)$/i.test(_clean(b.textContent)));
        if (buttons.length !== 2 || buttons.some((b) => pressed.has(b)) || !isVisible(buttons[0])) continue;
        if (buttons.some((b) => b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-checked') === 'true'
          || /active|selected|checked/i.test(String(b.className || '')))) { alreadySet++; continue; }
        let question = '';
        for (let node = box.parentElement, i = 0; node && i < 3 && !question; node = node.parentElement, i++) {
          const head = node.querySelector('label, legend, [class*="title" i], [class*="question" i], [class*="label" i]');
          const t = head && !box.contains(head) ? _clean(head.textContent) : '';
          if (t && !/^(yes|no)$/i.test(t)) question = t;
        }
        if (!question) continue;
        const value = yesNoFor(_withListedPlaces(box, question), profile);
        if (!/^(yes|no)$/i.test(String(value || '').trim())) continue;
        answerable++;
        const b = buttons.find((x) => _clean(x.textContent).toLowerCase() === String(value).trim().toLowerCase());
        buttons.forEach((x) => pressed.add(x));
        b.click();
        filled++;
      } catch (e) { /* one bad field must never abort the pass */ }
    }
    // CHOICES DRAWN AS BUTTONS IN A RADIO GROUP (Oracle, 6 Dec 2026).
    //
    // Oracle Recruiting shows every Yes/No and pick-one question as a
    // row of <button role="radio"> inside <ul role="radiogroup"
    // aria-label="question">. No input, no "yesno" class: all twelve of
    // Dell's required questions were left blank and the step refused to
    // move on. Each group is answered from its own question, only with a
    // real answer, and a group already answered is left alone.
    for (const grp of deepQueryAll(scope, '[role="radiogroup"]')) {
      if (o.shouldContinue && !o.shouldContinue()) break;
      try {
        const opts = Array.prototype.filter.call(grp.querySelectorAll('[role="radio"]'), (b) => b.tagName !== 'INPUT' && !pressed.has(b));
        if (opts.length < 2 || opts.length > 8 || !isVisible(opts[0])) continue;
        if (opts.some((b) => b.getAttribute('aria-checked') === 'true')) { alreadySet++; continue; }
        if (opts.some((b) => b.getAttribute('aria-disabled') === 'true')) continue;
        let question = _clean(grp.getAttribute('aria-label') || '');
        const by = grp.getAttribute('aria-labelledby');
        if (!question && by) question = _clean(by.split(/\s+/).map((id) => { const n = document.getElementById(id); return n ? n.textContent : ''; }).join(' '));
        if (!question) {
          const row = grp.closest('.input-row, fieldset, [class*="question" i]');
          const head = row && row.querySelector('label, legend');
          question = head && !grp.contains(head) ? _clean(head.textContent) : '';
        }
        if (!question) continue;
        const texts = opts.map((b) => _clean(b.textContent));
        let pick = '';
        if (texts.length === 2 && texts.every((t) => /^(yes|no)$/i.test(t))) {
          const v = String(yesNoFor(_withListedPlaces(grp, question), profile) || '').trim();
          if (/^(yes|no)$/i.test(v)) pick = texts.find((t) => t.toLowerCase() === v.toLowerCase());
        } else {
          pick = chooseOption(question, texts, profile, '');
        }
        if (!pick) continue;
        const b = opts[texts.indexOf(pick)];
        if (!b) continue;
        answerable++;
        opts.forEach((x) => pressed.add(x));
        b.click();
        filled++;
      } catch (e) { /* one bad field must never abort the pass */ }
    }
    // answerable = fields we had an answer for; alreadySet = of those, the
    // ones the site had already populated. filled=0 with alreadySet>0 means
    // the step was complete, not that the fill failed.
    // The site parses the CV after it is attached, seconds after this fill:
    // its entries are put right as they arrive.
    try {
      if (scope.querySelector && scope.querySelector('input[ng-model="candidatePosition.title"], li[ng-repeat*="work_history"]') && !doc.__jgHistoryTidy) {
        doc.__jgHistoryTidy = true;
        let n = 0;
        tidyParsedHistory(scope, profile);
        const iv = setInterval(() => { try { tidyParsedHistory(doc, profile); } catch (e) {} if (++n >= 60) { clearInterval(iv); doc.__jgHistoryTidy = false; } }, 2000);
      }
    } catch (e) {}
    return { filled, alreadySet, answerable };
  }

  // Shared profile loader: Job Genie profile merged with the autofill
  // engine's editable copy (the latter wins for fields the user set).
  // The employer named in a job link: greenhouse.io/<employer>, a
  // Greenhouse form's for=<employer>, lever.co, ashbyhq.com, a Workday
  // tenant. '' when the link does not say.
  function _employerToken(url) {
    try {
      const u = new URL(String(url || ''));
      const host = u.hostname.toLowerCase(), seg = u.pathname.split('/').filter(Boolean);
      if (/(^|\.)greenhouse\.io$/.test(host)) return (u.searchParams.get('for') || (seg[0] && !/^(embed|users|schedule)$/i.test(seg[0]) ? seg[0] : '')).toLowerCase();
      if (/(^|\.)(lever\.co|ashbyhq\.com)$/.test(host)) return (seg[0] || '').toLowerCase();
      const wd = host.match(/^([a-z0-9-]+)\.wd\d+\.myworkday(?:jobs|site)\.com$/);
      return wd ? wd[1] : '';
    } catch (e) { return ''; }
  }
  // How many applications Job Genie submitted to this page's employer in
  // the last year, so "Have you applied to us before?" is answered from
  // the record: a second application to the same employer is a Yes.
  function _submittedHere(submitted) {
    let here = '';
    try { here = _employerToken(location.href); } catch (e) {}
    if (!here) return 0;
    let n = 0;
    const now = Date.now(), cur = String((typeof location !== 'undefined' && location.href) || '').split(/[?#]/)[0];
    for (const [url, at] of Object.entries(submitted || {})) {
      if (now - (Number(at) || 0) > 365 * 864e5) continue;
      if (String(url).split(/[?#]/)[0] === cur) continue;
      if (_employerToken(url) === here) n++;
    }
    return n;
  }

  // A letter typed into a box starts at its greeting: the name, phone and
  // email block above it is already in the form (SmartRecruiters, 4 Dec).
  function _motivationAnswer(question, o, P) {
    const letter = String(o.coverLetter || P._coverLetter || P.cover_letter || '');
    if (!letter.trim()) return '';
    const max = Math.min(Number(o.maxLength) > 0 ? Number(o.maxLength) : 900, 900);
    const W = global.WrittenAnswers;
    if (W && W.compose) {
      try {
        const got = W.compose(/\bwhy\b|excit|interest|attract|motivat/i.test(question) ? question : 'Why are you interested in this role?',
          { cover: letter, cv: o.cvText || P._cvText || '', company: P._company || '' }, { max, required: true });
        if (got && !/^\s*(?:dear|hello|hi)\b/i.test(got)) return got;
      } catch (e) {}
    }
    const lines = letter.split(/\n+/).map((x) => x.trim()).filter(Boolean);
    const body = [];
    for (const x of lines) {
      if (/^(?:dear|hi|hello|to whom)\b/i.test(x)) { body.length = 0; continue; }
      if (/^(?:kind|best|warm)?\s*regards|^sincerely|^yours (?:sincerely|faithfully)|^thank you,?$|^many thanks/i.test(x)) break;
      if (/@|linkedin\.com|^\+?\d[\d\s()-]{7,}$/i.test(x) && x.length < 90) continue;
      body.push(x.replace(/^[-•*▪]\s*/, ''));
    }
    const ss = body.join(' ').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/).filter((x) => x.length > 2);
    const co = String(P._company || '').toLowerCase();
    const picked = ss.map((x, i) => ({ x, i, w: (co && x.toLowerCase().includes(co) ? 2 : 0) + (/\b(?:because|drawn|excit|interest|role|team|mission|product|customers?)\b/i.test(x) ? 1 : 0) }))
      .sort((a, b) => b.w - a.w || a.i - b.i).slice(0, 4).sort((a, b) => a.i - b.i).map((y) => y.x);
    let out = '';
    for (const x of picked) { if ((out ? out.length + 1 : 0) + x.length > max) break; out = out ? out + ' ' + x : x; }
    return out;
  }

  function _letterBody(t) {
    const s = String(t || '');
    const at = s.search(/^\s*(?:dear|hello|hi)\b/im);
    return (at > 0 ? s.slice(at) : s).trim();
  }
  /** The letter's paragraphs alone: no greeting, no sign-off, no name under it. */
  function _letterProse(t) {
    const lines = _letterBody(t).split('\n');
    while (lines.length && (!lines[0].trim() || /^\s*(?:dear|hello|hi|to whom)\b[^\n]{0,80}[,:!]?\s*$/i.test(lines[0]))) lines.shift();
    const end = lines.findIndex((x) => /^\s*(?:(?:kind|best|warm|warmest|with)?\s*regards|sincerely|yours (?:sincerely|faithfully|truly)|best wishes|best|cheers|many thanks|thanks|thank you)\s*[,.!]?\s*$/i.test(x));
    const body = end >= 0 ? lines.slice(0, end) : lines;
    return body.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  function loadProfile() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(['ats_profile', 'ua_profile', 'jg_submitted'], (r) => {
          const stored = (r && r.ats_profile) || {};
          const here = _submittedHere(r && r.jg_submitted);
          // With LazyApply installed its answers win, so both tools answer alike.
          const done = async (base) => {
            const shared = global.JGLazy ? await global.JGLazy.answers() : {};
            const own = Object.assign({}, base || {}, (r && r.ua_profile) || {});
            const list = shared.work_authorized_countries;
            if (list) {
              const mine = own.work_authorized_countries;
              shared.work_authorized_countries = Array.from(new Set([].concat(Array.isArray(mine) ? mine : [], list)));
            }
            if (shared.sponsorship_required) shared.sponsorship_required = /^(yes|true)$/i.test(shared.sponsorship_required);
            resolve(Object.assign(own, shared, here ? { _appliedHere: here } : {}));
          };
          if (stored.first_name || stored.firstName || stored.email) { done(stored); return; }
          // Nothing saved in this browser yet: the background loads it
          // from your account, so a form is never filled from nothing.
          try {
            chrome.runtime.sendMessage({ action: 'JG_PROFILE_GET' }, (resp) => {
              void chrome.runtime.lastError;
              done((resp && resp.profile) || stored);
            });
          } catch (e) { done(stored); }
        });
      } catch (e) {
        resolve({});
      }
    });
  }

  // Preferences that ship ON. Everything else stays opt-in, so this list is
  // the whole statement of what the extension does without being asked.
  //
  // Kept here because isToggleOn is the single place every content script
  // reads a preference: a default expressed in one script and not another
  // is how a toggle ends up ON in the popup and OFF in the page.
  //
  // Note what this means in practice: once LinkedIn Easy Apply autofill is
  // switched on, these carry the rest -- an opened Easy Apply dialog is
  // filled, advanced, submitted, and a published contact emailed. That is
  // why the LinkedIn toggle itself is opt-in and absent from this set. Submission cannot be
  // undone and goes to a real employer.
  const DEFAULT_ON = new Set([
    // linkedin_autofill_enabled is deliberately NOT here: LinkedIn Easy
    // Apply autofill is opt-in, so nothing touches an application dialog
    // until the user turns it on. The two below only ever apply once it
    // is on -- runAutoFlow checks this toggle first -- so they cannot act
    // on their own.
    'linkedin_autoadvance_enabled',
    // Submission requires an explicit opt-in.
    // Follow-up messages require an explicit opt-in.
  ]);

  function isToggleOn(key) {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([key], (r) => {
          const v = r && r[key];
          // An explicit false always wins: turning something off must
          // survive, which "undefined means on" would otherwise undo.
          resolve(DEFAULT_ON.has(key) ? v !== false : v === true);
        });
      } catch (e) {
        // A storage failure must not silently start submitting applications.
        resolve(false);
      }
    });
  }

  global.AutofillCore = {
    __jg: true,
    labelFor, optionTextFor, questionFor, answerFor, yesNoFor, isYesNoOptions, fillContainer, tidyParsedHistory, loadProfile, isToggleOn, DEFAULT_ON,
    authorisedCountries, countryInQuestion, jobCountry, authorisedForQuestion, _citizenshipCodes, _nations, sameEmployer, deepQueryAll, isForeignUi, isTrapField,
    normaliseProfile, employerInFull, _fieldOfStudy, _degreeLevel,
    setValue, valueFitsField, fillSelect, fillRadioGroup, fillCustomDropdown, chooseOption, HOW_HEARD, _fieldFallbacks, _FIELD_Q,
    payAnswer: (question, p) => payAnswer(question, p), pay: (question, p) => _PAY.forQuestion(question, normaliseProfile(p || {})), payRangeOk: (question, p) => _PAY.rangeOk(question, normaliseProfile(p || {})), localCurrency: (place) => _PAY.localCurrency(place),
    isVisible, optionMatches, optionStartsWith, soleMatch, escapeSelector, DEFAULTS, _isDecline,
    // Exported so the boundary between "motivation" and "claim", and the
    // length clamp, can be asserted directly rather than through a DOM.
    yoursAlone, claimBacked, sameClaim, _isMotivationQuestion, _clampToMaxLength, _nationalPhone, _dropTrunkZero, _dialCodeBeside,
    _textOf, _typedDateFormat, _asTypedDate, _numericBox, _asNumber, _startDate,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.AutofillCore;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
