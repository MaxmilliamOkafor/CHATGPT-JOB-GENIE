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
 * A daily cap keeps the volume sensible. Runs once a day when switched on,
 * or now from the popup.
 *
 * self.Autopilot
 */
(function (root) {
  'use strict';
  const F = root.DailyJobFetch, A = root.JobBoardApi, D = root.DailyJobSearch, M = root.JobMatch;
  const Q = root.BulkQueue, B = root.BulkController;
  if (!F || !A || !D || !M || !Q || !B || typeof chrome === 'undefined' || !chrome.alarms) return;

  const ALARM = 'jg-autopilot';
  const K = {
    cfg: 'jg_autopilot', last: 'jg_autopilot_last', log: 'jg_autopilot_log',
    settings: 'dailyJobSearchSettings', companies: 'dailyJobSearchCompanies', taken: 'dailyJobSearchExported',
  };
  const DEFAULTS = { enabled: false, hour: 9, perDay: 10, minFit: 40, discover: true };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const today = () => new Date().toISOString().slice(0, 10);

  async function config() {
    const c = (await chrome.storage.local.get([K.cfg]))[K.cfg] || {};
    return Object.assign({}, DEFAULTS, c);
  }

  async function schedule() {
    const c = await config();
    await chrome.alarms.clear(ALARM);
    if (!c.enabled) return { enabled: false };
    const when = F.nextAt(c.hour, Date.now());
    chrome.alarms.create(ALARM, { when, periodInMinutes: 24 * 60 });
    return { enabled: true, next: when };
  }

  /** What to search for: your saved Daily Job Search settings, or your profile. */
  function searchForm(saved, profile) {
    if (saved && String(saved.keywords || '').trim()) return saved;
    const titles = M.profileTitles(profile || {}, 12);
    if (!titles.length) return null;
    const place = [profile.city, profile.country].filter(Boolean).join(', ');
    return Object.assign({}, D.DEFAULTS, {
      keywords: titles.join(', '), extraLocations: place, scopes: ['remote', 'any'], time: 'week', includeNoLocation: true,
    });
  }

  /** Open a few searches for your titles so their results add employers. */
  async function discover(form, n) {
    let urls = [];
    try { urls = D.generate(Object.assign({}, form, { pages: 1 })).searches.slice(0, n).map((s) => s.url); } catch (e) {}
    if (!urls.length) return 0;
    const before = ((await chrome.storage.local.get([K.companies]))[K.companies] || []).length;
    let win = null;
    try {
      win = await chrome.windows.create({ url: 'about:blank', focused: false, type: 'normal', state: 'minimized' });
      const tabId = win.tabs[0].id;
      for (const url of urls) {
        await chrome.tabs.update(tabId, { url });
        for (let i = 0; i < 30; i++) {
          await sleep(500);
          const t = await chrome.tabs.get(tabId).catch(() => null);
          if (!t || t.status === 'complete') break;
        }
        await sleep(3000);                      // the results page reads its own links
      }
    } catch (e) { /* no window: discovery is a bonus, not a requirement */ }
    if (win) { try { await chrome.windows.remove(win.id); } catch (e) {} }
    const after = ((await chrome.storage.local.get([K.companies]))[K.companies] || []).length;
    return Math.max(0, after - before);
  }

  let running = null;
  function run(opts) {
    if (running) return running;
    running = _run(opts || {}).finally(() => { running = null; });
    return running;
  }

  async function _run(o) {
    const got = await chrome.storage.local.get([K.settings, K.companies, K.taken, K.log, 'ats_profile', 'ats_job_history', 'jg_submitted', 'ats_session']);
    const profile = got.ats_profile || null;
    const finish = async (r) => { await chrome.storage.local.set({ [K.last]: Object.assign({ at: Date.now() }, r) }); return r; };
    if (!got.ats_session || !got.ats_session.access_token) return finish({ ok: false, reason: 'Log in to Job Genie first.' });
    if (!profile) return finish({ ok: false, reason: 'Open the Job Genie popup once so your profile loads, then try again.' });
    const form = searchForm(got[K.settings], profile);
    if (!form) return finish({ ok: false, reason: 'Add the job titles you want in Daily Job Search, or add your experience to your profile.' });
    const c = await config();

    // 1. employers
    let companies = got[K.companies] || [];
    let seeded = 0;
    if (!companies.length && root.StarterCompanies) {
      companies = root.StarterCompanies.map((x) => ({ board: x.board, token: x.token }));
      seeded = companies.length;
      await chrome.storage.local.set({ [K.companies]: companies });
    }
    let found = 0;
    if (c.discover && o.discover !== false) {
      found = await discover(form, 3);
      if (found) companies = (await chrome.storage.local.get([K.companies]))[K.companies] || companies;
    }

    // 2. their open jobs, 3. the ones for you
    const fetched = await F.fetchCompanies(companies, {});
    const matched = F.filterForForm(fetched.all, form, new Date());
    const applied = Q.appliedIndex(got.ats_job_history || [], []);
    for (const k of Object.keys(got.jg_submitted || {})) applied[k] = 1;
    const queue = Q.normalise((await chrome.storage.local.get([Q.STORAGE_KEY]))[Q.STORAGE_KEY]);
    const inQueue = new Set(queue.jobs.map((j) => j.key));
    const taken = got[K.taken] || {};
    const corpus = M.profileText(profile);
    const fresh = matched.filter((j) => {
      const key = Q.canonical(j.url);
      return key && !applied[key] && !inQueue.has(key) && !A.wasExported(taken, j.url);
    });
    const scored = fresh.map((j) => {
      const r = M.score(j.text || j.title, corpus);
      return { j, fit: r ? r.score : null };
    }).filter((x) => x.fit !== null && x.fit >= c.minFit)
      .sort((a, b) => b.fit - a.fit || String(b.j.postedAt || '').localeCompare(String(a.j.postedAt || '')));

    // 4. the best of them, within today's cap, to Bulk Apply
    const log = got[K.log] || {};
    const doneToday = Number(log[today()] || 0);
    const room = Math.max(0, (o.limit || c.perDay) - (o.manual ? 0 : doneToday));
    const pick = scored.slice(0, room);
    let added = 0;
    if (pick.length) {
      const r = await B.handle({ action: 'JG_BULK_ADD', items: pick.map((x) => ({ url: x.j.url, title: x.j.title, company: x.j.company, source: 'Autopilot (fit ' + x.fit + '%)' })) });
      added = r.added || 0;
      await B.handle({ action: 'JG_BULK_START' });
      await chrome.storage.local.set({
        [K.taken]: A.markExported(taken, pick.map((x) => x.j.url)),
        [K.log]: Object.assign({}, log, { [today()]: doneToday + added }),
      });
    }
    return finish({
      ok: true, companies: companies.length, seeded, discovered: found, fetched: fetched.all.length,
      matched: matched.length, eligible: scored.length, queued: added,
      top: pick.slice(0, 10).map((x) => ({ title: x.j.title, company: x.j.company, fit: x.fit })),
      reason: added
        ? 'Found ' + scored.length + ' job' + (scored.length === 1 ? '' : 's') + ' that fit you; sent the best ' + added + ' to Bulk Apply.'
        : (matched.length ? 'No new jobs fit you well enough today (' + matched.length + ' matched your titles, all applied to or below ' + c.minFit + '% fit).'
          : 'No open jobs matched your titles and locations at the ' + companies.length + ' companies checked.'),
    });
  }

  chrome.alarms.onAlarm.addListener((al) => {
    if (al.name === ALARM) run({}).catch((e) => console.warn('[Autopilot] run failed:', e && e.message));
  });
  try { chrome.runtime.onStartup.addListener(() => { schedule().catch(() => {}); }); } catch (e) {}

  root.Autopilot = { run, schedule, config, searchForm, DEFAULTS, ALARM };
})(typeof self !== 'undefined' ? self : globalThis);
