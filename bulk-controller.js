/**
 * Job Genie - Bulk Apply, the part that keeps going
 *
 * Runs in the background worker, so closing the dashboard does not stop a
 * run. For each job it:
 *
 *   1. opens the posting in the Bulk Apply window, a window of its own so
 *      your own tabs are left alone,
 *   2. opens a runner: the popup itself, pointed at that tab, so every job
 *      goes through the same tailoring, keyword, attach and follow-up
 *      steps as a job you do by hand,
 *   3. waits for the runner to report what happened (or for the time
 *      limit), records it, and moves on.
 *
 * A finished job's tab stays open so you can review and submit it. A job
 * that failed has its tab closed.
 *
 * Everything is kept in chrome.storage, because the worker can be shut
 * down between any two events and must pick up where it was.
 *
 * self.BulkController
 */
(function (root) {
  'use strict';
  const Q = root.BulkQueue;
  if (!Q || typeof chrome === 'undefined' || !chrome.storage) return;

  const KEY = Q.STORAGE_KEY;
  const WATCHDOG = 'jg-bulk-watchdog';
  const NEXT = 'jg-bulk-next';

  async function load() {
    try { return Q.normalise((await chrome.storage.local.get([KEY]))[KEY]); } catch (e) { return Q.empty(); }
  }
  async function save(s) {
    await chrome.storage.local.set({ [KEY]: s });
    return s;
  }

  // One change at a time. Two events arriving together (the runner's
  // result and the watchdog, say) must not both pick the next job.
  let chain = Promise.resolve();
  function serial(fn) {
    const p = chain.then(fn, fn);
    chain = p.catch(() => {});
    return p;
  }

  // Your own tab (Apply for me from the popup) is never closed by a run.
  const ownTabOf = (s, tabId) => !!tabId && (s.jobs || []).some((j) => j.ownTab === tabId);
  const _closeTab = async (id) => { if (id) { try { await chrome.tabs.remove(id); } catch (e) {} } };

  // A job tab that is done with. Closing the last tab in the Bulk Apply
  // window would close the window, which reads as the person closing it,
  // so the last one is blanked and kept for the next job instead.
  async function _retireJobTab(id) {
    if (!id) return;
    try {
      const tab = await chrome.tabs.get(id);
      const all = await chrome.tabs.query({ windowId: tab.windowId });
      if (all.length <= 1) {
        await chrome.tabs.update(id, { url: 'about:blank' });
        const s = await load();
        s.run.blankTabId = id;
        await save(s);
        return;
      }
    } catch (e) { return; }
    await _closeTab(id);
  }

  // The queue is done: the Bulk Apply window closes, unless it holds a job
  // still waiting on you, in which case only the spare blank tab goes.
  async function _closeFinishedWindow(s) {
    const wid = s.run.windowId;
    if (!wid) return;
    try {
      const tabs = await chrome.tabs.query({ windowId: wid });
      const waiting = new Set((s.jobs || []).filter((j) => (j.status === 'needs-you' || j.status === 'ready') && j.tabId).map((j) => j.tabId));
      if (!tabs.some((t) => waiting.has(t.id))) {
        await chrome.windows.remove(wid);
        const n = await load(); n.run.windowId = null; n.run.blankTabId = null; await save(n);
      } else if (s.run.blankTabId) {
        await _closeTab(s.run.blankTabId);
        const n = await load(); n.run.blankTabId = null; await save(n);
      }
    } catch (e) {}
  }

  function badge(s) {
    try {
      const c = Q.counts(s);
      const active = s.run.state === 'running' || s.run.state === 'paused';
      const left = c.queued + c.running;
      chrome.action.setBadgeText({ text: active && left ? String(left) : '' });
      if (active) chrome.action.setBadgeBackgroundColor({ color: s.run.state === 'paused' ? '#f59e0b' : '#4f46e5' });
    } catch (e) {}
  }

  async function ensureWindow(s) {
    if (s.run.windowId) {
      try {
        await chrome.windows.get(s.run.windowId);
        let blank = null;
        if (s.run.blankTabId) {
          try { const t = await chrome.tabs.get(s.run.blankTabId); if (t.windowId === s.run.windowId) blank = t.id; } catch (e) {}
        }
        s.run.blankTabId = null;
        return { windowId: s.run.windowId, blankTabId: blank };
      } catch (e) {}
    }
    const w = await chrome.windows.create({ url: 'about:blank', focused: false, type: 'normal' });
    const blank = w && w.tabs && w.tabs[0] ? w.tabs[0].id : null;
    return { windowId: w.id, blankTabId: blank };
  }

  /** Start the next queued job, if the run is on and nothing is running. */
  function step() {
    return serial(async () => {
      let s = await load();
      if (s.run.state !== 'running' || s.run.currentId) { badge(s); return; }
      const job = Q.next(s);
      if (!job) {
        s.run.state = 'idle';
        await save(s);
        badge(s);
        try { chrome.alarms.clear(WATCHDOG); } catch (e) {}
        await _closeFinishedWindow(s);
        return;
      }
      s = Q.start(s, job.id, Date.now());
      await save(s);
      // Apply for me from the popup: the job is already open in your own
      // tab. It is used where it is, and never closed.
      // ITS OWN TAB IS GONE (McKesson, 13 Dec 2026): Retry on a job first
      // started from the popup, after that tab was closed or the browser
      // restarted, was skipped with "The tab was closed" every time. The
      // job now opens in the Bulk Apply window like any queued job.
      let own = null;
      if (job.ownTab) {
        try { own = await chrome.tabs.get(job.ownTab); } catch (e) { own = null; }
        if (!own) {
          const q = Q.find(s, job.id);
          if (q) q.ownTab = null;
          job.ownTab = null;
          await save(s);
        }
      }
      if (job.ownTab) {
        try {
          const t = own;
          s.run.jobTabId = t.id;
          s.run.runnerTabId = null;
          s.run.phase = 'tailoring';
          Q.find(s, job.id).tabId = t.id;
          await save(s);
          chrome.alarms.create(WATCHDOG, { when: Date.now() + Q.JOB_TIMEOUT_MS });
          await _launchRunner(t.id, t.windowId, job);
        } catch (e) {
          s = Q.finish(await load(), job.id, { status: 'skipped', reason: 'The tab was closed before Apply for me started.' });
          s.run.jobTabId = null; s.run.phase = '';
          await save(s);
          scheduleNext();
        }
        badge(s);
        return;
      }
      try {
        const win = await ensureWindow(s);
        s.run.windowId = win.windowId;
        // The tab is registered as a Bulk Apply tab BEFORE the posting
        // loads, so the page's own auto-tailor stands aside for it.
        let tabId = win.blankTabId;
        if (!tabId) {
          const t = await chrome.tabs.create({ windowId: win.windowId, url: 'about:blank', active: true });
          tabId = t.id;
        }
        s.run.jobTabId = tabId;
        s.run.runnerTabId = null;
        s.run.phase = 'loading';
        const j = Q.find(s, job.id);
        j.tabId = tabId;
        await save(s);
        await chrome.tabs.update(tabId, { url: job.url, active: true });
        chrome.alarms.create(WATCHDOG, { when: Date.now() + Q.JOB_TIMEOUT_MS });
      } catch (e) {
        s = Q.finish(s, job.id, { ok: false, error: 'Could not open the posting: ' + (e && e.message || e) });
        await save(s);
        scheduleNext();
      }
      badge(s);
    });
  }

  function scheduleNext() {
    // A short pause between jobs. The alarm is the backstop for a worker
    // that is shut down during the pause.
    setTimeout(step, Q.GAP_MS);
    try { chrome.alarms.create(NEXT, { when: Date.now() + 30000 }); } catch (e) {}
  }

  /** Open the runner for the job in this tab. Called inside serial(). */
  async function _launchRunner(tabId, windowId, job) {
    const url = chrome.runtime.getURL('popup.html') + '?bulkTab=' + tabId + '&bulkJob=' + encodeURIComponent(job.id)
      + (job.reuse ? '&reuse=1' : '');
    try {
      // OUT OF SIGHT (11 Nov). This copy of the popup was a tab beside the
      // job, in your own window for Apply for me: "my extension is opening
      // random tabs". It opens in the minimised window Job Genie keeps for
      // its own work, and is closed when the job is recorded, as before.
      const quiet = globalThis.QuietTab && typeof globalThis.QuietTab.open === 'function' ? globalThis.QuietTab : null;
      const r = quiet ? await quiet.open(url) : await chrome.tabs.create({ windowId, url, active: false });
      const s2 = await load();
      s2.run.runnerTabId = r.id;
      await save(s2);
    } catch (e) {
      const s2 = Q.finish(await load(), job.id, { ok: false, error: 'Could not start the runner: ' + (e && e.message || e) });
      await save(s2);
      scheduleNext();
    }
  }

  /** The posting has loaded: hand it to a runner. */
  function onJobTabLoaded(tabId) {
    return serial(async () => {
      const s = await load();
      if (s.run.jobTabId !== tabId || s.run.phase !== 'loading' || !s.run.currentId) return;
      s.run.phase = 'tailoring';
      await save(s);
      await _launchRunner(tabId, s.run.windowId, Q.find(s, s.run.currentId) || { id: s.run.currentId });
    });
  }

  /** The runner reports. Record it, tidy the tabs, move on. */
  function onResult(jobId, result, senderTabId) {
    return serial(async () => {
      let s = await load();
      if (!jobId || s.run.currentId !== jobId) return;
      if (senderTabId && s.run.runnerTabId && senderTabId !== s.run.runnerTabId) return;
      const runner = s.run.runnerTabId, jobTab = s.run.jobTabId;
      s = Q.finish(s, jobId, result, Date.now());
      const j = Q.find(s, jobId);
      s.run.runnerTabId = null; s.run.jobTabId = null; s.run.phase = '';
      await save(s);
      try { chrome.alarms.clear(WATCHDOG); } catch (e) {}
      await _closeTab(runner);
      // DONE MEANS CLOSED. A failed, skipped or submitted job has nothing
      // left to look at. Your own tab closes once the site has confirmed
      // the application. A job waiting on you keeps its tab.
      if (j && (j.status === 'failed' || j.status === 'submitted' || j.status === 'skipped') && !j.ownTab) await _retireJobTab(jobTab);
      if (j && j.status === 'submitted' && j.ownTab) {
        const own = j.ownTab;
        // Not if a new job has started in the same tab meanwhile.
        setTimeout(() => serial(async () => { const n = await load(); if (n.run.jobTabId !== own) await _closeTab(own); }), 3000);
      }
      badge(s);
      scheduleNext();
    });
  }

  function onWatchdog() {
    return serial(async () => {
      let s = await load();
      if (!Q.isStale(s, Date.now())) return;
      const id = s.run.currentId, runner = s.run.runnerTabId;
      s = Q.finish(s, id, { status: 'needs-you', reason: 'Did not finish within ' + Math.round(Q.JOB_TIMEOUT_MS / 60000) + ' minutes. The tab is left open for you.' });
      s.run.runnerTabId = null; s.run.jobTabId = null; s.run.phase = '';
      await save(s);
      await _closeTab(runner);
      scheduleNext();
    });
  }

  function onTabRemoved(tabId) {
    return serial(async () => {
      let s = await load();
      if (!s.run.currentId) return;
      if (tabId === s.run.jobTabId) {
        const runner = s.run.runnerTabId;
        s = Q.finish(s, s.run.currentId, { status: 'skipped', reason: 'You closed the tab.' });
        s.run.runnerTabId = null; s.run.jobTabId = null; s.run.phase = '';
        await save(s);
        await _closeTab(runner);
        scheduleNext();
      } else if (tabId === s.run.runnerTabId) {
        s = Q.finish(s, s.run.currentId, { ok: false, error: 'The Job Genie runner tab was closed before it finished.' });
        const jobTab = s.run.jobTabId;
        s.run.runnerTabId = null; s.run.jobTabId = null; s.run.phase = '';
        await save(s);
        if (!ownTabOf(s, jobTab)) await _retireJobTab(jobTab);
        scheduleNext();
      }
    });
  }

  function onWindowRemoved(windowId) {
    return serial(async () => {
      const s = await load();
      if (s.run.windowId !== windowId) return;
      s.run.windowId = null;
      // Closing the Bulk Apply window is a pause, not a loss: the job that
      // was running goes back in the line.
      if (s.run.currentId) {
        const j = Q.find(s, s.run.currentId);
        if (j) { j.status = 'queued'; j.reason = ''; }
        s.run.currentId = null; s.run.startedAt = 0;
      }
      s.run.runnerTabId = null; s.run.jobTabId = null; s.run.phase = '';
      if (s.run.state === 'running') s.run.state = 'paused';
      await save(s);
      badge(s);
    });
  }

  /** Requests from the dashboard. Returns the new state. */
  function handle(msg) {
    const a = msg && msg.action;
    return serial(async () => {
      let s = await load();
      if (a === 'JG_BULK_ADD') {
        let history = [];
        try { history = (await chrome.storage.local.get(['ats_job_history'])).ats_job_history || []; } catch (e) {}
        const r = Q.addJobs(s, msg.items || [], Q.appliedIndex(history, s.jobs), Date.now());
        await save(r.state);
        return { state: r.state, added: r.added, duplicates: r.duplicates, already: r.already };
      }
      if (a === 'JG_BULK_APPLY_TAB') {
        // One job, in the tab you are looking at, ahead of anything waiting.
        const r = Q.addJobs(s, [{ url: msg.url, title: msg.title, company: msg.company, source: 'Apply for me' }], {}, Date.now());
        let st = r.state;
        let job = st.jobs.find((j) => j.key === Q.canonical(msg.url));
        if (job && job.status !== 'running') {
          job.status = 'queued'; job.reason = ''; job.ownTab = msg.tabId; job.reuse = !!msg.reuse;
          st.jobs = [job].concat(st.jobs.filter((j) => j !== job));
        }
        st.run.state = 'running';
        await save(st);
        badge(st);
        return { state: st, jobId: job && job.id, busy: !!st.run.currentId && st.run.currentId !== (job && job.id) };
      }
      if (a === 'JG_BULK_START' || a === 'JG_BULK_RESUME') {
        s.run.state = 'running';
        await save(s);
      } else if (a === 'JG_BULK_PAUSE') {
        if (s.run.state === 'running') s.run.state = 'paused';
        await save(s);
      } else if (a === 'JG_BULK_STOP') {
        const runner = s.run.runnerTabId, jobTab = s.run.jobTabId;
        s.run.state = 'idle';
        if (s.run.currentId) s = Q.requeue(s, s.run.currentId); s.run.runnerTabId = null; s.run.jobTabId = null; s.run.phase = '';
        await save(s);
        try { chrome.alarms.clear(WATCHDOG); } catch (e) {}
        await _closeTab(runner); if (!ownTabOf(s, jobTab)) await _retireJobTab(jobTab);
      } else if (a === 'JG_BULK_SKIP') {
        if (s.run.currentId) {
          const runner = s.run.runnerTabId, jobTab = s.run.jobTabId;
          s = Q.finish(s, s.run.currentId, { status: 'skipped', reason: 'Skipped by you.' });
          s.run.runnerTabId = null; s.run.jobTabId = null; s.run.phase = '';
          await save(s);
          await _closeTab(runner); if (!ownTabOf(s, jobTab)) await _retireJobTab(jobTab);
        }
      } else if (a === 'JG_BULK_REQUEUE') {
        for (const id of [].concat(msg.id || [])) s = Q.requeue(s, id);
        await save(s);
      } else if (a === 'JG_BULK_REMOVE') {
        for (const id of [].concat(msg.id || [])) s = Q.remove(s, id);
        await save(s);
      } else if (a === 'JG_BULK_CLEAR_FINISHED') {
        s = Q.clearFinished(s);
        await save(s);
      } else if (a === 'JG_BULK_CLEAR_ALL') {
        if (!s.run.currentId) { s = Q.empty(); await save(s); }
      } else if (a === 'JG_BULK_FOCUS') {
        const j = Q.find(s, msg.id);
        if (j && j.tabId) {
          try {
            const t = await chrome.tabs.update(j.tabId, { active: true });
            await chrome.windows.update(t.windowId, { focused: true });
          } catch (e) { return { state: s, error: 'That tab is closed.' }; }
        }
      }
      badge(s);
      return { state: s };
    }).then((r) => {
      if (a === 'JG_BULK_START' || a === 'JG_BULK_RESUME' || a === 'JG_BULK_SKIP' || a === 'JG_BULK_REQUEUE' || a === 'JG_BULK_APPLY_TAB') step();
      return r;
    });
  }

  /** Is this tab one Bulk Apply opened for a posting? The page asks. */
  async function isBulkTab(tabId) {
    if (!tabId) return false;
    const s = await load();
    return s.run.jobTabId === tabId;
  }

  // Top level, so the worker is woken for them.
  chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
    if (info && info.status === 'complete' && !/^about:/i.test((tab && tab.url) || '')) {
      load().then((s) => { if (s.run.jobTabId === tabId && s.run.phase === 'loading') onJobTabLoaded(tabId); });
    }
  });
  chrome.tabs.onRemoved.addListener((tabId) => { onTabRemoved(tabId); });
  try { chrome.windows.onRemoved.addListener((id) => { onWindowRemoved(id); }); } catch (e) {}
  chrome.alarms.onAlarm.addListener((al) => {
    if (al.name === WATCHDOG) onWatchdog();
    if (al.name === NEXT) step();
  });
  // A worker that was shut down mid-run picks the run back up.
  step();

  root.BulkController = { handle, step, onResult, isBulkTab };
})(typeof self !== 'undefined' ? self : globalThis);
