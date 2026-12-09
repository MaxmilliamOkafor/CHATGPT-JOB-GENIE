/**
 * Job Genie - Autopilot: find the jobs, then apply to them
 *
 * The same idea as career-ops' scanner and ai-job-search's /scrape: keep a
 * list of employers, ask their job boards what is open, keep what fits you,
 * and apply. Here each step reuses what Job Genie already has:
 *
 *   1. Find employers. Your own list (every Greenhouse, Lever or Ashby job
 *      you have opened adds its employer), a few Boolean searches for your
 *      titles each day (the results pages add the employers hiring), and a
 *      starter list for a first run.
 *   2. Ask their boards for open jobs (free public feeds, no key).
 *   3. Keep the ones matching your titles and locations, posted recently,
 *      not applied to before, and score each against your profile.
 *   4. Send the best fits to Bulk Apply, which tailors, fills, answers the
 *      written questions and submits each one when every check is clean.
 *
 * Runs when you press Apply for me anywhere that is not a job page. Up to
 * 10 jobs a run, the best fits first.
 *
 * self.Autopilot
 */
(function (root) {
  'use strict';
  const F = root.DailyJobFetch, A = root.JobBoardApi, D = root.DailyJobSearch, M = root.JobMatch;
  const Q = root.BulkQueue, B = root.BulkController;
  if (!F || !A || !D || !M || !Q || !B || typeof chrome === 'undefined' || !chrome.storage) return;

  const K = {
    last: 'jg_autopilot_last', starter: 'jg_starter_seen', progress: 'jg_autopilot_progress', offered: 'jg_autopilot_offered',
    discoverNext: 'jg_autopilot_discover_next',
    settings: 'dailyJobSearchSettings', companies: 'dailyJobSearchCompanies', taken: 'dailyJobSearchExported',
  };
  // Fixed, so there is nothing to set: up to 10 jobs a run, fit of 40% or more.
  const DEFAULTS = { perRun: 10, minFit: 40, discover: true, searches: 11 };
  const SUPABASE_URL = 'https://wntpldomgjutwufphnpg.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndudHBsZG9tZ2p1dHd1ZnBobnBnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjY2MDY0NDAsImV4cCI6MjA4MjE4MjQ0MH0.vOXBQIg6jghsAby2MA1GfE-MNTRZ9Ny1W2kfUHGUzNM';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Your AI keys stay on the server's side: never in the browser copy.
  const withoutSecrets = (p) => {
    const out = Object.assign({}, p || {});
    for (const k of Object.keys(out)) if (/api_?key|secret|token|password/i.test(k)) delete out[k];
    return out;
  };

  /** Your profile: from the popup, from storage, or straight from your account. */
  async function loadProfile(given, session) {
    if (given && typeof given === 'object' && Object.keys(given).length) {
      const clean = withoutSecrets(given);
      await chrome.storage.local.set({ ats_profile: clean });
      return clean;
    }
    const stored = (await chrome.storage.local.get(['ats_profile'])).ats_profile;
    if (stored && (stored.first_name || stored.firstName || stored.email)) return stored;
    if (!session || !session.access_token || !session.user) return null;
    try {
      const r = await fetch(SUPABASE_URL + '/rest/v1/profiles?user_id=eq.' + encodeURIComponent(session.user.id) + '&select=*', {
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token },
      });
      if (!r.ok) return null;
      const rows = await r.json();
      const p = rows && rows[0];
      if (p) { const clean = withoutSecrets(p); await chrome.storage.local.set({ ats_profile: clean }); return clean; }
    } catch (e) {}
    return null;
  }

  /** What to search for: your saved search, your list, or your profile. */
  function searchForm(saved, profile) {
    if (saved && String(saved.keywords || '').trim()) return saved;
    const L = root.MySearchList;
    if (L && L.TITLES) {
      return Object.assign({}, D.DEFAULTS, { keywords: L.TITLES, extraLocations: L.PLACES, scopes: ['remote', 'any'], time: 'week', includeNoLocation: true });
    }
    const titles = M.profileTitles(profile || {}, 12);
    if (!titles.length) return null;
    const place = [profile.city, profile.country].filter(Boolean).join(', ');
    return Object.assign({}, D.DEFAULTS, {
      keywords: titles.join(', '), extraLocations: place, scopes: ['remote', 'any'], time: 'week', includeNoLocation: true,
    });
  }

  // Board links in a search results page, including links a search engine
  // wraps in its own redirect (DuckDuckGo's uddg=).
  const BOARD_LINK = /https?:\/\/(?:(?:job-)?boards\.(?:eu\.)?greenhouse\.io\/[A-Za-z0-9_-]+(?:\/jobs\/\d+)?|jobs\.(?:eu\.)?lever\.co\/[A-Za-z0-9_-]+|jobs\.ashbyhq\.com\/[A-Za-z0-9_.-]+|[a-z0-9-]+\.wd\d+\.myworkdayjobs\.com\/(?:[a-z]{2}-[A-Za-z]{2}\/)?[A-Za-z0-9_.-]+|wd\d+\.myworkdaysite\.com\/(?:[a-z]{2}-[A-Za-z]{2}\/)?recruiting\/[a-z0-9_-]+\/[A-Za-z0-9_.-]+)/g;
  function boardLinks(html) {
    const t = String(html || '').replace(/%3A/gi, ':').replace(/%2F/gi, '/');
    return t.match(BOARD_LINK) || [];
  }

  /**
   * Searches for your titles, read in the background: no window, no tab,
   * nothing on screen. The employers in the results join your list.
   *
   * EVERY TITLE GETS ITS TURN. Your list makes about twenty searches (seven
   * or eight titles each). Only the first three were ever run, so the same
   * risk titles were searched every day and the employers hiring for
   * compliance, operations, projects or customer success were never found.
   * Each run now takes the next n searches and the one after picks up
   * where it stopped, so every title is searched every second run.
   */
  const ENGINE_GAP_MS = 600;
  async function discover(form, n) {
    let all = [];
    try {
      all = D.generate(Object.assign({}, form, { pages: 1, combineBoards: true })).searches
        .filter((x) => !x.location).map((x) => x.query);
    } catch (e) {}
    all = [...new Set(all)];
    if (!all.length) return 0;
    const start = Number((await chrome.storage.local.get([K.discoverNext]))[K.discoverNext]) || 0;
    const queries = [];
    for (let i = 0; i < Math.min(n, all.length); i++) queries.push(all[(start + i) % all.length]);
    await chrome.storage.local.set({ [K.discoverNext]: (start + queries.length) % all.length });
    const links = [];
    for (const q of queries) {
      if (stopAsked) break;
      for (const url of ['https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q), 'https://www.bing.com/search?q=' + encodeURIComponent(q)]) {
        try {
          const r = await fetch(url, { credentials: 'omit' });
          if (r.ok) links.push.apply(links, boardLinks(await r.text()));
        } catch (e) { /* one engine down is fine */ }
        // A short gap, so neither engine reads the run as a robot.
        await sleep(ENGINE_GAP_MS);
      }
    }
    const found = A.harvestTokens(links);
    if (!found.length) return 0;
    const cur = (await chrome.storage.local.get([K.companies]))[K.companies] || [];
    const have = new Set(cur.map((c) => c.board + ':' + String(c.token).toLowerCase()));
    const add = found.filter((c) => !have.has(c.board + ':' + String(c.token).toLowerCase()));
    if (add.length) await chrome.storage.local.set({ [K.companies]: cur.concat(add) });
    return add.length;
  }

  /** Where the run is, for the Bulk Apply page to show. */
  // THE EMPLOYERS YOU NAMED (named-employers.js). A few each run: each is
  // searched once on DuckDuckGo and Bing, and a board whose name matches
  // the employer joins your list. One you removed is not added back.
  const NAMED_PER_RUN = 12;
  const fold = (x) => String(x || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
  // A Greenhouse board with the employer's own name is asked first: it
  // says whose board it is, so a match is certain and no search is spent.
  async function greenhouseBoard(e) {
    const names = [e.name.split(' / ')[0]].concat(e.also || []).map(fold).filter((n, i, a) => n.length >= 4 && a.indexOf(n) === i);
    for (const t of names) {
      try {
        const r = await fetch('https://boards-api.greenhouse.io/v1/boards/' + encodeURIComponent(t), { credentials: 'omit' });
        if (!r.ok) continue;
        const d = await r.json();
        const n = fold(d && d.name), want = fold(e.name.split(' / ')[0]);
        if (n && want && (n === want || n.startsWith(want) || want.startsWith(n))) return { board: 'greenhouse', token: t };
      } catch (err) { /* not there */ }
    }
    return null;
  }
  async function lookUpNamed(n) {
    const N = root.NamedEmployers;
    if (!N) return 0;
    const got = await chrome.storage.local.get([N.KEY, K.companies, 'jg_employers_seen']);
    let state = got[N.KEY] || {};
    const todo = N.due(state, n, Date.now());
    if (!todo.length) return 0;
    await progress('Finding the job boards of the employers you named...');
    const keyOf = (c) => c.board + ':' + String(c.token).toLowerCase();
    const have = new Set((got[K.companies] || []).map(keyOf));
    const seen = new Set(got.jg_employers_seen || []);
    const add = [];
    for (const e of todo) {
      if (stopAsked) break;
      const gh = await greenhouseBoard(e);
      if (gh) {
        state = N.record(state, e, [gh], Date.now());
        const k = keyOf(gh);
        if (!have.has(k) && !seen.has(k)) { have.add(k); add.push({ board: gh.board, token: gh.token, name: e.name }); }
        continue;
      }
      const q = N.queryFor(e);
      const links = [];
      for (const url of ['https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q), 'https://www.bing.com/search?q=' + encodeURIComponent(q)]) {
        try {
          const r = await fetch(url, { credentials: 'omit' });
          if (r.ok) links.push.apply(links, boardLinks(await r.text()));
        } catch (err) { /* one engine down is fine */ }
        await sleep(ENGINE_GAP_MS);
      }
      const found = A.harvestTokens(links).filter((h) => N.matches(e, h.token));
      state = N.record(state, e, found, Date.now());
      for (const h of found) {
        const k = keyOf(h);
        if (have.has(k) || seen.has(k)) continue;
        have.add(k);
        // The employer's name goes with it: a Workday site's address does
        // not read as one.
        add.push(Object.assign({ board: h.board, token: h.token, name: e.name }, h.eu ? { eu: true } : {}));
      }
    }
    const write = { [N.KEY]: state };
    if (add.length) {
      const cur = (await chrome.storage.local.get([K.companies]))[K.companies] || [];
      write[K.companies] = cur.concat(add.filter((c) => !cur.some((x) => keyOf(x) === keyOf(c))));
    }
    await chrome.storage.local.set(write);
    return add.length;
  }

  function progress(message, extra) {
    return chrome.storage.local.set({ [K.progress]: Object.assign({ running: true, message, at: Date.now() }, extra || {}) });
  }

  let running = null;
  let stopAsked = false;
  function run(opts) {
    if (running) return running;
    stopAsked = false;
    running = _run(opts || {}).finally(() => { running = null; stopAsked = false; });
    return running;
  }
  /** Stop button: the search ends at the next step and nothing more is added. */
  function stop() {
    if (running) stopAsked = true;
    return !!running;
  }

  async function _run(o) {
    const got = await chrome.storage.local.get([K.settings, K.companies, K.taken, K.starter, K.offered, 'ats_job_history', 'jg_submitted', 'ats_session']);
    const finish = async (r) => {
      await chrome.storage.local.set({
        [K.last]: Object.assign({ at: Date.now() }, r),
        [K.progress]: { running: false, message: r.reason || '', ok: !!r.ok, queued: r.queued || 0, top: r.top || [], more: r.more || [], left: r.left || [],
          checked: r.companies || 0, openJobs: r.fetched || 0, at: Date.now() },
      });
      return r;
    };
    const STOPPED = 'Stopped by you. Nothing more was added to Bulk Apply.';
    await progress('Loading your profile...');
    if (!got.ats_session || !got.ats_session.access_token) return finish({ ok: false, reason: 'Log in to Job Genie first.' });
    const profile = await loadProfile(o.profile, got.ats_session);
    if (!profile) return finish({ ok: false, reason: 'Your Job Genie profile could not be loaded. Check you are online and logged in.' });
    // Your list, the same one the Daily Job Search page opens on.
    let saved = got[K.settings];
    if (root.MySearchList) { try { saved = (await root.MySearchList.applyOnce()) || saved; } catch (e) {} }
    if (root.MySearchList && root.MySearchList.widenWindowOnce) { try { saved = (await root.MySearchList.widenWindowOnce()) || saved; } catch (e) {} }
    const form = searchForm(saved, profile);
    if (!form) return finish({ ok: false, reason: 'Add your work experience (job titles) to your Job Genie profile so it knows which jobs to look for.' });
    const c = DEFAULTS;

    // 1. employers
    // Every Greenhouse, Lever or Ashby employer in your Bulk Apply queue,
    // your application history and the Daily Job Search results joins the
    // list too, as it does when the Daily Job Search runs.
    try { await F.addKnownEmployers(); } catch (e) {}
    const known = (await chrome.storage.local.get([K.companies]))[K.companies];
    if (Array.isArray(known)) got[K.companies] = known;
    // Starter employers join your list the first time they are seen, so
    // ones added to the list later (Stripe, Squarespace) arrive too, and one
    // you removed does not come back.
    let companies = got[K.companies] || [];
    let seeded = 0;
    if (root.StarterCompanies) {
      const seen = new Set(Array.isArray(got[K.starter]) ? got[K.starter] : []);
      const have = new Set(companies.map((x) => x.board + ':' + String(x.token).toLowerCase()));
      const add = [];
      for (const x of root.StarterCompanies) {
        const k = x.board + ':' + x.token.toLowerCase();
        if (!seen.has(k) && !have.has(k)) add.push({ board: x.board, token: x.token });
        seen.add(k);
      }
      companies = companies.concat(add);
      seeded = add.length;
      await chrome.storage.local.set({ [K.companies]: companies, [K.starter]: [...seen] });
    }
    if (stopAsked) return finish({ ok: false, stopped: true, reason: STOPPED });
    let found = 0;
    if (c.discover && o.discover !== false) {
      await progress('Looking for more employers hiring for your titles...');
      found = await discover(form, c.searches);
      if (found) companies = (await chrome.storage.local.get([K.companies]))[K.companies] || companies;
    }
    let named = 0;
    if (c.discover && o.discover !== false && !stopAsked) {
      named = await lookUpNamed(NAMED_PER_RUN).catch(() => 0);
      if (named) companies = (await chrome.storage.local.get([K.companies]))[K.companies] || companies;
    }

    // 2. their open jobs, 3. the ones for you
    await progress('Checking ' + companies.length + ' employers for open jobs...', { done: 0, total: companies.length });
    if (stopAsked) return finish({ ok: false, stopped: true, reason: STOPPED });
    // Workday sites are searched by your title words, in your countries.
    const fetched = await F.fetchCompanies(companies, Object.assign(F.workdayOpts ? F.workdayOpts(form) : {}, {
      shouldStop: () => stopAsked,
      onProgress: (done, total) => { if (done % 10 === 0 || done === total) progress('Checking employers for open jobs... ' + done + ' of ' + total, { done, total }); },
    }));
    // Boards that answered "not found" twice leave the list.
    let dropped = 0;
    try { dropped = await F.forgetMissing(fetched.missing || []); } catch (e) {}
    await progress('Matching ' + fetched.all.length + ' open jobs against your titles and profile...');
    let matched = F.filterForForm(fetched.all, form, new Date());
    // A Workday list has no descriptions: read for the ones that matched,
    // so the fit score and the eligibility checks have the posting to read.
    if (F.fillWorkday && matched.some((j) => j.board === 'Workday')) {
      await progress('Reading the Workday postings that match...');
      matched = await F.fillWorkday(matched, { max: 40, shouldStop: () => stopAsked });
      // Their descriptions and exact places, through the same filters.
      matched = F.filterForForm(matched, form, new Date());
    }
    const applied = Q.appliedIndex(got.ats_job_history || [], []);
    for (const k of Object.keys(got.jg_submitted || {})) applied[k] = 1;
    const queue = Q.normalise((await chrome.storage.local.get([Q.STORAGE_KEY]))[Q.STORAGE_KEY]);
    const inQueue = new Set(queue.jobs.map((j) => j.key));
    const taken = got[K.taken] || {};
    const corpus = M.profileText(profile);
    // FRESH: never a job already offered to you on an earlier day, as well
    // as never one applied to, queued or exported.
    const offered = got[K.offered] || {};
    const fresh = matched.filter((j) => {
      const key = Q.canonical(j.url);
      return key && !applied[key] && !inQueue.has(key) && !A.wasExported(taken, j.url) && A.isNew(offered, j.url, Date.now());
    });
    // Postings that are probably not a real opening (reposted for weeks,
    // open for months, a talent pool) go after the real ones.
    const G = root.GhostJobs;
    let sightings = {};
    if (G) {
      try {
        sightings = G.record((await chrome.storage.local.get([G.KEY]))[G.KEY] || {}, fetched.all, Date.now());
        await chrome.storage.local.set({ [G.KEY]: sightings });
      } catch (e) {}
    }
    // ONLY WHERE YOU CAN GRADE A OR B. An AI screener (Workday HiredScore,
    // Pinpoint, Civisoft) puts anyone missing a basic qualification below
    // everyone who meets them all, and the recruiter reads from the top.
    // An application graded C or D is one nobody opens, so it is not sent;
    // what it lacked is listed, so a skill you have but never added to
    // your profile can be added. A posting with no requirements list
    // still goes by fit.
    const weak = [];
    const ranked = fresh.map((j) => {
      const r = M.score(j.text || j.title, corpus);
      return { j, fit: r ? r.score : null, grade: r ? r.grade : null, must: r ? r.must : null, ghost: G ? G.why(j, sightings, Date.now()) : '' };
    }).filter((x) => x.fit !== null && x.fit >= c.minFit)
      .filter((x) => {
        if (x.grade !== 'C' && x.grade !== 'D') return true;
        weak.push(x);
        return false;
      })
      .sort((a, b) => (a.grade === 'A' ? 0 : 1) - (b.grade === 'A' ? 0 : 1) || b.fit - a.fit || String(b.j.postedAt || '').localeCompare(String(a.j.postedAt || '')));
    // A job you cannot apply for (citizens only, a clearance, no
    // sponsorship where you have no right to work, a language you do not
    // list, a closing date that has passed) is left out, with the
    // posting's own words (posting-gates.js). One closing within a week
    // goes before the rest; probable ghost jobs still go last.
    const PG = root.PostingGates;
    const left = [];
    const gated = [];
    for (const x of ranked) {
      const g = PG ? PG.check(x.j, profile, Date.now()) : null;
      if (g && g.skip) {
        left.push({ j: x.j, why: g.why, said: g.said });
        continue;
      }
      x.soon = !!(g && g.deadline && g.deadline.soon);
      x.note = [x.soon ? 'closes ' + new Date(g.deadline.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '']
        .concat(((g && g.flags) || []).map((f) => 'asks for ' + f.need + ' ' + f.language.charAt(0).toUpperCase() + f.language.slice(1) + ', yours is ' + f.have))
        .filter(Boolean).join('; ');
      gated.push(x);
    }
    const order = (x) => (x.ghost ? 2 : 0) + (x.soon ? 0 : 1);
    // One role posted for several cities is one application, not six.
    const roles = new Set();
    const scored = gated.map((x, i) => [x, i]).sort((a, b) => order(a[0]) - order(b[0]) || a[1] - b[1]).map((p) => p[0])
      .filter((x) => {
        if (!PG) return true;
        const k = Q.companyKey(x.j.company) + '|' + PG.roleKey(x.j.title);
        if (roles.has(k)) return false;
        roles.add(k);
        return true;
      });

    if (stopAsked) return finish({ ok: false, stopped: true, reason: STOPPED });
    // 4. the best of them to Bulk Apply
    // The employer limit, applied when choosing rather than after: a run
    // that picks eight jobs at one company and has seven of them held has
    // spent its turn. Jobs picked in this run count as sent.
    const pick = [];
    const chosen = [];
    for (const x of scored) {
      if (pick.length >= (o.limit || c.perRun)) break;
      const why = Q.holdFor ? Q.holdFor({ url: x.j.url, title: x.j.title, company: x.j.company }, queue.jobs.concat(chosen), { submitted: got.jg_submitted || {} }) : '';
      if (why) continue;
      pick.push(x);
      chosen.push({ url: x.j.url, title: x.j.title, company: x.j.company, status: 'submitted', finishedAt: Date.now() });
    }
    let added = 0;
    if (pick.length) {
      const r = await B.handle({ action: 'JG_BULK_ADD', items: pick.map((x) => ({ url: x.j.url, title: x.j.title, company: x.j.company, source: 'Autopilot (fit ' + x.fit + '%' + (x.grade ? ', grade ' + x.grade : '') + (x.note ? ', ' + x.note : '') + (x.ghost ? ', probably not a live opening: ' + x.ghost : '') + ')' })) });
      added = r.added || 0;
      await B.handle({ action: 'JG_BULK_START' });
      await chrome.storage.local.set({ [K.taken]: A.markExported(taken, pick.map((x) => x.j.url)) });
    }
    // What this run showed you (applied to or listed) is not offered again.
    // A job left out is not checked and shown again either.
    await chrome.storage.local.set({ [K.offered]: A.markSeen(offered, pick.concat(scored.filter((x) => pick.indexOf(x) === -1).slice(0, 10)).map((x) => x.j).concat(left.map((x) => x.j)), Date.now()) });
    const leftOut = left.length ? ' Left out ' + left.length + ' you cannot apply for (' + left.slice(0, 2).map((x) => x.j.company + ': ' + x.why).join('; ') + (left.length > 2 ? '; ...' : '') + ').' : '';
    // The must-haves those C and D jobs asked for most. One you really have
    // but never put in your profile is the cheapest grade you will ever gain.
    const asked = {};
    for (const x of weak) for (const m of (x.must && x.must.missing) || []) asked[m] = (asked[m] || 0) + 1;
    const missingMost = Object.keys(asked).sort((a, b) => asked[b] - asked[a]).slice(0, 8).map((m) => ({ requirement: m, jobs: asked[m] }));
    const weakNote = weak.length ? ' Not sent: ' + weak.length + ' that would grade C or D (a must-have missing from your profile'
      + (missingMost.length ? ', most often ' + missingMost.slice(0, 3).map((m) => m.requirement).join(', ') + '; add any you have to your profile' : '') + ').' : '';
    return finish({
      ok: true, companies: companies.length, seeded, discovered: found, named, dropped, fetched: fetched.all.length,
      matched: matched.length, eligible: scored.length, queued: added,
      top: pick.slice(0, 10).map((x) => ({ title: x.j.title, company: x.j.company, location: x.j.location || '', fit: x.fit, grade: x.grade || '', url: x.j.url, ghost: x.ghost || '' })),
      // Fit your titles but would grade C or D: what each one lacked.
      weak: weak.slice(0, 10).map((x) => ({ title: x.j.title, company: x.j.company, url: x.j.url, fit: x.fit, grade: x.grade, missing: (x.must && x.must.missing) || [] })),
      missingMost,
      // The next best, not sent this run: shown so you can see what else fits.
      more: scored.filter((x) => pick.indexOf(x) === -1).slice(0, 10).map((x) => ({ title: x.j.title, company: x.j.company, location: x.j.location || '', fit: x.fit, url: x.j.url })),
      // Ones that fit but you cannot apply for, with the posting's words.
      left: left.slice(0, 10).map((x) => ({ title: x.j.title, company: x.j.company, location: x.j.location || '', url: x.j.url, why: x.why, said: x.said })),
      reason: (added
        ? 'Found ' + scored.length + ' job' + (scored.length === 1 ? '' : 's') + ' that fit you. Applying to the best ' + added + '.'
        : (matched.length ? 'No new jobs fit you well enough today (' + matched.length + ' matched your titles, all already offered, applied to or below ' + c.minFit + '% fit).'
          : 'No open jobs matched your titles and locations at the ' + companies.length + ' companies checked.')) + leftOut + weakNote,
    });
  }

  root.Autopilot = { run, stop, isRunning: () => !!running, searchForm, loadProfile, DEFAULTS };
})(typeof self !== 'undefined' ? self : globalThis);
