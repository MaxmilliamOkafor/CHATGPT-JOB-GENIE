/* Explicit, scoped document replacement. No submit or unrelated remove clicks. */
(function (global) {
  'use strict';
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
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

  // UPLOAD FIELDS INSIDE A COMPONENT (SmartRecruiters, SAP, 4 Dec 2026).
  // Its Resume field and its "Easy Apply" parser are both <spl-dropzone>s
  // with the file input in their shadow root: the page-level search found
  // no upload field at all and the CV was never attached. Open shadow
  // roots are searched too, and such an input is told apart by the text
  // around its component.
  function deepFileInputs(doc) {
    const out = [];
    const walk = (root, depth) => {
      if (!root || depth > 6) return;
      out.push(...root.querySelectorAll('input[type="file"]'));
      for (const el of root.querySelectorAll('*')) if (el.shadowRoot) walk(el.shadowRoot, depth + 1);
    };
    try { walk(doc, 0); } catch (e) {}
    return Array.from(new Set(out));
  }
  function shadowHost(el) {
    try { const r = el.getRootNode(); return r && r.host ? r.host : null; } catch (e) { return null; }
  }
  function outerKind(el) {
    let host = shadowHost(el);
    if (!host) return '';
    while (shadowHost(host)) host = shadowHost(host);
    const parts = [host.getAttribute('data-test') || '', host.getAttribute('aria-label') || '', host.getAttribute('label') || ''];
    for (let n = host.parentElement, i = 0; n && i < 4; n = n.parentElement, i++) {
      if (n.querySelectorAll(host.tagName.toLowerCase()).length > 1) break;
      parts.push(String(n.innerText || n.textContent || '').slice(0, 200));
    }
    const t = parts.join(' ').toLowerCase();
    if (/apply-with-resume|easy apply|autocomplete your application|autofill|parse/.test(t)) return 'parser';
    if (/cover/.test(t)) return 'cover';
    if (/resume|r\u00e9sum\u00e9|\bcv\b|curriculum/.test(t)) return 'cv';
    return '';
  }

  function sameFile(actual, expected) {
    return !!actual && actual.name === expected.name && actual.size === expected.size && actual.lastModified === expected.lastModified;
  }
  function fieldScope(input) {
    let fallback = null;
    for (let root = input.parentElement; root && !['FORM', 'BODY', 'HTML'].includes(root.tagName); root = root.parentElement) {
      // Do not climb into a section containing unrelated application answers.
      if (root.querySelector('input:not([type="file"]):not([type="hidden"]), textarea, select, [role="combobox"]')) break;
      const inputs = root.querySelectorAll('input[type="file"]');
      if (inputs.length > 1) break;
      if (inputs.length === 1) {
        if (removalControl(root)) return root;
        if (!fallback && (root.querySelector('label') || /field|upload|attachment|file/i.test(root.className || ''))) fallback = root;
      }
    }
    // THE WALK FAILING IS NOT A REASON TO REFUSE THE UPLOAD.
    //
    // The loop above only ever ACCEPTS a container that carries a
    // removal control, a <label>, or an upload-ish class name. A
    // Greenhouse resume field whose input sits in a bare <div> matches
    // none of those, so this returned null, the caller reported
    // "Cannot safely isolate this upload field", and the applicant's
    // previous CV stayed on the form while a tailored one sat unused
    // in the popup. The scope is only ever used to read status text and
    // find a remove button near this input; the input's own parent
    // serves both, and is never wider than the walk would have gone.
    return fallback || input.parentElement || null;
  }
  function removalControl(scope) {
    if (!scope) return null;
    const candidates = Array.from(scope.querySelectorAll('button, [role="button"], a'));
    const matching = candidates.filter(el => {
      const label = [el.getAttribute('aria-label'), el.getAttribute('title'), el.textContent, el.className].filter(Boolean).join(' ');
      return !el.disabled && (/(remove|delete|clear).*(file|resume|cv|cover|attachment)|(file|resume|cv|cover|attachment).*(remove|delete|clear)/i.test(label) || (/^[×xX✕]\s*$/.test(el.textContent || '') || /^(remove|delete|clear)$/i.test((el.getAttribute('aria-label') || el.textContent || '').trim())));
    });
    return matching.length === 1 ? matching[0] : null;
  }
  function accepts(input, file) {
    const accept = (input.accept || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
    return !accept.length || accept.some(value => value === '.' + file.name.split('.').pop().toLowerCase() || value === file.type || value === '*/*' || (value.endsWith('/*') && file.type.startsWith(value.slice(0, -1))));
  }

  // WHICH OF SEVERAL MATCHING INPUTS IS THE ONE ON SCREEN.
  //
  // Refusing to act on more than one match was meant to stop a CV
  // landing in the cover-letter slot. In practice `matches` is already
  // the caller's CV/cover classifier, and the second "match" is nearly
  // always the same widget's hidden legacy input or a duplicate
  // rendered by the ATS -- so the guard fired on ordinary forms and
  // nothing was attached at all.
  //
  // A choice is only made when every candidate is the SAME KIND of
  // field; the field already holding an attachment wins, because that
  // is the one the applicant can see and the one that must be
  // replaced. Genuinely ambiguous cases still refuse.
  // A "resume parser" box ("Autofill from resume. Upload your resume here
  // to autofill key application fields.") is not the Resume field. The CV
  // went into it on Ashby, the required Resume field stayed empty, and the
  // site refused the application. It is skipped whenever a real field exists.
  const PARSER_BOX = /autofill|auto-fill|auto fill|autocomplete|parse (?:your )?(?:resume|cv)|import (?:from )?(?:your )?(?:resume|cv)|import (?:your |my )?(?:profile|information)|apply with (?:your )?(?:resume|cv)/i;
  function isParserBox(input) {
    if (shadowHost(input)) return outerKind(input) === 'parser';
    // The box's own name says it, even where the page around it holds more
    // (Oracle's "Import your profile from resume": the CV in it drew the form
    // anew and lost what was filled, 14 jobs, 30 Dec 2026).
    try {
      const own = String((input && input.getAttribute && input.getAttribute('aria-label')) || '') + ' ' + Array.from((input && input.labels) || []).map((l) => l.textContent || '').join(' ');
      if (PARSER_BOX.test(own)) return true;
    } catch (e) {}
    try {
      let node = input && input.parentElement;
      for (let i = 0; i < 4 && node; i++, node = node.parentElement) {
        if (typeof node.querySelectorAll === 'function' && node.querySelectorAll('input[type="file"]').length > 1) break;
        if (PARSER_BOX.test(String(node.textContent || '').slice(0, 300))) return true;
      }
    } catch (e) {}
    return false;
  }

  function pickTarget(candidates) {
    const real = candidates.filter(i => !isParserBox(i));
    if (real.length && real.length < candidates.length) candidates = real;
    const usable = candidates.filter(i => !i.disabled);
    const pool = usable.length ? usable : candidates;
    if (pool.length <= 1) return pool[0] || null;
    const holding = pool.filter(i => (i.files && i.files.length) || removalControl(fieldScope(i)));
    if (holding.length === 1) return holding[0];
    const enabled = pool.filter(i => i.getAttribute('data-ats-tailor-disabled') !== '1');
    return (enabled.length ? enabled : pool)[0];
  }

  /** Write the file straight into the input. The last resort, and what the previous build always did. */
  function writeFile(doc, input, file, beside) {
    const transfer = new (doc.defaultView.DataTransfer || global.DataTransfer)();
    // Beside the files the box already holds, not in their place.
    for (const f of beside || []) transfer.items.add(f);
    transfer.items.add(file);
    input.dataset.jgAttachOk = '1';
    // JazzHR keeps its box folded behind "Attach resume": the CV was in and
    // the form still read as if nothing was attached (BlueVoyant, 26 Dec 2026).
    if (input.id === 'resumator-resume-value') {
      const open = doc.getElementById('resumator-choose-upload');
      try { if (open && open.getClientRects().length) open.click(); } catch (e) {}
    }
    input.files = transfer.files;
    // composed: a component's own listener sits outside the shadow root
    // the input lives in (SmartRecruiters' spl-dropzone, 4 Dec 2026).
    for (const type of ['input', 'change']) input.dispatchEvent(new doc.defaultView.Event(type, { bubbles: true, composed: true }));
  }

  // A FILE THE FORM REFUSED IS NOT ATTACHED (Fin on Greenhouse, 28 Dec 2026,
  // live): the CV went in before the page had loaded its uploader. The box kept
  // the file, the form said "Resume/CV is required. Cannot read properties of
  // undefined (reading 'uploadFile')", and the CV counted as attached. The same
  // file is offered again, at most six times.
  function refused(input) {
    if (!(input && input.files && input.files.length)) return false;
    const box = input.closest && input.closest('.file-upload, [role="group"], fieldset, .field, .field-wrapper');
    if (!box) return false;
    // More than one upload in the box: whose complaint it is cannot be told.
    if (box.querySelectorAll('input[type="file"]').length > 1) return false;
    if (String(box.textContent || '').includes(input.files[0].name)) return false;
    const said = Array.from(box.querySelectorAll('[role="alert"], [id$="-error"], [class*="--error"], .field-error, .error-message')).filter((e) => !/label/i.test(e.className || '')).map((e) => e.textContent || '').join(' ');
    return /is required|cannot read|undefined|try again|failed|went wrong|could ?n.t (?:be )?upload/i.test(said);
  }
  const resent = new WeakMap();
  function resendRefused(doc) {
    let n = 0;
    if (optimHireRun(doc)) return 0;
    for (const input of deepFileInputs(doc)) {
      if (input.dataset.jgAttachOk !== '1' || input.disabled || !refused(input)) continue;
      const times = resent.get(input) || 0;
      if (times >= 6) continue;
      resent.set(input, times + 1);
      for (const type of ['input', 'change']) input.dispatchEvent(new doc.defaultView.Event(type, { bubbles: true, composed: true }));
      n++;
    }
    return n;
  }

  // WHAT THIS FIELD WILL TAKE, IN THE ORDER WE WOULD RATHER SEND IT.
  //
  // The caller's file first. A tailored document goes as a PDF and only
  // as a PDF (Max, 14 Dec 2026), so callers pass no alternatives for it.
  function chooseFile(input, file, alternatives) {
    for (const candidate of [file].concat(alternatives || [])) {
      if (candidate && accepts(input, candidate)) return candidate;
    }
    return null;
  }

  // "FILL OUT APPLICATION WITH MY RESUME" IS SWITCHED OFF FIRST. Paylocity
  // ticks it by default: the upload then runs the site's own CV parser,
  // which overwrites the email, mobile and address Job Genie fills from
  // your profile. Unticked before the CV goes in; nothing else is touched.
  const PARSE_TOGGLE = /fill (?:out )?(?:the |my )?application (?:with|from|using) (?:my |the )?(?:attached )?(?:resume|cv)/i;
  function declineResumeParsing(doc) {
    const boxes = Array.from(doc.querySelectorAll('#useAttachedResumeToFillOutApplication, input[type="checkbox"]'));
    for (const box of boxes) {
      if (box.type !== 'checkbox' || !box.checked) continue;
      const label = (box.labels && box.labels[0] && box.labels[0].textContent) || box.getAttribute('aria-label') || '';
      if (box.id !== 'useAttachedResumeToFillOutApplication' && !PARSE_TOGGLE.test(label)) continue;
      box.click();
      if (box.checked) { box.checked = false; box.dispatchEvent(new Event('change', { bubbles: true })); }
      return true;
    }
    return false;
  }

  const UPLOAD_WAIT_MS = 15000;

  // ONE BOX FOR EVERY DOCUMENT (Personio, 26 Dec 2026, live): "Please upload
  // any documents that you want to include with your application (e.g. CV)",
  // and a single box that takes several files. The cover letter goes in beside
  // the CV. Only where the form says so, and never when it asks for the
  // letter in a text box of its own.
  const ANY_DOCUMENTS = /\b(?:any|all|other|further|additional|supporting|relevant)\s+(?:\w+\s+)?(?:documents?|files|attachments)\b|cover\s*letter|\b(?:dokumente|unterlagen|anschreiben|motivationsschreiben)\b/i;
  const LETTER_NAME = /cover[\s_-]*letter|anschreiben|motivation/i;
  function sharedDocumentBox(doc, file) {
    const typed = Array.from(doc.querySelectorAll('textarea')).some((t) => LETTER_NAME.test([t.name, t.id, t.placeholder, t.getAttribute('aria-label'), t.labels && t.labels[0] && t.labels[0].textContent].filter(Boolean).join(' ')));
    if (typed) return null;
    const boxes = deepFileInputs(doc).filter((i) => i.multiple && !i.disabled && !isForeignUi(i) && !isParserBox(i) && accepts(i, file) && (() => {
      let node = i.parentElement;
      for (let k = 0; k < 5 && node && !['FORM', 'BODY', 'HTML'].includes(node.tagName); k++, node = node.parentElement) {
        if (node.querySelector('input:not([type="file"]):not([type="hidden"]), select')) break;
        // The words of the form, not the names of files already on it.
        const said = Array.from(node.querySelectorAll('*')).filter((e) => !e.children.length && !/\.(?:pdf|docx?|txt)\b/i.test(e.textContent || '')).map((e) => e.textContent).join(' ') + ' ' + Array.from(node.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ');
        if (ANY_DOCUMENTS.test(said.slice(0, 800))) return true;
      }
      return false;
    })());
    return boxes.length === 1 ? boxes[0] : null;
  }
  /** The remove buttons of files named as this kind of document, in one box's list. */
  function removalsOfKind(scope, kind) {
    return Array.from((scope && scope.querySelectorAll('button, [role="button"]')) || []).filter((b) => {
      const l = String(b.getAttribute('aria-label') || '') || (/^[\s\u00d7xX\u2715]*$/.test(b.textContent || '') && b.parentElement ? 'remove ' + b.parentElement.textContent : '');
      if (!/^\s*(?:remove|delete)\b/i.test(l) || !/\.(?:pdf|docx?|txt)\b/i.test(l)) return false;
      return kind === 'cover' ? LETTER_NAME.test(l) : !LETTER_NAME.test(l) && /(?:^|[^a-z])(?:cv|resume|curriculum)(?:[^a-z]|$)/i.test(l);
    });
  }
  async function addBesideTheCv(doc, input, file) {
    const scope = input.closest('[role="group"], fieldset') || fieldScope(input);
    for (const b of removalsOfKind(scope, 'cover')) { b.click(); await wait(150); }
    const live = () => (input.isConnected ? input : sharedDocumentBox(doc, file) || input);
    const box = live();
    writeFile(doc, box, file, Array.from(box.files || []).filter((f) => !LETTER_NAME.test(f.name)));
    const until = Date.now() + UPLOAD_WAIT_MS;
    do {
      await wait(150);
      const shown = String((scope && scope.textContent) || '').includes(file.name);
      if (shown || Array.from(live().files || []).some((f) => sameFile(f, file))) return { success: true, filename: file.name, confirmation: shown ? 'filename' : 'file-input', beside: true };
    } while (Date.now() < until);
    return { success: false, message: 'Upload did not confirm the new file. Check the employer form.' };
  }

  // OPTIMHIRE'S RUN KEEPS ITS OWN PAIR (31 Dec 2026, Max: "OptimHire attaches its CV and
  // cover letter, Job Genie attaches its own, the cover letter messes up"). While an OptimHire
  // run applies in this tab (html[data-oh-run], the time, refreshed every 3 s) its CV and
  // letter belong together: Job Genie neither replaces, removes nor adds a file there.
  function optimHireRun(doc) {
    const fresh = (d) => { try { const t = Number(d.documentElement.getAttribute('data-oh-run')) || 0; return t > 0 && Date.now() - t < 10000; } catch (e) { return false; } };
    if (fresh(doc || document)) return true;
    try { return window.top !== window.self && fresh(window.top.document); } catch (e) { return false; }
  }
  const OH_SAYS = 'OptimHire is applying here with its own CV and cover letter';

  async function replace({ doc, file, alternatives, matches, kind, timeout = 2500 }) {
    if (optimHireRun(doc)) return { success: false, optimhire: true, message: OH_SAYS + '.' };
    if (kind === 'cv') { try { declineResumeParsing(doc); } catch (e) {} }
    const find = () => deepFileInputs(doc).filter((el) => !isForeignUi(el))
      .filter((el) => (shadowHost(el) ? outerKind(el) === kind : matches(el)));
    let candidates = find();
    if (!candidates.length && (kind === 'cv' || kind === 'cover')) {
      // Greenhouse can remove its file input while an attachment is displayed.
      // Only act on one explicitly labelled document group.
      const groups = Array.from(doc.querySelectorAll('[role="group"], fieldset')).filter(group => {
        const ids = (group.getAttribute('aria-labelledby') || '').split(/\s+/);
        const label = group.getAttribute('aria-label') || ids.map(id => doc.getElementById(id)?.textContent || '').join(' ') || group.querySelector('legend')?.textContent || '';
        // The DOCX check this used to carry rejected every employer who
        // lists accepted formats as "PDF, DOC, DOCX" in a tooltip, or
        // not at all -- a labelled Resume group with a remove button is
        // already unambiguous, and `accepts` still guards the format
        // once the real input is back.
        return (kind === 'cv' ? /^(resume(?:\s*\/\s*cv)?|cv)\s*\*?$/i : /^cover\s*letter\s*\*?$/i).test(label.trim()) && removalControl(group);
      });
      if (groups.length === 1) {
        removalControl(groups[0]).click();
        const deadline = Date.now() + timeout;
        do { await wait(100); candidates = find(); } while (!candidates.length && Date.now() < deadline);
      }
    }

    if (!candidates.length && kind === 'cover') {
      const box = sharedDocumentBox(doc, file);
      if (box) return addBesideTheCv(doc, box, file);
    }
    if (!candidates.length) return { success: false, skipped: true, message: 'No matching upload field found.' };
    let input = pickTarget(candidates);
    if (!input) return { success: false, skipped: true, message: 'No matching upload field found.' };
    // Check before removing anything. Never destroy a valid attachment
    // for a format the field cannot take -- but a field that refuses
    // DOCX is no longer the end of the run, because the same reviewed
    // text is also being carried as a PDF and as plain text.
    const usable = [file].concat(alternatives || []).filter(f => f && accepts(input, f));
    if (!usable.length) {
      // PDF ONLY (Max, 14 Dec 2026): nothing else is sent in its place.
      const acc = String(input.accept || '');
      const wordOnly = /\.docx?|msword|wordprocessingml/i.test(acc) && !/pdf/i.test(acc);
      return { success: false, refusedPdf: true, message: wordOnly
        ? 'This field only accepts Word, so Job Genie left it for you. Upload your CV here yourself.'
        : 'This field does not accept PDF (it takes ' + (acc || 'formats it does not name') + '), so Job Genie left it for you.' };
    }
    let scope = fieldScope(input);
    if (!scope) return { success: false, message: 'Cannot safely isolate this upload field.' };
    const previousText = (scope.textContent || '');
    const remove = removalControl(scope);
    if (remove) {
      remove.click();
      const deadline = Date.now() + timeout;
      do {
        await wait(100);
        candidates = find();
        if (candidates.length) {
          const next = pickTarget(candidates);
          if (next) { input = next; scope = fieldScope(input) || scope; }
          if (scope && !removalControl(scope)) break;
        }
      } while (Date.now() < deadline);
      // A LINGERING X IS NOT A FAILED REMOVAL.
      //
      // This used to demand that the removal control disappear, and
      // gave up on the whole attachment when it did not. Several ATS
      // keep a clear/browse control on an EMPTY field, so a removal
      // that plainly worked was reported as "Existing attachment was
      // not removed" and the stale CV stayed on the form. What matters
      // is that the old file is gone -- the input is empty and its
      // name is no longer on screen. The write below overwrites
      // whatever is left in any case.
      const emptied = !(input.files && input.files.length);
      const cleared = (scope.textContent || '') !== previousText;
      if (!emptied && !cleared && removalControl(scope)) {
        return { success: false, message: 'Existing attachment was not removed. Confirm removal on the form, then retry.' };
      }
    }
    // Several files in the box: the earlier CV goes, whatever sits beside it stays.
    else if (input.multiple && kind === 'cv') {
      for (const b of removalsOfKind(input.closest('[role="group"], fieldset') || scope, 'cv')) { b.click(); await wait(150); }
      if (!input.isConnected) { candidates = find(); input = pickTarget(candidates) || input; scope = fieldScope(input) || scope; }
    }
    if (input.getAttribute('data-ats-tailor-disabled') === '1') {
      input.disabled = false;
      input.removeAttribute('data-ats-tailor-disabled');
    }
    if (input.disabled) return { success: false, message: 'Upload field is disabled.' };

    /** Write one candidate and wait for the form to confirm or refuse it. */
    async function attempt(candidate) {
      // THE FILE STORED, NOT SHOWN BESIDE THE BOX (Teamtailor, Holafly, 25
      // Dec 2026, live): the widget sends the file to its storage, writes
      // the link into a field of the form (candidate[resume_remote_url])
      // and empties the file box, while the name it shows sits outside the
      // box's own scope. "Your CV is not attached" was reported with the
      // CV on the form. A field that comes to name this very file counts.
      const formEl = input.form || (input.closest && input.closest('form'));
      const before = new Map();
      if (formEl) Array.from(formEl.querySelectorAll('input:not([type="file"])')).forEach((el) => before.set(el, String(el.value || '')));
      const lname = String(candidate.name || '').toLowerCase();
      const stored = () => !!formEl && lname.length > 4 && Array.from(formEl.querySelectorAll('input:not([type="file"])')).some((el) => {
        const v = String(el.value || '');
        if (!v || v === before.get(el)) return false;
        let d = v; try { d = decodeURIComponent(v); } catch (e) {}
        return d.toLowerCase().split(/[?#]/)[0].endsWith('/' + lname) || d.toLowerCase() === lname;
      });
      writeFile(doc, input, candidate);
      // THE FILE IS UPLOADED BEFORE IT IS SHOWN (Fenergo on Workable, 13 Dec
      // 2026, live): Workable sends the file to its server and only then
      // names it, so 2.5 s reported "Upload did not confirm the new file"
      // while the CV was arriving. A refusal still ends the wait at once.
      const deadline = Date.now() + Math.max(timeout, UPLOAD_WAIT_MS);
      let rewritten = false;
      await wait(300);
      do {
        await wait(100);
        const error = scope.querySelector('[role="alert"], .field-error, .error-message');
        if (input.getAttribute('aria-invalid') === 'true' || error?.textContent?.trim()) {
          // A REFUSAL IS ABOUT THIS FILE, NOT ABOUT THE APPLICATION.
          //
          // Employers reject an upload for reasons a different format
          // fixes -- a server-side allow-list the accept attribute does
          // not declare, a converter that chokes on DOCX. Reported as
          // retryable so the caller can offer the same text as a PDF
          // before giving up on the field entirely.
          return { success: false, retryable: true, rejected: true,
            message: error?.textContent?.trim() || 'The employer rejected the file.' };
        }
        const current = find();
        if (current.length) {
          const next = pickTarget(current);
          if (next) {
            // A React ATS re-renders the widget after a write, replacing
            // the input node. The file went into a node that no longer
            // exists, so the write is repeated once against the live one
            // rather than timing out on a field nobody is looking at.
            if (next !== input && !rewritten && !(next.files && next.files.length)
              && !(scope.textContent || '').includes(candidate.name)) {
              input = next;
              scope = fieldScope(input) || scope;
              rewritten = true;
              if (!input.disabled) writeFile(doc, input, candidate);
              continue;
            }
            input = next;
            scope = fieldScope(input) || scope;
          }
        }
        const host = shadowHost(input);
        const shown = (scope.textContent || '').includes(candidate.name)
          || !!(host && host.shadowRoot && String(host.shadowRoot.textContent || '').includes(candidate.name));
        const selected = Array.from(input.files || []).some(actual => sameFile(actual, candidate));
        const busy = scope.querySelector('[aria-busy="true"], [role="progressbar"]');
        if (!busy && (shown || selected)) {
          return { success: true, filename: candidate.name, confirmation: shown ? 'filename' : 'file-input' };
        }
        if (stored()) return { success: true, filename: candidate.name, confirmation: 'stored' };
      } while (Date.now() < deadline);
      return { success: false, retryable: true,
        message: 'Upload did not confirm the new file. Check the employer form.' };
    }

    let last = null;
    for (const candidate of usable) {
      last = await attempt(candidate);
      if (last.success) {
        if (candidate !== file) {
          last.converted = candidate.name.split('.').pop().toLowerCase();
          last.message = 'Attached as ' + last.converted.toUpperCase()
            + ': this field would not take the ' + String(file.name || '').split('.').pop().toUpperCase() + '.';
        }
        return last;
      }
      if (!last.retryable) break;
    }
    return last || { success: false, message: 'Upload did not confirm the new file. Check the employer form.' };
  }
  global.JobGenieAttachments = { replace, optimHireRun, refused, resendRefused, deepFileInputs, outerKind, declineResumeParsing, isForeignUi, sameFile, fieldScope, accepts, removalControl, pickTarget, chooseFile };
  if (typeof module !== 'undefined') module.exports = global.JobGenieAttachments;
})(typeof window === 'undefined' ? globalThis : window);
