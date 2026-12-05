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
    copyCoverageBtn: 'Copy', editJobTitle: 'Edit', downloadCvDocx: 'Word', downloadCoverDocx: 'Word',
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
    ['Make a strong one', 'Generate'],
    ['Application Follow-up Email', 'Follow-up email'],
    ['Diagnose setup', 'Check setup'],
    ['Copy redirect URI', 'Copy setup link'],
    ['Open Google Console credentials ↗', 'Open Google Cloud'],
    ['Open Google Console credentials', 'Open Google Cloud'],
    ['AI ATS Page Autofill', 'Autofill job applications'],
    ['LinkedIn Easy Apply Autofill', 'LinkedIn Easy Apply autofill'],
    ['Auto-trigger on ATS detection', 'Tailor when I open a job'],
    ['Automatic ATS tailoring', 'Tailor when an upload field appears'],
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
      sum.textContent = 'Google setup (needed once)';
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
      const red = document.querySelector('label[for="followupRedirectUri"]');
      if (red && red.firstChild && red.firstChild.nodeType === 3) red.firstChild.nodeValue = 'Setup link ';
      const hint = red && red.querySelector('.fu-hint');
      if (hint) hint.textContent = 'paste it into your Google client';
      id.placeholder = 'Paste your Google client ID';
      const note = box.querySelector('.fu-note');
      if (note) note.textContent = 'In Google Cloud, create a Web application client and paste the setup link under its authorised redirect links. Kept on this device only.';
    }
    const st = document.getElementById('followupGmailStatus');
    const ok = !!(st && st.classList.contains('is-ok'));
    if (box.dataset.jgOk !== String(ok)) { box.dataset.jgOk = String(ok); box.open = !ok; }
    const diag = document.getElementById('followupDiagnoseBtn');
    if (diag && diag.hidden !== ok) diag.hidden = ok;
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
