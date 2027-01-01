/**
 * Job Genie - Bulk Apply queue
 *
 * The rules of the queue, with no browser in them, so the dashboard, the
 * background worker and the tests all read the same ones:
 *
 *   - one spelling per posting, so the same job pasted twice is queued once
 *   - a posting already applied to is not queued again unless asked
 *   - every finished job says what happened and why, in words
 *
 * The background worker is the only writer. The dashboard sends it
 * requests and redraws from storage.
 *
 * window.BulkQueue / module.exports / self.BulkQueue
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'jg_bulk_v2';
  const JOB_TIMEOUT_MS = 6 * 60 * 1000;   // an AI tailoring run with retries fits well inside this
  const GAP_MS = 4000;                    // pause between jobs

  const STATUS = {
    queued: 'Waiting',
    running: 'Working',
    submitted: 'Submitted',
    ready: 'Ready to submit',
    'needs-you': 'Needs you',
    failed: 'Failed',
    skipped: 'Skipped',
  };
  const FINISHED = new Set(['submitted', 'ready', 'needs-you', 'failed', 'skipped']);

  // Tags the boards and job sites hang off shared links. The same posting
  // behind a different one is the same posting.
  const TRACKING = /^(?:gh_src|gh_jid_src|utm_[a-z_]+|ref|refid|referrer|source|src|lever-source(?:\[\])?|lever-origin|ashby_src|trk|trackingid|originalsubdomain|eblast|campaign|codes|iis|iisn|mode|fbclid|gclid|validitytoken|validity_token)$/i;

  function canonical(url) {
    let u;
    try { u = new URL(String(url || '').trim()); } catch (_) { return ''; }
    if (!/^https?:$/.test(u.protocol)) return '';
    u.protocol = 'https:';
    u.hash = '';
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, '');
    // LinkedIn shows one job under many URLs; the job id is the posting.
    if (/(^|\.)linkedin\.com$/.test(u.hostname)) {
      const id = u.searchParams.get('currentJobId') || (u.pathname.match(/\/jobs\/view\/(?:[^/]*?-)?(\d{6,})/) || [])[1];
      if (id) return 'https://linkedin.com/jobs/view/' + id;
    }
    for (const key of [...u.searchParams.keys()]) {
      if (TRACKING.test(key)) u.searchParams.delete(key);
    }
    u.searchParams.sort();
    let s = u.toString();
    if (s.endsWith('?')) s = s.slice(0, -1);
    return s.replace(/\/+(?=\?|$)/, '');
  }

  /** Every http(s) URL in pasted text, a CSV file or a list, in order. */
  function parseInput(text) {
    const out = [];
    const re = /https?:\/\/[^\s,;"'<>|]+/gi;
    let m;
    const s = String(text || '');
    while ((m = re.exec(s))) {
      const url = m[0].replace(/[).\]}>]+$/, '');
      if (canonical(url)) out.push(url);
    }
    return out;
  }

  // ── A CSV, READ BY ITS HEADERS ──────────────────────────────────────
  //
  // Exports carry several links a row: the job, the application, the
  // company's website, its LinkedIn page, its logo. Every link used to be
  // queued as a job (the dashboard) or only the first column was read (the
  // popup), so most rows failed. The job link is now found by its header,
  // with the title and company from theirs.
  function csvRows(text) {
    const rows = [];
    let row = [], cell = '', q = false;
    const t = String(text || '').replace(/^\uFEFF/, '');
    const delim = (t.split('\n')[0].match(/\t/g) || []).length > (t.split('\n')[0].match(/,/g) || []).length ? '\t'
      : (t.split('\n')[0].match(/;/g) || []).length > (t.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) {
        if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === delim) { row.push(cell.trim()); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && t[i + 1] === '\n') i++;
        row.push(cell.trim()); cell = '';
        if (row.some((x) => x)) rows.push(row);
        row = [];
      } else cell += c;
    }
    row.push(cell.trim());
    if (row.some((x) => x)) rows.push(row);
    return rows;
  }

  // The apply tools' own dashboards (LazyApply's app.lazyapply.com came
  // through as a "job"), mail, documents and extension stores are never
  // a posting either.
  const NOT_A_JOB_LINK = /\.(?:png|jpe?g|gif|svg|webp|ico|css|js)(?:[?#]|$)|linkedin\.com\/(?:company|school|in)\/|glassdoor\.[a-z.]+\/(?:Overview|Reviews)|crunchbase\.com|facebook\.com|twitter\.com|x\.com\/|instagram\.com|youtube\.com|logo\.clearbit\.com|gravatar\.com|\/\/(?:[a-z0-9-]+\.)*(?:lazyapply\.com|apollo\.io|contactout\.com|hunter\.io|calendly\.com|mail\.google\.com|docs\.google\.com|drive\.google\.com|accounts\.google\.com|chromewebstore\.google\.com|chrome\.google\.com\/webstore|outlook\.(?:live|office)\.com)(?:[/:?#]|$)|^chrome(?:-extension)?:/i;
  const BOARD_ONLY = /(?:^|\.)(?:linkedin\.com|indeed\.[a-z.]+|glassdoor\.[a-z.]+|ziprecruiter\.com|jobright\.ai|simplify\.jobs|otta\.com|welcometothejungle\.com|wellfound\.com)$/i;

  /** Could this link be a job posting or its application? */
  function isJobLink(url) {
    let u;
    try { u = new URL(url); } catch (e) { return false; }
    if (!/^https?:$/.test(u.protocol) || NOT_A_JOB_LINK.test(url)) return false;
    // A bare homepage is never a posting.
    if ((u.pathname === '/' || !u.pathname) && !u.search) return false;
    return true;
  }

  function _host(url) { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }

  /** Jobs from pasted text or a CSV: [{ url, title, company }]. */
  function jobsFromText(text) {
    const s = String(text || '');
    const rows = csvRows(s);
    const head = rows[0] || [];
    const headerLike = rows.length >= 2 && head.filter((h) => h && !/^https?:\/\//i.test(h)).length >= Math.max(1, Math.ceil(head.length / 2));
    if (!headerLike) {
      return parseInput(s).filter(isJobLink).map((url) => ({ url }));
    }
    const H = head.map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
    const skipCol = (h) => /company (?:url|site|website|link|linkedin|page|domain)|website|homepage|domain|logo|image|avatar|icon|photo|linkedin (?:company|profile)|glassdoor|crunchbase|twitter|facebook|recruiter (?:url|linkedin|profile)|hiring manager (?:url|linkedin)|profile/.test(h);
    const rank = (h) => /apply|application/.test(h) ? 3 : /job (?:url|link|posting)|posting|listing|vacancy|position (?:url|link)|^url$|^link$|^href$|job$/.test(h) ? 2 : /url|link/.test(h) ? 1 : 0;
    const cols = H.map((h, i) => ({ i, r: skipCol(h) ? -1 : rank(h) })).filter((c) => c.r >= 0).sort((a, b) => b.r - a.r);
    const col = (re) => H.findIndex((h) => re.test(h));
    const tCol = col(/^(?:job )?title$|position|role$|job name|^job$/);
    const cCol = col(/^company(?: name)?$|employer|organi[sz]ation|^org$/);
    const out = [];
    for (const r of rows.slice(1)) {
      const cands = [];
      for (const c of cols) {
        const cell = r[c.i] || '';
        const m = cell.match(/https?:\/\/[^\s,;"'<>|]+/i);
        if (m) cands.push({ url: m[0].replace(/[).\]}>]+$/, ''), r: c.r });
      }
      // A header with no link column at all: any job-like link in the row.
      if (!cands.length) for (const cell of r) { const m = String(cell).match(/https?:\/\/[^\s,;"'<>|]+/i); if (m) cands.push({ url: m[0], r: 0 }); }
      const ok = cands.filter((c) => isJobLink(c.url) && canonical(c.url));
      if (!ok.length) continue;
      // The employer's own application beats a job board's copy of it: a
      // LinkedIn or Indeed link needs their login to apply.
      ok.sort((a, b) => (BOARD_ONLY.test(_host(a.url)) ? 1 : 0) - (BOARD_ONLY.test(_host(b.url)) ? 1 : 0) || b.r - a.r);
      out.push({ url: ok[0].url, title: tCol >= 0 ? (r[tCol] || '') : '', company: cCol >= 0 ? (r[cCol] || '') : '' });
    }
    return out;
  }

  function empty() {
    return { jobs: [], run: { state: 'idle', currentId: null, jobTabId: null, runnerTabId: null, windowId: null, startedAt: 0 }, seq: 0 };
  }

  function normalise(state) {
    const s = state && typeof state === 'object' ? state : {};
    const e = empty();
    return {
      // A queued link that is not a job (a tool's dashboard) is dropped
      // before it is ever opened.
      jobs: Array.isArray(s.jobs) ? s.jobs.filter((j) => j && j.url && !(j.status === 'queued' && NOT_A_JOB_LINK.test(String(j.url)))) : [],
      run: Object.assign(e.run, s.run || {}),
      seq: Number(s.seq) || 0,
    };
  }

  /**
   * What has already gone out, as canonical URL -> when.
   * Read from the popup's own history and from finished bulk jobs.
   */
  function appliedIndex(history, jobs) {
    const idx = {};
    for (const h of Array.isArray(history) ? history : []) {
      const k = h && h.tailored !== false && canonical(h.url);   // only opened: not applied to
      if (k) idx[k] = Math.max(idx[k] || 0, Number(h.timestamp) || 1);
    }
    for (const j of Array.isArray(jobs) ? jobs : []) {
      if (j && (j.status === 'submitted' || j.status === 'ready' || j.status === 'needs-you') && j.key) {
        idx[j.key] = Math.max(idx[j.key] || 0, Number(j.finishedAt) || 1);
      }
    }
    return idx;
  }

  function _date(ms) {
    try { return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); } catch (_) { return ''; }
  }

  /**
   * Add postings. items: URLs, or { url, title, company, source }.
   * A posting already in the queue is left alone. One already applied to
   * is added as Skipped with the date, so it is visible and can be run
   * anyway, rather than vanishing.
   */
  function addJobs(state, items, applied, now) {
    const s = normalise(state);
    const t = Number(now) || Date.now();
    const have = new Set(s.jobs.map((j) => j.key));
    const done = applied || {};
    let added = 0, duplicates = 0, already = 0;
    for (const raw of Array.isArray(items) ? items : []) {
      const it = typeof raw === 'string' ? { url: raw } : (raw || {});
      const key = canonical(it.url);
      if (!key || NOT_A_JOB_LINK.test(String(it.url))) continue;
      if (have.has(key)) { duplicates++; continue; }
      have.add(key);
      const job = {
        id: 'j' + (++s.seq),
        url: String(it.url).trim(),
        key,
        title: String(it.title || '').trim(),
        company: String(it.company || '').trim(),
        source: String(it.source || '').trim(),
        status: 'queued',
        reason: '',
        matchScore: null,
        missing: [],
        followup: null,
        addedAt: t,
      };
      if (done[key]) {
        job.status = 'skipped';
        job.reason = 'Already applied' + (done[key] > 1 ? ' on ' + _date(done[key]) : '') + '. Press Run anyway to do it again.';
        job.alreadyApplied = true;
        already++;
      } else {
        added++;
      }
      s.jobs.push(job);
    }
    return { state: s, added, duplicates, already };
  }

  function find(state, id) {
    return (state.jobs || []).find((j) => j.id === id) || null;
  }

  function next(state) {
    return (state.jobs || []).find((j) => j.status === 'queued') || null;
  }

  /**
   * What a finished run means, from what the runner saw.
   *
   * result: { ok, error, title, company, matchScore, missing[],
   *           attached: { cv, cover, cvMessage, coverMessage },
   *           form: { hasForm, complete, missing[] }, followup: { state, message } }
   */
  function classify(result) {
    const r = result || {};
    if (!r.ok) return { status: 'failed', reason: String(r.error || 'Tailoring did not finish.').slice(0, 240) };
    // Apply for me ran: its own account of the form is the answer.
    if (r.apply && r.apply.state) {
      const why = String(r.apply.reason || '').slice(0, 300);
      if (r.apply.state === 'submitted') return { status: 'submitted', reason: why || 'Submitted. The site confirmed your application.' };
      if (r.apply.state === 'already') return { status: 'skipped', reason: why || 'You have already applied to this job.' };
      if (r.apply.state === 'ready') return { status: 'ready', reason: why || 'Filled and checked on the final page. Review it and press Submit.' };
      if (r.apply.state === 'closed') return { status: 'skipped', reason: why || 'This posting is closed.' };
      if (r.apply.state === 'held') return { status: 'skipped', reason: why || 'Held back so this employer does not see too many applications from you.', held: true };
      return { status: 'needs-you', reason: why || 'Some steps are left for you on the tab.' };
    }
    const a = r.attached || {};
    const f = r.form || {};
    const reasons = [];
    if (!a.cv) {
      reasons.push(/no upload field|no response|timed out/i.test(a.cvMessage || '')
        ? 'CV not attached: this page has no upload field yet. Press Apply on the page, then Attach in the popup.'
        : 'CV not attached' + (a.cvMessage ? ': ' + a.cvMessage : '.'));
    } else if (a.cover === false && a.coverRequired) {
      reasons.push('Cover letter not attached' + (a.coverMessage ? ': ' + a.coverMessage : '.'));
    }
    if (f.hasForm && f.complete === false) {
      const miss = Array.isArray(f.missing) ? f.missing.filter(Boolean) : [];
      reasons.push(miss.length
        ? miss.length + ' required field' + (miss.length === 1 ? '' : 's') + ' to fill: ' + miss.slice(0, 4).join(', ') + (miss.length > 4 ? '...' : '')
        : 'Some required fields are still empty.');
    }
    if (reasons.length) return { status: 'needs-you', reason: reasons.join(' ') };
    return { status: 'ready', reason: 'Tailored, attached and filled. Review the tab and press Submit.' };
  }

  function start(state, id, now) {
    const s = normalise(state);
    const j = find(s, id);
    if (!j) return s;
    j.status = 'running';
    j.reason = 'Tailoring your CV and cover letter...';
    j.startedAt = Number(now) || Date.now();
    s.run.currentId = id;
    s.run.startedAt = j.startedAt;
    return s;
  }

  function finish(state, id, result, now) {
    const s = normalise(state);
    const j = find(s, id);
    if (!j) return s;
    const r = result || {};
    const c = r.status ? { status: r.status, reason: r.reason || '' } : classify(r);
    j.status = c.status;
    j.reason = c.reason;
    if (c.held) { j.held = true; j.alreadyApplied = true; } else delete j.held;
    j.finishedAt = Number(now) || Date.now();
    if (r.title && !j.title) j.title = String(r.title).slice(0, 160);
    if (r.company && !j.company) j.company = String(r.company).slice(0, 120);
    if (typeof r.matchScore === 'number' && isFinite(r.matchScore)) j.matchScore = Math.max(0, Math.min(100, Math.round(r.matchScore)));
    if (Array.isArray(r.missing)) j.missing = r.missing.map(String).filter(Boolean).slice(0, 30);
    if (r.followup) j.followup = { state: String(r.followup.state || ''), message: String(r.followup.message || '').slice(0, 240) };
    if (s.run.currentId === id) { s.run.currentId = null; s.run.startedAt = 0; }
    return s;
  }

  /** Put a job back in the line: Retry, Run anyway, or a stopped run. */
  function requeue(state, id) {
    const s = normalise(state);
    const j = find(s, id);
    if (!j || j.status === 'running' && s.run.currentId === id && s.run.state === 'running') return s;
    // Run anyway on a held job is your decision: the limit is not applied again.
    if (j.held) { j.override = true; delete j.held; }
    j.status = 'queued';
    j.reason = '';
    if (s.run.currentId === id) { s.run.currentId = null; s.run.startedAt = 0; }
    return s;
  }

  // ── NOT TOO MANY AT ONE EMPLOYER, NOT ALL OVER THE PLACE ─────────────
  // One company's recruiters see every application you send them, in one
  // list. Five jobs there reads as someone who will take anything; two
  // jobs in two different fields reads as someone who does not know what
  // they do. So, per employer and per 30 days: at most two applications,
  // both in the same field. A job well below your level (intern, graduate,
  // junior with years of experience behind you) is held too. Each hold
  // says why, and Run anyway goes ahead.
  const HOLD_DAYS = 30, PER_COMPANY = 2;
  function companyKey(name) {
    return String(name || '').toLowerCase().replace(/&/g, ' and ').replace(/\b(?:inc|ltd|limited|llc|plc|gmbh|corp|corporation|co|group|holdings|the)\b/g, ' ')
      .replace(/[^a-z0-9]+/g, '');
  }
  const EARLY = /\b(?:intern(?:ship)?s?|graduate|grad|new grad|entry[- ]level|junior|jr\.?|apprentice(?:ship)?|trainee|working student|placement|student)\b/i;

  // THE EMPLOYER, FROM THE LINK. A company name read off the page can be
  // blank, or "Grafana" on one page and "Grafana Labs" on the next, and a
  // blank name switched the limit off: 26 applications went to one
  // employer in a day. The job board names the employer in the link
  // itself (greenhouse.io/grafanalabs, jobs.lever.co/acme, the Workday
  // tenant), so that is read first and the name is the fallback.
  function employerOf(url, company) {
    let u = null;
    try { u = new URL(String(url || '')); } catch (e) {}
    if (u) {
      const host = u.hostname.toLowerCase(), seg = u.pathname.split('/').filter(Boolean);
      const forParam = u.searchParams.get('for');
      if (/(^|\.)greenhouse\.io$/.test(host)) {
        if (forParam) return 'gh:' + forParam.toLowerCase();
        if (seg[0] && !/^(embed|users|schedule)$/i.test(seg[0])) return 'gh:' + seg[0].toLowerCase();
      }
      if (/(^|\.)lever\.co$/.test(host) && seg[0]) return 'gh:' + seg[0].toLowerCase();
      if (/(^|\.)ashbyhq\.com$/.test(host) && seg[0]) return 'gh:' + seg[0].toLowerCase();
      if (/(^|\.)(smartrecruiters\.com|workable\.com|recruitee\.com|teamtailor\.com|pinpointhq\.com|personio\.(?:de|com))$/.test(host)) {
        const sub = host.split('.')[0];
        if (seg[0] && /^(jobs|apply|careers|www)$/.test(sub)) return 'gh:' + seg[0].toLowerCase();
        if (!/^(jobs|apply|careers|www)$/.test(sub)) return 'gh:' + sub;
      }
      const wd = host.match(/^([a-z0-9-]+)\.wd\d+\.myworkday(?:jobs|site)\.com$/);
      if (wd) return 'gh:' + wd[1];
    }
    const c = companyKey(company);
    return c ? 'gh:' + c : '';
  }

  function holdFor(job, jobs, opts) {
    const o = opts || {};
    const now = Number(o.now) || Date.now();
    const title = String(job && job.title || ''), company = companyKey(job && job.company);
    if (o.years >= 3 && EARLY.test(title)) return 'Held: "' + title + '" is well below your level, and applying reads as overqualified. Press Run anyway to apply.';
    const employer = employerOf(job && job.url, job && job.company);
    if (!employer) return '';
    const sameEmployer = (x) => {
      const e = employerOf(x.url, x.company);
      return (e && e === employer) || (company && companyKey(x.company) === company);
    };
    const key = canonical(job && job.url);
    // This posting's own earlier try (from its job page, or its sign-in
    // page) is never "the same role posted for another place".
    const earlier = (Array.isArray(jobs) ? jobs : []).filter((x) => x && x !== job && canonical(x.url) !== key
      && !samePosting(x.url, job && job.url)
      && /^(submitted|ready|needs-you)$/.test(x.status || '') && sameEmployer(x)
      && now - (Number(x.finishedAt) || 0) < HOLD_DAYS * 86400000);
    // What Job Genie submitted stays counted after the queue is cleared:
    // the recruiters still see it.
    const counted = new Set(earlier.map((x) => canonical(x.url)));
    for (const [url, at] of Object.entries(o.submitted || {})) {
      const k = canonical(url);
      if (!k || k === key || counted.has(k) || samePosting(url, job && job.url) || now - (Number(at) || 0) >= HOLD_DAYS * 86400000) continue;
      if (employerOf(url, '') !== employer) continue;
      counted.add(k);
      earlier.push({ url, title: '', company: job.company, status: 'submitted', finishedAt: Number(at) });
    }
    const name = String(job.company || '').trim() || employer.slice(3);
    // One role posted for several cities is one job to their recruiters:
    // a second application to it reads as spam.
    const PG = root.PostingGates;
    const role = PG && PG.roleKey ? PG.roleKey(title) : '';
    const same = role && earlier.find((x) => PG.roleKey(x.title) === role);
    if (same) return 'Held: you already applied for this same role at ' + name + ' ("' + same.title + '"), posted for another place. Press Run anyway to apply.';
    if (earlier.length >= PER_COMPANY) return 'Held: you have already applied to ' + earlier.length + ' jobs at ' + name + ' in the last 30 days, and their recruiters see them all together. Press Run anyway to apply.';
    const fieldOf = typeof o.fieldOf === 'function' ? o.fieldOf : () => '';
    const mine = fieldOf(title);
    const other = earlier.find((x) => { const f = fieldOf(x.title); return mine && f && f !== mine; });
    if (other) return 'Held: you applied for "' + other.title + '" at ' + name + ' recently, and a job in another field there makes you look unfocused. Press Run anyway to apply.';
    return '';
  }

  // THE SAME POSTING, WHICHEVER PAGE OF IT. A Workday job's own page and
  // its application pages (".../job/.../Title_JR123/apply/applyManually")
  // are one posting, as are a job's page and its link with tracking on.
  // A SIGN-IN PAGE IS THE JOB IT LEADS BACK TO (McKesson Workday, 13 Dec
  // 2026): ".../login?redirect=%2F...%2FSenior-Data-Platform-Engineer_
  // JR0156682%2Fapply%2FapplyManually" is that posting's own sign-in.
  function throughSignIn(url) {
    let u;
    try { u = new URL(String(url || '')); } catch (_) { return String(url || ''); }
    const back = u.searchParams.get('redirect') || u.searchParams.get('redirectUrl') || u.searchParams.get('returnTo') || u.searchParams.get('returnUrl');
    if (!back || !/^\//.test(back) || /^\/\//.test(back)) return String(url);
    try { return new URL(back, u.origin).toString(); } catch (_) { return String(url); }
  }

  // A GREENHOUSE JOB, WHEREVER IT IS SHOWN (Jump Trading, 20 Dec 2026): the
  // board page (/jobs/N), the form a careers site embeds (embed/job_app?
  // token=N) and the careers page itself (?gh_jid=N) are one job. Greenhouse
  // job numbers are unique across boards, so the number alone decides.
  function greenhouseId(url) {
    let u;
    try { u = new URL(throughSignIn(url)); } catch (_) { return ''; }
    const host = u.hostname.toLowerCase();
    const gh = u.searchParams.get('gh_jid')
      || (/(^|\.)greenhouse\.io$/.test(host) && /\/embed\/job_app/.test(u.pathname) ? u.searchParams.get('token') : '')
      || (/(^|\.)greenhouse\.io$/.test(host) ? (u.pathname.match(/\/jobs\/(\d{4,})/) || [])[1] : '');
    return gh && /^\d{4,}$/.test(gh) ? gh : '';
  }

  function samePosting(a, b) {
    a = throughSignIn(a); b = throughSignIn(b);
    if (a && b && greenhouseId(a) && greenhouseId(a) === greenhouseId(b)) return true;
    // WORKDAY'S LANGUAGE PREFIX (Analog Devices, 25 Dec 2026): the ad was
    // opened as /External/job/... and Workday moved the form to
    // /en-US/External/job/.../apply, so a half-filled application of this
    // very posting was held as "the same role posted for another place".
    const noLocale = (u) => String(u || '').replace(/^(https?:\/\/[^/]*\.myworkday(?:jobs|site)\.com)\/[a-z]{2}(?:-[A-Za-z]{2,4})?(?=\/[^/]+\/(?:job|details)\/)/i, '$1');
    const key = (u) => canonical(noLocale(u).replace(/\/(?:apply|autofillWithResume|applyManually|useMyLastApplication)(?!\/job\/)(?:\/.*)?(?=$|[?#])/i, ''));
    if (!a || !b) return false;
    if (key(a) && key(a) === key(b)) return true;
    const req = (u) => { const m = String(u || '').match(/_((?:J?R|REQ)[-_]?\d{3,}(?:-\d{1,2})?)(?=$|[/?#])/i); return m ? m[1].toUpperCase() : ''; };
    const host = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch (e) { return ''; } };
    return !!req(a) && req(a) === req(b) && host(a) === host(b);
  }

  // THE JOB AN ADDRESS NAMES: Greenhouse's number, Lever's and Ashby's id,
  // Workday's requisition, or a ?gh_jid= on a careers page. '' when the
  // address names no job.
  function postingId(url) {
    let u;
    try { u = new URL(throughSignIn(url)); } catch (_) { return ''; }
    const q = greenhouseId(url) || u.searchParams.get('jobId') || u.searchParams.get('jobid') || u.searchParams.get('currentJobId');
    if (q) return q.toLowerCase();
    const p = u.pathname;
    const m = p.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)
      || p.match(/_((?:J?R|REQ)[-_]?\d{3,})(?=$|[/?#])/i)
      // Workable (/j/F083A4D96D), Breezy (/p/<id>-name), Recruitee (/o/name).
      || (/(^|\.)workable\.com$/i.test(u.hostname) && p.match(/\/j\/([a-z0-9]{8,12})(?=$|\/)/i))
      || (/(^|\.)breezy\.hr$/i.test(u.hostname) && p.match(/\/p\/([0-9a-f]{10,})(?=$|[/-])/i))
      || (/(^|\.)recruitee\.com$/i.test(u.hostname) && p.match(/\/o\/([a-z0-9-]{4,})(?=$|\/)/i))
      || p.match(/\/(\d{5,})(?=$|[/?#-])/);
    return m ? (m[1] || m[0]).toLowerCase() : '';
  }

  // ANOTHER JOB IN THE SAME TAB. LazyApply and the like move one tab from
  // job to job on the same site; what was tailored for the first job must
  // not go onto the next. True only when both addresses name a job and
  // the jobs differ.
  function anotherPosting(a, b) {
    if (!a || !b || samePosting(a, b)) return false;
    const x = postingId(a), y = postingId(b);
    return !!x && !!y && x !== y;
  }

  function remove(state, id) {
    const s = normalise(state);
    if (s.run.currentId === id) return s;   // the running job is stopped with Skip, not deleted
    s.jobs = s.jobs.filter((j) => j.id !== id);
    return s;
  }

  function clearFinished(state) {
    const s = normalise(state);
    s.jobs = s.jobs.filter((j) => !FINISHED.has(j.status));
    return s;
  }

  function isStale(state, now) {
    const s = normalise(state);
    return !!(s.run.currentId && s.run.startedAt && (Number(now) || Date.now()) - s.run.startedAt > JOB_TIMEOUT_MS);
  }

  function counts(state) {
    const c = { total: 0, queued: 0, running: 0, submitted: 0, ready: 0, 'needs-you': 0, failed: 0, skipped: 0 };
    for (const j of normalise(state).jobs) { c.total++; c[j.status] = (c[j.status] || 0) + 1; }
    return c;
  }

  function _cell(v) {
    let s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;       // a spreadsheet must never run a cell
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCsv(state) {
    const head = ['status', 'reason', 'match_score', 'missing_keywords', 'follow_up', 'title', 'company', 'url', 'finished_at'];
    const rows = normalise(state).jobs.map((j) => [
      STATUS[j.status] || j.status, j.reason, j.matchScore == null ? '' : j.matchScore,
      (j.missing || []).join('; '), j.followup ? j.followup.message : '',
      j.title, j.company, j.url, j.finishedAt ? new Date(j.finishedAt).toISOString() : '',
    ]);
    return [head].concat(rows).map((r) => r.map(_cell).join(',')).join('\n') + '\n';
  }

  const api = {
    STORAGE_KEY, JOB_TIMEOUT_MS, GAP_MS, STATUS, FINISHED,
    canonical, samePosting, postingId, greenhouseId, anotherPosting, parseInput, jobsFromText, csvRows, isJobLink, empty, normalise, appliedIndex, addJobs, find, next, holdFor, companyKey, employerOf,
    classify, start, finish, requeue, remove, clearFinished, isStale, counts, toCsv,
  };
  root.BulkQueue = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));
