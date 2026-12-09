/**
 * Job Genie - Postings that are probably not a real opening
 *
 * The same title at the same employer, posted again and again under new
 * links for weeks, or open for months, is usually an evergreen listing
 * collecting CVs ("always hiring") or a role nobody is filling now. So is
 * a "general application" or "talent pool". They are not hidden, only
 * ranked after the real openings, so the jobs that will read your
 * application come first.
 *
 * Remembered from what Autopilot sees on the boards each run (title,
 * employer, link, first and last seen). Nothing else is kept.
 *
 * globalThis.GhostJobs = { record, why, KEY }
 */
(function (root) {
  'use strict';
  const KEY = 'jg_job_sightings';
  const DAY = 86400000;
  const KEEP_DAYS = 180;
  const MAX = 4000;
  const POOL = /\b(?:general application|open application|speculative application|talent (?:pool|community|network)|future (?:opportunities|openings|roles)|expression of interest|always (?:hiring|looking)|join our talent|evergreen|pipeline role)\b/i;

  const norm = (s) => String(s || '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  const keyOf = (j) => norm(j.company) + '|' + norm(j.title);
  const linkOf = (u) => String(u || '').split(/[?#]/)[0].toLowerCase();

  /** Adds this run's jobs to the history; returns the new history. */
  function record(history, jobs, now) {
    const h = Object.assign({}, history || {});
    const t = Number(now) || Date.now();
    for (const j of jobs || []) {
      if (!j || !j.title || !j.company) continue;
      const k = keyOf(j);
      const e = h[k] || { first: t, last: t, links: [] };
      e.last = t;
      const l = linkOf(j.url);
      if (l && e.links.indexOf(l) === -1) e.links = e.links.concat(l).slice(-6);
      h[k] = e;
    }
    // Forget what has not been seen for half a year; keep the newest.
    const keys = Object.keys(h).filter((k) => t - h[k].last < KEEP_DAYS * DAY).sort((a, b) => h[b].last - h[a].last).slice(0, MAX);
    const out = {};
    for (const k of keys) out[k] = h[k];
    return out;
  }

  /** Why this posting is probably not a real opening now, or ''. */
  function why(job, history, now) {
    const t = Number(now) || Date.now();
    if (POOL.test(String((job && job.title) || ''))) return 'a talent pool or general application, not a vacancy';
    const posted = Date.parse((job && job.postedAt) || '');
    if (posted && t - posted > 60 * DAY) return 'posted over two months ago';
    const e = (history || {})[keyOf(job || {})];
    if (!e) return '';
    const days = Math.floor((t - e.first) / DAY);
    if (e.links.length >= 3 && days >= 21) return 'reposted ' + e.links.length + ' times in ' + days + ' days';
    if (days >= 60) return 'open for ' + days + ' days';
    return '';
  }

  const api = { record, why, keyOf, KEY };
  root.GhostJobs = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
