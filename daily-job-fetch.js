/**
 * Job Genie - Asking the boards for every company you follow
 *
 * Shared by the Daily Job Search page (the Fetch button) and the
 * background worker (the morning fetch), so both ask the same way and
 * filter the same way.
 *
 * A small pool per board rather than all at once: these are open endpoints
 * offered for free, and firing fifty parallel requests at one of them is
 * the behaviour that gets such endpoints closed. Four at a time per board
 * (Greenhouse, Lever and Ashby are separate services) is quick and still
 * polite to each.
 *
 * Every request has a time limit. One board that never answers used to
 * hold the whole fetch at "148 of 149" for good.
 *
 * globalThis.DailyJobFetch / module.exports
 */
(function (root) {
  'use strict';
  const POOL = 4;
  const A = () => root.JobBoardApi;
  const D = () => root.DailyJobSearch;

  const TIMEOUT_MS = 20000;

  async function fetchCompanies(companies, opts) {
    const o = opts || {};
    const doFetch = o.fetch || ((u, init) => fetch(u, init));
    const api = A();
    const list = Array.isArray(companies) ? companies.slice() : [];
    const all = [], failed = [], missing = [];
    let unreadable = 0, done = 0;
    const total = list.length;
    const limit = o.timeoutMs || TIMEOUT_MS;
    // A request that does not answer in time is given up on, and counted
    // as failed, so the rest of the fetch finishes.
    function timed(url) {
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      let timer;
      const giveUp = new Promise((_, reject) => { timer = setTimeout(() => { try { ctl && ctl.abort(); } catch (e) {} reject(new Error('timeout')); }, limit); });
      const req = Promise.resolve(doFetch(url, { headers: { Accept: 'application/json' }, credentials: 'omit', signal: ctl ? ctl.signal : undefined }))
        .then(async (res) => ({ res, body: res.ok ? await res.json() : null }));
      return Promise.race([req, giveUp]).finally(() => clearTimeout(timer));
    }
    // One queue per board, each with its own small pool.
    const queues = {};
    for (const c of list) (queues[c.board] = queues[c.board] || []).push(c);
    async function worker(queue) {
      for (;;) {
        // Stopped by you: the boards not yet asked are left.
        if (typeof o.shouldStop === 'function' && o.shouldStop()) return;
        const c = queue.shift();
        if (!c) return;
        try {
          const { res, body } = await timed(api.apiUrlFor(c.board, c.token, c.eu));
          if (!res.ok) {
            failed.push(c.token + ' (' + res.status + ')');
            if (res.status === 404) missing.push(c);
          }
          else {
            const parsed = api.parseJobs(c.board, body, c.token);
            all.push.apply(all, parsed.jobs);
            unreadable += parsed.skipped;
          }
        } catch (e) {
          failed.push(c.token + (e && e.message === 'timeout' ? ' (no answer)' : ''));
        }
        done++;
        if (typeof o.onProgress === 'function') { try { o.onProgress(done, total); } catch (e) {} }
      }
    }
    const pool = o.pool || POOL;
    await Promise.all(Object.values(queues).flatMap((q) => Array.from({ length: Math.min(pool, q.length) }, () => worker(q))));
    return { all, failed, unreadable, missing };
  }

  /** How the two "Remote" boxes read to a list of real postings. */
  function remoteMode(form) {
    const scopes = (form && form.scopes) || [];
    const remote = scopes.includes('remote');
    const any = scopes.includes('any');
    if (remote && !any) return 'remote';
    if (any && !remote && form.strictOnsite) return 'onsite';
    return 'both';
  }

  /** The page's filters, applied to real postings. */
  function filterForForm(all, form, now) {
    const api = A(), eng = D();
    const f = Object.assign({}, eng.DEFAULTS, form || {});
    const gen = eng.generate(f);
    return api.dedupe(api.matchJobs(api.recentOnly(all, f.time, now), {
      titles: gen.titles || [],
      locations: gen.locations || [],
      remote: remoteMode(f),
      exclude: eng.parseKeywords(f.excludeTerms).concat(eng.seniorityTerms(f.excludeSeniority)),
      require: eng.parseKeywords(f.requireTerms),
    }));
  }

  /** The next time the clock reads hour:00, as a timestamp. */
  function nextAt(hour, now) {
    const t = new Date(Number(now) || Date.now());
    const h = Math.max(0, Math.min(23, Number(hour) || 0));
    const n = new Date(t.getFullYear(), t.getMonth(), t.getDate(), h, 0, 0, 0);
    if (n.getTime() <= t.getTime()) n.setDate(n.getDate() + 1);
    return n.getTime();
  }

  /**
   * Merge a morning fetch into the saved list. Postings picked up from
   * results pages (no board date) are kept; board postings are replaced
   * by what the boards say is open now.
   */
  function merge(previous, fresh, taken) {
    const api = A();
    const prev = Array.isArray(previous) ? previous : [];
    const known = new Set(prev.map((j) => api.canonicalPostingUrl(j.url) || j.url));
    const keep = prev.filter((j) => j && !j.postedAt && !j.id);
    const jobs = api.dedupe(fresh.concat(keep));
    const newOnes = jobs.filter((j) => !known.has(api.canonicalPostingUrl(j.url) || j.url) && !api.wasExported(taken || {}, j.url));
    return { jobs, newCount: newOnes.length };
  }

  // EVERY EMPLOYER YOU ALREADY APPLY TO IS ONE TO ASK.
  //
  // The list of companies only grew from Google result pages you opened,
  // so the fetch asked the same few boards every day. Each Greenhouse,
  // Lever or Ashby job in your Bulk Apply queue or your application history
  // is an employer hiring for jobs like yours; it joins the list once.
  // One you remove is remembered and not added again.
  const COMPANIES_KEY = 'dailyJobSearchCompanies';
  const KNOWN_KEY = 'jg_employers_seen';
  function employersFrom(store) {
    const urls = [];
    const bulk = store && store.jg_bulk_v2;
    for (const j of (bulk && Array.isArray(bulk.jobs) ? bulk.jobs : [])) if (j && j.url) urls.push(j.url);
    for (const h of (store && Array.isArray(store.ats_job_history) ? store.ats_job_history : [])) if (h && h.url) urls.push(h.url);
    for (const h of (store && Array.isArray(store.dailyJobSearchHarvestedJobs) ? store.dailyJobSearchHarvestedJobs : [])) if (h && h.url) urls.push(h.url);
    return A().harvestTokens(urls);
  }
  async function addKnownEmployers() {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return { companies: null, added: 0 };
    const store = await chrome.storage.local.get([COMPANIES_KEY, KNOWN_KEY, 'jg_bulk_v2', 'ats_job_history', 'dailyJobSearchHarvestedJobs']);
    const companies = Array.isArray(store[COMPANIES_KEY]) ? store[COMPANIES_KEY].slice() : [];
    const seen = new Set(store[KNOWN_KEY] || []);
    const have = new Set(companies.map((c) => c.board + ':' + String(c.token).toLowerCase()));
    let added = 0;
    for (const c of employersFrom(store)) {
      const k = c.board + ':' + String(c.token).toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      if (have.has(k)) continue;
      companies.push(c.eu ? { board: c.board, token: c.token, eu: true } : { board: c.board, token: c.token });
      have.add(k);
      added++;
    }
    // What is already on the list counts as known, so a removal sticks.
    for (const k of have) seen.add(k);
    await chrome.storage.local.set({ [COMPANIES_KEY]: companies, [KNOWN_KEY]: [...seen].slice(-5000) });
    return { companies, added };
  }

  // A BOARD THAT IS NOT THERE IS DROPPED.
  //
  // An employer that left Greenhouse, Lever or Ashby (or a name that was
  // never there) answers "not found" every day and only slows the check.
  // Two "not found" answers on different runs and it leaves the list; a
  // board that answers again starts from zero. A timeout or a server error
  // is not counted: that board is still there.
  const MISSES_KEY = 'jg_board_misses';
  const MISSES_TO_DROP = 2;
  const boardKey = (c) => c.board + ':' + String(c.token).toLowerCase() + (c.eu ? ':eu' : '');
  function dropMissing(companies, missing, misses) {
    const count = Object.assign({}, misses || {});
    const gone = new Set();
    const now = new Set((missing || []).map(boardKey));
    for (const c of companies || []) {
      const k = boardKey(c);
      if (now.has(k)) {
        count[k] = (count[k] || 0) + 1;
        if (count[k] >= MISSES_TO_DROP) { gone.add(k); delete count[k]; }
      } else delete count[k];
    }
    return { companies: (companies || []).filter((c) => !gone.has(boardKey(c))), misses: count, dropped: gone.size };
  }
  async function forgetMissing(missing) {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return 0;
    const store = await chrome.storage.local.get([COMPANIES_KEY, MISSES_KEY]);
    const r = dropMissing(Array.isArray(store[COMPANIES_KEY]) ? store[COMPANIES_KEY] : [], missing, store[MISSES_KEY]);
    await chrome.storage.local.set({ [COMPANIES_KEY]: r.companies, [MISSES_KEY]: r.misses });
    return r.dropped;
  }

  const api = { fetchCompanies, remoteMode, filterForForm, nextAt, merge, employersFrom, addKnownEmployers, dropMissing, forgetMissing, POOL };
  root.DailyJobFetch = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
