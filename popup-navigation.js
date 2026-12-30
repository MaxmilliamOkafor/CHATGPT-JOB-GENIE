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
  // Line icons, drawn on a 24-point grid, one stroke weight.
  const TAB_ICONS = {
    apply: '<path d="M21 3L10.5 13.5"/><path d="M21 3l-6.6 18-3.9-7.5L3 9.6z"/>',
    docs: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    followup: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5l8.5 6 8.5-6"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  };
  const bar = el('div', 'jg-tabs');
  bar.setAttribute('role', 'tablist');
  const panels = {};
  const frame = el('div', 'jg-panels');
  for (const [id, label] of TABS) {
    const b = el('button', 'jg-tab');
    b.innerHTML = '<svg class="jg-tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + TAB_ICONS[id] + '</svg>';
    b.appendChild(el('span', 'jg-tab-word', label));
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
    const rowsFor = { cv: $('#cvDocument'), cover: $('#coverDocument') };
    const sync = () => {
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === picker.value)));
      const copy = document.getElementById('copyContent');
      if (copy) copy.textContent = picker.value === 'cover' ? 'Copy letter text' : 'Copy CV text';
      Object.entries(rowsFor).forEach(([v, row]) => { if (row) { row.classList.toggle('jg-shown', v === picker.value); row.setAttribute('aria-current', String(v === picker.value)); } });
    };
    // The two document rows are the switch: a click on a row shows it below.
    Object.entries(rowsFor).forEach(([v, row]) => {
      if (!row) return;
      row.classList.add('jg-pick');
      row.tabIndex = 0;
      row.setAttribute('role', 'button');
      const go = (e) => { if (e.target.closest('button')) return; const b = buttons.find((x) => x.dataset.value === v); if (b) b.click(); };
      row.addEventListener('click', go);
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(e); } });
    });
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
  // written back to the run and the PDF is rebuilt from it, so Download,
  // Attach and the follow-up all carry what is on screen.
  const preview = $('#previewContent');
  if (preview) {
    try { preview.contentEditable = 'plaintext-only'; } catch (e) { /* older engines */ }
    if (preview.contentEditable !== 'plaintext-only') preview.contentEditable = 'true';
    preview.spellcheck = true;
    preview.setAttribute('aria-label', 'Document text. Click to edit.');
    const hint = el('p', 'jg-hint', 'Click the text to edit. Downloads and applications use your edits.');
    // The hint and Copy text share one row under the document.
    const tools = el('div', 'jg-doc-tools');
    preview.parentNode.parentNode.insertBefore(tools, preview.parentNode.nextSibling);
    tools.appendChild(hint);
    const copyBtn = document.getElementById('copyContent');
    if (copyBtn) tools.appendChild(copyBtn);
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
          // The PDF rebuilt from the edit is the file sent (PDF only, 14 Dec 2026).
          ? { cvText: g.cv || '', cvPDF: g.cvPdf || null, cvFileName: g.cvFileName || null }
          : { coverLetterText: g.coverLetter || '', coverPDF: g.coverPdf || null, coverFileName: g.coverFileName || null };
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
  if (docsCard) {
    const head = el('div', 'jg-doc-head');
    const cap = el('span', 'jg-doc-cap', 'Prepared for');
    const job = el('span', 'jg-doc-job', '');
    head.append(cap, job);
    docsCard.prepend(head);
    const paint = () => {
      const v = docsCard.getAttribute('data-stale') || '';
      const t = v.replace(/^Last tailored:\s*/i, '').replace(/^From your last tailored job$/i, '');
      job.textContent = t;
      head.hidden = !t;
      docsCard.classList.toggle('jg-has-head', !!t);
    };
    const markCurrent = () => {
      const norm = (x) => String(x || '').replace(/\s+[-\u2013]\s+/g, ' - ').trim().toLowerCase();
      const t = norm(job.textContent);
      document.querySelectorAll('#historyList .history-item').forEach((row) => {
        const rt = (row.querySelector('.history-item-title') || {}).textContent || '';
        row.classList.toggle('jg-current', !!t && norm(rt) === t);
      });
      // The company of the prepared job, beside its title.
      const cur = document.querySelector('#historyList .history-item.jg-current .history-item-company');
      let co = head.querySelector('.jg-doc-co');
      if (!co) { co = el('span', 'jg-doc-co', ''); head.appendChild(co); }
      const cn = cur ? cur.textContent.trim() : '';
      if (co.textContent !== cn) co.textContent = cn;
      co.hidden = !cn;
      capRecent();
    };
    // Recent jobs: the job shown above is not listed again, and five rows
    // show until you ask for the rest.
    const capRecent = () => {
      const list = document.getElementById('historyList');
      if (!list) return;
      const rows = [...list.querySelectorAll('.history-item')];
      const all = list.classList.contains('jg-all');
      rows.forEach((r, i) => r.classList.toggle('jg-more', !all && i >= 5));
      list.querySelectorAll('.history-item.jg-current').forEach((r) => r.classList.remove('jg-more'));
      let more = document.getElementById('jgRecentMore');
      if (!more) {
        more = el('button', 'jg-linkbtn', '');
        more.id = 'jgRecentMore';
        more.type = 'button';
        more.addEventListener('click', () => { list.classList.toggle('jg-all'); capRecent(); });
        list.after(more);
      }
      more.hidden = rows.length <= 5;
      more.textContent = all ? 'Show fewer' : 'Show all ' + rows.length;
      more.setAttribute('aria-expanded', String(all));
    };
    const hl = document.getElementById('historyList');
    if (hl) new MutationObserver(markCurrent).observe(hl, { childList: true });
    new MutationObserver(markCurrent).observe(job, { childList: true, characterData: true, subtree: true });
    new MutationObserver(paint).observe(docsCard, { attributes: true, attributeFilter: ['data-stale'] });
    paint();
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
  onOff.appendChild(el('p', 'setting-help', 'After you apply, sends the recruiter a short note with your CV and cover letter.'));
  move($('#followupOutbox'), fu);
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
  // The variables are a tool for editing, not content: folded under one
  // line until wanted.
  const tokens = $('#followupTokens');
  if (tokens) {
    const vars = el('details', 'jg-vars');
    vars.appendChild(el('summary', '', 'Insert a variable'));
    tokens.parentNode.insertBefore(vars, tokens);
    vars.appendChild(tokens);
    const saveBtn0 = $('#followupSaveBtn'), resetBtn0 = $('#followupResetBtn');
    const bar0 = $('#followupNewBtn') && $('#followupNewBtn').parentNode;
    if (resetBtn0 && bar0) { const oldRow = resetBtn0.parentNode; bar0.appendChild(resetBtn0); resetBtn0.textContent = 'Reset'; resetBtn0.title = 'Bring back the built-in templates'; if (saveBtn0) { const tools = el('div', 'jg-tplbar'); vars.parentNode.insertBefore(tools, vars); tools.append(vars, saveBtn0);  } if (oldRow && !oldRow.children.length) oldRow.remove(); }
    const bodyHint = $('label[for="followupBody"] .fu-hint');
    if (bodyHint) bodyHint.remove();
  }
    move(card('is this working'), fu);
  {
    const sendRow = document.querySelector('.jg-send');
    const compose = document.getElementById('followupComposeBtn');
    if (sendRow && compose && compose.parentNode !== sendRow) {
      const oldRow = compose.parentNode;
      const oldNote = oldRow.nextElementSibling;
      sendRow.appendChild(compose);
      compose.textContent = 'Open in Gmail';
      if (oldNote && oldNote.classList.contains('fu-note')) oldNote.remove();
      if (!oldRow.children.length) oldRow.remove();
      const note = sendRow.nextElementSibling;
      if (note && note.classList.contains('fu-note')) note.textContent = 'Send uses your connected Gmail. Open in Gmail lets you check it and press Send yourself.';
    }
  }
  const enrichStatus = document.getElementById('enrichStatus');
  const enrichSwitch = document.getElementById('enrichEnabledLabel');
  const enrichRow = enrichSwitch && enrichSwitch.closest('.fu-field');
  if (enrichStatus && enrichRow && enrichRow.parentNode === enrichStatus.closest('.fu-card')) enrichRow.after(enrichStatus);
  // The idle line only repeats the switch; it shows when a lookup has news.
  if (enrichStatus) {
    const idle = () => enrichStatus.classList.toggle('jg-idle', /^Automatic lookup is (on|off)\b/i.test(enrichStatus.textContent.trim()) || !enrichStatus.textContent.trim());
    new MutationObserver(idle).observe(enrichStatus, { childList: true, characterData: true, subtree: true });
    idle();
  }
  const subj = document.getElementById('followupSubject');
  if (subj && subj.tagName === 'TEXTAREA') {
    subj.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
    subj.addEventListener('input', () => { if (/\n/.test(subj.value)) subj.value = subj.value.replace(/\s*\n\s*/g, ' '); });
  }

  // Off: the cards below rest, so nothing reads as active when it is not.
  const fuShade = () => fu.classList.toggle('jg-fu-off', !!fuToggle && !fuToggle.checked);
  // The saved setting arrives after this runs on a slow open and sets the
  // switch without a change event: "Follow-up is off" stayed under a switch
  // that was On (13 Dec). Read again as the setting loads and changes.
  if (fuToggle) {
    fuToggle.addEventListener('change', fuShade); fuShade();
    for (const ms of [300, 800, 1500, 3000, 6000]) setTimeout(fuShade, ms);
    try {
      chrome.storage.onChanged.addListener((ch, area) => {
        if (area === 'local' && ch.followup_enabled) { fuToggle.checked = ch.followup_enabled.newValue !== false; fuShade(); }
      });
      chrome.storage.local.get(['followup_enabled'], (r) => { if (r && r.followup_enabled !== undefined && fuToggle.checked !== (r.followup_enabled !== false)) fuToggle.checked = r.followup_enabled !== false; fuShade(); });
    } catch (e) {}
  }

  // A file name has no spaces: let it break after each underscore so the
  // whole name shows on two lines instead of breaking mid-word.
  for (const id of ['cvFileName', 'coverFileName']) {
    const n = document.getElementById(id);
    if (!n) continue;
    const soft = () => {
      const t = n.textContent;
      // Shown with spaces so it wraps between words; the file itself keeps
      // its real name (the downloads read it from the run, not from here).
      const kind = id === 'cvFileName' ? 'CV' : 'Cover letter';
      if (t && t !== kind) { n.title = t; n.dataset.file = t; n.textContent = kind; }
    };
    new MutationObserver(soft).observe(n, { childList: true, characterData: true, subtree: true });
    soft();
  }

  // ---- SETTINGS: everything else, flat -----------------------------------
  const settings = panels.settings;

  // WHAT IS CONNECTED, FIRST (11 Nov). The LeadOcean and Flow cards were
  // never moved to a tab: they stayed inside the old dropdown, inside a
  // second dropdown, under every tab. Settings now opens with one row per
  // service saying whether it is on, and a click goes to its card.
  const CONNECTIONS = [
    ['leadocean', 'LeadOcean', 'Finds the recruiter'],
    ['flow', 'Flow AI', 'Sends a LinkedIn note'],
    ['gmail', 'Gmail', 'Sends the follow-up email'],
    ['ai', 'AI model', 'Writes the CV and cover letter'],
  ];
  const connRows = {};
  const connList = (keys) => {
    const list = el('div', 'jg-conn');
    for (const [key, name, what] of CONNECTIONS) {
      if (keys && !keys.includes(key)) continue;
      const b = el('button', 'jg-conn-row');
      b.type = 'button';
      b.dataset.conn = key;
      const dot = el('span', 'jg-conn-dot');
      const text = el('span', 'jg-conn-text');
      text.append(el('span', 'jg-conn-name', name), el('span', 'jg-conn-what', what));
      const state = el('span', 'jg-conn-state', 'Checking');
      b.append(dot, text, state, el('span', 'jg-conn-go', '›'));
      b.addEventListener('click', () => goTo(key));
      (connRows[key] = connRows[key] || []).push(b);
      list.appendChild(b);
    }
    return list;
  };
  const connections = section('Connections', settings);
  connections.id = 'jgSec-connections';
  connections.appendChild(connList());

  // Jump to a part of Settings without scrolling for it.
  const jump = el('nav', 'jg-jump');
  jump.setAttribute('aria-label', 'Jump to a part of Settings');
  settings.prepend(jump);

  const people = section('Find the right person', settings);
  people.id = 'jgSec-people';
  const loCard = move(card('the right person through leadocean'), people);
  const flowCard = move(card('linkedin through flow'), people);
  if (loCard) loCard.id = 'jgCard-leadocean';
  if (flowCard) flowCard.id = 'jgCard-flow';

  const email = section('Recruiter email', settings);
  email.id = 'jgSec-email';
  const gmailCard = move(card('gmail connection'), email);
  if (gmailCard) gmailCard.id = 'jgCard-gmail';
  const lookup = move(card('contact lookup'), email);
  if (lookup) lookup.querySelectorAll('details').forEach((d) => flatten(d));

  const ai = section('AI model', settings);
  ai.id = 'jgSec-ai';
  const aiCard = move($('#aiSettingsPanel'), ai);

  const automation = section('Automation', settings);
  automation.id = 'jgSec-automation';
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
  const profile = section('Your profile', settings);
  profile.id = 'jgSec-profile';
    move(location, profile);
  // What only you can answer lives under Your profile (5 Dec 2026):
  // career focus, stories and screening answers. Automation keeps what
  // runs on its own, in headed groups.
  {
    const take = (sel) => { const n = automation.querySelector(sel); return n ? (n.closest('#jgSec-automation > *') || n) : null; };
    const start = take('.career-focus-setting');
    const end = automation.querySelector(':scope > .letter-style-setting');
    if (start && end) {
      const moving = [];
      for (let n = start; n && n !== end; n = n.nextElementSibling) moving.push(n);
      moving.forEach((n) => profile.appendChild(n));
    }
    const head = (text, before) => { if (!before) return; const h = el('h3', 'jg-sub', text); before.parentNode.insertBefore(h, before); };
    const sHelp = [...profile.querySelectorAll(':scope > .setting-help')].find((p) => /Forms use these answers|Every form uses these/.test(p.textContent));
    const sHead = profile.querySelector(':scope > .screening-answers-setting');
    if (sHelp && sHead) sHead.after(sHelp);
    const loc = profile.querySelector('.location-setting');
    if (loc) {
      const v = el('p', 'jg-value', '');
      v.id = 'jgLocationValue';
      loc.querySelector('.setting-label')?.after(v);
      chrome.storage.local.get(['ats_profile', 'ua_profile']).then((r) => {
        let p = r.ats_profile || {}; if (typeof p === 'string') { try { p = JSON.parse(p); } catch (e) { p = {}; } }
        const u = r.ua_profile || {};
        const city = u.city || p.city || '', country = u.country || p.country || '';
        const where = [city, country].filter(Boolean).join(', ') || p.location || '';
        v.textContent = where || 'Not set on your profile yet';
      }).catch(() => {});
    }
    // The saved answers card reads as part of the page.
    const saved = [...profile.querySelectorAll(':scope > .jg-card')].find((c) => /Answers to specific questions/.test(c.textContent));
    if (saved) saved.classList.add('jg-flatcard');
    const aboutHead = el('h3', 'jg-sub jg-sub-strong', 'About you');
    if (loc) loc.before(aboutHead);
    head('Tailoring', automation.querySelector(':scope > .auto-trigger-setting'));
    head('Cover letter look', automation.querySelector(':scope > .letter-style-setting'));
    const lsHead = automation.querySelector(':scope > .letter-style-setting');
    if (lsHead) lsHead.hidden = true;
    const splitAccent = () => {
      const color = document.querySelector('#letterStyleSetting input[type=color]');
      if (!color || color.dataset.jgRow) return !!color;
      const row = color.closest('.ls-row');
      const label = [...row.children].find((n) => n.tagName === 'SPAN' && /accent/i.test(n.textContent));
      const own = el('div', 'ls-row');
      if (label) own.appendChild(label);
      own.appendChild(color);
      row.after(own);
      color.dataset.jgRow = '1';
      const hex = el('span', 'jg-hex', '');
      const showHex = () => { const v = String(color.value || '').toUpperCase(); const nm = window.LetterStyle && window.LetterStyle.colourName ? window.LetterStyle.colourName(v) : ''; hex.textContent = nm && nm !== 'Custom' ? nm : v; };
      color.after(hex); color.addEventListener('input', showHex); showHex();
      own.classList.add('jg-accent-row');
      // The signature styles show your own name, not the word "Signature".
      const name = document.querySelector('#letterStyleSetting .ls-input');
      const paintFonts = () => document.querySelectorAll('#letterStyleSetting .ls-font').forEach((b) => { b.textContent = (name && name.value.trim()) || 'Signature'; });
      if (name) { name.addEventListener('input', paintFonts); paintFonts(); setTimeout(paintFonts, 600); }
      return true;
    };
    if (!splitAccent()) { let n = 0; const iv = setInterval(() => { if (splitAccent() || ++n > 20) clearInterval(iv); }, 250); }
    head('Autofill', automation.querySelector(':scope > .autofill-setting'));
    // The letter's look is not automation: it gets its own screen
    // (5 Dec 2026, dark A+ pass), so Automation holds only what runs by itself.
    const lookHead = [...automation.querySelectorAll(':scope > h3.jg-sub')].find((h) => /cover letter look/i.test(h.textContent));
    if (lookHead) {
      const letter = section('Cover letter look', settings);
      letter.id = 'jgSec-letter';
      const card = el('div', 'jg-card jg-letter-card');
      letter.appendChild(card);
      const moving = [];
      for (let n = lookHead.nextElementSibling; n && !(n.matches('h3.jg-sub')); n = n.nextElementSibling) moving.push(n);
      lookHead.remove();
      moving.forEach((n) => card.appendChild(n));
      // Each label says what it changes.
      const relabel = () => card.querySelectorAll('.ls-row > span:first-child').forEach((sp) => {
        const t = sp.textContent.trim();
        if (t === 'Size') { sp.textContent = 'Signature size'; sp.parentElement.classList.add('jg-sig-layout'); }
        else if (t === 'Alignment') sp.textContent = 'Signature alignment';
        else if (t === 'Preview') sp.textContent = 'How your letter looks';
        else if (t === 'Accent') sp.textContent = 'Name colour';
        else if (t === 'Template' && !sp.parentElement.nextElementSibling?.classList.contains('jg-tpl-help')) {
          const h = el('p', 'setting-help jg-tpl-help', 'Block puts your name in capitals. Classic adds a coloured line under your details.');
          sp.parentElement.after(h);
        }
      });
      // What the screen sets, said first.
      const note = [...card.children].find((n) => n.matches('.setting-help') && /every cover letter uses/i.test(n.textContent));
      if (note) card.prepend(note);
      // The preview sits at the top, so every change below shows at once.
      const lift = () => {
        const pv = card.querySelector('.ls-preview'), lab = card.querySelector('.ls-preview-label');
        if (!pv || pv.dataset.jgLifted) return !!pv;
        pv.dataset.jgLifted = '1';
        const at = note && note.parentElement === card ? note.nextSibling : card.firstChild;
        if (lab) lab.remove();
        card.insertBefore(pv, at);
        return true;
      };
      if (!lift()) { let q = 0; const iv = setInterval(() => { if (lift() || ++q > 20) clearInterval(iv); }, 250); }
      relabel(); setTimeout(relabel, 600);
      // The signature settings start their own group under the letter's layout.
      const mark = () => card.querySelectorAll('.ls-row > span:first-child').forEach((sp) => { if (sp.textContent.trim() === 'Signature') sp.parentElement.classList.add('jg-sig-start'); });
      mark(); setTimeout(mark, 600);
      // The accent reads as a control: swatch, value and Change in one chip.
      const chip = () => {
        const color = card.querySelector('input[type=color]');
        if (!color || color.closest('.jg-chip')) return !!color;
        const hex = color.parentElement.querySelector('.jg-hex');
        const wrap = el('label', 'jg-chip', '');
        color.before(wrap);
        wrap.append(color);
        if (hex) wrap.append(hex);
        wrap.append(el('span', 'jg-chip-go', 'Custom'));
        // One control: the named colours, then any other colour, in one row
        // under the label.
        const sw = card.querySelector('.ls-swatches');
        if (sw) {
          sw.appendChild(wrap); wrap.classList.add('ls-swatch');
          // A colour wheel stands for any other colour; the picker itself is
          // invisible over the tile, so a click opens it.
          const wheel = el('span', 'ls-swatch-dot ls-wheel', '');
          wrap.insertBefore(wheel, color);
          const paintWheel = () => { wheel.style.background = wrap.classList.contains('on') ? color.value : ''; };
          color.addEventListener('input', () => setTimeout(paintWheel, 0));
          new MutationObserver(paintWheel).observe(wrap, { attributes: true, attributeFilter: ['class'] });
          ['inline-size', 'block-size', 'width', 'height', 'min-width', 'min-height', 'max-height'].forEach((k) => color.style.setProperty(k, '16px', 'important'));
          color.style.setProperty('padding', '0', 'important');
          color.style.setProperty('flex', '0 0 16px', 'important');
          const own = card.querySelector('.jg-accent-row');
          if (own) own.appendChild(sw);
          // Any other colour shows its own dot on the custom chip.
          wrap.classList.toggle('on', !sw.querySelector('.ls-swatch.on[data-hex]'));
          color.addEventListener('input', () => setTimeout(() => wrap.classList.toggle('on', !sw.querySelector('.ls-swatch.on[data-hex]')), 0));
        }
        if (hex) hex.remove();
        return true;
      };
      if (!chip()) { let k = 0; const iv = setInterval(() => { if (chip() || ++k > 20) clearInterval(iv); }, 250); }
    }
  }


  // Saved screening answers, kept from the previous layout.
  const answers = el('div', 'jg-card jg-flatcard');
  const aHead = el('h3', 'jg-card-title', 'Answers to specific questions');
  const aHelp = el('p', 'setting-help', 'Save answers to questions not covered above. Paste each question exactly as the form asks it. Any other question is left for you to answer on the form.');
  const question = el('textarea', 'fu-textarea');
  question.id = 'jgAnswerQuestion';
  question.rows = 2;
  question.placeholder = 'e.g. Are you legally allowed to work in Ireland?';
  question.setAttribute('aria-label', 'Exact application question');
  const answer = el('input', 'fu-input');
  answer.id = 'jgAnswerValue';
  answer.placeholder = 'e.g. Yes'; 
  answer.setAttribute('aria-label', 'Your confirmed answer');
  const saveBtn = el('button', 'btn btn-primary', 'Save answer');
  saveBtn.type = 'button';
  const status = el('p', 'setting-help');
  status.setAttribute('role', 'status');
  const qLab = el('label', 'jg-field-label', 'Question'); qLab.htmlFor = 'jgAnswerQuestion';
  const aLab = el('label', 'jg-field-label', 'Your answer'); aLab.htmlFor = 'jgAnswerValue';
  const tally = el('p', 'jg-count');
  tally.id = 'jgAnswerCount';
  const savedList = el('ul', 'jg-saved-answers');
  savedList.id = 'jgSavedAnswers';
  savedList.hidden = true;
  const paintTally = async () => {
    try {
      const r = await chrome.storage.local.get(['ua_profile']);
      const saved = ((r.ua_profile || {}).application_answers) || {};
      const n = Object.keys(saved).length;
      tally.textContent = n ? n + (n === 1 ? ' answer saved' : ' answers saved') : 'No answers saved yet';
      // Each saved answer is listed, so you can see and remove what forms get.
      savedList.innerHTML = '';
      for (const [q, a] of Object.entries(saved)) {
        const li = el('li', '');
        const text = el('div', 'jg-sa-text');
        text.append(el('div', 'jg-sa-q', q), el('div', 'jg-sa-a', String(a)));
        const rm = el('button', 'btn btn-secondary btn-small', 'Remove');
        rm.type = 'button';
        rm.setAttribute('aria-label', 'Remove the saved answer to: ' + q);
        rm.addEventListener('click', async () => {
          const cur = (await chrome.storage.local.get(['ua_profile'])).ua_profile || {};
          const ans = Object.assign({}, cur.application_answers || {});
          delete ans[q];
          await chrome.storage.local.set({ ua_profile: Object.assign({}, cur, { application_answers: ans }) });
        });
        li.append(text, rm);
        savedList.appendChild(li);
      }
      savedList.hidden = !n;
    } catch (e) { tally.textContent = ''; }
  };
  paintTally();
  try { chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.ua_profile) paintTally(); }); } catch (e) { /* no storage events */ }
  answers.append(aHead, aHelp, tally, savedList, qLab, question, aLab, answer, saveBtn, status);
  const canSave = () => { saveBtn.disabled = !(question.value.trim() && answer.value.trim()); };
  question.addEventListener('input', canSave); answer.addEventListener('input', canSave); canSave();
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

  const account = section('Account', settings);
  account.id = 'jgSec-account';
  move($('.user-bar'), account);

  // The rarely used tools, as rows at the very bottom.
  const more = section('More tools', settings);
  more.id = 'jgSec-more';

  // ONE LEVEL OF NAVIGATION (5 Dec 2026). Settings opens on one list:
  // what is connected, then every part of Settings as a row. A row opens
  // its part, with a way back. No second bar of tabs under the first.
  // The services above already open AI, Email and Recruiter search; the
  // list below holds the rest, so nothing is listed twice.
  const PARTS = [
    ['profile', 'Your profile', 'Location, career focus, stories and answers'],
    ['automation', 'Automation', 'Tailoring, autofill, job site logins and codes'],
    ['letter', 'Cover letter look', 'Template, accent colour and signature'],
    ['email', 'Recruiter email', 'Gmail and recruiter lookup'],
    ['account', 'Account', 'Sign-in and version'],
    ['more', 'More tools', 'Bulk apply, checks and logs'],
  ];
  const ALL_PARTS = PARTS.concat([['ai'], ['people']]);
  jump.hidden = true;
  const partsTitle = el('h2', 'jg-group-title', 'Preferences');
  const partsList = el('div', 'jg-conn jg-nav');
  for (const [id] of ALL_PARTS) {
    const sec = document.getElementById('jgSec-' + id);
    if (!sec) continue;
    const back = el('button', 'jg-back', 'Settings');
    back.type = 'button';
    back.addEventListener('click', () => { pick(connections); window.scrollTo(0, 0); });
    sec.prepend(back);
  }
  for (const [id, name, what] of PARTS) {
    const b = el('button', 'jg-conn-row');
    b.type = 'button';
    const text = el('span', 'jg-conn-text');
    text.append(el('span', 'jg-conn-name', name), el('span', 'jg-conn-what', what));
    b.append(text, el('span', 'jg-conn-state jg-empty-state', ''), el('span', 'jg-conn-go', '›'));
    b.addEventListener('click', () => { pick(document.getElementById('jgSec-' + id)); window.scrollTo(0, 0); });
    partsList.appendChild(b);
  }
  connections.append(partsTitle, partsList);

  // The Follow-up tab says who finds the recipient and what sends the
  // note, with the same one click to set either up.
  const fuConn = section('Services it uses', fu);
  fuConn.appendChild(connList(['leadocean', 'flow', 'gmail']));
  fu.insertBefore(fuConn, onOff.nextSibling);
  const footer = $('.popup-footer');
  if (footer) { footer.classList.add('jg-links'); move(footer, more); }
  for (const sel of ['.bulk-panel', '#parseCVDebugPanel', '#diffPanel']) {
    const d = move($(sel), more);
    if (d) d.classList.add('jg-tool');
  }
  move($('#debugReportPanel'), more);
  {
    const bulk = more.querySelector('.bulk-panel');
    if (bulk && footer && !document.getElementById('jgCsvRow')) {
      const row = el('button', 'btn btn-link', 'Apply from a CSV file');
      row.type = 'button';
      row.id = 'jgCsvRow';
      row.setAttribute('aria-expanded', 'false');
      const dbg = footer.querySelector('#openDebugSettings');
      footer.insertBefore(row, dbg || null);
      bulk.hidden = true;
      const sum = bulk.querySelector('summary');
      // The row above is its title: the panel's own header is not shown again.
      if (sum) { sum.hidden = true; sum.style.setProperty('display', 'none', 'important'); }
      row.addEventListener('click', () => {
        const open = bulk.hidden;
        bulk.hidden = !open;
        if (bulk.tagName === 'DETAILS') bulk.open = open;
        row.setAttribute('aria-expanded', String(open));
      });
    }
    if (footer && !document.querySelector('.jg-more-note')) {
      const note = el('p', 'setting-help jg-more-note', 'Your dashboard is private, so it opens in Lovable, where you are signed in.');
      footer.after(note);
    }
  }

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
    // A field left focused on the tab being hidden would pull that tab back.
    const act = document.activeElement;
    const from = act && act.closest ? act.closest('.jg-panel') : null;
    if (from && from.hidden && act.blur) act.blur();
    try { sessionStorage.setItem('jg_tab', id); } catch (e) { /* storage blocked */ }
    window.scrollTo(0, 0);
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => { show(idOf(t)); if (idOf(t) === 'settings') pick(connections); });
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
    const g = e.target.closest && e.target.closest('#jgPanel-settings > .jg-group');
    if (g && g.hidden) pick(g);
  });
  let start = 'apply';
  try { start = sessionStorage.getItem('jg_tab') || 'apply'; } catch (e) { /* storage blocked */ }
  show(panels[start] ? start : 'apply');
  mirror();

  // ---- going straight to a card, and what is connected ---------------------
  const TARGET = { leadocean: loCard, flow: flowCard, gmail: gmailCard, ai: aiCard };
  const FIELD = { leadocean: '#leadOceanApiKey', flow: '#flowApiKey' };
  // ONE PART OF SETTINGS AT A TIME (4 Dec 2026, A+ pass). Settings was
  // one 6,000px scroll; each chip now shows its own part, Connections first,
  // and anything that reveals or focuses a card switches to its part.
  function pick(sec) {
    const secs = [...settings.querySelectorAll(':scope > .jg-group')];
    if (!sec || !secs.includes(sec)) return;
    for (const g of secs) g.hidden = g !== sec;
    for (const c of jump.querySelectorAll('.jg-jump-chip')) {
      const on = c.dataset.sec === sec.id;
      c.classList.toggle('is-on', on);
      c.setAttribute('aria-pressed', String(on));
    }
  }
  function reveal(node) {
    if (!node) return;
    const sec = node.closest && node.closest('#jgPanel-settings > .jg-group');
    if (sec) { pick(sec); window.scrollTo(0, 0); }
    const top = node.getBoundingClientRect().top + window.scrollY - (bar.offsetHeight + jump.offsetHeight + 14);
    window.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
    node.classList.remove('jg-flash');
    void node.offsetWidth;
    node.classList.add('jg-flash');
  }
  function goTo(key) {
    show('settings');
    const node = TARGET[key];
    reveal(node);
    const field = node && FIELD[key] ? $(FIELD[key], node) : null;
    if (field) { try { field.focus({ preventScroll: true }); } catch (e) { field.focus(); } }
  }
  const setState = (key, on, text) => {
    for (const row of connRows[key] || []) {
      row.dataset.on = on === true ? 'yes' : on === false ? 'no' : 'warn';
      const s = row.querySelector('.jg-conn-state');
      if (s) s.textContent = text;
    }
  };
  const keyed = async (api) => {
    if (!api || typeof api.loadConfig !== 'function') return [false, 'Not available'];
    const c = await api.loadConfig();
    if (!api.isKey(c.apiKey)) return [false, 'Set up'];
    return c.enabled === false ? [null, 'Off'] : [true, 'On'];
  };
  async function refreshConnections() {
    try { setState('leadocean', ...(await keyed(window.LeadOcean))); } catch (e) { setState('leadocean', false, 'Set up'); }
    try { setState('flow', ...(await keyed(window.FlowLinkedIn))); } catch (e) { setState('flow', false, 'Set up'); }
    try {
      const ok = typeof FollowupEmail !== 'undefined' && !!(await FollowupEmail.isConnected());
      setState('gmail', ok ? true : null, ok ? 'On' : 'Opens Gmail for you');
    } catch (e) { setState('gmail', null, 'Opens Gmail for you'); }
    const model = $('#activeProviderBadge .badge-text');
    setState('ai', true, 'On');
  }
  pick(connections);
  refreshConnections();
  try {
    chrome.storage.onChanged.addListener((changes, area) => { if (area === 'local') refreshConnections(); });
  } catch (e) { /* not an extension page */ }
  if (aiCard) new MutationObserver(refreshConnections).observe(aiCard, { subtree: true, childList: true, characterData: true });

  // Exposed so popup.js or a test can open a tab or a card by name.
  window.JGTabs = { show, goTo, refreshConnections };
});
