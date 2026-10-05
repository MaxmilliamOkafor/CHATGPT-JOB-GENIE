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
  // "I submitted my application" is only true once the site says so
  // (application-confirmed.js has every way sites say it). Three things
  // make that reliable when a tool moves the tab straight on to the next
  // job after Submit:
  //
  //   1. A watcher inside the tab sees the confirmation the moment it is
  //      drawn and reports it, so a "Thank you" shown for half a second
  //      before the next job loads is not missed. It is put back after
  //      every page load in the tab, and the address of every page the tab
  //      passes through is checked as well.
  //   2. Wording a job advert also uses ("Thank you for your interest in
  //      Acme") counts only on the page you applied from, as its answer
  //      to Submit. On any page opened after it, only wording that says an
  //      application went in counts, and in the page text only where there
  //      is no Apply button, so the next job's advert is never read as
  //      this job's confirmation.
  //   3. Once the tab shows another job (its address carries another
  //      posting number) or another job is handed over in the same tab,
  //      this one stops waiting: its confirmation was not seen, and the
  //      next one is not its own.
  //
  // Text already on the page when watching began never counts, so a
  // posting that says "your application will be reviewed" sends nothing.
  const WAIT_MS = 30 * 60 * 1000;
  const AC = window.ApplicationConfirmed;
  const CONFIRM_URL = AC ? AC.URL : /\/(?:thank-?you|thanks|confirmation|confirmed|application-(?:submitted|complete|success)|submitted|success|applied)(?:[/?#]|$)/i;
  const CONFIRM_TEXT = AC ? AC.SOURCE : "thank you for (?:applying|your application|submitting|your interest in)|thanks for (?:applying|your application)|application (?:has been )?(?:submitted|received|complete|sent)\\b|we(?:'ve| have) received your application|your application (?:has been|was|is) (?:submitted|received|sent|complete)|successfully (?:submitted|applied)|you(?:'ve| have) (?:successfully )?applied";
  const CONFIRM_STRONG = AC ? AC.STRONG_SOURCE : CONFIRM_TEXT;
  const noHash = (u) => String(u || '').split('#')[0];
  // The posting's own number in its address (Greenhouse 8822832002,
  // Workday R12345, a Lever or Ashby id), so a different job in the same
  // tab is told apart from the next step of this one's form.
  const JOB_ID = /(?:^|[\/_=-])(R-?\d{4,}|\d{5,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[A-Z]{2,4}-?\d{4,})(?=[\/?#&_.-]|$)/i;
  const jobIdOf = (u) => { try { const x = new URL(u); const m = (x.pathname + x.search).match(JOB_ID); return m ? m[1].toLowerCase() : ''; } catch (e) { return ''; } };

  function readTab(tid) {
    return chrome.scripting.executeScript({
      target: { tabId: tid, allFrames: true },
      args: [CONFIRM_TEXT, CONFIRM_STRONG],
      func: (source, strongSource) => {
        const RE = new RegExp(source, 'i'), STRONG = new RegExp(strongSource, 'i');
        const heads = Array.from(document.querySelectorAll('h1,h2,h3,[role="heading"],[role="alert"],[role="status"],[aria-live]'))
          .map((e) => (e.innerText || e.textContent || '').trim()).filter(Boolean).join(' | ').slice(0, 4000);
        const body = (document.body && (document.body.innerText || document.body.textContent) || '').slice(0, 20000);
        // A job advert has its Apply (or Submit) button; a thank-you page does not.
        const advert = Array.from(document.querySelectorAll('button,a,[role="button"],input[type="submit"]')).slice(0, 400)
          .some((e) => /^(?:apply|apply now|apply for this job|apply for this position|start (?:your )?application|submit|submit application|submit your application)$/i.test(((e.innerText || e.textContent || e.value || '') + '').trim()));
        return { head: RE.test(heads), headStrong: STRONG.test(heads), body: RE.test(body), bodyStrong: STRONG.test(body), advert };
      },
    }).then((res) => (res || []).map((r) => r && r.result).filter(Boolean)).catch(() => []);
  }

  // The watcher in the tab: reports a confirmation as soon as it appears.
  // On the page you applied from (first), what was there already is
  // ignored; on a page loaded after it, only wording that says an
  // application went in counts.
  function watchTab(tid, first) {
    return chrome.scripting.executeScript({
      target: { tabId: tid, allFrames: true },
      args: [CONFIRM_TEXT, CONFIRM_STRONG, !!first],
      func: (source, strongSource, firstPage) => {
        if (window.__jgConfirmWatch) return true;
        window.__jgConfirmWatch = true;
        const RE = new RegExp(source, 'i'), STRONG = new RegExp(strongSource, 'i');
        const headText = () => Array.from(document.querySelectorAll('h1,h2,h3,[role="heading"],[role="alert"],[role="status"],[aria-live]'))
          .map((e) => (e.innerText || e.textContent || '').trim()).filter(Boolean).join(' | ').slice(0, 4000);
        const bodyText = () => (document.body && (document.body.innerText || document.body.textContent) || '').slice(0, 20000);
        const advert = () => Array.from(document.querySelectorAll('button,a,[role="button"],input[type="submit"]')).slice(0, 400)
          .some((e) => /^(?:apply|apply now|apply for this job|apply for this position|start (?:your )?application|submit|submit application|submit your application)$/i.test(((e.innerText || e.textContent || e.value || '') + '').trim()));
        const headAtStart = RE.test(headText()), bodyAtStart = STRONG.test(bodyText());
        let sent = false, timer = null;
        const obs = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(check, 200); });
        function check() {
          if (sent) return;
          const h = headText(), b = bodyText();
          const ok = firstPage
            ? ((RE.test(h) && !headAtStart) || (STRONG.test(b) && !bodyAtStart))
            : (STRONG.test(h) || (STRONG.test(b) && !advert()));
          if (!ok) return;
          sent = true;
          try { obs.disconnect(); } catch (e) {}
          try { chrome.runtime.sendMessage({ action: 'JG_APPLICATION_CONFIRMED', url: location.href }); } catch (e) {}
        }
        obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
        if (!firstPage) check();
        return true;
      },
    }).catch(() => null);
  }

  // Another job handed over in this tab after this one.
  async function supersededIn(tid, h) {
    try {
      const all = (await chrome.storage.local.get([KEY]))[KEY] || {};
      return Object.keys(all).some((k) => k !== handoffId && all[k] && all[k].tab === tid && (all[k].at || 0) > (h.at || 0));
    } catch (e) { return false; }
  }

  // THE GMAIL BACKUP. The employer's own email ("Application received -
  // Risk Analyst") also says it went in. Looked for through the read-only
  // Gmail connection, when you connected it (Settings, Job site accounts):
  // once a minute while waiting, and for ten minutes after the tab closed
  // or moved on without the page saying so. An email that does not name
  // the job only counts when no other job at that employer is waiting.
  const MAIL_EVERY_MS = 60000, MAIL_AFTER_MS = 10 * 60000;
  async function mailConfirms(h) {
    const M = window.MailboxCodes;
    if (!M || !M.findConfirmation) return false;
    try {
      if (!(await M.isOn())) return false;
      const r = await M.findConfirmation({ job: h.job, since: h.at });
      if (!r || !r.ok) return false;
      if (r.mentionsTitle) return true;
      const all = (await chrome.storage.local.get([KEY]))[KEY] || {};
      const co = String((h.job && h.job.company) || '').toLowerCase().trim();
      return !!co && !Object.keys(all).some((k) => k !== handoffId && all[k] && all[k].job
        && String(all[k].job.company || '').toLowerCase().trim() === co);
    } catch (e) { return false; }
  }

  async function waitForConfirmation(tid, maxMs, h) {
    let seen = false, startUrl = '';
    const onMessage = (m, sender) => {
      if (m && m.action === 'JG_APPLICATION_CONFIRMED' && sender && sender.tab && sender.tab.id === tid) seen = true;
    };
    const onUpdated = (id, info, tab) => {
      if (id !== tid) return;
      const u = noHash(info.url || (tab && tab.url) || '');
      if (info.url && CONFIRM_URL.test(u)) seen = true;
      if (info.status === 'complete') watchTab(tid, false);
    };
    try { chrome.runtime.onMessage.addListener(onMessage); } catch (e) {}
    try { chrome.tabs.onUpdated.addListener(onUpdated); } catch (e) {}
    try {
      let first = true, bodyAtStart = false;
      try { startUrl = noHash((await chrome.tabs.get(tid)).url); } catch (e) { return 'closed'; }
      const startId = jobIdOf(startUrl);
      await watchTab(tid, true);
      const until = Date.now() + maxMs;
      let lastMail = Date.now();
      while (Date.now() < until) {
        if (seen) return 'confirmed';
        if (Date.now() - lastMail >= MAIL_EVERY_MS) { lastMail = Date.now(); if (await mailConfirms(h)) return 'confirmed'; }
        let tab;
        try { tab = await chrome.tabs.get(tid); } catch (e) { return seen ? 'confirmed' : 'closed'; }
        const url = noHash(tab && tab.url);
        if (CONFIRM_URL.test(url)) return 'confirmed';
        // Another job's page in this tab: a moment for a late report from
        // the watcher, then this job stops waiting. Its own confirmation
        // was not seen, and the next one would not be its own.
        const nowId = jobIdOf(url);
        if (startId && nowId && nowId !== startId) {
          for (let i = 0; i < 8 && !seen; i++) await sleep(200);
          return seen ? 'confirmed' : 'moved-on';
        }
        const frames = await readTab(tid);
        if (seen) return 'confirmed';
        const samePage = url === startUrl;
        const head = frames.some((f) => (samePage ? f.head : f.headStrong));
        const body = frames.some((f) => f.bodyStrong);
        const advert = frames.some((f) => f.advert);
        if (first) { bodyAtStart = body; first = false; if (head && !bodyAtStart) return 'confirmed'; }
        // Body text on another page counts only where there is no Apply
        // button: the next job's advert may say "once we have received
        // your application".
        else if (head || (body && (samePage ? !bodyAtStart : !advert))) return 'confirmed';
        if (await supersededIn(tid, h)) return 'moved-on';
        for (let i = 0; i < 10 && !seen; i++) await sleep(200);
      }
      return seen ? 'confirmed' : 'timeout';
    } finally {
      try { chrome.runtime.onMessage.removeListener(onMessage); } catch (e) {}
      try { chrome.tabs.onUpdated.removeListener(onUpdated); } catch (e) {}
    }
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
        let got = await waitForConfirmation(tabId, WAIT_MS, h);
        // Not seen on the page: the employer's email may still say so.
        if (got !== 'confirmed' && window.MailboxCodes && (await window.MailboxCodes.isOn().catch(() => false))) {
          await chrome.storage.local.set({ followup_last_outcome: { at: Date.now(), state: 'waiting', job: (h.job && h.job.title) || '',
            message: 'The page did not show a confirmation. Checking your Gmail for the employer\'s confirmation email for 10 minutes.' } });
          const until = Date.now() + MAIL_AFTER_MS;
          while (Date.now() < until) {
            if (await mailConfirms(h)) { got = 'confirmed'; break; }
            await sleep(MAIL_EVERY_MS);
          }
        }
        if (got !== 'confirmed') {
          const mail = window.MailboxCodes && (await window.MailboxCodes.isOn().catch(() => false));
          const why = (got === 'moved-on' ? 'the tab moved on to another job before the site confirmed this one'
            : got === 'closed' ? 'the tab was closed before the site confirmed the application'
              : 'no confirmation from the site within 30 minutes')
            + (mail ? ', and no confirmation email arrived' : '');
          await chrome.storage.local.set({ followup_last_outcome: { at: Date.now(), state: 'not-submitted', job: (h.job && h.job.title) || '',
            message: 'Not sent for ' + ((h.job && h.job.title) || 'this job') + ': ' + why + '.' } });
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
  // for a submission adds up to thirty, and the Gmail backup ten more. A stuck run must not leave a tab
  // open forever.
  const start = () => withTimeout(run(), 46 * 60 * 1000, null).then(finish, finish);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
