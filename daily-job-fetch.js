/**
 * Job Genie - Asking the boards for every company you follow
 *
 * Shared by the Daily Job Search page (the Fetch button) and the
 * background worker (the morning fetch), so both ask the same way and
 * filter the same way.
 *
 * A small pool rather than all at once: these are open endpoints offered
 * for free, and firing fifty parallel requests at them is the behaviour
 * that gets such endpoints closed. Four is quick and still polite.
 *
 * globalThis.DailyJobFetch / module.exports
 */
(function (root) {
  'use strict';
  const POOL = 4;
  const A = () => root.JobBoardApi;
  const D = () => root.DailyJobSearch;

  async function fetchCompanies(companies, opts) {
    const o = opts || {};
    const doFetch = o.fetch || ((u, init) => fetch(u, init));
    const api = A();
    const list = Array.isArray(companies) ? companies.slice() : [];
    const all = [], failed = [];
    let unreadable = 0, done = 0;
    const total = list.length;
    async function worker() {
      for (;;) {
        const c = list.shift();
        if (!c) return;
        try {
          const res = await doFetch(api.apiUrlFor(c.board, c.token), { headers: { Accept: 'application/json' }, credentials: 'omit' });
          if (!res.ok) failed.push(c.token + ' (' + res.status + ')');
          else {
            const parsed = api.parseJobs(c.board, await res.json(), c.token);
            all.push.apply(all, parsed.jobs);
            unreadable += parsed.skipped;
          }
        } catch (e) {
          failed.push(c.token);
        }
        done++;
        if (typeof o.onProgress === 'function') { try { o.onProgress(done, total); } catch (e) {} }
      }
    }
    await Promise.all(Array.from({ length: Math.min(o.pool || POOL, total) }, worker));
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
