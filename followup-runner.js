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
  // The path only: "success.acme.com" is a host, not a thank-you page.
  const confirmUrl = (u) => { try { return AC && AC.testUrl ? AC.testUrl(String(u)) : CONFIRM_URL.test(new URL(String(u)).pathname); } catch (e) { return false; } };
  // The posting's own number in its address (Greenhouse 8822832002,
  // Workday R12345, a Lever or Ashby id), so a different job in the same
  // tab is told apart from the next step of this one's form. A page of
  // the application itself (apply, login, profile, review...) may carry
  // other numbers (a candidate id) and is never read as another job.
  const JOB_ID = /(?:^|[\/_=-])(R-?\d{4,}|\d{5,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[A-Z]{2,4}-?\d{4,})(?=[\/?#&_.-]|$)/i;
  const FLOW = /apply|application|candidate|login|log-in|signin|sign-in|register|account|profile|review|submit|flow|step|questions?|resume|upload|attachments?|myexperience|myinformation|voluntary|disclosures?|self-?identif/i;
  const jobIdOf = (u) => { try { const x = new URL(u); const m = (x.pathname + x.search).match(JOB_ID); return m ? m[1].toLowerCase() : ''; } catch (e) { return ''; } };
  const flowPage = (u) => { try { const x = new URL(u); return FLOW.test(x.pathname + x.search); } catch (e) { return false; } };
  // A Workday posting's number is the end of its /job/ address, on the
  // advert and on every page of its application (..._JR110249/apply/...,
  // ..._J0110793). LazyApply runs every job in one tab: Iron Mountain's
  // "received" page (15 Dec) was taken as Millerknoll's, the job before
  // it, which had timed out, and Millerknoll got a "submitted" email.
  const WD_POSTING = /\/job\/(?:[^\/?#]+\/)*?[^\/?#]*_([A-Za-z0-9][A-Za-z0-9-]*)(?=[\/?#]|$)/;
  const wdIdOf = (u) => { try { const x = new URL(u); if (!/myworkdayjobs\.com$|myworkdaysite\.com$|workday\.com$/i.test(x.hostname)) return ''; const m = x.pathname.match(WD_POSTING); return m ? m[1].toLowerCase() : ''; } catch (e) { return ''; } };
  // Another Workday posting than the one this note is for.
  const otherPosting = (startWd, u) => { const n = wdIdOf(u); return !!(startWd && n && n !== startWd); };

  function readTab(tid) {
    return chrome.scripting.executeScript({
      target: { tabId: tid, allFrames: true },
      args: [CONFIRM_TEXT, CONFIRM_STRONG],
      func: (source, strongSource) => {
        const RE = new RegExp(source, 'i'), STRONG = new RegExp(strongSource, 'i');
        const headings = Array.from(document.querySelectorAll('h1,h2,h3,[role="heading"],[role="alert"],[role="status"],[aria-live]'))
          .map((e) => (e.innerText || e.textContent || '').trim().slice(0, 300)).filter(Boolean).slice(0, 80);
        const body = (document.body && (document.body.innerText || document.body.textContent) || '').slice(0, 20000);
        // A job advert has its Apply (or Submit) button; a thank-you page does not.
        const advert = Array.from(document.querySelectorAll('button,a,[role="button"],input[type="submit"]')).slice(0, 400)
          .some((e) => /^(?:apply|apply now|apply for this job|apply for this position|start (?:your )?application|submit|submit application|submit your application)$/i.test(((e.innerText || e.textContent || e.value || '') + '').trim()));
        // The form itself: fields you can fill, whether a file is held in
        // an upload field, and any "required" or error message showing.
        const shown = (e) => { try { const r = e.getClientRects(); return r.length > 0 && getComputedStyle(e).visibility !== 'hidden'; } catch (x) { return false; } };
        const inputs = Array.from(document.querySelectorAll('input,select,textarea')).slice(0, 600);
        const fields = inputs.filter((e) => !/^(?:hidden|submit|button|reset|image|file|search)$/i.test(e.type || '') && shown(e)).length;
        const fileHeld = inputs.some((e) => /^file$/i.test(e.type || '') && e.files && e.files.length > 0);
        const errors = Array.from(document.querySelectorAll('[role="alert"],[aria-invalid="true"],.error,.errors,[class*="error" i]')).slice(0, 200)
          .some((e) => shown(e) && (e.getAttribute('aria-invalid') === 'true' || /required|invalid|error|please (?:fill|enter|select|complete)|must be/i.test((e.innerText || e.textContent || '').slice(0, 200))));
        // A FORM THAT GOES ON (Next, Save and Continue, Submit, Workday's
        // footer or step bar) is never the confirmation, whatever it says:
        // McKesson's Voluntary Disclosures step reads "Thank you for
        // applying to McKesson!" above Save and Continue. The watcher in the
        // tab knew; this read did not, and the follow-up ran on the Review
        // page before Submit (McKesson JR0156680, 13 Dec 2026).
        const goesOn = !!document.querySelector('[data-automation-id="pageFooterNextButton"],[data-automation-id="bottom-navigation-next-button"],[data-automation-id="progressBarActiveStep"]')
          || Array.from(document.querySelectorAll('button,[role="button"],input[type="submit"]')).slice(0, 400)
            .some((e) => { const t = String(e.innerText || e.textContent || e.value || '').replace(/\s+/g, ' ').trim(); return t.length <= 40 && /^(?:save (?:and|&) continue|save (?:and|&) next|next|next step|review|review application|submit|submit application|submit (?:my|your) application|weiter|speichern und fortfahren|suivant|siguiente|avanti|volgende|dalej)$/i.test(t) && !e.disabled && shown(e); });
        return { heads: headings.filter((h) => RE.test(h)), headStrong: headings.some((h) => STRONG.test(h)), bodyStrong: STRONG.test(body), advert, goesOn,
          fields, fileHeld, errors, words: body.trim().split(/\s+/).filter(Boolean).length };
      },
    }).then((res) => (res || []).map((r) => r && r.result).filter(Boolean)).catch(() => []);
  }

  // The watcher in the tab: reports a confirmation as soon as it appears.
  // On the page you applied from (first), a heading counts only when it is
  // new (a careers page may carry "Thank you for your interest in joining
  // us" all along) and page text only when it was not there; on a page
  // loaded after it, only wording that says an application went in, and
  // page text only where there is no Apply button.
  function watchTab(tid, first) {
    return chrome.scripting.executeScript({
      target: { tabId: tid, allFrames: true },
      args: [CONFIRM_TEXT, CONFIRM_STRONG, !!first, (AC && AC.STEP_BUTTON_SOURCE) || '^(?:save (?:and|&) continue|next|submit|submit application)$'],
      func: (source, strongSource, firstPage, stepSource) => {
        if (window.__jgConfirmWatch) return true;
        window.__jgConfirmWatch = true;
        const RE = new RegExp(source, 'i'), STRONG = new RegExp(strongSource, 'i');
        const headings = () => Array.from(document.querySelectorAll('h1,h2,h3,[role="heading"],[role="alert"],[role="status"],[aria-live]'))
          .map((e) => (e.innerText || e.textContent || '').trim().slice(0, 300)).filter(Boolean).slice(0, 80);
        const bodyText = () => (document.body && (document.body.innerText || document.body.textContent) || '').slice(0, 20000);
        const advert = () => Array.from(document.querySelectorAll('button,a,[role="button"],input[type="submit"]')).slice(0, 400)
          .some((e) => /^(?:apply|apply now|apply for this job|apply for this position|start (?:your )?application|submit|submit application|submit your application)$/i.test(((e.innerText || e.textContent || e.value || '') + '').trim()));
        const headsAtStart = new Set(headings().filter((h) => RE.test(h)));
        const bodyAtStart = STRONG.test(bodyText());
        let sent = false, timer = null;
        const obs = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(check, 200); });
        function check() {
          if (sent) return;
          const hs = headings(), b = bodyText();
          const ok = firstPage
            ? (hs.some((h) => RE.test(h) && !headsAtStart.has(h)) || (STRONG.test(b) && !bodyAtStart))
            : (hs.some((h) => STRONG.test(h)) || (STRONG.test(b) && !advert()));
          if (!ok) return;
          // A form still going on (McKesson Workday's Voluntary Disclosures
          // says "Thank you for applying to McKesson!" above Save and
          // Continue, before Submit) sends nothing yet.
          const STEP = new RegExp(stepSource, 'i');
          if (document.querySelector('[data-automation-id="pageFooterNextButton"],[data-automation-id="bottom-navigation-next-button"],[data-automation-id="progressBarActiveStep"]')
            || Array.from(document.querySelectorAll('button,[role="button"],input[type="submit"]')).slice(0, 400)
              .some((e) => { const t = String(e.innerText || e.textContent || e.value || '').replace(/\s+/g, ' ').trim(); return t.length <= 40 && STEP.test(t) && !e.disabled && e.offsetParent !== null; })) return;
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

  // Another job handed over in this tab after this one ('moved-on'), or
  // this same job tailored again ('replaced': the newer one carries on).
  async function supersededIn(tid, h) {
    try {
      const all = (await chrome.storage.local.get([KEY]))[KEY] || {};
      const later = Object.keys(all).filter((k) => k !== handoffId && all[k] && all[k].tab === tid && (all[k].at || 0) > (h.at || 0));
      if (!later.length) return '';
      const same = (j) => noHash(j && j.url).toLowerCase() === noHash(h.job && h.job.url).toLowerCase();
      return later.some((k) => same(all[k].job)) ? 'replaced' : 'moved-on';
    } catch (e) { return ''; }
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

  // "I submitted it: send the email now", pressed in the popup after this
  // job was handed over: as good as the site's own confirmation.
  async function sendNowAsked(h) {
    try {
      const f = (await chrome.storage.local.get(['jg_followup_send_now'])).jg_followup_send_now;
      return !!(f && f.at > (h.at || 0));
    } catch (e) { return false; }
  }

  // A follow-up that gave up, kept for a day, so "send the email now" in
  // the popup can still send it.
  async function keepMissed(h) {
    try {
      const missed = (await chrome.storage.local.get(['jg_followup_missed'])).jg_followup_missed || {};
      missed[handoffId] = Object.assign({}, h, { missedAt: Date.now() });
      for (const k of Object.keys(missed)) if (Date.now() - (missed[k].missedAt || 0) > 24 * 3600000) delete missed[k];
      const keep = Object.keys(missed).sort((a, b) => missed[b].missedAt - missed[a].missedAt).slice(0, 5);
      await chrome.storage.local.set({ jg_followup_missed: Object.fromEntries(keep.map((k) => [k, missed[k]])) });
    } catch (e) {}
  }

  // YOUR TAILORED CV REACHED THE FORM IN THIS TAB: attached straight
  // after tailoring, or later when its upload field appeared
  // (pending-attach.js). Then a tab that closes
  // or stays open 30 minutes is taken as submitted, and the email goes
  // without asking you. A CV that never reached a form means no
  // application, and nothing is sent.
  async function cvReachedForm(h) {
    if (h.attached) return true;
    if (!Array.isArray(h.waitingAttach) || h.waitingAttach.indexOf('cv') === -1) return false;
    try {
      const k = 'jg_pa_done_' + h.tab + '_cv';
      const r = await chrome.storage.local.get(['jg_pa_attached', 'jg_pending_attach', k]);
      if (r[k]) return true;
      const rec = (r.jg_pa_attached || {})[h.tab];
      if (rec && rec.cv && rec.cv >= (h.at || 0) - 5 * 60000) return true;
      const e = (r.jg_pending_attach || {})[h.tab];
      return !!(e && e.done && e.done.cv);
    } catch (e) { return false; }
  }

  // THE FORM IS STILL THERE: fields to fill and a Submit button, no
  // confirmation. An application waiting on you, not one that went in.
  async function formStillOpen(tid) {
    try {
      const frames = await readTab(tid);
      if (!frames.length) return false;
      if (frames.some((f) => f.headStrong || f.bodyStrong)) return false;
      const fields = frames.reduce((n, f) => n + (f.fields || 0), 0);
      return fields >= 3 && frames.some((f) => f.advert || f.fileHeld);
    } catch (e) { return false; }
  }

  async function waitForConfirmation(tid, maxMs, h) {
    let seen = false, startUrl = '', startWd = '';
    // The job's tab, and any tab opened from it: a careers page often
    // opens the application (Workday, iCIMS) in a new tab when you press
    // Apply, and the thank-you is shown there.
    const watched = new Set([tid]);
    const onMessage = (m, sender) => {
      if (m && m.action === 'JG_APPLICATION_CONFIRMED' && sender && sender.tab && watched.has(sender.tab.id)
        && !otherPosting(startWd, m.url || sender.url || sender.tab.url)) seen = true;
    };
    const onCreated = (tab) => { if (tab && tab.id && watched.has(tab.openerTabId)) watched.add(tab.id); };
    const onUpdated = (id, info, tab) => {
      if (!watched.has(id)) return;
      const u = noHash(info.url || (tab && tab.url) || '');
      if (info.url && confirmUrl(u) && !otherPosting(startWd, u)) seen = true;
      if (info.status === 'complete') watchTab(id, false);
    };
    try { chrome.runtime.onMessage.addListener(onMessage); } catch (e) {}
    try { chrome.tabs.onCreated.addListener(onCreated); } catch (e) {}
    try { chrome.tabs.onUpdated.addListener(onUpdated); } catch (e) {}
    try {
      let first = true, bodyAtStart = false, headsAtStart = new Set();
      let formSeen = false, emptied = 0;
      try { startUrl = noHash((await chrome.tabs.get(tid)).url); } catch (e) { return 'closed'; }
      const startId = jobIdOf(startUrl);
      startWd = wdIdOf(startUrl) || wdIdOf(h && h.job && h.job.url);
      await watchTab(tid, true);
      const until = Date.now() + maxMs;
      let lastMail = Date.now();
      while (Date.now() < until) {
        if (seen) return 'confirmed';
        if (await sendNowAsked(h)) return 'confirmed';
        if (Date.now() - lastMail >= MAIL_EVERY_MS) { lastMail = Date.now(); if (await mailConfirms(h)) return 'confirmed'; }
        let tab;
        try { tab = await chrome.tabs.get(tid); } catch (e) {
          // Closed. An application tab opened from it may still be open.
          const others = [...watched].filter((x) => x !== tid);
          if (seen) return 'confirmed';
          let open = false;
          for (const x of others) { try { await chrome.tabs.get(x); open = true; } catch (_) {} }
          if (!open) return 'closed';
          for (let i = 0; i < 10 && !seen; i++) await sleep(200);
          continue;
        }
        const url = noHash(tab && tab.url);
        // The tab is on another Workday posting: whatever it says is that
        // job's, and this one stops waiting.
        if (otherPosting(startWd, url)) {
          for (let i = 0; i < 8 && !seen; i++) await sleep(200);
          return seen ? 'confirmed' : 'moved-on';
        }
        if (confirmUrl(url)) return 'confirmed';
        const frames = await readTab(tid);
        if (seen) return 'confirmed';
        const samePage = url === startUrl;
        const heads = [].concat(...frames.map((f) => f.heads || []));
        const headStrong = frames.some((f) => f.headStrong);
        const body = frames.some((f) => f.bodyStrong);
        const advert = frames.some((f) => f.advert);
        // Another job's page in this tab (another posting number, not a
        // page of this application, with its own Apply button): a moment
        // for a late report from the watcher, then this job stops waiting.
        const nowId = jobIdOf(url);
        if (startId && nowId && nowId !== startId && !flowPage(url) && advert) {
          for (let i = 0; i < 8 && !seen; i++) await sleep(200);
          return seen ? 'confirmed' : 'moved-on';
        }
        // THE FORM EMPTIED. A site that confirms in its own words ("All
        // set", a tick, a reference number) is read here too: the form
        // held your file and had fields to fill, and now, on the same
        // site, every field is gone, with no error, no Apply button and
        // page text to read. Seen on two reads in a row, so a form
        // redrawing between steps never counts. The next step of a form
        // (Workday's "My Experience") still has fields, and is not this.
        const fields = frames.reduce((n, f) => n + (f.fields || 0), 0);
        if (frames.some((f) => f.fileHeld) && fields >= 3) formSeen = true;
        const sameSite = (() => { try { return new URL(url).hostname === new URL(startUrl).hostname; } catch (e) { return false; } })();
        if (formSeen && sameSite && frames.length && fields === 0 && !advert && !frames.some((f) => f.errors)
          && frames.reduce((n, f) => n + (f.words || 0), 0) >= 5 && tab.status === 'complete') {
          if (++emptied >= 2) {
            try { if (window.JGAudit) window.JGAudit.event('follow-up', 'Application taken as submitted: the form emptied after Submit, on the same site', { url }, 'success'); } catch (e) {}
            return 'confirmed';
          }
        } else emptied = 0;
        if (first) {
          // What the page said before you applied never counts.
          first = false; bodyAtStart = body; headsAtStart = new Set(heads);
        } else if (!frames.some((f) => f.goesOn) && (samePage
          ? (heads.some((x) => !headsAtStart.has(x)) || (body && !bodyAtStart))
          : (headStrong || (body && !advert)))) return 'confirmed';
        const sup = await supersededIn(tid, h);
        if (sup) return sup;
        for (let i = 0; i < 10 && !seen; i++) await sleep(200);
      }
      return seen ? 'confirmed' : 'timeout';
    } finally {
      try { chrome.runtime.onMessage.removeListener(onMessage); } catch (e) {}
      try { chrome.tabs.onCreated.removeListener(onCreated); } catch (e) {}
      try { chrome.tabs.onUpdated.removeListener(onUpdated); } catch (e) {}
    }
  }

  // WHO IT GOES TO, WHILE IT WAITS. "No email was found" (5 Nov) was a
  // note waiting for Submit with nothing saying who it was for. The
  // posting's own address when it has one; otherwise what will find one
  // when it sends, or that nothing can.
  async function sayWhoItGoesTo(app, to, waitMsg) {
    try {
      await Promise.race([app.contactDetection, sleep(20000)]);
      const found = (app.jdContact && app.jdContact.email) || (to && to.value.trim()) || '';
      let who = '';
      if (found) who = ' It goes to ' + found + '.';
      else {
        const cfg = window.ContactEnrichment ? await window.ContactEnrichment.loadConfig().catch(() => ({})) : {};
        const flowOn = window.FlowLinkedIn ? await window.FlowLinkedIn.isOn().catch(() => false) : false;
        const loOn = window.LeadOcean ? await window.LeadOcean.isOn().catch(() => false) : false;
        who = loOn
          ? ' No address is published for this job: LeadOcean finds the right person and their work email when it sends' + (flowOn ? ', and Flow sends them the LinkedIn note.' : '.')
          : flowOn
          ? ' No address is published for this job: Flow finds the recruiter on LinkedIn and their email when it sends'
            + (cfg.enabled === true && cfg.provider === 'apollo-browser' ? ', with Apollo if Flow has none.' : '.')
          : cfg.enabled !== true
          ? ' No address is published for this job and contact lookup is off (Settings, Contact lookup), so there is nobody to send it to yet.'
          : cfg.provider === 'apollo-browser'
            ? ' No address is published for this job: Apollo finds the hiring contact when it sends.'
            : ' No address is published for this job: your contact lookup finds one when it sends.';
      }
      const cur = (await chrome.storage.local.get(['followup_last_outcome'])).followup_last_outcome || {};
      if (cur.state === 'waiting' && cur.message === waitMsg) {
        await chrome.storage.local.set({ followup_last_outcome: Object.assign({}, cur, { message: waitMsg + who }) });
      }
    } catch (e) {}
  }

  async function run() {
    for (let i = 0; i < 100 && !window.atsTailor; i++) await sleep(100);
    const app = window.atsTailor;
    if (!app) return;
    try { await withTimeout(app.ready || Promise.resolve(), 60000); } catch (e) {}

    const h = ((await chrome.storage.local.get([KEY]))[KEY] || {})[handoffId];
    if (!h || !h.job) return;
    app.currentJob = h.job;
    // Applied to by Bulk Apply or Apply for me (Lever, Ashby and Rippling
    // count only then).
    app._appliedByRunner = !!h.fromRunner;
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
        const waitMsg = 'Waiting for the site to confirm your application. The email is sent then, or, once your tailored CV is attached, when the tab closes.';
        await chrome.storage.local.set({ followup_last_outcome: { at: Date.now(), state: 'waiting', job: (h.job && h.job.title) || '', message: waitMsg } });
        sayWhoItGoesTo(app, to, waitMsg);
        let got = await waitForConfirmation(tabId, WAIT_MS, h);
        // The same job tailored again: the newer handover carries on.
        if (got === 'replaced') return;
        // Not seen on the page: the employer's email may still say so.
        if (got !== 'confirmed' && window.MailboxCodes && (await window.MailboxCodes.isOn().catch(() => false))) {
          await chrome.storage.local.set({ followup_last_outcome: { at: Date.now(), state: 'waiting', job: (h.job && h.job.title) || '',
            message: 'The page did not show a confirmation. Checking your Gmail for the employer\'s confirmation email for 10 minutes.' } });
          const until = Date.now() + MAIL_AFTER_MS;
          while (Date.now() < until) {
            if (await mailConfirms(h) || await sendNowAsked(h)) { got = 'confirmed'; break; }
            for (let i = 0; i < 12 && !(await sendNowAsked(h)); i++) await sleep(MAIL_EVERY_MS / 12);
          }
        }
        // A form still on screen after 30 minutes was NOT submitted: it is
        // waiting for you (a captcha, a last check). Taking it as sent
        // wrote "I have just applied" to a recruiter for an application
        // never made (Lever, 3 Dec). Closed or moved on still counts.
        if (got === 'timeout' && await formStillOpen(tabId)) {
          await keepMissed(h);
          await chrome.storage.local.set({ followup_last_outcome: { at: Date.now(), state: 'not-submitted', job: (h.job && h.job.title) || '',
            message: 'Not sent for ' + ((h.job && h.job.title) || 'this job') + ': the application form is still open and unsent after 30 minutes. Submit it, then use "send the email now".' } });
          return;
        }
        // A tab that moved on to the next job without this one's own
        // confirmation is NOT taken as submitted: LazyApply moves on after
        // a timeout or a skip too (Millerknoll, 15 Dec).
        if (got !== 'confirmed' && got !== 'moved-on' && await cvReachedForm(h)) {
          const how = got === 'closed' ? 'the tab was closed' : 'the form has been open 30 minutes';
          await chrome.storage.local.set({ followup_last_outcome: { at: Date.now(), state: 'sending', job: (h.job && h.job.title) || '',
            message: 'Sending: your tailored CV was attached and ' + how + ', so the application is taken as submitted.' } });
          got = 'confirmed';
        }
        if (got !== 'confirmed') {
          const mail = window.MailboxCodes && (await window.MailboxCodes.isOn().catch(() => false));
          const why = (got === 'moved-on' ? 'the tab moved on to another job before the site confirmed this one'
            : got === 'closed' ? 'the tab was closed before the site confirmed the application'
              : 'no confirmation from the site within 30 minutes')
            + (mail ? ', and no confirmation email arrived' : '');
          await keepMissed(h);
          await chrome.storage.local.set({ followup_last_outcome: { at: Date.now(), state: 'not-submitted', job: (h.job && h.job.title) || '',
            message: 'Not sent for ' + ((h.job && h.job.title) || 'this job') + ': ' + why + ', and your tailored CV never reached an application form in that tab.' } });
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
