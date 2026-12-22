// JOB GENIE, A+ PASS (4 Dec 2026, Max: "make it A+ grade in UI/UX design
// ... for the whole design of my extension, include the popup").
// Runs last. It changes no behaviour, only what the panel says and shows:
//   - no emoji used as icons (the user's own text is never touched);
//   - icon-only buttons get a word;
//   - developer wording replaced by plain words;
//   - debug tools and the version number out of the way;
//   - one empty state when there is no job, and Tailor disabled until there is one;
//   - Google setup fields folded away once Gmail is connected.
(function () {
  'use strict';
  const EMOJI = /(?:[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B06}\u{2B07}\u{2B50}\u{23F0}-\u{23FA}\u{231B}]\u{FE0F}?|\u{FE0F})[  ]?/gu;
  const HAS_EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B06}\u{2B07}\u{2B50}\u{23F0}-\u{23FA}\u{231B}\u{FE0F}]/u;
  // Text the user wrote or reads as content: never rewritten.
  const KEEP = 'textarea, input, select, [contenteditable="true"], .document-preview, #previewContent, pre, code, .fu-var, .jg-letter-preview';

  function stripEmoji(root) {
    const walker = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT);
    const hits = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!HAS_EMOJI.test(n.nodeValue)) continue;
      const p = n.parentElement;
      if (!p || p.closest(KEEP)) continue;
      hits.push(n);
    }
    for (const n of hits) {
      const p = n.parentElement;
      n.nodeValue = n.nodeValue.replace(EMOJI, '');
      // An icon span left empty goes; a button keeps its own label.
      if (p && !p.textContent.trim() && !/^(BUTTON|A)$/.test(p.tagName) && !p.children.length) p.hidden = true;
    }
  }

  // Icon-only buttons: the word the icon stood for.
  const WORDS = {
    downloadCv: 'PDF', downloadCvText: 'Text', downloadCover: 'PDF', downloadCoverText: 'Text',
    copyCoverageBtn: 'Copy', editJobTitle: 'Edit',
  };
  function labelIconButtons() {
    for (const [id, word] of Object.entries(WORDS)) {
      const b = document.getElementById(id);
      if (!b || b.textContent.trim() === word) continue;
      if (!b.textContent.replace(EMOJI, '').trim() || b.textContent.trim() === 'W') {
        b.textContent = word;
        b.classList.add('jg-word-btn');
      }
    }
    document.querySelectorAll('button').forEach((b) => {
      if (!b.title && b.getAttribute('aria-label') && b.textContent.trim().length <= 2) b.title = b.getAttribute('aria-label');
    });
  }

  // Exact labels, in plain words.
  const PLAIN = new Map([
    ['Audit', 'Activity'],
    ['Logout', 'Log out'],
    ['Make a strong one', 'Generate password'],
    ['Application Follow-up Email', 'Follow-up email'],
    ['Diagnose setup', 'Test connection'],
    ['Copy redirect URI', 'Copy setup link'],
    ['Open Google Console credentials ↗', 'Open Google Cloud'],
    ['Open Google Console credentials', 'Open Google Cloud'],
    ['AI ATS Page Autofill', 'Autofill job applications'],
    ['LinkedIn Easy Apply Autofill', 'LinkedIn Easy Apply autofill'],
    ['Auto-trigger on ATS detection', 'Tailor when I open a job'],
    ['Automatic ATS tailoring', 'Tailor when a site asks for your CV'],
    ['Tailor when an upload field appears', 'Tailor when a site asks for your CV'],
    ['Your Location (CV Header)', 'Your location'],
    ['Generated Documents', 'Documents'],
    ['Bulk CSV Automation', 'Apply from a CSV file'],
    ['Open Dashboard →', 'Open your dashboard →'],
    ['Automatic Autofill (AI-Powered)', 'Fill forms automatically'],
    ['Saved Responses Memory', 'Saved answers'],
    ['Workday Credentials', 'Workday sign-in'],
    ['View JD Preview', 'View the job description'],
    ['Sign In', 'Sign in'],
  ]);
  function plainWords(root) {
    (root || document).querySelectorAll('button, summary, span, label, h2, h3, h4, a, div, p').forEach((e) => {
      if (e.closest(KEEP)) return;
      const own = [...e.childNodes].filter((n) => n.nodeType === 3 && n.nodeValue.trim());
      if (own.length !== 1) return;
      const txt = own[0].nodeValue.trim();
      const to = PLAIN.get(txt);
      if (to && to !== txt) own[0].nodeValue = own[0].nodeValue.replace(txt, to);
    });
    const audit = document.getElementById('openAudit');
    if (audit) audit.title = 'Everything Job Genie did, with a one-click export';
  }

  // Developer tools and the version number: out of the user's way.
  function tidyChrome() {
    // Each file says which document it is; the file name stays as its caption.
    [['cvDocument', 'CV'], ['coverDocument', 'Cover letter']].forEach(([id, kind]) => {
      const d = document.querySelector('#' + id + ' .document-details');
      if (d && d.dataset.kind !== kind) d.dataset.kind = kind;
      const n = d && d.querySelector('.document-name');
      if (n && n.title !== n.textContent) n.title = n.textContent;
    });
    ['openDebugSettings', 'parseCVDebugPanel', 'debugReportPanel'].forEach((id) => {
      const n = document.getElementById(id);
      if (n && !n.hidden) { n.hidden = true; n.classList.add('jg-dev-only'); }
    });
    const tag = document.querySelector('.header .tagline');
    const acct = document.getElementById('jgSec-account');
    if (tag && /\d/.test(tag.textContent) && acct && !document.getElementById('jgVersion')) {
      const v = document.createElement('p');
      v.id = 'jgVersion';
      v.className = 'jg-version';
      v.textContent = 'Job Genie ' + tag.textContent.trim().replace(/^v/i, 'version ');
      acct.appendChild(v);
    }
    if (tag && !tag.hidden) tag.hidden = true;
    // The avatar shows the account's own initial, never a stand-in "U".
    const av = document.getElementById('userAvatar');
    const em = document.getElementById('userEmail');
    const ini = em && em.textContent.trim() ? em.textContent.trim()[0].toUpperCase() : '';
    if (av && ini && av.textContent !== ini) av.textContent = ini;
  }

  // Google setup: needed once. Folded away when Gmail is connected.
  function foldGoogleSetup() {
    const id = document.getElementById('followupClientId');
    if (!id) return;
    let box = document.getElementById('jgGoogleSetup');
    if (!box) {
      const first = id.closest('.fu-field');
      if (!first || !first.parentElement) return;
      box = document.createElement('details');
      box.id = 'jgGoogleSetup';
      box.className = 'jg-setup';
      const sum = document.createElement('summary');
      sum.textContent = 'Google setup';
      box.appendChild(sum);
      first.parentElement.insertBefore(box, first);
      let n = box.nextSibling;
      while (n) {
        const next = n.nextSibling;
        box.appendChild(n);
        if (n.classList && n.classList.contains('fu-note')) break;
        n = next;
      }
      const lab = document.querySelector('label[for="followupClientId"]');
      if (lab && lab.firstChild && lab.firstChild.nodeType === 3) lab.firstChild.nodeValue = 'Google client ID ';
      const lh = lab && lab.querySelector('.fu-hint');
      if (lh) lh.textContent = 'Kept on this device';
      const red = document.querySelector('label[for="followupRedirectUri"]');
      if (red && red.firstChild && red.firstChild.nodeType === 3) red.firstChild.nodeValue = 'Setup link ';
      const hint = red && red.querySelector('.fu-hint');
      if (hint) hint.remove();
      id.placeholder = 'Paste your Google client ID';
      const note = box.querySelector('.fu-note');
      if (note) note.textContent = 'In Google Cloud, open Credentials and create an OAuth client of type Web application. Add this setup link under Authorized redirect URIs.';
      // The steps come before the buttons that carry them out, and each
      // pair of buttons shares one row.
      const copy = document.getElementById('followupCopyRedirectBtn');
      const open = document.getElementById('followupOpenConsoleBtn');
      const redField = document.getElementById('followupRedirectUri');
      if (note && redField) redField.closest('.fu-field').after(note);
      if (copy && open && note) {
        const pair = document.createElement('div');
        pair.className = 'fu-actions jg-pair';
        const oldA = copy.parentElement, oldB = open.parentElement;
        note.after(pair);
        pair.append(copy, open);
        [oldA, oldB].forEach((r) => { if (r && !r.children.length) r.remove(); });
      }
      const save = document.getElementById('followupSaveClientBtn');
      if (save && save.parentElement) save.parentElement.classList.add('jg-pair');
      const clear = document.getElementById('followupClearClientBtn');
      if (clear) clear.classList.add('jg-quiet-danger');
    }
    const st = document.getElementById('followupGmailStatus');
    const ok = !!(st && st.classList.contains('is-ok'));
    // Open only while there is nothing set up yet; once a client ID is
    // saved the setup is done, even when Google asks to sign in again.
    const unset = !!(st && /not configured/i.test(st.textContent));
    if (box.dataset.jgUnset !== String(unset)) { box.dataset.jgUnset = String(unset); box.open = unset; }
    const diag = document.getElementById('followupDiagnoseBtn');
    // The check helps while setting up; signed in, or only signed out, Reconnect is the one action.
    const quiet = ok || !!(st && /signed out/i.test(st.textContent));
    if (diag && diag.hidden !== quiet) diag.hidden = quiet;
  }

  // Dark A+ finish (5 Dec 2026): buttons that cannot work say so, and
  // every control has a name that says what it acts on.
  function finishDark() {
    const pairs = [['linkedinRunNowBtn', 'linkedinAutofillToggle', 'Turn on LinkedIn Easy Apply autofill first'],
      ['indeedRunNowBtn', 'autofillEnabledToggle', 'Turn on Autofill job applications first']];
    for (const [b, t, why] of pairs) {
      const btn = document.getElementById(b), tog = document.getElementById(t);
      if (!btn || !tog) continue;
      if (!btn.dataset.jgTied) {
        btn.dataset.jgTied = '1';
        tog.addEventListener('change', finishDark);
        const row = btn.parentElement;
        if (row && !row.previousElementSibling?.classList.contains('jg-run-help')) {
          const help = document.createElement('p');
          help.className = 'setting-help jg-run-help';
          help.textContent = 'Fills the LinkedIn Easy Apply form open in this tab once.';
          const head = document.createElement('span');
          head.className = 'toggle-label jg-run-title';
          head.textContent = 'Fill a form now';
          row.before(head, help);
          row.classList.add('jg-run-row');
        }
      }
      const off = !tog.checked;
      if (btn.hidden !== off) btn.hidden = off;
      if (btn.disabled) btn.disabled = false;
    }
    // A button that cannot work is not shown; when neither can, one line
    // says which switch turns them on.
    const lb = document.getElementById('linkedinRunNowBtn'), ib = document.getElementById('indeedRunNowBtn');
    if (lb && ib) {
      const row = lb.parentElement;
      const none = lb.hidden && ib.hidden;
      // Neither switch on: the whole group rests out of sight.
      [row, document.querySelector('.jg-run-help'), document.querySelector('.jg-run-title')].forEach((n) => { if (n && n.hidden !== none) n.hidden = none; });
      // The line under the title names the forms the buttons shown can fill.
      const rh = document.querySelector('.jg-run-help');
      const what = !lb.hidden && !ib.hidden ? 'Fills the LinkedIn Easy Apply or Indeed form open in this tab once.'
        : !ib.hidden ? 'Fills the Indeed form open in this tab once.' : 'Fills the LinkedIn Easy Apply form open in this tab once.';
      if (rh && rh.textContent !== what) rh.textContent = what;
    }
    [['downloadCv', 'Download the CV as PDF'], ['downloadCover', 'Download the cover letter as PDF']].forEach(([id, name]) => {
      const b = document.getElementById(id);
      if (b && b.getAttribute('aria-label') !== name) b.setAttribute('aria-label', name);
    });
    const pw = document.querySelector('#jgPanel-docs .preview-content-wrapper');
    if (pw && !pw.dataset.jgCue) {
      pw.dataset.jgCue = '1';
      const whole = document.createElement('button');
      whole.type = 'button';
      whole.className = 'jg-linkbtn jg-whole';
      whole.addEventListener('click', () => { pw.classList.toggle('jg-full'); cue(); });
      pw.after(whole);
      const cue = () => {
        const full = pw.classList.contains('jg-full');
        const more = pw.scrollTop + pw.clientHeight < pw.scrollHeight - 4;
        pw.classList.toggle('jg-more-below', more && !full);
        whole.hidden = !full && pw.scrollHeight <= pw.clientHeight + 4;
        whole.textContent = full ? 'Show less' : 'Show the whole document';
        whole.setAttribute('aria-expanded', String(full));
      };
      pw.addEventListener('scroll', cue, { passive: true });
      new ResizeObserver(cue).observe(pw);
      const pc = document.getElementById('previewContent');
      if (pc) new MutationObserver(cue).observe(pc, { childList: true, characterData: true, subtree: true });
      cue();
    }
    // Contact lookup: setting it up is one card; trying it and finding a
    // person by hand is a second card under it.
    const test = document.querySelector('div.jg-before');
    const lookupCard = test && test.closest('.fu-card');
    if (lookupCard && !document.getElementById('jgLookupTools')) {
      const card = document.createElement('div');
      card.className = 'fu-card';
      card.id = 'jgLookupTools';
      const title = document.createElement('div');
      title.className = 'fu-card-title';
      title.textContent = 'Find someone for this job';
      card.appendChild(title);
      const moving = [];
      for (let n = test; n; n = n.nextElementSibling) if (n.id !== 'enrichStatus') moving.push(n);
      moving.forEach((n) => card.appendChild(n));
      lookupCard.after(card);
    }
    // Find their email waits for a LinkedIn profile address.
    const url = document.getElementById('enrichProfileUrl'), find = document.getElementById('enrichResolveProfileBtn');
    if (url && find && !find.dataset.jgGate) {
      find.dataset.jgGate = '1';
      const gate = () => { find.disabled = !/linkedin\.com\/in\/[^/?#\s]+/i.test(url.value); };
      url.addEventListener('input', gate); gate();
    }
    // The warning under "Apply straight after tailoring" spans the card.
    const warn = document.querySelector('.jg-sw-warn');
    const swRow = warn && warn.closest('.jg-sw, label');
    if (warn && swRow && !warn.dataset.jgOut) { warn.dataset.jgOut = '1'; swRow.after(warn); }
    const li = document.getElementById('findPeopleBtn');
    if (li) li.classList.add('jg-quiet');
    document.querySelectorAll('.fu-card-title > .fu-hint').forEach((h) => { if (/^optional$/i.test(h.textContent.trim())) h.remove(); });
  }

  // One empty state, and nothing to press that cannot work yet.
  function jobState() {
    const noJob = document.body.classList.contains('jg-no-job');
    const tb = document.getElementById('tailorBtn');
    if (tb) {
      if (noJob && !tb.disabled) { tb.disabled = true; tb.dataset.jgWait = '1'; tb.title = 'Open a job posting first'; }
      else if (!noJob && tb.dataset.jgWait) { tb.disabled = false; delete tb.dataset.jgWait; tb.title = ''; }
    }
    // The header says what is wrong in words, never a bare "Error".
    const ind = document.getElementById('statusIndicator');
    const st = ind && ind.querySelector('.status-text');
    if (ind && st && noJob && /^error$/i.test(st.textContent.trim())) {
      ind.classList.remove('error'); ind.classList.add('idle');
      st.textContent = 'No job open';
    }
    // Workday's steps only on a Workday job.
    const wd = document.getElementById('workdayPanel');
    if (wd) {
      const job = (window.atsTailor && window.atsTailor.currentJob) || {};
      const on = /myworkdayjobs|workday\.com/i.test(String(job.url || ''));
      if (wd.hidden === on) wd.hidden = !on;
    }
    // Job-site accounts belong with Automation, not loose under Settings.
    const ats = document.getElementById('jgAtsAccount');
    const auto = document.getElementById('jgSec-automation');
    if (ats && auto && ats.parentElement && ats.parentElement.id === 'jgPanel-settings') auto.appendChild(ats);
    for (const id of ['jgApplyingCard', 'jgCodesCard']) {
      const c = document.getElementById(id);
      if (c && auto && c.parentElement && c.parentElement.id === 'jgPanel-settings') auto.appendChild(c);
    }
    const pt = document.getElementById('progressText');
    if (pt && /no job description found/i.test(pt.textContent)) pt.textContent = 'Open a job posting, then press Tailor.';
  }

  // Settings pages read as cards: each small heading and the rows under it
  // become one white card. Safe to run again; built cards are left alone.
  function blockify() {
    for (const id of ['jgSec-automation', 'jgSec-profile']) {
      const sec = document.getElementById(id);
      if (!sec) continue;
      let block = null;
      for (const c of [...sec.children]) {
        if (c.classList.contains('jg-block')) { block = c; continue; }
        if (c.matches('h3.jg-sub')) {
          block = document.createElement('div');
          block.className = 'jg-block';
          sec.insertBefore(block, c);
          block.appendChild(c);
          continue;
        }
        if (c.matches('.jg-back, h2.jg-group-title, .jg-card, .fu-card')) { block = null; continue; }
        // Screening answers open a card of their own.
        if (c.matches('.screening-answers-setting')) {
          block = document.createElement('div');
          block.className = 'jg-block';
          sec.insertBefore(block, c);
        }
        if (block) block.appendChild(c);
      }
    }
  }

  function pass() {
    try { stripEmoji(document.body); } catch (e) {}
    try { labelIconButtons(); } catch (e) {}
    try { plainWords(document); } catch (e) {}
    try { tidyChrome(); } catch (e) {}
    try { foldGoogleSetup(); } catch (e) {}
    try { jobState(); } catch (e) {}
    try { blockify(); } catch (e) {}
    try { finishDark(); } catch (e) {}
  }
  let queued = false;
  const observer = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    setTimeout(() => { queued = false; observer.disconnect(); pass(); watch(); }, 60);
  });
  function watch() {
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
  }
  function run() { pass(); watch(); }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { EMOJI, PLAIN, stripEmoji };
})();
