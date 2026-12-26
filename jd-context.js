/**
 * Job Genie - Job context that survives the Apply navigation
 *
 * WHY THIS EXISTS
 *   Most ATS are two pages, not one. The posting is shown at one URL; the
 *   "Apply" button navigates to a DIFFERENT page that holds the form. On
 *   that second page the description is gone, the company name is often
 *   gone, and the address written in the JD body is gone. Everything the
 *   extension does downstream reads the CURRENT page:
 *
 *     keyword extraction   needs the description  -> nothing to extract
 *     tailoring            needs the description  -> nothing to tailor to
 *     the contact address  needs the JD body      -> no address found
 *     the follow-up email  needs company + title  -> addressed to nobody
 *
 *   Worse than failing, it overwrote: ats_lastJob was replaced on every
 *   detection, so arriving at the apply page destroyed the context
 *   captured on the posting a second earlier.
 *
 *   This keeps the posting, keyed so the apply page can find it again,
 *   and refuses to let a thinner reading of the same job replace a richer
 *   one. Nothing here is guesswork: a context is only ever reused for a
 *   page that resolves to the SAME posting.
 *
 * HOW A PAGE IS MATCHED BACK TO ITS POSTING, strongest signal first
 *   1. requisition id   the id in both URLs is the same posting, whatever
 *                       the paths look like
 *   2. tab lineage      the user pressed Apply in this tab moments ago
 *   3. path lineage     /jobs/123/apply sits under /jobs/123
 *
 *   window.JDContext
 */
