/**
 * Job Genie - The morning fetch
 *
 * Runs in the background worker. When switched on in Daily Job Search, it
 * asks the boards of every company you follow once a day at the hour you
 * picked, applies the same filters as the page, saves the list, and puts
 * the number of new postings on the toolbar icon. Opening Daily Job
 * Search clears the number.
 *
 * self.DailyJobAuto
 */
(function (root) {
  'use strict';
  const F = root.DailyJobFetch, A = root.JobBoardApi, D = root.DailyJobSearch;
  if (!F || !A || !D || typeof chrome === 'undefined' || !chrome.alarms) return;

  const ALARM = 'jg-daily-fetch';
  const K = {
    auto: 'dailyJobSearchAuto',
    last: 'dailyJobSearchLastAuto',
    settings: 'dailyJobSearchSettings',
    companies: 'dailyJobSearchCompanies',
    jobs: 'dailyJobSearchJobs',
    taken: 'dailyJobSearchExported',
    seen: 'dailyJobSearchSeen',
  };
  const KEEP_DAYS = 30;

  async function schedule() {
    const cfg = (await chrome.storage.local.get([K.auto]))[K.auto] || {};
    await chrome.alarms.clear(ALARM);
    if (!cfg.enabled) return { enabled: false };
    const when = F.nextAt(cfg.hour == null ? 8 : cfg.hour, Date.now());
    chrome.alarms.create(ALARM, { when, periodInMinutes: 24 * 60 });
    return { enabled: true, next: when };
  }

  async function bulkBusy() {
    try {
      const s = (await chrome.storage.local.get(['jg_bulk_v2'])).jg_bulk_v2;
      return !!(s && s.run && (s.run.state === 'running' || s.run.state === 'paused'));
    } catch (e) { return false; }
  }

  async function run() {
    // The morning fetch uses the same window as the page, widened once.
    try { if (root.MySearchList && root.MySearchList.widenWindowOnce) await root.MySearchList.widenWindowOnce(); } catch (e) {}
    // The next share of your searches, read in the background: their jobs
    // join the list and their employers the boards asked below.
    try { if (root.SearchCollect) await root.SearchCollect.morning(); } catch (e) {}
    try { await F.addKnownEmployers(); } catch (e) {}
    const got = await chrome.storage.local.get([K.settings, K.companies, K.jobs, K.taken, K.seen]);
    const companies = got[K.companies] || [];
    if (!companies.length && !root.EuroTopTech) {
      await chrome.storage.local.set({ [K.last]: { at: Date.now(), fetched: 0, matched: 0, newCount: 0, failed: [], note: 'No companies to ask yet.' } });
      return;
    }
    const now = new Date();
    const form = got[K.settings] || {};
    const r = companies.length ? await F.fetchCompanies(companies, F.workdayOpts ? F.workdayOpts(form) : {}) : { all: [], failed: [], unreadable: 0 };
    // Your Euro Top Tech board, through your website, with the rest: the
    // morning fetch keeps it current even when the website is not open.
    if (root.EuroTopTech) {
      try {
        const ett = await root.EuroTopTech.fetchJobs({ days: root.EuroTopTech.daysFor(form.time) });
        r.all = r.all.concat(ett.jobs);
        if (ett.error) r.failed = r.failed.concat(['Euro Top Tech (' + ett.error + ')']);
      } catch (e) {}
    }
    let matched = F.filterForForm(r.all, form, now);
    // Workday lists carry no descriptions: read for the matches, filtered again.
    if (F.fillWorkday && matched.some((j) => j.board === 'Workday')) matched = F.filterForForm(await F.fillWorkday(matched, { max: 40 }), form, now);
    const previous = A.pruneOlderThan(got[K.jobs] || [], KEEP_DAYS, now, 'postedAt');
    const m = F.merge(previous, matched, got[K.taken] || {});
    // New means not seen on an earlier day, the same as on the page.
    const before = got[K.seen] || {};
    m.newCount = m.jobs.filter((j) => A.isNew(before, j.url, Date.now()) && !A.wasExported(got[K.taken] || {}, j.url)).length;
    const seen = A.markSeen(before, m.jobs, Date.now());
    await chrome.storage.local.set({
      [K.seen]: seen,
      [K.jobs]: m.jobs,
      [K.last]: { at: Date.now(), fetched: r.all.length, matched: matched.length, newCount: m.newCount, failed: r.failed.slice(0, 20) },
    });
    if (m.newCount && !(await bulkBusy())) {
      try {
        chrome.action.setBadgeText({ text: m.newCount > 999 ? '999+' : String(m.newCount) });
        chrome.action.setBadgeBackgroundColor({ color: '#22c55e' });
      } catch (e) {}
    }
  }

  async function clearBadge() {
    if (await bulkBusy()) return;
    try { chrome.action.setBadgeText({ text: '' }); } catch (e) {}
  }

  chrome.alarms.onAlarm.addListener((al) => {
    if (al.name === ALARM) run().catch((e) => console.warn('[Daily Job Search] morning fetch failed:', e && e.message));
  });
  // An alarm lost with the browser is set again when it starts.
  try { chrome.runtime.onStartup.addListener(() => { schedule().catch(() => {}); }); } catch (e) {}
  chrome.alarms.get(ALARM).then((a) => { if (!a) schedule().catch(() => {}); }).catch(() => {});

  root.DailyJobAuto = { schedule, run, clearBadge, ALARM };
})(typeof self !== 'undefined' ? self : globalThis);
