/* Real job URLs, off the pages you already opened.
 *
 * The Daily Job Search page produces SEARCH urls. Nothing downstream
 * wants those: LazyApply queues job postings, and a queue of Google
 * pages is a queue of nothing. The job URLs were always right there on
 * the results pages -- they are what a result IS -- and nobody was
 * picking them up.
 *
 * So this reads the results page that is already loaded in the tab and
 * keeps the postings it finds. It issues NO requests of its own: it
 * looks at the DOM of a page the user opened themselves and reads the
 * hrefs. There is nothing here for a rate limiter to see, because
 * nothing is fetched.
 *
 * Postings only. jobs.lever.co/acme is a careers page and is dropped;
 * jobs.lever.co/acme/123 is a job and is kept. Each is reduced to one
 * spelling first, so the same posting behind http, a trailing slash and
 * a ?gh_src= tracking tag is stored once.
 *
 * The company token of every posting is kept too, which is what the
 * board APIs need, so browsing results also builds the daily fetch list
 * without anyone pasting anything.
 */
(function () {
  'use strict';

  const A = globalThis.JobBoardApi;
  if (!A || !A.harvestPostings) return;      // module not loaded: do nothing

  const JOBS_KEY = 'dailyJobSearchHarvestedJobs';
  const COMPANIES_KEY = 'dailyJobSearchCompanies';
  const MAX_JOBS = 5000;                     // a cap, so storage cannot run away
  const KEEP_DAYS = 30;                      // a posting older than this is usually filled

  function linksOnPage() {
    const out = [];
    for (const a of document.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href') || '';
      if (!href || href[0] === '#') continue;
      // Relative hrefs resolve against the search engine, which can
      // never be a posting, so they cost nothing to include.
      try { out.push(new URL(href, location.href).toString()); } catch (_) { /* skip */ }
    }
    return out;
  }

  async function harvest() {
    const found = A.harvestPostings(linksOnPage());
    if (!found.length) return 0;

    let store;
    try { store = await chrome.storage.local.get([JOBS_KEY, COMPANIES_KEY]); }
    catch (_) { return 0; }                  // context torn down mid-navigation

    // ---- postings
    const jobs = Array.isArray(store[JOBS_KEY]) ? store[JOBS_KEY] : [];
    const seen = new Set(jobs.map((j) => String(j && j.url || '').toLowerCase()));
    let added = 0;
    const now = new Date().toISOString();
    for (const job of found) {
      const key = job.url.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      jobs.push({ url: job.url, board: job.board, company: job.company, seenAt: now });
      added++;
    }
    if (!added) return 0;
    // Age out before capping. A posting seen five weeks ago is usually
    // filled, and a list that only ever grows turns a daily run into an
    // archive crawl. Then oldest-first out, so a long-running list keeps
    // what was seen most recently rather than refusing everything once
    // it is full.
    const trimmed = A.pruneOlderThan(jobs, KEEP_DAYS, new Date(), 'seenAt').slice(-MAX_JOBS);

    // ---- companies, the same list the Actual jobs tab polls
    const companies = Array.isArray(store[COMPANIES_KEY]) ? store[COMPANIES_KEY] : [];
    const have = new Set(companies.map((c) => c.board + ':' + String(c.token).toLowerCase()));
    for (const hit of A.harvestTokens(found.map((j) => j.url))) {
      const key = hit.board + ':' + hit.token.toLowerCase();
      if (have.has(key)) continue;
      have.add(key);
      companies.push(hit);
    }

    try {
      await chrome.storage.local.set({ [JOBS_KEY]: trimmed, [COMPANIES_KEY]: companies });
    } catch (_) { return 0; }
    return added;
  }

  // Results pages rewrite themselves as you page through them, so one
  // pass at load misses everything after the first. Re-run on mutation,
  // debounced, and stop once the page has been quiet for a while.
  let timer = null;
  let runs = 0;
  function schedule() {
    if (runs > 60) return;                   // a page cannot keep producing forever
    clearTimeout(timer);
    timer = setTimeout(() => { runs++; harvest(); }, 700);
  }

  harvest();
  try {
    new MutationObserver(schedule).observe(document.documentElement,
      { childList: true, subtree: true });
  } catch (_) { /* observer unavailable: the single pass above still ran */ }

  // DONE: a tab the Daily Job Search page opened only to read these links
  // is closed once they are read (the page quiet for a few seconds). A
  // search you opened yourself is never touched.
  let doneTimer = null;
  function doneSoon() {
    clearTimeout(doneTimer);
    doneTimer = setTimeout(async () => {
      try { await harvest(); } catch (_) {}
      try { chrome.runtime.sendMessage({ action: 'JG_SEARCH_TAB_DONE' }, () => void chrome.runtime.lastError); } catch (_) {}
    }, 4000);
  }
  doneSoon();
  try { new MutationObserver(doneSoon).observe(document.documentElement, { childList: true, subtree: true }); } catch (_) {}
})();
