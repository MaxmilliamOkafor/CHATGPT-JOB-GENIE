// WHICH JOB IS THIS PAGE?
//
// One answer for every part of the extension, so a CV made for one
// posting is never attached to another (13 Nov). A page's address alone
// is not the job: the posting and its application form are often two
// addresses for one job ("/jobs/123" and "/jobs/123/apply"), and the same
// Greenhouse job appears as a board page, an embedded form and a company
// careers page carrying ?gh_jid=. So:
//   - Greenhouse: the job id, wherever it appears ("gh:8129702");
//   - elsewhere: the address without its "/apply..." or "/application..."
//     tail and without query parameters, keeping only the ones that name
//     a job (jobId, token, req and the like).
// Two addresses with the same key are one job; a different key is a
// different job, and anything tailored for the old one is dropped.
(function (root) {
  'use strict';

  const JOB_PARAMS = ['gh_jid', 'token', 'jobid', 'job_id', 'jid', 'jk', 'job', 'id', 'req', 'reqid',
    'requisitionid', 'jobreqid', 'postingid', 'positionid', 'vacancyid', 'opening'];

  function of(url) {
    let u;
    try { u = new URL(String(url || ''), 'https://x.invalid'); } catch (e) { return String(url || '').split('#')[0]; }
    const host = u.hostname.toLowerCase();
    const params = new Map();
    u.searchParams.forEach((v, k) => params.set(k.toLowerCase(), v));

    // Greenhouse job ids are unique across boards.
    const gh = params.get('gh_jid')
      || (/greenhouse\.io$/.test(host) && /\/embed\/job_app/.test(u.pathname) ? params.get('token') : '')
      || (/greenhouse\.io$/.test(host) ? (u.pathname.match(/\/jobs\/(\d{4,})/) || [])[1] : '');
    if (gh && /^\d{4,}$/.test(gh)) return 'gh:' + gh;

    let path = u.pathname.toLowerCase()
      .replace(/\/(?:apply|application|applications|applynow|apply-now)(?:\/.*)?$/, '')
      .replace(/\/+$/, '');
    const kept = JOB_PARAMS.filter((k) => params.has(k) && params.get(k)).map((k) => k + '=' + params.get(k));
    return host + path + (kept.length ? '?' + kept.join('&') : '');
  }

  function same(a, b) { return of(a) === of(b); }

  const api = { of, same };
  root.JobKey = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
