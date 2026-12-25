/**
 * Job Genie - Apply for me, the part that keeps going
 *
 * Runs in an extension page (the popup, or Bulk Apply's runner) and drives
 * apply-engine.js one step at a time in the job's tab: open the form,
 * get through the account wall, type a verification code, attach the
 * documents, fill each page, press Next, and on the final page press
 * Submit when every check is clean (see apply-engine.js), then wait for the
 * site to confirm. A posting it has submitted is never submitted again.
 *
 * run() resolves to:
 *   { state: 'submitted' | 'ready' | 'needs-you' | 'blocked' | 'closed' | 'already', reason, check, steps }
 *
 * window.ApplyDriver
 */
(function (global) {
  'use strict';
  const ENGINE_FILES = ['application-confirmed.js', 'lazyapply-sync.js', 'audit-log.js', 'autofill-core.js', 'application-validator.js', 'field-guide.js', 'written-answers.js', 'job-key.js', 'workday-engine.js', 'workday-steps.js', 'apply-engine.js'];
  // Enough for a six-page Workday wizard after a full account recovery
  // (create, exists, sign in, forgot, reset, sign in again); the same-page
  // check still stops a run that is going nowhere long before this.
  const MAX_STEPS = 24;
  // How long Submit may wait for Job Genie's tailoring to finish. Only a
  // tailoring that stopped answering gets anywhere near it.
  const TAILOR_WAIT_MS = 6 * 60000;
  const K_ACCOUNT = 'jg_ats_account';     // { email, password }
  const K_KNOWN = 'jg_ats_accounts';      // employer key -> when the account was made
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // A page kind missing here ranked below "blocked", so an empty sub-frame
  // won over Oracle's email step on the page itself (Dell, 6 Dec 2026).
  const RANK = { done: 6, form: 5, verify: 4, 'email-start': 3, auth: 3, board: 2, jd: 2, blocked: 1 };
  const K_SUBMITTED = 'jg_submitted';     // posting -> when Job Genie submitted it
  const K_AUTO = 'jg_auto_submit';        // false turns submitting off
  // Workable refused twice ("try again later"): its jobs wait 45 minutes.
  const K_WK_HOLD = 'jg_workable_hold';   // time the wait ends
  const WK_HOLD_MS = 45 * 60000;
  // A Workday site still on "Something went wrong" after two refreshes on
  // two of its jobs within 30 minutes: its jobs wait 30 minutes (Deutsche
  // Bank failed 8 of 8 this way on 7 Dec 2026).
  const K_WD_HOLD = 'jg_workday_error_hold'; // host -> { fails: [time], until }
  const WD_HOLD_MS = 30 * 60000;
  const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch (e) { return ''; } };
  const isWorkableUrl = (u) => { try { return /(^|\.)workable\.com$/i.test(new URL(u).hostname); } catch (e) { return false; } };

  function postingKey(url) {
    try {
      if (global.BulkQueue && global.BulkQueue.canonical) return global.BulkQueue.canonical(url);
      const u = new URL(url); u.hash = ''; return u.toString();
    } catch (e) { return String(url || ''); }
  }

  // One employer, one account, across the hosts a job site serves it from.
  function accountKey(host) {
    return String(host || '').toLowerCase().replace(/^www\./, '')
      .replace(/\.wd\d+\./, '.').replace(/\.myworkdaysite\.com$/, '.myworkdayjobs.com');
  }

  // The password is sealed (vault.js) and opened only here, for the run.
  async function loadAccount() {
    const r = await chrome.storage.local.get([K_ACCOUNT, K_KNOWN, 'ats_profile']);
    const v = global.JGVault ? await global.JGVault.loadAccount().catch(() => null) : null;
    const a = v || r[K_ACCOUNT] || {};
    const email = String(a.email || (r.ats_profile && r.ats_profile.email) || '').trim();
    return { account: { email, password: String(a.password || ''), unreadable: !!(v && v.unreadable) }, known: r[K_KNOWN] || {} };
  }
  async function markKnown(host) {
    const r = await chrome.storage.local.get([K_KNOWN]);
    const m = r[K_KNOWN] || {};
    m[accountKey(host)] = Date.now();
    await chrome.storage.local.set({ [K_KNOWN]: m });
  }

  function send(msg) {
    return new Promise((resolve) => {
      try { chrome.runtime.sendMessage(msg, (r) => { void chrome.runtime.lastError; resolve(r || {}); }); } catch (e) { resolve({}); }
    });
  }

  /** Is the posting still open? Greenhouse also returns its question list. */
  // NEVER WAIT ON THE BOARD (Workable, 4 Dec 2026): its API stopped
  // answering and "Fill this form now" waited for ever. No answer in 6
  // seconds is "not known", and the form is filled.
  function postingCheck(url, text) {
    return Promise.race([
      send({ action: 'JG_POSTING_CHECK', url, text: text || '' }),
      new Promise((resolve) => setTimeout(() => resolve(null), 6000)),
    ]).catch(() => null);
  }

  async function inject(tabId) {
    try {
      await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ENGINE_FILES });
    } catch (e) { /* a frame that refuses injection is simply not used */ }
  }

  async function inFrames(tabId, fn, args, frameIds) {
    try {
      const target = frameIds ? { tabId, frameIds } : { tabId, allFrames: true };
      const res = await chrome.scripting.executeScript({ target, func: fn, args: args || [] });
      return (res || []).map((r) => ({ frameId: r.frameId, result: r.result }));
    } catch (e) { return []; }
  }

  async function probe(tabId) {
    const all = await inFrames(tabId, () => (window.JGApplyEngine ? window.JGApplyEngine.probe() : null));
    const seen = all.filter((x) => x.result);
    const rank = (k) => (k in RANK ? RANK[k] : 1.5); // a known page beats "nothing here"
    seen.sort((a, b) => rank(b.result.kind) - rank(a.result.kind) || (a.frameId - b.frameId));
    return seen[0] || null;
  }

  async function stepIn(tabId, frameId, opts) {
    const r = await inFrames(tabId, (o) => (window.JGApplyEngine ? window.JGApplyEngine.step(o) : null), [opts], [frameId]);
    return (r[0] && r[0].result) || { state: 'moved' };
  }

  // TICKING THE "I'M NOT A ROBOT" BOX. A page cannot click inside another
  // site's frame, and the widget ignores a click made by a script, so the
  // click is made the way a mouse makes it, through Chrome's debugger,
  // attached for that one click and detached straight after. Only with
  // the setting on. It
  // ticks; it never answers a picture puzzle. Chrome does not allow the
  // debugger permission to be optional, so it is in the manifest, and the
  // switch in Settings (off until you turn it on) decides.
  const K_CAPTCHA = 'jg_captcha_tick';
  async function canTickCaptcha() {
    try {
      if (!chrome.debugger) return false;
      const st = await chrome.storage.local.get([K_CAPTCHA]);
      return st[K_CAPTCHA] === true;
    } catch (e) { return false; }
  }
  /** Where a frame sits in the tab, for a box drawn inside it. */
  async function frameOffset(tabId, frameId, frameUrl) {
    if (!frameId) return { x: 0, y: 0 };
    const r = await inFrames(tabId, (url) => {
      const strip = (u) => String(u || '').split('#')[0];
      const f = Array.from(document.querySelectorAll('iframe')).find((x) => strip(x.src) === strip(url));
      if (!f) return null;
      const b = f.getBoundingClientRect();
      return { x: b.left + f.clientLeft, y: b.top + f.clientTop };
    }, [frameUrl], [0]);
    return (r[0] && r[0].result) || null;
  }
  function debuggerCall(fn, ...args) {
    return new Promise((resolve, reject) => {
      try { fn(...args, (res) => { const e = chrome.runtime.lastError; if (e) reject(new Error(e.message)); else resolve(res); }); } catch (e) { reject(e); }
    });
  }
  async function trustedClick(tabId, x, y) {
    const target = { tabId };
    await debuggerCall(chrome.debugger.attach.bind(chrome.debugger), target, '1.3');
    try {
      const at = { x: Math.round(x), y: Math.round(y) };
      const send = (type, extra) => debuggerCall(chrome.debugger.sendCommand.bind(chrome.debugger), target, 'Input.dispatchMouseEvent', Object.assign({ type }, at, extra || {}));
      await send('mouseMoved');
      await sleep(120 + Math.round(Math.random() * 120));
      await send('mousePressed', { button: 'left', clickCount: 1 });
      await sleep(60 + Math.round(Math.random() * 60));
      await send('mouseReleased', { button: 'left', clickCount: 1 });
    } finally {
      try { await debuggerCall(chrome.debugger.detach.bind(chrome.debugger), target); } catch (e) {}
    }
  }

  /** Wait for the page to finish changing after a click. */
  // The next step waits for the page to go quiet itself, so this only
  // waits for a load the click started (it was a flat 2.4 s a page).
  async function settle(tabId) {
    await sleep(350);
    for (let i = 0; i < 100; i++) {
      try { const t = await chrome.tabs.get(tabId); if (t.status === 'complete') break; } catch (e) { return false; }
      await sleep(200);
    }
    await sleep(150);
    return true;
  }

  // Waits until the page has answered a press (its address or its text
  // changed and then held still for a moment), at most ms.
  const AUTH_ANSWER_MS = 10000;
  async function pageAnswered(tabId, ms) {
    const look = async () => {
      try {
        const [f] = await chrome.scripting.executeScript({ target: { tabId }, func: () => location.href + '\n' + String((document.body && document.body.innerText) || '').slice(0, 3000) });
        return (f && f.result) || '';
      } catch (e) { return ''; }
    };
    const first = await look();
    const end = Date.now() + ms;
    let last = first, still = 0;
    while (Date.now() < end) {
      await sleep(500);
      const now = await look();
      if (now !== first && now === last) { if (++still >= 2) return true; } else still = 0;
      last = now;
    }
    return false;
  }

  async function run(tabId, opts) {
    const o = opts || {};
    const say = typeof o.onStatus === 'function' ? o.onStatus : () => {};
    const steps = [];
    const started = Date.now();
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (!tab) return { state: 'blocked', reason: 'The job tab is closed.', steps };

    // A posting the board no longer lists is closed. Checked once, first.
    let schema = null;
    if (o.checkPosting !== false) {
      const live = await postingCheck(tab.url, (o.docs && o.docs.description) || '');
      if (live && live.live === false) return { state: 'closed', reason: 'This posting is closed on ' + (live.board || 'the job board') + (live.said ? ' ("' + String(live.said).slice(0, 80) + '")' : '') + '.', steps };
      if (live && live.schema && Object.keys(live.schema).length) schema = live.schema;
    }

    if (isWorkableUrl(tab.url)) {
      const until = Number((await chrome.storage.local.get([K_WK_HOLD]))[K_WK_HOLD] || 0);
      if (until > Date.now()) {
        const at = new Date(until).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
        return { state: 'blocked', code: 'workable-hold', reason: 'Workable turned applications away a short while ago ("please try again later"), so Workable jobs wait until ' + at + '. Nothing was sent; this one stays open for later.', steps };
      }
    }

    {
      const h = hostOf(tab.url);
      const held = h && ((await chrome.storage.local.get([K_WD_HOLD]))[K_WD_HOLD] || {})[h];
      if (held && held.until > Date.now()) {
        const at = new Date(held.until).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
        return { state: 'blocked', code: 'workday-hold', reason: 'This company\'s Workday site kept saying "Something went wrong" even after refreshing, so its jobs wait until ' + at + '. Nothing was sent; this one stays open for later.', steps };
      }
    }

    const { account, known } = await loadAccount();
    // Submitting: on unless switched off, and never twice for one posting.
    const store = await chrome.storage.local.get([K_SUBMITTED, K_AUTO]);
    const jobKey = postingKey(o.jobUrl || tab.url);
    const before = (store[K_SUBMITTED] || {})[jobKey];
    const wantSubmit = o.submit !== undefined ? !!o.submit : store[K_AUTO] !== false;
    let submitted = false;
    let wrote = 0;
    let authAttempts = 0;
    // The password reset, when the saved password fails on an account that
    // already exists: '' -> forgot -> sent -> link -> done, once per run.
    let resetStage = '';
    let reloaded = false;
    let canReset = false;
    try { canReset = !!(global.MailboxCodes && await global.MailboxCodes.isOn()); } catch (e) {}
    let attachedSig = '';
    let attached = null;
    // What went in anywhere in the run, for whoever started it: a later
    // Workday page answers only for itself.
    const filesIn = { cv: false, cover: false };
    const noteFiles = (cv, cover) => { if (cv) filesIn.cv = true; if (cover) filesIn.cover = true; if (typeof o.onFiles === 'function') o.onFiles(filesIn); };
    let code = '';
    let lastSig = '', sameCount = 0;
    let accountWaits = 0;
    // The account step: what was pressed, what the site has said so far.
    let authPresses = 0, triedCreate = false, existsSeen = false, wrongSeen = false;
    let verified = false, accountReloaded = false, homeTrips = 0, youWaited = false;
    // Stopped on a sign-in only you can finish: the tab is brought forward
    // and the run goes on by itself once you are through (2 minutes).
    const waitForYou = async (p, why) => {
      if (youWaited || o.waitForYou === false) return false;
      youWaited = true;
      // The popup closes when you click the page and takes this run with it:
      // it is told first, so opening Job Genie again carries on.
      try { if (typeof o.onWaiting === 'function') await o.onWaiting(why); } catch (e) {}
      say(why + ' Do it on the tab, then Job Genie carries on. If this window closes, open Job Genie again.');
      try {
        await chrome.tabs.update(tabId, { active: true });
        const t = await chrome.tabs.get(tabId);
        await chrome.windows.update(t.windowId, { drawAttention: true });
      } catch (e) {}
      const until = Date.now() + (Number(o.youWaitMs) || 120000);
      let away = 0;
      while (Date.now() < until) {
        await sleep(2500);
        await inject(tabId);
        const b = await probe(tabId);
        if (b && b.result && !/^(?:auth|verify|blocked)$/.test(b.result.kind)) { lastSig = ''; sameCount = 0; return true; }
        // Signed in by you and left on Candidate Home: no form there, so
        // seen twice running it counts, and the job is opened again.
        away = b && b.result && b.result.kind === 'blocked' && /^(?:listing-page|no-form)$/.test(b.result.code || '') ? away + 1 : 0;
        if (away >= 2 && wdApplyUrl()) { verified = true; blankRetries = 2; lastSig = ''; sameCount = 0; return true; }
      }
      return false;
    };
    // The application itself, from the job's address.
    const wdApplyUrl = () => {
      try {
        const u = new URL(o.jobUrl || tab.url);
        if (!/myworkday(?:jobs|site)\.com$/i.test(u.hostname) || !/\/job\//i.test(u.pathname)) return '';
        return u.origin + u.pathname.replace(/\/apply(?:\/.*)?$/i, '').replace(/\/+$/, '') + '/apply/applyManually';
      } catch (e) { return ''; }
    };
    let reloadedBlank = false, blankRetries = 0;
    const tickOn = await canTickCaptcha();
    let captchaTicks = 0;
    const captchaTried = new Set();
    let humanWaited = false, refusedOnce = false;
    let tailorWaitFrom = 0;

    for (let n = 0; n < MAX_STEPS; n++) {
      await inject(tabId);
      let best = await probe(tabId);
      for (let i = 0; i < 3 && !best; i++) { await sleep(1500); await inject(tabId); best = await probe(tabId); }
      if (!best) return { state: 'blocked', reason: 'The page did not load in a way Job Genie can read.', steps };
      const p = best.result;
      const here = p.url || tab.url;

      // Documents first, on the page that asks for them.
      if (p.kind === 'form' && p.upload && p.upload.cvEmpty && attachedSig !== p.signature && typeof o.attach === 'function') {
        say('Attaching your CV and cover letter...');
        attached = await o.attach().catch(() => null);
        attachedSig = p.signature;
        noteFiles(attached && attached.cv && attached.cv.success, attached && attached.cover && attached.cover.success);
        steps.push({ did: 'attach', ok: !!(attached && attached.success) });
        await sleep(800);
        continue;
      }

      // The same page three times in a row without progress is a stall.
      if (p.signature === lastSig) sameCount++; else { sameCount = 0; lastSig = p.signature; }
      if (sameCount >= 3 && p.kind !== 'verify' && p.kind !== 'auth' && p.kind !== 'blocked') {
        return { state: 'needs-you', reason: submitted
          ? 'Submit was pressed, but the site did not show a confirmation. Check the tab.'
          : 'The page stopped changing. Everything Job Genie could fill is filled; finish it on the tab.', steps };
      }

      let hostKey = '';
      try { hostKey = accountKey(new URL(here).hostname); } catch (e) {}
      if (p.kind === 'form') say('Filling the form and answering the questions...');
      // The site's confirmation after our Submit is the finish line.
      if (p.kind === 'done') {
        if (submitted) {
          const rec = (await chrome.storage.local.get([K_SUBMITTED]))[K_SUBMITTED] || {};
          rec[jobKey] = Date.now();
          await chrome.storage.local.set({ [K_SUBMITTED]: rec });
          if (isWorkableUrl(here)) { try { await chrome.storage.local.remove(K_WK_HOLD); } catch (e) {} }
          try {
            const all = (await chrome.storage.local.get([K_WD_HOLD]))[K_WD_HOLD] || {};
            if (all[hostOf(here)]) { delete all[hostOf(here)]; await chrome.storage.local.set({ [K_WD_HOLD]: all }); }
          } catch (e) {}
          if (global.DocumentSync) global.DocumentSync.markApplied(o.jobUrl || tab.url).catch(() => {});
          return { state: 'submitted', reason: 'Submitted. The site confirmed your application.'
            + (wrote ? ' ' + wrote + ' written answer' + (wrote === 1 ? ' was' : 's were') + ' drawn from your CV and cover letter.' : ''), steps };
        }
        return { state: 'already', reason: 'This page already shows an application as received.', steps };
      }

      const r = await stepIn(tabId, best.frameId, {
        submit: wantSubmit && !submitted && !before,
        account, accountKnown: !!known[hostKey], authAttempts, authPresses, triedCreate, existsSeen, wrongSeen, code, afterSubmit: !!submitted,
        canReset, resetStage, reloaded,
        attachedHere: attachedSig === p.signature,
        attached: attached ? { cv: !!(attached.cv && attached.cv.success), cover: !!(attached.cover && attached.cover.success) } : null,
        ghSchema: schema,
        docs: o.docs || null,
        tickCaptcha: tickOn && wantSubmit && !submitted && !before && captchaTicks < 2,
        captchaTried: captchaTried.has(p.signature),
      });
      steps.push({ kind: p.kind, state: r.state, did: r.did || r.label || '' });
      // The Workday engine uploads the documents itself.
      if (r.attached) noteFiles(r.attached.cv, r.attached.cover);
      if (r.attached && (r.attached.cv || r.attached.cover)) attached = { success: !!r.attached.cv, cv: { success: !!r.attached.cv }, cover: { success: !!r.attached.cover } };
      if (r.check && r.check.composed) wrote += r.check.composed.length;

      if (r.state === 'moved') { await settle(tabId); continue; }
      if (r.state === 'captcha' && r.box) {
        captchaTried.add(p.signature);
        captchaTicks++;
        say('Ticking the "I\'m not a robot" box...');
        try {
          const off = await frameOffset(tabId, best.frameId, r.frameUrl);
          if (!off) throw new Error('the form is in a frame Job Genie could not place');
          await trustedClick(tabId, r.box.x + off.x, r.box.y + off.y);
          steps.push({ did: 'captcha-tick', ok: true, kind: r.box.kind });
        } catch (e) {
          steps.push({ did: 'captcha-tick', ok: false, why: String(e && e.message || e).slice(0, 120) });
        }
        await sleep(2500);
        lastSig = '';
        continue;
      }
      // "Verify you are human" after Submit (Workable's Turnstile): the tab
      // is brought forward and the run waits 90 s for your tick. Job Genie
      // never ticks this one for you.
      if (r.state === 'needs-you' && r.code === 'human-check' && !humanWaited) {
        humanWaited = true;
        say('The site asks you to confirm you are human. Tick "Verify you are human" on the tab...');
        try {
          await chrome.tabs.update(tabId, { active: true });
          const t = await chrome.tabs.get(tabId);
          await chrome.windows.update(t.windowId, { focused: true, drawAttention: true });
        } catch (e) {}
        const until = Date.now() + 90000;
        let moved = false;
        while (Date.now() < until) {
          await sleep(3000);
          await inject(tabId);
          const b = await probe(tabId);
          if (b && b.result && (b.result.kind === 'done' || b.result.signature !== p.signature)) { moved = true; break; }
        }
        lastSig = ''; sameCount = 0;
        if (moved) continue;
        return { state: 'needs-you', code: 'human-check', reason: 'The site asked you to confirm you are human, and the box was not ticked within 90 seconds. The form is filled on the tab: tick "Verify you are human", then press Submit.', steps };
      }
      // Workable's "Something went wrong. Please try again later" after
      // Submit: nothing was sent. Submit once more after 20 s; a second
      // refusal holds Workable jobs for 45 minutes.
      if (r.state === 'site-refused') {
        if (!refusedOnce) {
          refusedOnce = true;
          say('Workable said "please try again later". Pressing Submit again in 20 seconds...');
          await sleep(20000);
          submitted = false;
          lastSig = ''; sameCount = 0;
          continue;
        }
        try { await chrome.storage.local.set({ [K_WK_HOLD]: Date.now() + WK_HOLD_MS }); } catch (e) {}
        return { state: 'needs-you', code: 'site-refused', reason: 'Workable turned the application away twice ("Something went wrong. Please try again later"), which it does after many applications in an hour. Nothing was sent. Workable jobs now wait 45 minutes; press Apply for me again after that.', steps };
      }
      // Job Genie is still tailoring this job: Submit waits until the
      // tailored CV and cover letter are attached. Not a step, not a stall.
      if (r.state === 'tailoring') {
        if (!tailorWaitFrom) tailorWaitFrom = Date.now();
        if (Date.now() - tailorWaitFrom > TAILOR_WAIT_MS) {
          return { state: 'needs-you', reason: 'Job Genie was still tailoring this job after 6 minutes, so Submit was not pressed. Check the CV and cover letter on the form, then press Submit.', steps };
        }
        say('Waiting for your tailored CV and cover letter to finish before submitting...');
        steps.pop();
        n--; lastSig = ''; sameCount = 0;
        await sleep(2000);
        continue;
      }
      if (r.state === 'submitting') { submitted = true; say('Submitting your application...'); await settle(tabId); continue; }
      if (r.state === 'confirmed') { lastSig = ''; continue; }
      // Workday's account step drawn before its boxes: waited for, at most
      // 18 seconds, without using up the run's steps.
      if (r.state === 'opening' && r.label === 'Workday account step') {
        if (++accountWaits > 12) { if (accountReloaded) return { state: 'needs-you', reason: 'Workday\'s Create Account / Sign In page did not finish loading. Reload the tab and press Apply for me again.', steps }; accountReloaded = true; accountWaits = 0; say('Workday\'s sign-in page did not finish loading. Reloading it...'); await chrome.tabs.reload(tabId); await settle(tabId); }
        steps.pop(); n--; lastSig = ''; sameCount = 0;
        await sleep(1500);
        continue;
      }
      if (r.state === 'opening') { say('Opening the application form...'); await settle(tabId); continue; }
      if (r.state === 'next') { say('Page filled. Going to the next page...'); await settle(tabId); continue; }
      if (r.state === 'needs-attach') {
        if (typeof o.attach !== 'function') return { state: 'needs-you', reason: 'This form needs your CV. Tailor first, then press Apply for me.', steps };
        continue;                             // the next pass attaches on this page
      }
      if (r.state === 'auth' && r.did === 'reload-session') { reloaded = true; say('The site session ran out. Reloading...'); await settle(tabId); continue; }
      if (r.state === 'auth' && r.did === 'forgot-password') { resetStage = 'forgot'; say('An account exists here with another password. Resetting it...'); await settle(tabId); continue; }
      if (r.state === 'auth' && r.did === 'reset-password') {
        resetStage = 'done';
        authAttempts = 1;
        await markKnown(r.accountHost || hostKey);
        known[hostKey] = Date.now();
        say('Password reset to your saved one. Signing in...');
        await settle(tabId);
        continue;
      }
      if (r.state === 'reset-requested') {
        resetStage = 'sent';
        say('Waiting for the password reset email...');
        const deadline = Date.now() + 120000;
        let found = null;
        while (Date.now() < deadline) {
          found = await global.MailboxCodes.find({ hosts: [r.host || hostKey], company: o.company || '', since: Date.now() - 120000, purpose: 'reset' }).catch(() => null);
          if (found && found.ok && found.link) break;
          if (found && found.reason === 'not-connected') break;
          await sleep(5000);
        }
        if (!found || !found.ok || !found.link) {
          if (await waitForYou(p, 'The password reset email did not arrive.')) continue;
          return { state: 'needs-you', reason: 'The password reset email did not arrive within 2 minutes. Open it from your inbox and set your saved job-site password, then press Apply for me again.', steps };
        }
        resetStage = 'link';
        await chrome.tabs.update(tabId, { url: found.link });
        await settle(tabId);
        continue;
      }
      if (r.state === 'auth') {
        authAttempts++;
        if (r.did === 'create-account' || r.did === 'sign-in') authPresses++;
        if (r.did === 'create-account') triedCreate = true;
        if (r.did === 'switch-to-sign-in') existsSeen = true;
        if (r.wrongLogin) wrongSeen = true;
        say(r.did === 'create-account' ? 'Creating your account on this job site...' : 'Signing in to this job site...');
        if (['create-account', 'sign-in', 'switch-to-sign-in'].includes(r.did)) {
          await markKnown(r.accountHost || hostKey);
          known[hostKey] = Date.now();
        }
        await settle(tabId);
        // THE SITE ANSWERS FIRST (McKesson Workday, 13 Dec 2026): Create
        // Account is answered without a page load, so the page was read
        // again 0.6 s after the press, before Workday had replied, and
        // judged on what was still the unanswered form.
        if (r.did === 'create-account' || r.did === 'sign-in') await pageAnswered(tabId, AUTH_ANSWER_MS);
        continue;
      }
      if (r.state === 'verify-entered') { code = ''; await settle(tabId); continue; }
      if (r.state === 'verify') {
        if (!global.MailboxCodes) return { state: 'needs-you', reason: 'The site emailed you a verification code. Enter it on the tab.', steps };
        say(r.asked ? 'Asked the site to send its verification email. Waiting for it...' : 'Waiting for the verification email...');
        const deadline = Date.now() + 90000;
        let found = null;
        while (Date.now() < deadline) {
          found = await global.MailboxCodes.find({ hosts: [r.host || hostKey], company: o.company || '', since: started, length: r.length || 0, preferLink: r.hasCodeBox === false });
          if (found && found.ok) break;
          if (found && found.reason === 'not-connected') break;
          await sleep(5000);
        }
        if (!found || !found.ok) {
          if (await waitForYou(p, 'The site emailed you a link or code to confirm your account.')) continue;
          return { state: 'needs-you', reason: found && found.reason === 'not-connected'
            ? 'The site emailed you a verification code. Enter it on the tab, or connect Gmail codes under Settings, Job site accounts.'
            : 'The verification email did not arrive within 90 seconds. Check your inbox and finish on the tab.', steps };
        }
        if (found.link) { verified = true; await chrome.tabs.update(tabId, { url: found.link }); await settle(tabId); continue; }
        code = found.code;
        continue;
      }
      if (r.state === 'blocked' && r.code === 'already-applied') return { state: 'already', reason: r.reason, steps };
      // A single-page site (Workday) swaps the page after a click while the
      // tab already reads as loaded: for a moment there is no form and no
      // Apply button. That is a page still drawing, not a dead end.
      // Workday after sign-in drew My Information about 8 s later (6 Dec
      // 2026): up to 16 s, not 6.
      // Signed in, or the account confirmed, and left on Candidate Home or a
      // "your account is active" page: back to this job's application.
      if (r.state === 'blocked' && (r.code === 'listing-page' || r.code === 'no-form') && (authAttempts > 0 || verified)
        && blankRetries >= 2 && homeTrips < 3 && !/\/apply(?:\/|$|\?)/i.test(here) && wdApplyUrl()) {
        homeTrips++;
        blankRetries = 0;
        steps.pop();
        say('Signed in. Going back to the application...');
        await chrome.tabs.update(tabId, { url: wdApplyUrl() });
        await settle(tabId);
        lastSig = ''; sameCount = 0;
        continue;
      }
      if (r.state === 'blocked' && (r.code === 'listing-page' || r.code === 'no-form') && blankRetries < 8) {
        blankRetries++;
        steps.pop();
        await sleep(2000);
        continue;
      }
      // Still blank after that (PTC's applyManually page, 6 Dec 2026): one
      // reload draws it, signed in and filled as before.
      if (r.state === 'blocked' && (r.code === 'listing-page' || r.code === 'no-form') && !reloadedBlank && /myworkday(?:jobs|site)?\.com|workday\.com/i.test(String(r.url || (await chrome.tabs.get(tabId).catch(() => ({}))).url || ''))) {
        reloadedBlank = true;
        blankRetries = 0;
        steps.pop();
        await chrome.tabs.reload(tabId);
        await settle(tabId);
        await sleep(4000);
        continue;
      }
      if (r.code === 'workday-error') {
        try {
          const h = hostOf(here);
          const all = (await chrome.storage.local.get([K_WD_HOLD]))[K_WD_HOLD] || {};
          const e = all[h] || { fails: [], until: 0 };
          e.fails = (e.fails || []).filter((x) => Date.now() - x < WD_HOLD_MS).concat(Date.now());
          if (e.fails.length >= 2) e.until = Date.now() + WD_HOLD_MS;
          all[h] = e;
          await chrome.storage.local.set({ [K_WD_HOLD]: all });
        } catch (e) {}
      }
      if (r.state === 'needs-you' && /^(?:login-failed|login-blocked|login-stuck|login-no-button|reset-no-button|reset-refused|reset-needed|password-rules)$/.test(r.code || '')
        && await waitForYou(p, r.reason || 'This site needs you to sign in.')) continue;
      if (r.state === 'ready' || r.state === 'needs-you' || r.state === 'blocked') {
        let reason = r.reason || describe(r);
        if (submitted) {
          // Submit was pressed and the site did not confirm: the form is
          // showing why, or it needs a look.
          reason = r.state === 'ready'
            ? 'Submit was pressed, but the site did not show a confirmation. Check the tab.'
            : 'Submit was pressed, but the form did not accept it: ' + reason;
          return Object.assign({ steps }, r, { state: 'needs-you', reason });
        }
        if (r.state === 'ready' && before) {
          return Object.assign({ steps }, r, { state: 'already', reason: 'Already submitted by Job Genie on ' + new Date(before).toLocaleDateString('en-GB') + ', so it was not sent again.' });
        }
        if (r.state === 'ready' && !wantSubmit) reason = describe(r);
        else if (r.state === 'ready') {
          const k = r.check || {};
          const why = r.puzzle ? 'the captcha asks for a picture puzzle, which only you can answer'
            : k.captcha ? (captchaTicks ? 'the captcha box did not take the tick' : 'there is a captcha only you can tick')
            : !(attached && attached.cv) && p.upload && p.upload.cvEmpty ? 'your CV could not be confirmed as attached'
              : 'no Submit button Job Genie could safely press was found';
          reason = 'Filled and checked on the final page, but not submitted: ' + why + '. Review it and press Submit.';
        }
        return Object.assign({ steps }, r, { reason });
      }
    }
    return { state: 'needs-you', reason: 'Stopped after ' + MAX_STEPS + ' steps. Everything so far is filled on the tab.', steps };
  }

  /** One line for the person: what is left before Submit. */
  function describe(r) {
    const k = r.check || {};
    const bits = [];
    if (k.missing && k.missing.length) bits.push(k.missing.length + ' required field' + (k.missing.length === 1 ? '' : 's') + ' to fill: ' + k.missing.slice(0, 4).join(', '));
    if (k.errors && k.errors.length) bits.push('the form says: ' + k.errors.slice(0, 2).join('; '));
    const w = (k.written || []).filter((x) => x.required);
    if (w.length) bits.push(w.length + ' written question' + (w.length === 1 ? '' : 's') + ' for you: ' + w.slice(0, 2).map((x) => '"' + x.label.slice(0, 60) + '"' + (x.max ? ' (max ' + x.max + ' characters)' : '')).join(', '));
    if (k.captcha) bits.push('a captcha to tick');
    // What the run chose for you and you may want to change (a postcode
    // picked from the site's list).
    (k.notes || []).forEach((n) => bits.push(String(n).replace(/\.$/, '')));
    if (k.composed && k.composed.length) bits.unshift(k.composed.length + ' written answer' + (k.composed.length === 1 ? '' : 's') + ' drawn from your CV and cover letter');
    const end = (t) => (/[.?!]$/.test(t) ? t : t + '.');
    if (r.state === 'ready') {
      return 'Filled and checked on the final page' + (bits.length ? ', with ' + bits.join('; ') : '') + '. Review it and press Submit.';
    }
    return bits.length ? bits.map(end).join(' ') : 'Some steps are left for you on the tab.';
  }

  global.ApplyDriver = { run, describe, accountKey, postingCheck, ENGINE_FILES, canTickCaptcha, trustedClick };
})(typeof window !== 'undefined' ? window : globalThis);
