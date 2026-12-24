/**
 * Job Genie - Gmail compose attachment bridge
 *
 * WHY THIS EXISTS
 *   Gmail's compose URL (?view=cm&to=...&su=...&body=...) can prefill the
 *   recipient, subject and body, but it has NO parameter for files. So the
 *   no-setup send path could not carry the tailored CV and cover letter,
 *   and attachments were left needing the full OAuth/Gmail API setup.
 *
 *   The compose window is still just a web page, though, and this
 *   extension can act on it. So instead of asking Gmail to accept files
 *   through a URL, we attach them the same way a person does: by dropping
 *   them onto the compose window.
 *
 * HOW
 *   1. The popup stashes the files (base64 + filename) in extension
 *      storage under a one-shot key, then opens the compose URL.
 *   2. This script runs on mail.google.com, waits for a compose window,
 *      reconstructs real File objects, and attaches them.
 *   3. The payload is deleted immediately after use, and expires on its
 *      own, so documents never linger in storage.
 *
 * ATTACHMENT STRATEGIES, in order
 *   a. drop event carrying a DataTransfer -- what Gmail's own drag-to-
 *      attach listens for, and the most reliable.
 *   b. assigning .files on the hidden <input type="file"> behind the
 *      paperclip, then firing change.
 *   Each is verified by looking for the attachment chip Gmail renders, so
 *   a silent failure is reported rather than assumed to have worked.
 *
 * NOTHING LEAVES THE MACHINE. The files are read from local storage and
 * handed to the page; no network request is made here.
 */
