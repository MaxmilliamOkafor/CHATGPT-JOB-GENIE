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
    const all = [], failed = [];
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
        const c = queue.shift();
        if (!c) return;
        try {
          const { res, body } = await timed(api.apiUrlFor(c.board, c.token));
          if (!res.ok) failed.push(c.token + ' (' + res.status + ')');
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
    return { all, failed, unreadable };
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

  const api = { fetchCompanies, remoteMode, filterForForm, nextAt, merge, POOL };
  root.DailyJobFetch = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
