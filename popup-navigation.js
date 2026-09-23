/* Four tabs: Apply, Documents, Follow-up, Settings.
 *
 * Every control keeps its id, its listener and its behaviour: this file
 * only decides where each one sits. The popup used to be one 2,000px
 * scroll with thirteen dropdowns, several nested inside each other, so
 * finding a switch meant opening the right panel inside the right panel.
 * Now each tab holds one job, nothing that matters is behind a dropdown,
 * and the rarely used tools sit at the bottom of Settings.
 */
document.addEventListener('DOMContentLoaded', () => {
  const main = document.getElementById('mainSection');
  if (!main) return;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };
  const move = (node, into) => { if (node && into) into.appendChild(node); return node; };
  // A <details> whose content should simply be visible: opened, and its
  // summary turned into a plain heading that does nothing when clicked.
  const flatten = (details, heading) => {
    if (!details) return details;
    details.open = true;
    details.classList.add('jg-flat');
    const summary = details.querySelector(':scope > summary');
    if (summary) {
      summary.setAttribute('tabindex', '-1');
      summary.addEventListener('click', (e) => e.preventDefault());
      if (heading) summary.textContent = heading;
    }
    return details;
  };
  const section = (title, into) => {
    const s = el('section', 'jg-group');
    if (title) s.appendChild(el('h2', 'jg-group-title', title));
    into.appendChild(s);
    return s;
  };

  // ---- the frame -------------------------------------------------------
  const TABS = [
    ['apply', 'Apply'],
    ['docs', 'Documents'],
    ['followup', 'Follow-up'],
    ['settings', 'Settings'],
  ];
  const bar = el('div', 'jg-tabs');
  bar.setAttribute('role', 'tablist');
  const panels = {};
  const frame = el('div', 'jg-panels');
  for (const [id, label] of TABS) {
    const b = el('button', 'jg-tab', label);
    b.type = 'button';
    b.id = 'jgTab-' + id;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-controls', 'jgPanel-' + id);
    bar.appendChild(b);
    const p = el('div', 'jg-panel');
    p.id = 'jgPanel-' + id;
    p.setAttribute('role', 'tabpanel');
    p.setAttribute('aria-labelledby', b.id);
    frame.appendChild(p);
    panels[id] = p;
  }
  main.prepend(frame);
  main.prepend(bar);

  // ---- APPLY: the job, one button, the coverage, attach -----------------
  const apply = panels.apply;
  move($('#jobCard'), apply);
  const actions = move($('.actions-card'), apply);
  // Quick Extract, AI Extract and Skill Gap are steps of the one Tailor
  // button: it extracts the keywords itself before tailoring. The buttons
  // stay in the page, hidden, so nothing that listens for them breaks.
  const boost = $('#boostSection', actions || document);
  if (boost) boost.hidden = true;
  move($('#skillGapPanel'), apply);
  const docsCard = $('#documentsCard');
  const coverage = move($('#aiMatchAnalysis'), apply);
  const attach = move($('#attachBoth'), apply);
  move($('#workdayPanel'), apply);

  // The coverage and the attach button belong to a finished run. They
  // used to sit inside the documents card, which the popup shows once
  // documents exist; they follow that same signal from here.
  const mirror = () => {
    const ready = !!docsCard && !docsCard.classList.contains('hidden');
    if (coverage) coverage.hidden = !ready;
    if (attach) attach.hidden = !ready;
    const empty = $('#jgDocsEmpty');
    if (empty) empty.hidden = ready;
  };
  if (docsCard) new MutationObserver(mirror).observe(docsCard, { attributes: true, attributeFilter: ['class'] });

  // ---- DOCUMENTS: CV or letter, edit, download; recent jobs -------------
  const docs = panels.docs;
  const empty = el('p', 'jg-empty', 'Tailor a job on the Apply tab and your CV and cover letter appear here, ready to read, edit and download.');
  empty.id = 'jgDocsEmpty';
  docs.appendChild(empty);
  move(docsCard, docs);

  // CV / Cover letter as two buttons instead of the preview dropdown.
  const picker = $('#previewDocumentSelect');
  if (picker) {
    const label = $('label[for="previewDocumentSelect"]');
    if (label) label.hidden = true;
    picker.hidden = true;
    const seg = el('div', 'jg-seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Which document to show');
    const buttons = [['cv', 'CV'], ['cover', 'Cover letter']].map(([value, text]) => {
      const b = el('button', '', text);
      b.type = 'button';
      b.dataset.value = value;
      seg.appendChild(b);
      return b;
    });
    const sync = () => buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === picker.value)));
    buttons.forEach((b) => b.addEventListener('click', () => {
      picker.value = b.dataset.value;
      picker.dispatchEvent(new Event('change', { bubbles: true }));
      sync();
    }));
    picker.addEventListener('change', sync);
    sync();
    picker.parentNode.insertBefore(seg, picker);
  }

  // The preview is the document, so it can be edited in place. An edit is
  // written back to the run and the DOCX is rebuilt from it, so Download,
  // Attach and the follow-up all carry what is on screen.
  const preview = $('#previewContent');
  if (preview) {
    try { preview.contentEditable = 'plaintext-only'; } catch (e) { /* older engines */ }
    if (preview.contentEditable !== 'plaintext-only') preview.contentEditable = 'true';
    preview.spellcheck = true;
    preview.setAttribute('aria-label', 'Document text. Click to edit.');
    const hint = el('p', 'jg-hint', 'Click the text to edit it. Download and Attach use your edits.');
    preview.parentNode.parentNode.insertBefore(hint, preview.parentNode.nextSibling);
    let timer = null;
    const save = async () => {
      const t = window.atsTailor;
      if (!t || !t.generatedDocuments || preview.classList.contains('placeholder')) return;
      const key = (picker && picker.value === 'cover') ? 'coverLetter' : 'cv';
      const text = preview.innerText.replace(/ /g, ' ');
      const shown = t.generatedDocuments[key === 'cv' ? 'cvExportText' : 'coverExportText'] || t.generatedDocuments[key];
      if (!text.trim() || text === shown) return;
      t.generatedDocuments[key] = text;
      delete t.generatedDocuments[key === 'cv' ? 'cvExportText' : 'coverExportText'];
      try { t.buildDocxArtifact(); } catch (e) { console.warn('[Job Genie] rebuild after edit failed:', e && e.message); }
      try {
        const g = t.generatedDocuments;
        const store = key === 'cv'
          ? { cvText: g.cv || '', cvDocx: g.cvDocx || null, cvDocxFileName: g.cvDocxFileName || null }
          : { coverLetterText: g.coverLetter || '', coverDocx: g.coverDocx || null, coverDocxFileName: g.coverDocxFileName || null };
        if (typeof t._setStorageOrTrim === 'function') {
          await t._setStorageOrTrim(store);
          const { cvPdf, coverPdf, cvDocx, coverDocx, ...lastRun } = g;
          await t._setStorageOrTrim({ ats_lastGeneratedDocuments: lastRun });
        }
      } catch (e) { console.warn('[Job Genie] saving the edit failed:', e && e.message); }
      if (typeof t.showToast === 'function') t.showToast((key === 'cv' ? 'CV' : 'Cover letter') + ' updated', 'success');
    };
    preview.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(save, 900); });
    preview.addEventListener('blur', () => { clearTimeout(timer); save(); });
  }
  flatten(move($('#historyPanel'), docs), 'Recent jobs');
  move($('.stats-card'), docs);

  // ---- FOLLOW-UP: on/off, recipient, message, check ---------------------
  const fu = panels.followup;
  const fuToggle = $('#followupEnabledToggle');
  const fuRow = fuToggle ? fuToggle.closest('.setting-row') : null;
  const fuPanel = $('#followupPanel');
  const fuCards = fuPanel ? [...fuPanel.querySelectorAll('.fu-card')] : [];
  const card = (title) => fuCards.find((c) => {
    const h = c.querySelector('.fu-card-title');
    return h && h.textContent.trim().toLowerCase().startsWith(title);
  });
  const onOff = section('', fu);
  move(fuRow, onOff);
  onOff.appendChild(el('p', 'setting-help', 'On by default. After each tailored application it sends your note, with your CV and cover letter, to the recruiter. Without a Gmail connection, or when the address needs checking, Gmail opens with everything ready and you press Send.'));
  move(card('recipient'), fu);
  move(card('message template'), fu);

  // Templates as buttons, not a dropdown. The select stays, hidden, as the
  // source of truth: popup.js fills it and listens to it, and the buttons
  // are redrawn whenever its options change (new, duplicate, delete).
  const tplSelect = $('#followupTemplateSelect');
  if (tplSelect) {
    const tplSeg = el('div', 'jg-seg jg-seg-wrap');
    tplSeg.setAttribute('role', 'group');
    tplSeg.setAttribute('aria-label', 'Message template');
    const draw = () => {
      tplSeg.innerHTML = '';
      for (const opt of tplSelect.options) {
        const b = el('button', '', opt.textContent.replace(/\s*\(recommended\)\s*/i, '').replace(/\s*\([^)]*\)\s*$/, ''));
        b.type = 'button';
        b.title = opt.textContent;
        b.setAttribute('aria-pressed', String(opt.value === tplSelect.value));
        b.addEventListener('click', () => {
          tplSelect.value = opt.value;
          tplSelect.dispatchEvent(new Event('change', { bubbles: true }));
          draw();
        });
        tplSeg.appendChild(b);
      }
    };
    tplSelect.hidden = true;
    tplSelect.parentNode.insertBefore(tplSeg, tplSelect);
    new MutationObserver(draw).observe(tplSelect, { childList: true, subtree: true, attributes: true });
    tplSelect.addEventListener('change', draw);
    draw();
  }
  move(card('is this working'), fu);

  // ---- SETTINGS: everything else, flat -----------------------------------
  const settings = panels.settings;
  const account = section('Account', settings);
  move($('.user-bar'), account);

  const automation = section('Automation', settings);
  const ws = $('.workspace-settings');
  const location = ws ? $('.location-setting', ws) : null;
  if (ws) {
    // Every row and note inside the old dropdown, in its own order,
    // except what moved to the other tabs.
    for (const child of [...ws.children]) {
      if (child.tagName === 'SUMMARY' || child === fuPanel || child === location) continue;
      automation.appendChild(child);
    }
    // The follow-up switch's own help lines describe a switch that is now
    // on the Follow-up tab.
    automation.querySelectorAll(':scope > .setting-help').forEach((p) => {
      if (/follow-?up|hiring contacts|published\b.*recruiter email/i.test(p.textContent)) p.remove();
    });
  }
  const ai = section('AI model', settings);
  move($('#aiSettingsPanel'), ai);

  const email = section('Email', settings);
  move(card('gmail connection'), email);
  const lookup = move(card('contact lookup'), email);
  if (lookup) lookup.querySelectorAll('details').forEach((d) => flatten(d));

  const profile = section('Your profile', settings);
  move(location, profile);

  // Saved screening answers, kept from the previous layout.
  const answers = el('div', 'jg-card');
  const aHead = el('h3', 'jg-card-title', 'Saved screening answers');
  const aHelp = el('p', 'setting-help', 'Use the complete question, including country or employer. Unknown answers stay for review.');
  const question = el('textarea', 'fu-textarea');
  question.id = 'jgAnswerQuestion';
  question.rows = 2;
  question.placeholder = 'Paste the exact application question';
  question.setAttribute('aria-label', 'Exact application question');
  const answer = el('input', 'fu-input');
  answer.id = 'jgAnswerValue';
  answer.placeholder = 'Your confirmed answer';
  answer.setAttribute('aria-label', 'Your confirmed answer');
  const saveBtn = el('button', 'btn btn-primary', 'Save answer');
  saveBtn.type = 'button';
  const status = el('p', 'setting-help');
  status.setAttribute('role', 'status');
  answers.append(aHead, aHelp, question, answer, saveBtn, status);
  profile.appendChild(answers);
  saveBtn.addEventListener('click', async () => {
    const q = question.value.trim(), a = answer.value.trim();
    if (!q || !a) { status.textContent = 'Enter both the complete question and your answer.'; return; }
    saveBtn.disabled = true;
    try {
      const saved = await chrome.storage.local.get(['ua_profile']);
      const prof = saved.ua_profile || {};
      const applicationAnswers = { ...(prof.application_answers || {}), [q]: a };
      await chrome.storage.local.set({ ua_profile: { ...prof, application_answers: applicationAnswers } });
      status.textContent = 'Answer saved. Run autofill again on the application.';
    } catch (error) { status.textContent = 'Could not save. Try again.'; }
    finally { saveBtn.disabled = false; }
  });

  // The rarely used tools, as rows at the very bottom.
  const more = section('More tools', settings);
  const footer = $('.popup-footer');
  if (footer) { footer.classList.add('jg-links'); move(footer, more); }
  for (const sel of ['.bulk-panel', '#parseCVDebugPanel', '#diffPanel']) {
    const d = move($(sel), more);
    if (d) d.classList.add('jg-tool');
  }
  move($('#debugReportPanel'), more);

  // Emptied containers and the static advice paragraphs go.
  if (fuPanel && !fuPanel.querySelector('.fu-card')) fuPanel.remove();
  if (ws && ![...ws.children].some((c) => c.tagName !== 'SUMMARY')) ws.remove();
  for (const sel of ['.ats-guidance', '.workspace-guidance']) { const n = $(sel); if (n) n.remove(); }

  // ---- switching ---------------------------------------------------------
  const tabs = [...bar.querySelectorAll('.jg-tab')];
  const idOf = (t) => t.id.replace('jgTab-', '');
  const show = (id, focus) => {
    for (const t of tabs) {
      const on = idOf(t) === id;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      panels[idOf(t)].hidden = !on;
      if (on && focus) t.focus();
    }
    try { sessionStorage.setItem('jg_tab', id); } catch (e) { /* storage blocked */ }
    window.scrollTo(0, 0);
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(idOf(t)));
    t.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      show(idOf(next), true);
    });
  });
  // A control focused from elsewhere (keyboard, or popup.js scrolling to
  // it) switches to the tab that holds it.
  main.addEventListener('focusin', (e) => {
    const p = e.target.closest && e.target.closest('.jg-panel');
    if (p && p.hidden) show(p.id.replace('jgPanel-', ''));
  });
  let start = 'apply';
  try { start = sessionStorage.getItem('jg_tab') || 'apply'; } catch (e) { /* storage blocked */ }
  show(panels[start] ? start : 'apply');
  mirror();

  // Exposed so popup.js or a test can open a tab by name.
  window.JGTabs = { show };
});