(function () {
  'use strict';

  if (window.__JG_GMAIL_ATTACH__) return;
  window.__JG_GMAIL_ATTACH__ = true;

  const TAG = '[JG-GmailAttach]';
  const KEY = 'followup_pending_attachments';
  const MAX_AGE_MS = 5 * 60 * 1000;      // a stale payload must never attach
  const log = (...a) => { try { console.log(TAG, ...a); } catch (e) {} };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function getPending() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([KEY], (r) => resolve((r && r[KEY]) || null));
      } catch (e) {
        resolve(null);
      }
    });
  }

  function clearPending() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.remove([KEY], () => resolve(true));
      } catch (e) {
        resolve(true);
      }
    });
  }

  // base64 -> File. Chunked because a single fromCharCode.apply over a
  // multi-hundred-KB array blows the argument limit.
  function base64ToFile(b64, filename, mimeType) {
    const binary = atob(String(b64 || '').replace(/\s+/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new File([bytes], filename, { type: mimeType || mimeFor(filename) });
  }

  function mimeFor(filename) {
    const ext = String(filename || '').toLowerCase().split('.').pop();
    if (ext === 'pdf') return 'application/pdf';
    if (ext === 'docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (ext === 'doc') return 'application/msword';
    return 'application/octet-stream';
  }

  // The compose dialog. Gmail marks it role="dialog" and it contains the
  // editable body; both together avoid matching other Gmail dialogs.
  // THE RIGHT EMAIL ONLY. Each payload names the subject of the note it
  // was made for. A Gmail tab still open on an earlier note (Kainos,
  // 15 Dec 2026) heard the next job's payload (Wolters Kluwer) and put
  // its CV and cover letter in the Kainos draft, so a compose only takes
  // files whose subject is its own.
  const norm = (t) => String(t || '').replace(/\s+/g, ' ').trim().toLowerCase();
  function subjectOf(box) {
    try {
      const f = (box && box.querySelector('input[name="subjectbox"]')) || document.querySelector('input[name="subjectbox"]');
      if (f && f.value) return f.value;
    } catch (e) {}
    try {
      const q = new URLSearchParams(location.search);
      const h = new URLSearchParams((location.hash.split('?')[1]) || '');
      return q.get('su') || h.get('su') || '';
    } catch (e) { return ''; }
  }
  function matches(box, subject) {
    if (!box) return false;
    if (!subject) return true;
    return norm(subjectOf(box)) === norm(subject);
  }

  function findCompose(subject) {
    for (const d of document.querySelectorAll('div[role="dialog"], div.nH.Hd, div.AD')) {
      try {
        if (!d.offsetParent && getComputedStyle(d).position !== 'fixed') continue;
        if (d.querySelector('[g_editable="true"], div[role="textbox"][contenteditable="true"], textarea[name="to"]')) {
          if (matches(d, subject)) return d;
        }
      } catch (e) {}
    }
    // FULL-PAGE COMPOSE. The note opens with ?view=cm&fs=1, where Gmail
    // draws the message as the page itself: no dialog, no .AD box, so
    // nothing above matched and the CV and cover letter never went in
    // ("no compose window appeared", McKesson, 13 Dec 2026). The message
    // body is the anchor here, inside its region.
    try {
      const body = document.querySelector('[g_editable="true"], div[role="textbox"][contenteditable="true"]');
      if (body && body.offsetParent) {
        const box = body.closest('[role="region"], .M9, [role="main"]') || body.parentElement;
        if (matches(box, subject)) return box;
      }
    } catch (e) {}
    return null;
  }

  function attachmentCount(compose) {
    try {
      return compose.querySelectorAll(
        '[class*="dL"] [role="listitem"], .aQH > div, [aria-label*="attachment" i], .dL'
      ).length;
    } catch (e) {
      return 0;
    }
  }

  function makeDataTransfer(files) {
    const dt = new DataTransfer();
    for (const f of files) dt.items.add(f);
    return dt;
  }

  // Strategy A: emulate the drag-and-drop Gmail already supports.
  function tryDrop(compose, files) {
    const target = compose.querySelector('[g_editable="true"], div[role="textbox"][contenteditable="true"]') || compose;
    const dt = makeDataTransfer(files);
    const ev = (type) => new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt });
    for (const type of ['dragenter', 'dragover', 'drop']) target.dispatchEvent(ev(type));
    return true;
  }

  // Strategy B: hand the files to the paperclip's hidden file input.
  function tryFileInput(compose, files) {
    const input = compose.querySelector('input[type="file"]')
      || document.querySelector('input[type="file"]');
    if (!input) return false;
    try {
      input.files = makeDataTransfer(files).files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    } catch (e) {
      log('file input strategy failed:', e && e.message);
      return false;
    }
  }

  async function attachInto(compose, files) {
    const before = attachmentCount(compose);

    tryDrop(compose, files);
    for (let i = 0; i < 16; i++) {                 // up to ~4s
      await sleep(250);
      if (attachmentCount(compose) > before) return { ok: true, via: 'drop' };
    }

    if (tryFileInput(compose, files)) {
      for (let i = 0; i < 16; i++) {
        await sleep(250);
        if (attachmentCount(compose) > before) return { ok: true, via: 'file-input' };
      }
    }
    return { ok: false, via: 'none' };
  }

  async function run() {
    const pending = await getPending();
    if (!pending || !Array.isArray(pending.files) || !pending.files.length) return;

    // One-shot and short-lived: an old payload must never attach itself to
    // an unrelated email the user happens to be writing later.
    if (!pending.at || Date.now() - pending.at > MAX_AGE_MS) {
      log('pending attachments expired, discarding');
      await clearPending();
      return;
    }

    // Wait for the compose window this was opened for.
    let compose = null;
    for (let i = 0; i < 40; i++) {                 // up to ~10s
      compose = findCompose(pending.subject);
      if (compose) break;
      await sleep(250);
    }
    // Not this tab's email: leave the payload for the tab it was made for.
    if (!compose) { log(pending.subject ? 'no compose with this subject here' : 'no compose window appeared'); return; }
    const again = await getPending();
    if (!again || again.at !== pending.at) { log('payload already taken'); return; }

    // Claim the payload BEFORE attaching, so a re-render or a second frame
    // cannot attach the same documents twice.
    await clearPending();

    let files;
    try {
      files = pending.files.map((f) => base64ToFile(f.base64, f.filename, f.mimeType));
    } catch (e) {
      log('could not rebuild files:', e && e.message);
      return;
    }

    await sleep(600);                              // let compose settle
    const res = await attachInto(compose, files);
    log(res.ok ? 'attached ' + files.length + ' file(s) via ' + res.via : 'attach failed');

    try {
      chrome.runtime.sendMessage({
        action: 'JG_GMAIL_ATTACH_RESULT',
        ok: res.ok,
        via: res.via,
        count: files.length,
        names: files.map((f) => f.name),
      });
    } catch (e) {}

    if (!res.ok) {
      // Say so in the page rather than leaving the user to notice a
      // missing attachment after sending.
      try {
        const note = document.createElement('div');
        // Same card as Job Genie's page banner: white, amber edge.
        note.setAttribute('role', 'alert');
        note.style.cssText = 'all:initial;position:fixed;bottom:16px;left:16px;z-index:2147483647;box-sizing:border-box;'
          + 'width:340px;max-width:calc(100vw - 32px);background:linear-gradient(180deg,#fffcf3 0%,#fff 46%);color:#334155;border:1px solid #e4e7ee;'
          + 'border-left:4px solid #d97706;border-radius:12px;padding:12px 14px;'
          + 'font:500 13px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;'
          + 'box-shadow:0 12px 32px -8px rgba(15,23,42,.22),0 2px 6px rgba(15,23,42,.06)';
        const brand = document.createElement('div');
        brand.style.cssText = 'font:600 11px/16px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#92400e;margin-bottom:2px';
        brand.textContent = 'Job Genie · Needs your attention';
        const msg = document.createElement('div');
        msg.textContent = 'Your CV and cover letter could not be attached here. They were downloaded, so drag them into the email.';
        note.append(brand, msg);
        document.body.appendChild(note);
        setTimeout(() => note.remove(), 12000);
      } catch (e) {}
    }
  }

  // SENT ONLY WHEN SENT. A follow-up opened here is logged as a draft
  // (pending). When Send is pressed on a compose whose subject is that
  // draft's, it becomes a sent note; a draft left alone stops counting
  // after two days, so it never blocks that recruiter for good.
  const SENT_LOG = 'followup_sent_log';
  // THE SUBJECT CAN BE EDITED BEFORE SENDING (23 Dec 2026): that note was
  // never marked sent, and two days later the recruiter could be written to
  // again. When no draft has this subject, the address it goes to decides.
  function recipientsOf(box) {
    const out = new Set();
    try {
      (box ? box.querySelectorAll('[email], [data-hovercard-id], input[name="to"], textarea[name="to"]') : []).forEach((n) => {
        const v = [n.getAttribute('email'), n.getAttribute('data-hovercard-id'), n.value].filter(Boolean).join(' ');
        (v.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []).forEach((x) => out.add(x.toLowerCase()));
      });
    } catch (e) {}
    return out;
  }
  function confirmSent(subject, to) {
    if (!subject && !(to && to.size)) return;
    try {
      chrome.storage.local.get([SENT_LOG], (r) => {
        const all = (r && r[SENT_LOG]) || {};
        let hit = false;
        for (const k of Object.keys(all)) {
          const e = all[k];
          if (subject && e && e.pending === true && e.subject && norm(e.subject) === norm(subject)) {
            delete e.pending; e.sentAt = new Date().toISOString(); hit = true;
          }
        }
        if (!hit && to && to.size) {
          for (const k of Object.keys(all)) {
            const e = all[k];
            if (e && e.pending === true && to.has(String(e.to || e.email || '').toLowerCase())
              && Date.now() - new Date(e.at).getTime() < 48 * 3600 * 1000) { delete e.pending; e.sentAt = new Date().toISOString(); hit = true; }
          }
        }
        if (hit) chrome.storage.local.set({ [SENT_LOG]: all }, () => log('follow-up confirmed sent'));
      });
    } catch (e) {}
  }
  function composeOf(el) {
    return el && el.closest && (el.closest('div[role="dialog"], div.nH.Hd, div.AD, [role="region"], .M9, [role="main"]'));
  }
  function isSendButton(el) {
    const b = el && el.closest && el.closest('[role="button"], button');
    if (!b) return false;
    const label = (b.getAttribute('data-tooltip') || b.getAttribute('aria-label') || '').trim();
    return /^send\b/i.test(label) && !/schedul|later|options/i.test(label);
  }
  try {
    document.addEventListener('click', (ev) => {
      if (isSendButton(ev.target)) confirmSent(subjectOf(composeOf(ev.target)), recipientsOf(composeOf(ev.target)));
    }, true);
    document.addEventListener('keydown', (ev) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') confirmSent(subjectOf(composeOf(ev.target)), recipientsOf(composeOf(ev.target)));
    }, true);
  } catch (e) {}
  try { if (typeof module !== 'undefined' && module.exports) module.exports = { confirmSent, isSendButton }; } catch (e) {}

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { run(); });
  } else {
    run();
  }

  // Gmail is a SPA: a compose opened later should still pick up a fresh
  // payload written while this page was already loaded.
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[KEY] && changes[KEY].newValue) run();
    });
  } catch (e) {}

  log('ready');
})();
