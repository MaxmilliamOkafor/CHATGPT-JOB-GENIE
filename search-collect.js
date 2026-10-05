/**
 * Job Genie - Every search, read for you
 *
 * The Daily Job Search builds thousands of search URLs. Opening them by
 * hand, or through a scraper, is the slow part. This runs them in the
 * background instead: each search is asked of DuckDuckGo (its plain HTML
 * page, one search every few seconds), every Greenhouse, Lever and Ashby job
 * on the results page is kept, and at the end the jobs are in your
 * Actual jobs list, their employers join the boards checked each day, and
 * one CSV of all of them is saved to your Downloads.
 *
 * Google is not asked: it answers a run like this with a robot check, and
 * a robot check is never solved here. If DuckDuckGo shows one, the run
 * stops and says so, and "Collect" again later picks up where it stopped.
 *
 * Runs in the background worker, so closing the page does not stop it.
 *
 * self.SearchCollect / module.exports
 */
(function (root) {
  'use strict';
  const A = () => root.JobBoardApi;
  const D = () => root.DailyJobSearch;

  const K = {
    progress: 'jg_collect_progress', cursor: 'jg_collect_cursor', morning: 'jg_collect_morning',
    harvest: 'dailyJobSearchHarvestedJobs', jobs: 'dailyJobSearchJobs', settings: 'dailyJobSearchSettings',
  };
  // DuckDuckGo only, as you chose. Another engine can be added back here.
  const ENGINES = ['duckduckgo'];
  const GAP_MS = 2000;          // one search every few seconds
  const TIMEOUT_MS = 20000;
  const SAVE_EVERY = 10;
  const MORNING_SLICE = 100;    // searches read each morning, the next ones the day after
  // What a "prove you are human" page says. Seen, the engine is left alone.
  const BLOCKED = /captcha|unusual traffic|are you a robot|verify you are (?:a )?human|anomaly-modal|anomaly\.js|bots use duckduckgo|challenge-form|detected unusual/i;
  const OFFLINE_AFTER = 5;      // searches in a row with no answer at all
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /** One item per search and page; the board list and the engine are ours. */
  function plan(searches) {
    const seen = new Set(), out = [];
    for (const s of Array.isArray(searches) ? searches : []) {
      if (!s || !s.query) continue;
      const page = Math.max(1, Number(s.page) || 1);
      const k = s.query + '|' + page;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ query: s.query, time: s.time || 'week', page });
    }
    return out;
  }

  function urlFor(engine, item, now) {
    const u = D().buildUrl(engine, item.query, item.time, item.page - 1, now);
    if (engine !== 'duckduckgo') return u;
    // The plain HTML page: the same results, no script needed to read them.
    // A later page is the offset (s=30) and the first result on it (dc=31).
    const p = item.page - 1;
    return u.replace('https://duckduckgo.com/html/', 'https://html.duckduckgo.com/html/') + (p ? '&dc=' + (p * 30 + 1) : '');
  }

  // The same list of searches is the same run, so it can be resumed.
  function signature(items) {
    let h = 0;
    const s = items.length + '|' + items.map((x) => x.query + '#' + x.page).join('\n');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return items.length + ':' + (h >>> 0).toString(36);
  }

  async function timed(doFetch, url) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timer;
    const giveUp = new Promise((_, rej) => { timer = setTimeout(() => { try { ctl && ctl.abort(); } catch (e) {} rej(new Error('timeout')); }, TIMEOUT_MS); });
    try {
      return await Promise.race([Promise.resolve(doFetch(url, { credentials: 'omit', signal: ctl ? ctl.signal : undefined }))
        .then(async (r) => ({ status: r.status, ok: r.ok, text: await r.text() })), giveUp]);
    } finally { clearTimeout(timer); }
  }

  /**
   * Read the searches from `start`. Pure apart from `fetch`, so it is
   * tested without a browser. onStep(found, i) runs after each search.
   */
  async function collect(items, opts) {
    const o = opts || {};
    const doFetch = o.fetch || ((u, init) => fetch(u, init));
    const gap = o.gapMs == null ? GAP_MS : o.gapMs;
    const now = o.now || new Date();
    const blocked = {};
    let i = Math.max(0, o.start || 0), stopped = false, reason = '', unanswered = 0;
    for (; i < items.length; i++) {
      if (typeof o.shouldStop === 'function' && o.shouldStop()) { stopped = true; reason = 'stopped'; break; }
      const live = ENGINES.filter((e) => !blocked[e]);
      if (!live.length) { reason = 'blocked'; break; }
      // With more than one engine they take turns.
      const first = live[i % live.length];
      const order = [first].concat(live.filter((e) => e !== first));
      let found = [], answered = false;
      for (const engine of order) {
        let r;
        try { r = await timed(doFetch, urlFor(engine, items[i], now)); } catch (e) { continue; }
        answered = true;
        const jobs = r.ok ? A().postingsInText(r.text) : [];
        // 202 with no results is DuckDuckGo's "are you a bot" answer.
        if (r.status === 429 || r.status === 403 || (!jobs.length && (r.status === 202 || BLOCKED.test(r.text || '')))) { blocked[engine] = true; continue; }
        found = jobs;
        break;
      }
      // No answer at all (offline, or the engine down): not counted as
      // read, and after a few in a row the run stops to wait.
      if (!answered) {
        if (++unanswered >= OFFLINE_AFTER) { i -= OFFLINE_AFTER - 1; reason = 'offline'; break; }
        if (gap) await sleep(gap);
        continue;
      }
      unanswered = 0;
      // Nobody left to ask: this search is not counted as read, so the
      // next run starts with it.
      if (ENGINES.every((e) => blocked[e])) { reason = 'blocked'; break; }
      if (typeof o.onStep === 'function') await o.onStep(found, i, Object.keys(blocked));
      if (gap) await sleep(gap);
    }
    return { next: i, done: i >= items.length, stopped, reason, blocked: Object.keys(blocked) };
  }

  // ---- in the background worker ------------------------------------------
  const hasStorage = () => typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;

  /** New postings into the list the page shows, once each. */
  async function keep(found) {
    if (!found.length) return 0;
    const got = await chrome.storage.local.get([K.harvest, K.jobs]);
    const harvested = Array.isArray(got[K.harvest]) ? got[K.harvest] : [];
    const have = new Set(harvested.map((h) => String(h.url).toLowerCase()));
    const add = [];
    for (const j of found) {
      const k = j.url.toLowerCase();
      if (have.has(k)) continue;
      have.add(k);
      add.push({ url: j.url, board: j.board, company: j.company, seenAt: Date.now() });
    }
    if (!add.length) return 0;
    const rows = add.map((h) => ({ board: h.board, company: h.company, title: '', location: '', department: '', remote: false, postedAt: '', id: '', url: h.url }));
    await chrome.storage.local.set({
      [K.harvest]: harvested.concat(add).slice(-20000),
      [K.jobs]: A().dedupe(rows.concat(Array.isArray(got[K.jobs]) ? got[K.jobs] : [])),
    });
    return add.length;
  }

  function progress(p) {
    return chrome.storage.local.set({ [K.progress]: Object.assign({ at: Date.now() }, p) });
  }

  function savedSearches(settings) {
    try { return D().generate(Object.assign({}, D().DEFAULTS, settings || {})).searches; } catch (e) { return []; }
  }

  // Your list as a file, without marking anything exported: an export
  // hides jobs from Find jobs for me, and this one is only a copy.
  async function saveCsv() {
    if (typeof chrome === 'undefined' || !chrome.downloads) return '';
    const jobs = (await chrome.storage.local.get([K.jobs]))[K.jobs] || [];
    if (!jobs.length) return '';
    const name = 'Job Genie/all-jobs-' + new Date().toISOString().slice(0, 10) + '.csv';
    const csv = A().toCsv(jobs);
    const b64 = typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(csv))) : Buffer.from(csv, 'utf8').toString('base64');
    const url = 'data:text/csv;base64,' + b64;
    try { await chrome.downloads.download({ url, filename: name, conflictAction: 'uniquify', saveAs: false }); return name; } catch (e) { return ''; }
  }

  let running = null, stopAsked = false;

  /**
   * The whole run. `searches` from the page (what it shows), or your saved
   * list. Ends with the board check, so the jobs have titles and dates.
   */
  function run(opts) {
    if (running) return running;
    stopAsked = false;
    running = _run(opts || {}).finally(() => { running = null; stopAsked = false; });
    return running;
  }
  function stop() { if (running) stopAsked = true; return !!running; }

  async function _run(o) {
    if (!hasStorage()) return { ok: false };
    const got = await chrome.storage.local.get([K.settings, K.cursor]);
    const items = plan(o.searches && o.searches.length ? o.searches : savedSearches(got[K.settings]));
    if (!items.length) { await progress({ running: false, ok: false, message: 'Build your searches first.' }); return { ok: false }; }
    const sig = signature(items);
    const cur = got[K.cursor];
    const start = o.restart ? 0 : (cur && cur.sig === sig && cur.next < items.length ? cur.next : 0);
    let found = 0, added = 0, pending = [];
    const total = items.length;
    await progress({ running: true, done: start, total, found: 0, added: 0, message: (start ? 'Carrying on from search ' + (start + 1) : 'Starting') + ' of ' + total + '...' });
    const r = await collect(items, {
      start, fetch: o.fetch, gapMs: o.gapMs, shouldStop: () => stopAsked,
      onStep: async (jobs, i, blocked) => {
        found += jobs.length;
        pending = pending.concat(jobs);
        if (pending.length && ((i + 1) % SAVE_EVERY === 0 || i + 1 === total)) { added += await keep(pending); pending = []; }
        await chrome.storage.local.set({ [K.cursor]: { sig, next: i + 1 } });
        await progress({ running: true, done: i + 1, total, found, added, blocked,
          message: 'Searched ' + (i + 1) + ' of ' + total + '. ' + added + ' new job' + (added === 1 ? '' : 's') + ' so far.' });
      },
    });
    if (pending.length) added += await keep(pending);
    // Their employers join the boards asked each day, and the board check
    // gives the jobs their titles, places and dates.
    try { if (root.DailyJobFetch) await root.DailyJobFetch.addKnownEmployers(); } catch (e) {}
    if (r.done) await chrome.storage.local.set({ [K.cursor]: { sig, next: total } });
    let file = '';
    if (!o.quiet) {
      await progress({ running: true, done: r.next, total, found, added, message: 'Checking the employers\' boards for titles and dates...' });
      try { if (root.DailyJobAuto) await root.DailyJobAuto.run(); } catch (e) {}
      file = await saveCsv();
    }
    const where = file ? ' Saved to your Downloads as ' + file + '.' : '';
    const message = r.reason === 'stopped'
      ? 'Stopped by you after ' + r.next + ' of ' + total + ' searches. ' + added + ' new jobs added.' + where + ' Press Collect again to carry on.'
      : r.reason === 'blocked'
        ? 'DuckDuckGo asked for a robot check after ' + r.next + ' of ' + total + ' searches, so it stopped there. ' + added + ' new jobs added.' + where + ' Press Collect again in an hour or so to carry on.'
        : r.reason === 'offline'
          ? 'DuckDuckGo did not answer (offline?) after ' + r.next + ' of ' + total + ' searches, so it stopped there. ' + added + ' new jobs added.' + where + ' Press Collect again to carry on.'
          : 'Done: ' + total + ' searches read, ' + added + ' new jobs added to Actual jobs.' + where;
    const out = { running: false, ok: true, done: r.next, total, found, added, file, stopped: r.stopped, reason: r.reason, message };
    await progress(out);
    return out;
  }

  /** The morning share: the next searches from your saved list, quietly. */
  async function morning() {
    if (!hasStorage() || running) return null;
    const got = await chrome.storage.local.get([K.settings, K.morning]);
    const items = plan(savedSearches(got[K.settings]));
    if (!items.length) return null;
    const sig = signature(items);
    const m = got[K.morning] && got[K.morning].sig === sig ? got[K.morning].next : 0;
    const start = m >= items.length ? 0 : m;
    const slice = items.slice(start, start + MORNING_SLICE);
    let added = 0;
    const r = await collect(slice, { onStep: async (jobs) => { added += await keep(jobs); } });
    await chrome.storage.local.set({ [K.morning]: { sig, next: start + r.next } });
    return { added, read: r.next };
  }

  const api = { plan, urlFor, signature, collect, run, stop, morning, isRunning: () => !!running, KEYS: K, ENGINES };
  root.SearchCollect = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
