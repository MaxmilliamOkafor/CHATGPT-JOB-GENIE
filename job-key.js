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

    // SMARTRECRUITERS ONE-CLICK FORM (Primark, 13 Dec 2026): ".../publication/
    // {uuid}", then "/screening", then "/success" are one job. The questions
    // page read as a new job and Job Genie started tailoring again.
    if (/(^|\.)smartrecruiters\.com$/.test(host)) {
      const oc = u.pathname.match(/^\/oneclick-ui\/company\/([^/]+)\/publication\/([0-9a-f-]{36})/i);
      if (oc) return 'sr:' + oc[1].toLowerCase() + '|' + oc[2].toLowerCase();
    }

    // Paylocity's ad (/Jobs/Details/<id>) and its form (/Jobs/Apply/<id>).
    if (/(^|\.)paylocity\.com$/.test(host)) {
      const pl = u.pathname.match(/^\/recruiting\/jobs\/(?:apply|details)\/(\d+)/i);
      if (pl) return 'pl:' + pl[1];
    }

    let path = u.pathname.toLowerCase()
      // Recruitee's form sits at /o/<job>/c/new (Hostaway, 26 Dec 2026).
      .replace(/^((?:\/[a-z]{2}(?:-[a-z]{2})?)?\/o\/[^/]+)\/c\/new\/?$/, '$1')
      .replace(/\/(?:apply|application|applications|applynow|apply-now)(?:\/.*)?$/, '')
      .replace(/\/+$/, '');
    const kept = JOB_PARAMS.filter((k) => params.has(k) && params.get(k)).map((k) => k + '=' + params.get(k));
    return host + path + (kept.length ? '?' + kept.join('&') : '');
  }

  function same(a, b) { return of(a) === of(b); }

  // THE TAB TITLE IS NOT THE ROLE (13 Nov). A Greenhouse embedded form has
  // no heading, so the role is read from the tab: "Job Application for
  // Account Executive, Product (Global Payouts - Hunter) at Stripe". That
  // whole string reached the CV, the letter, the file names and the
  // website's records. The wrapper goes and the employer after the LAST
  // " at " is the company. A " - " inside the role ("Global Payouts -
  // Hunter") is part of the role: only a site suffix after the employer
  // ("at Stripe | Greenhouse") is dropped. Returns null when the text is
  // not wrapped, so callers keep what they had.
  function unwrapTitle(raw) {
    const m = /^\s*(?:job\s+)?application\s+for\s+(?:the\s+)?(.+?)\s*$/i.exec(String(raw || ''));
    if (!m) return null;
    let title = m[1];
    let company = '';
    const at = title.toLowerCase().lastIndexOf(' at ');
    if (at > 0) {
      company = title.slice(at + 4).replace(/\s+[|–—-]\s+.*$/, '').trim();
      title = title.slice(0, at).trim();
    }
    return title ? { title, company } : null;
  }

  // A Workday site: one rule for the page, the popup and Bulk Apply.
  function isWorkday(url) {
    let host = '';
    try { host = new URL(String(url || ''), 'https://x.invalid').hostname.toLowerCase(); } catch (e) { return false; }
    return /(^|\.)(myworkdayjobs\.com|myworkdaysite\.com|workday\.com|workdayjobs\.com)$/.test(host);
  }

  // ONE WORKDAY JOB, ON EVERY PAGE OF ITS APPLICATION (6 Dec 2026).
  // The ad (…/job/Dublin/Analyst_R123), the form (…/Analyst_R123/apply/
  // applyManually), the sign-in and "/details/Analyst_R123" are the same
  // job: its key is the employer's Workday and the job's own slug.
  const WD_STOP = /^(apply|applyManually|autofillWithResume|useMyLastApplication|login|createAccount|signin)$/i;
  function workdayJobKey(url) {
    if (!isWorkday(url)) return '';
    let u;
    try { u = new URL(String(url)); } catch (e) { return ''; }
    const seg = u.pathname.split('/').filter(Boolean);
    const at = seg.findIndex((x) => x === 'job' || x === 'details');
    if (at < 0) return '';
    const cut = seg.findIndex((x, i) => i > at && WD_STOP.test(x));
    const own = seg.slice(at + 1, cut > 0 ? cut : seg.length);
    const slug = own.length ? own[own.length - 1] : '';
    return slug ? (u.hostname.split('.')[0] + '|' + decodeURIComponent(slug)).toLowerCase() : '';
  }

  // THE TAILORED CV AND LETTER FOR EACH WORKDAY JOB. Tailored on the ad,
  // they are needed pages later, at My Experience, after Apply, the
  // sign-in and My Information. Kept against the job for a day (the last
  // five jobs), so the upload step finds them whoever drives the form:
  // you, page autofill or Apply for me.
  const WD_DOCS = 'jg_wd_docs';
  const WD_TTL = 24 * 3600 * 1000;
  const store = () => (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) || null;
  async function saveWorkdayDocs(url, docs) {
    const key = workdayJobKey(url), st = store();
    if (!key || !st || !docs) return false;
    try {
      const all = (await st.get([WD_DOCS]))[WD_DOCS] || {};
      all[key] = Object.assign({}, docs, { at: Date.now() });
      // The job just saved always stays, then the most recent others.
      const keep = [key].concat(Object.keys(all).filter((k) => k !== key).sort((a, b) => (all[b].at || 0) - (all[a].at || 0))).slice(0, 5);
      const out = {};
      for (const k of keep) if (Date.now() - (all[k].at || 0) < WD_TTL) out[k] = all[k];
      await st.set({ [WD_DOCS]: out });
      return true;
    } catch (e) { return false; }
  }
  async function workdayDocsFor(url) {
    const key = workdayJobKey(url), st = store();
    if (!key || !st) return null;
    try {
      const d = ((await st.get([WD_DOCS]))[WD_DOCS] || {})[key];
      return d && Date.now() - (d.at || 0) < WD_TTL ? d : null;
    } catch (e) { return null; }
  }

  const api = { of, same, unwrapTitle, isWorkday, workdayJobKey, saveWorkdayDocs, workdayDocsFor };
  root.JobKey = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