(function (global) {
  'use strict';

  const KEY = 'jd_context_v1';
  const TTL_MS = 12 * 60 * 60 * 1000;   // a session's worth of applying
  const MAX_ENTRIES = 40;
  // A tab that navigated within this window is the same journey. Longer
  // than a page load, far shorter than "some other job later on".
  const TAB_LINEAGE_MS = 45 * 60 * 1000;

  // URL segments that mean "this is the apply step of the posting above",
  // across every supported ATS. Stripping them is what makes the posting
  // page and the application page resolve to the same key.
  const APPLY_TAIL = new RegExp(
    '(?:^|/)(?:' + [
      'apply', 'apply-now', 'applynow', 'application', 'applications',
      'submit', 'submission', 'candidate', 'candidates', 'register',
      'registration', 'login', 'signin', 'sign-in', 'signup', 'sign-up',
      'create-account', 'createaccount', 'new', 'start', 'form', 'step',
    ].join('|') + ')(?:/|$)', 'i');

  // The same set, used to recognise an application page from its URL.
  const APPLY_URL = /(?:\/|[?&#])(apply|application|applications|candidate|submit|register|signup|sign-up|createaccount|create-account|job_app)(?:\b|_|\/|=|\?)/i;

  function _ap() {
    try { return global.ATSPlatforms || (typeof ATSPlatforms !== 'undefined' ? ATSPlatforms : null); }
    catch (e) { return null; }
  }

  function _host(url) {
    try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); }
    catch (e) { return ''; }
  }

  /** The registrable-ish domain, so jobs.x.com and careers.x.com match. */
  function _domain(host) {
    const parts = String(host || '').split('.');
    if (parts.length <= 2) return host;
    // Two-label public suffixes that would otherwise collapse to the
    // suffix itself (co.uk, com.au...).
    const last2 = parts.slice(-2).join('.');
    if (/^(co|com|org|net|ac|gov)\.[a-z]{2}$/.test(last2)) return parts.slice(-3).join('.');
    return last2;
  }

  /** Path with the apply/login/step tail removed, repeatedly. */
  function _basePath(pathname) {
    let p = String(pathname || '/').replace(/\/+$/, '') || '/';
    for (let i = 0; i < 4; i++) {
      const stripped = p.replace(new RegExp('/(?:' + [
        'apply', 'apply-now', 'applynow', 'application', 'applications',
        'submit', 'submission', 'candidate', 'candidates', 'register',
        'registration', 'login', 'signin', 'sign-in', 'signup', 'sign-up',
        'create-account', 'createaccount', 'new', 'start', 'form',
        'step\\d*', 'c',
      ].join('|') + ')$', 'i'), '');
      if (stripped === p) break;
      p = stripped || '/';
    }
    return p || '/';
  }

  /**
   * A stable identity for the POSTING behind a URL.
   * Requisition id when the URL carries one -- that is the same string on
   * the posting and on its apply page even when the paths diverge
   * completely -- otherwise the domain plus the de-applied path.
   */
  function keyFor(url) {
    const u = String(url || '');
    const AP = _ap();
    let id = '';
    try { id = (AP && AP.jobIdFromUrl && AP.jobIdFromUrl(u)) || ''; } catch (e) {}
    const host = _host(u);
    if (id) return 'id:' + _domain(host) + ':' + String(id).toLowerCase();
    let path = '/';
    try { path = new URL(u).pathname; } catch (e) {}
    return 'path:' + _domain(host) + ':' + _basePath(path).toLowerCase();
  }

  /** Does this page look like the application step rather than the posting? */
  function isApplicationPage(doc, url) {
    const d = doc || (typeof document !== 'undefined' ? document : null);
    const u = String(url || (d && d.location && d.location.href) || '');
    if (APPLY_URL.test(u)) return true;
    if (!d) return false;
    try {
      // A form-heavy page with no description is an application page even
      // when the URL says nothing (Workday, iCIMS and SuccessFactors all
      // do this inside a single-page flow).
      const fields = d.querySelectorAll('input:not([type=hidden]):not([type=submit]), select, textarea').length;
      const files = d.querySelectorAll('input[type=file]').length;
      return (fields >= 6 || files >= 1) && _descLength(d) < 400;
    } catch (e) { return false; }
  }

  function _descLength(d) {
    const AP = _ap();
    let best = 0;
    try {
      const sels = (AP && AP.allDescriptionSelectors && AP.allDescriptionSelectors()) || ['main', 'article'];
      for (const s of sels) {
        try {
          const el = d.querySelector(s);
          if (el) best = Math.max(best, (el.textContent || '').trim().length);
        } catch (e) {}
      }
    } catch (e) {}
    return best;
  }

  // ---- storage ---------------------------------------------------------
  function _read() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([KEY], (r) => {
          const list = (r && r[KEY]) || [];
          resolve(Array.isArray(list) ? list : []);
        });
      } catch (e) { resolve([]); }
    });
  }

  function _write(list) {
    return new Promise((resolve) => {
      try { chrome.storage.local.set({ [KEY]: list }, () => resolve(true)); }
      catch (e) { resolve(false); }
    });
  }

  function _fresh(list) {
    const now = Date.now();
    return list.filter((e) => e && e.at && (now - e.at) < TTL_MS);
  }

  /**
   * A "description" that is really the page's cookie or privacy notice.
   * Workday sign-in pages (McKesson) hold no posting, and reading their
   * body captured 8,000 characters of cookie policy; being longer than the
   * real posting, it won the merge and the CV was tailored to "Marketo,
   * ClickTale, user experience, statistics" for a Java role.
   */
  function isNoise(text) {
    const s = String(text || '').toLowerCase();
    if (s.length < 200) return false;
    const notice = (s.match(/cookie|privacy|consent|tracking technolog|personal data|opt[ -]out/g) || []).length;
    const job = (s.match(/responsibilit|requirement|qualification|experience (?:with|in)|years of|you will|you'll|what you|skills|degree|we are seeking|the role/g) || []).length;
    return notice >= 5 && notice > job * 2;
  }

  /** How much a captured job is actually worth, for the no-downgrade rule. */
  function richness(job) {
    if (!job) return 0;
    let n = 0;
    if (!isNoise(job.description)) n += Math.min(String(job.description || '').length, 6000) / 100;
    if (job.title) n += 5;
    if (job.company) n += 5;
    if (job.location) n += 2;
    if ((job.emails || []).length) n += 8;
    if ((job.keywords || []).length) n += 4;
    return n;
  }

  /**
   * Remember a posting. A thinner reading of the SAME posting never
   * replaces a richer one -- that rule is the whole point, because the
   * apply page is always the thinner reading.
   */
  async function capture(job, opts) {
    const o = opts || {};
    const url = o.url || (job && job.url) || '';
    if (!url) return null;
    const key = keyFor(url);
    const entry = {
      key,
      url,
      host: _host(url),
      tabId: (o.tabId === undefined || o.tabId === null) ? null : o.tabId,
      at: Date.now(),
      job: Object.assign({}, job, { url: (job && job.url) || url }),
    };
    // Never remember a cookie notice as the posting, nor a page heading
    // ("Forgot Password", "Sign In") as its title.
    if (isNoise(entry.job.description)) entry.job.description = '';
    // An embedded application form (Greenhouse /embed/job_app on the
    // employer's own careers site) is not the posting: its text is field
    // labels and a country list. Storing it would hand the tailoring a
    // form as the job description.
    try {
      const AP = _ap();
      if (entry.job.description && AP && typeof AP.looksLikeApplicationForm === 'function'
          && AP.looksLikeApplicationForm(entry.job.description)) entry.job.description = '';
    } catch (e) {}
    if (!_usable(entry.job.title)) entry.job.title = '';
    const list = _fresh(await _read());
    const i = list.findIndex((e) => e.key === key);
    if (i !== -1) {
      const existing = list[i];
      // ...unless it is another job altogether, which is replaced.
      if (!entry.job._fromAd && richness(existing.job) > richness(entry.job) && !_namesAnotherJob(entry.job, existing.job)) {
        // Keep the richer capture, but let it follow the user's tab and
        // stay alive so the lineage match still finds it.
        existing.at = Date.now();
        if (entry.tabId !== null) existing.tabId = entry.tabId;
        await _write(list);
        return existing.job;
      }
      list.splice(i, 1);
    }
    list.unshift(entry);
    await _write(list.slice(0, MAX_ENTRIES));
    return entry.job;
  }

  /**
   * The posting behind this URL, if we have seen it.
   * Never returns a context belonging to a different employer: every path
   * requires either the same requisition id, the same tab within the
   * lineage window, or the same domain.
   */
  // True when the page's own reading names a job that is plainly not the
  // remembered one: a real title sharing no word with it.
  const _WORDS = (v) => new Set(String(v || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/)
    .filter((w) => w.length > 2 && !/^(?:senior|junior|lead|staff|principal|the|and|for|with|remote|hybrid)$/.test(w)));
  function _namesAnotherJob(fresh, remembered) {
    const f = fresh || {}, r = remembered || {};
    const ft = _usable(f.title), rt = _usable(r.title);
    if (ft && rt) {
      const a = _WORDS(ft), b = _WORDS(rt);
      if (a.size && b.size && ![...a].some((w) => b.has(w))) return true;
    }
    // The company alone never decides: a form page often guesses it from
    // the ATS hostname ("Paylocity"), which is exactly the handoff this
    // lineage exists for.
    return false;
  }

  // The posting a URL names on its own, when it does: a Workday job slug
  // (…/job/Dublin/Capacity-Planning-Engineer_R0077026/apply/…) or a
  // requisition id the platform table reads from the address.
  function _jobRef(url) {
    let u;
    try { u = new URL(String(url || '')); } catch (e) { return ''; }
    if (/\.myworkdayjobs\.com$|\.myworkdaysite\.com$/i.test(u.hostname)) {
      const seg = u.pathname.split('/').filter(Boolean);
      const at = seg.findIndex((x) => x === 'job' || x === 'details');
      if (at >= 0) {
        const stop = seg.findIndex((x, i) => i > at && /^(apply|applyManually|autofillWithResume|useMyLastApplication|login|createAccount|signin)$/i.test(x));
        const own = seg.slice(at + 1, stop > 0 ? stop : seg.length);
        if (own.length) return (u.hostname.split('.')[0] + '|' + decodeURIComponent(own[own.length - 1])).toLowerCase();
      }
    }
    try { const AP = _ap(); const id = AP && AP.jobIdFromUrl && AP.jobIdFromUrl(u.href); if (id) return (_domain(u.hostname) + '|' + id).toLowerCase(); } catch (e) {}
    return '';
  }

  async function recall(url, opts) {
    const o = opts || {};
    const list = _fresh(await _read());
    if (!list.length) return null;
    const key = keyFor(url);
    const dom = _domain(_host(url));

    // 1. the same posting, by key (requisition id, or de-applied path)
    // An entry for this exact page that holds no real description (a
    // sign-in step whose only text was a cookie notice) must not hide the
    // posting the same tab or path came from; it is kept as a last resort.
    const exact = list.find((e) => e.key === key);
    const hasDesc = (e) => String((e.job || {}).description || '').length >= 200 && !isNoise(e.job.description);
    // ...nor one whose title is a page heading ("Forgot Password", AVEVA
    // 6 Dec 2026): it named the job "Forgot Password @ Aveva".
    if (exact && hasDesc(exact) && _usable(exact.job.title)) return Object.assign({}, exact.job, { _via: 'key' });
    const others = exact ? list.filter((e) => e !== exact) : list;

    // 1b. a sign-in page names the page it sends you back to: Workday's
    // /login?redirect=/en-US/X/job/Y/apply/applyManually is that posting.
    if (!o._viaRedirect) {
      try {
        const u = new URL(url);
        const red = u.searchParams.get('redirect') || u.searchParams.get('returnUrl') || u.searchParams.get('return_to') || '';
        if (/^\/[^/]/.test(red)) {
          const back = await recall(u.origin + red, Object.assign({}, o, { _viaRedirect: true }));
          if (back && _usable(back.title)) return Object.assign({}, back, { _via: 'redirect' });
        }
      } catch (e) {}
    }

    // 2. the same tab, recently -- but ONLY on an application page.
    //
    // Tab lineage exists for one situation: a careers site handing off to
    // an ATS on another domain, where nothing in the URL connects the two.
    // Applied to any same-tab navigation it is actively wrong -- browsing
    // from job A to job B in one tab made B inherit A's description and,
    // worse, A's contact address. An email about job B would have gone to
    // company A's recruiter.
    //
    // A page that carries its own posting needs no lineage; only a form
    // page does. That is the whole and only case.
    if (o.isApplicationPage && o.tabId !== undefined && o.tabId !== null) {
      const now = Date.now();
      const sameTab = others.find((e) => e.tabId === o.tabId && (now - e.at) < TAB_LINEAGE_MS);
      // ...and never when the form names ANOTHER job (Fenergo, 13 Dec 2026:
      // the Workable form in the tab that had just held Fin's Greenhouse
      // posting came back as "Senior Forward Deployed Engineer at Fin", so
      // its CV, follow-up and recipient would all have been Fin's).
      // ...nor when this address names its own posting and the tab's last
      // one was a different posting (eBay, 15 Dec 2026: LazyApply runs every
      // job in one tab; eBay's form, headed "Sign In", came back as
      // Salesforce's "Software Engineer, AI Agent Platform", and that CV and
      // letter went onto eBay's form).
      const refHere = _jobRef(url), refThen = sameTab ? _jobRef(sameTab.url) : '';
      const otherPosting = !!(refHere && refThen && refHere !== refThen);
      if (sameTab && !otherPosting && !_namesAnotherJob(o.fresh, sameTab.job)) return Object.assign({}, sameTab.job, { _via: 'tab' });
    }

    // 3. path lineage on the same domain: /jobs/123/apply under /jobs/123
    let path = '/';
    try { path = new URL(url).pathname.toLowerCase(); } catch (e) {}
    const under = others.filter((e) => {
      if (_domain(e.host) !== dom) return false;
      let p = '';
      try { p = new URL(e.url).pathname.toLowerCase().replace(/\/+$/, ''); } catch (e2) { return false; }
      if (!p || p === '/') return false;
      // The prefix must end on a path SEGMENT boundary. A bare
      // startsWith makes /jobs/1234 a child of /jobs/123, so two unrelated
      // postings whose ids share a prefix contaminate each other.
      if (path === p) return true;
      return path.indexOf(p + '/') === 0;
    });
    if (under.length) {
      under.sort((a, b) => (b.at - a.at));
      return Object.assign({}, under[0].job, { _via: 'path' });
    }
    if (exact) return Object.assign({}, exact.job, { _via: 'key' });
    return null;
  }

  /**
   * The page's own reading, completed from the remembered posting.
   * The live page always wins where it actually has something; the
   * context only ever fills gaps. That ordering is what stops a stale
   * context from renaming the job the user is looking at.
   */
  // What an application page calls itself. These are page furniture, not
  // job data -- "Apply" is the <h1> of half the forms on the internet --
  // and letting one win puts "Apply" in the tailored CV and in the
  // subject line of the email to the recruiter.
  const PAGE_LABEL = new RegExp('^(?:' + [
    'apply', 'apply now', 'application', 'application form', 'apply for this job',
    'submit', 'submit application', 'career', 'careers', 'job', 'jobs',
    'login', 'log in', 'sign in', 'signin', 'sign up', 'signup', 'register',
    'create account', 'candidate portal', 'thank you', 'home', 'untitled',
    // Workday's account and step headings (AVEVA, 6 Dec 2026: the letter
    // read "I am applying for the Forgot Password role at Aveva").
    'forgot (?:your )?password\\??', 'reset (?:your )?password', 'password reset', 'change password',
    'create (?:an )?account', 'sign in to apply', 'my account', 'account', 'welcome back', 'welcome',
    'verify (?:your )?(?:email|account)', 'email verification', 'verification', 'two-step verification',
    'my information', 'my experience', 'application questions', 'voluntary disclosures', 'self[- ]identify',
    'review', 'review and submit', 'start your application', 'autofill with resume', 'apply manually',
  ].join('|') + ')$', 'i');

  function _usable(v) {
    const s = String(v || '').trim();
    return (s && !PAGE_LABEL.test(s)) ? s : '';
  }

  function merge(fresh, remembered, opts) {
    const o = opts || {};
    const f = fresh || {};
    const r = remembered || {};
    if (!remembered) return f;
    // A page that names another job keeps its own reading whole. A stale
    // entry (Fenergo, 13 Dec 2026: Fin's title stored under the Workable
    // form's own address) must never rename the job on screen.
    if (_namesAnotherJob(f, r)) return Object.assign({}, f);
    const out = Object.assign({}, r, f);

    // On the application page the remembered posting is the authority for
    // the job's identity: the form page's own title is "Apply" and its
    // company is guessed from a hostname like recruiting.paylocity.com.
    // On a posting page the live page wins, as it should.
    // A page whose own heading is furniture ("Forgot Password") is no
    // posting either: the remembered job names it, company included.
    const furniture = !!String(f.title || '').trim() && PAGE_LABEL.test(String(f.title).trim());
    // Read from the ad's own page just now (Paylocity): that reading stands,
    // whatever an earlier one of the form remembered.
    const preferRemembered = !f._fromAd && (!!o.isApplicationPage || furniture);
    const pick = (a, b) => {
      const A = _usable(a), B = _usable(b);
      return preferRemembered ? (B || A || '') : (A || B || '');
    };
    out.title = pick(f.title, r.title);
    out.company = pick(f.company, r.company);
    out.location = pick(f.location, r.location);
    // The description is the field this whole module exists for: take
    // whichever is genuinely longer, since an apply page often carries a
    // one-line summary that would otherwise win by being non-empty.
    // A cookie or privacy notice is never the description, however long.
    const fd = isNoise(f.description) ? '' : String(f.description || '');
    const rd = isNoise(r.description) ? '' : String(r.description || '');
    out.description = (f._fromAd && fd) || fd.length >= rd.length ? fd : rd;
    if (!(f.emails || []).length && (r.emails || []).length) out.emails = r.emails;
    if (!(f.keywords || []).length && (r.keywords || []).length) out.keywords = r.keywords;
    out.url = f.url || r.url;
    out._restoredFrom = r.url && r.url !== out.url ? r.url : undefined;
    out._via = r._via;
    return out;
  }

  /**
   * The one call the rest of the extension needs: given what this page
   * yields, return the best available picture of the job, and remember it.
   */
  async function reconcile(fresh, opts) {
    const o = opts || {};
    const url = o.url || (fresh && fresh.url) || '';
    // Decided FIRST, because recall needs it too: tab lineage is only
    // legitimate on a page that carries no posting of its own.
    //
    // URL-only unless the caller hands us the PAGE's document. The popup
    // calls this, and its ambient `document` is the popup's own DOM --
    // inspecting that would answer a question about the wrong page.
    const onApply = (o.isApplicationPage !== undefined)
      ? o.isApplicationPage
      : (o.doc ? isApplicationPage(o.doc, url) : APPLY_URL.test(url));
    const remembered = await recall(url, Object.assign({}, o, { isApplicationPage: onApply, fresh: fresh || {} }));
    const merged = merge(fresh, remembered, { isApplicationPage: onApply });
    if (url) await capture(merged, { url, tabId: o.tabId });
    return merged;
  }

  async function all() { return _fresh(await _read()); }
  function clear() { return _write([]); }

  global.JDContext = {
    keyFor, isApplicationPage, isNoise, capture, recall, merge, reconcile, richness, all, clear,
    KEY, TTL_MS, TAB_LINEAGE_MS, APPLY_TAIL,
    _basePath, _domain,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.JDContext;
})(typeof window !== 'undefined' ? window : globalThis);
