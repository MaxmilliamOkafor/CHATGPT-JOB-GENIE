/**
 * Job Genie - Euro Top Tech jobs, through your website
 *
 * Your website keeps the newest postings from your Euro Top Tech member
 * board (up to 2,500 from the past 3 or 7 days, private to your account),
 * and holds the API key as a server secret. The extension never sees the
 * key: it asks your website, with your Job Genie sign-in, to refresh what
 * is kept, reads it, and asks for a posting's apply link only when you
 * send that job to Bulk Apply, because each link counts against your daily
 * apply limit.
 *
 * globalThis.EuroTopTech / module.exports
 */
(function (root) {
  'use strict';
  const SUPABASE_URL = 'https://wntpldomgjutwufphnpg.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndudHBsZG9tZ2p1dHd1ZnBobnBnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjY2MDY0NDAsImV4cCI6MjA4MjE4MjQ0MH0.vOXBQIg6jghsAby2MA1GfE-MNTRZ9Ny1W2kfUHGUzNM';
  const FN = SUPABASE_URL + '/functions/v1/eurotoptech-jobs';
  const BOARD = 'Euro Top Tech';
  const TIMEOUT_MS = 60000;

  /** The 3 or 7 day window for the Daily Job Search time filter. */
  function daysFor(time) {
    return /^(?:1hour|4hours|8hours|12hours|24hours|48hours|72hours)$/.test(String(time || '')) ? 3 : 7;
  }

  /** One kept row as a Daily Job Search job. Its link is the posting's Euro Top Tech page. */
  function jobOf(r) {
    const id = Number(r && r.job_id);
    if (!Number.isInteger(id) || id <= 0) return null;
    const page = typeof r.job_page === 'string' && /^https:\/\/www\.eurotoptech\.com\//.test(r.job_page) ? r.job_page : '';
    return {
      board: BOARD,
      company: String(r.company || ''),
      title: String(r.title || ''),
      location: String(r.location || ''),
      department: '',
      remote: /remote/.test(String(r.workplace || '')),
      postedAt: r.posted_date || '',
      id: 'ett-' + id,
      ettJobId: id,
      url: page || 'https://www.eurotoptech.com/jobs?jobId=' + id,
      pay: String(r.pay || ''),
    };
  }

  async function session() {
    try { return (await chrome.storage.local.get(['ats_session'])).ats_session || null; } catch (e) { return null; }
  }

  async function timed(url, init, ms) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = setTimeout(() => { try { ctl && ctl.abort(); } catch (e) {} }, ms || TIMEOUT_MS);
    try { return await fetch(url, Object.assign({}, init, ctl ? { signal: ctl.signal } : {})); } finally { clearTimeout(t); }
  }

  async function callFn(s, body, ms) {
    const r = await timed(FN, {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }, ms);
    let data = null;
    try { data = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error((data && data.message) || ('Euro Top Tech through your website answered ' + r.status));
    return data || {};
  }

  /**
   * Refresh what your website keeps, then read it. Never throws: a problem
   * comes back as { jobs: [...what was kept], error } so the rest of the
   * fetch carries on.
   */
  async function fetchJobs(opts) {
    const o = opts || {};
    const s = await session();
    if (!s || !s.access_token || !s.user) return { jobs: [], error: 'sign in to Job Genie to include Euro Top Tech' };
    const days = o.days === 3 ? 3 : 7;
    let error = '';
    try { await callFn(s, { action: 'sync', days }, TIMEOUT_MS * 2); } catch (e) { error = e.message; }
    try {
      const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
      const url = SUPABASE_URL + '/rest/v1/ett_postings?select=job_id,title,company,location,country,workplace,seniority,posted_date,pay,job_page'
        + '&posted_date=gte.' + since + '&order=posted_date.desc&limit=2500';
      const r = await timed(url, { headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + s.access_token, Accept: 'application/json' } });
      if (r.status === 401) return { jobs: [], error: 'your Job Genie sign-in has expired; open Job Genie to sign in again' };
      if (!r.ok) return { jobs: [], error: error || ('your website answered ' + r.status) };
      const rows = await r.json();
      return { jobs: (Array.isArray(rows) ? rows : []).map(jobOf).filter(Boolean), error: error || null };
    } catch (e) {
      return { jobs: [], error: error || 'your website did not answer' };
    }
  }

  /** The apply link for one posting: asked for only when you send it on. */
  async function applyLink(jobId) {
    const s = await session();
    if (!s || !s.access_token) throw new Error('sign in to Job Genie first');
    const d = await callFn(s, { action: 'apply', jobId: Number(jobId) });
    if (!d.url || !/^https:\/\//.test(d.url)) throw new Error('Euro Top Tech gave no apply link for this posting');
    return d.url;
  }

  /**
   * Bulk Apply needs the employer's own application page: each Euro Top
   * Tech job you send has its link fetched now, one per job. A job whose
   * link cannot be had is left out and named.
   */
  async function resolveForBulk(rows) {
    const out = [], failed = [];
    for (const j of rows || []) {
      if (!j || !j.ettJobId) { out.push(j); continue; }
      try { out.push(Object.assign({}, j, { url: await applyLink(j.ettJobId) })); }
      catch (e) { failed.push((j.title || 'a job') + ' (' + e.message + ')'); }
    }
    return { rows: out, failed };
  }

  const api = { BOARD, daysFor, jobOf, fetchJobs, applyLink, resolveForBulk, FN };
  root.EuroTopTech = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
