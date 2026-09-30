/**
 * Job Genie - the follow-up, finished even after the popup closes
 *
 * A job tailored by hand in the popup used to send its follow-up from the
 * popup itself. Finding the right person through Apollo can take up to two
 * minutes, and a popup closes the moment you click anywhere else, taking
 * the half-done follow-up with it. So the popup now hands the follow-up to
 * a copy of itself in a background tab:
 *
 *   popup.html?followupTab=<job tab>&handoff=<id>
 *
 * This file turns that copy into a runner for one follow-up: it reads the
 * job and its documents from the handoff, finds the contact on the job's
 * own page, sends (or opens Gmail) under exactly the same rules, records
 * the outcome, and closes its tab. Loaded before popup.js, so the popup's
 * "active tab" is the job's tab from its very first call.
 */
(function () {
  'use strict';
  let params;
  try { params = new URLSearchParams(location.search); } catch (e) { return; }
  const tabId = Number(params.get('followupTab'));
  const handoffId = params.get('handoff') || '';
  if (!tabId || !handoffId || typeof chrome === 'undefined' || !chrome.tabs) return;

  const KEY = 'jg_followup_handoff';
  window.JG_FOLLOWUP_RUNNER = { tabId, handoffId };
  try { document.title = 'Job Genie: sending your follow-up'; } catch (e) {}

  // "The active tab" is the job's tab here, so the contact on the job page
  // is read from the job, not from this runner.
  const origQuery = chrome.tabs.query.bind(chrome.tabs);
  const wrappedQuery = function (info, cb) {
    if (info && info.active) {
      const p = chrome.tabs.get(tabId).then((t) => [t]).catch(() => []);
      if (typeof cb === 'function') { p.then(cb); return undefined; }
      return p;
    }
    return origQuery(info, cb);
  };
  try { chrome.tabs.query = wrappedQuery; } catch (e) {}
  if (chrome.tabs.query !== wrappedQuery) {
    try { Object.defineProperty(chrome.tabs, 'query', { value: wrappedQuery, configurable: true, writable: true }); } catch (e) {}
  }
  // Closed by this runner when the follow-up is done, never halfway.
  const realClose = window.close.bind(window);
  try { window.close = function () {}; } catch (e) {}

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const withTimeout = (p, ms, fallback) => Promise.race([p, sleep(ms).then(() => fallback)]);

  async function finish() {
    try {
      const all = (await chrome.storage.local.get([KEY]))[KEY] || {};
      delete all[handoffId];
      await chrome.storage.local.set({ [KEY]: all });
    } catch (e) {}
    try { const me = await chrome.tabs.getCurrent(); if (me && me.id) { await chrome.tabs.remove(me.id); return; } } catch (e) {}
    try { realClose(); } catch (e) {}
  }

  // WAITING FOR THE SITE'S CONFIRMATION.
  //
  // "I submitted my application" is only true once the site says so. The
  // job tab is read every few seconds: its address (/thanks, /confirmation)
  // and its headings and status messages. Page text counts only if the
  // confirmation wording was not already there when watching began, so a
  // posting that mentions "your application will be reviewed" never
  // triggers a send.
  const WAIT_MS = 30 * 60 * 1000;
  const CONFIRM_URL = /\/(?:thank-?you|thanks|confirmation|confirmed|application-(?:submitted|complete|success)|submitted|success|applied)(?:[/?#]|$)/i;
  function readTab(tid) {
    return chrome.scripting.executeScript({
      target: { tabId: tid, allFrames: true },
      func: () => {
        const RE = /thank you for (?:applying|your application|submitting|your interest in)|thanks for (?:applying|your application)|application (?:has been )?(?:submitted|received|complete|sent)\b|we(?:'ve| have) received your application|your application (?:has been|was|is) (?:submitted|received|sent|complete)|successfully (?:submitted|applied)|you(?:'ve| have) (?:successfully )?applied/i;
        const heads = Array.from(document.querySelectorAll('h1,h2,h3,[role="heading"],[role="alert"],[role="status"],[aria-live]'))
          .map((e) => (e.innerText || e.textContent || '').trim()).filter(Boolean).join(' | ').slice(0, 4000);
        const body = (document.body && (document.body.innerText || document.body.textContent) || '').slice(0, 20000);
        return { head: RE.test(heads), body: RE.test(body) };
      },
    }).then((res) => (res || []).map((r) => r && r.result).filter(Boolean)).catch(() => []);
  }
  async function waitForConfirmation(tid, maxMs) {
    let first = true, bodyAtStart = false;
    const until = Date.now() + maxMs;
    while (Date.now() < until) {
      let tab;
      try { tab = await chrome.tabs.get(tid); } catch (e) { return false; }   // the tab was closed
      if (tab && CONFIRM_URL.test(String(tab.url || '').split('#')[0])) return true;
      const frames = await readTab(tid);
      const head = frames.some((f) => f.head), body = frames.some((f) => f.body);
      if (first) { bodyAtStart = body; first = false; if (head && !bodyAtStart) return true; }
      else if (head || (body && !bodyAtStart)) return true;
      await sleep(3000);
    }
    return false;
  }

  async function run() {
    for (let i = 0; i < 100 && !window.atsTailor; i++) await sleep(100);
    const app = window.atsTailor;
    if (!app) return;
    try { await withTimeout(app.ready || Promise.resolve(), 60000); } catch (e) {}

    const h = ((await chrome.storage.local.get([KEY]))[KEY] || {})[handoffId];
    if (!h || !h.job) return;
    app.currentJob = h.job;
    app.generatedDocuments = h.docs || app.generatedDocuments;
    if (Array.isArray(h.files) && h.files.length) app._followupFiles = h.files;

    // An address you typed in the popup is yours: it stays the recipient.
    const to = document.getElementById('followupTo');
    if (to && h.typedTo) { to.value = h.typedTo; delete to.dataset.autofilled; }

    try {
      app.contactDetection = app.followupDetectContact().catch(() => null);
      // Whoever submits (you, LazyApply, another tool), the note waits for
      // the site to say the application went in.
      if (h.waitForSubmit) {
        await chrome.storage.local.set({ followup_last_outcome: { at: Date.now(), state: 'waiting', job: (h.job && h.job.title) || '',
          message: 'Waiting for the site to confirm your application; the follow-up is sent then.' } });
        const ok = await waitForConfirmation(tabId, WAIT_MS);
        if (!ok) {
          await chrome.storage.local.set({ followup_last_outcome: { at: Date.now(), state: 'not-submitted', job: (h.job && h.job.title) || '',
            message: 'Not sent: the site never confirmed the application (tab closed, or no confirmation within 30 minutes).' } });
          return;
        }
      }
      await app.autoSendFollowup();
    } catch (e) {
      console.warn('[Job Genie] follow-up runner failed:', e && e.message);
    } finally {
      app._followupFiles = null;
    }
  }

  // Four minutes is ample for the lookup (under two) and the send; waiting
  // for a submission adds up to thirty. A stuck run must not leave a tab
  // open forever.
  const start = () => withTimeout(run(), 36 * 60 * 1000, null).then(finish, finish);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
