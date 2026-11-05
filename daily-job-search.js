/* Daily Job Search (Boolean) -- page controller.
 * Query building lives in daily-job-search-engine.js; this file only
 * reads the form, renders the list and exports it. */
(function () {
  'use strict';
  const D = window.DailyJobSearch;
  const A = window.JobBoardApi;
  const SETTINGS_KEY = 'dailyJobSearchSettings';
  const PRESET_KEY = 'dailyJobSearchPreset';
  const COMPANIES_KEY = 'dailyJobSearchCompanies';
  const HARVEST_KEY = 'dailyJobSearchHarvestedJobs';
  const JOBS_KEY = 'dailyJobSearchJobs';        // survives closing the page
  const SEEN_KEY = 'dailyJobSearchSeen';        // when each posting was first shown
  const TAKEN_KEY = 'dailyJobSearchExported';   // what has already gone out
  const FIT_KEY = 'dailyJobSearchFit';           // url -> how well it fits the profile
  const AUTO_KEY = 'dailyJobSearchAuto';         // { enabled, hour } of the morning fetch
  const LAST_AUTO_KEY = 'dailyJobSearchLastAuto';
  const F = window.DailyJobFetch;
  const M = window.JobMatch;
  const KEEP_DAYS = 30;                          // a posting older than this is usually filled

  // Built-in starting list, used by "Load my saved list" until one is saved.
  // Your list, shared with "Apply for me" (my-search-list.js).
  const DEFAULT_PRESET = window.MySearchList.TITLES;
  const DEFAULT_PLACES = window.MySearchList.PLACES;

  const $ = (id) => document.getElementById(id);
  let current = { searches: [] };
  let visible = [];
  let collecting = false;   // a background collect is running (search-collect.js)
  let batchCursor = 0;
  const opened = new Set();
  let companies = [];   // [{ board, token }] -- remembered between runs
  let jobs = [];        // what the tab is showing: harvested and/or fetched
  let harvested = [];   // postings the content script read off results pages
  let taken = {};       // canonical url -> when it was first exported
  let fit = {};         // url -> { score, missing } against the profile
  let profile = null;   // the Job Genie profile, for the fit score and "Fill from my profile"
  let corpus = '';
  const ticked = new Set();

  // ---- storage (chrome.storage when running as the extension, localStorage otherwise)
  const hasChromeStorage = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  async function load(key) {
    try {
      if (hasChromeStorage) return (await chrome.storage.local.get([key]))[key];
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : undefined;
    } catch (e) { return undefined; }
  }
  async function save(key, value) {
    try {
      if (hasChromeStorage) await chrome.storage.local.set({ [key]: value });
      else localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* storage full or blocked: settings just won't persist */ }
  }

  // ---- form <-> settings
  function buildControls() {
    const pc = $('platformChecks');
    for (const [key, p] of Object.entries(D.PLATFORMS)) {
      const label = document.createElement('label');
      label.className = 'check';
      const input = document.createElement('input');
      input.type = 'checkbox'; input.name = 'platform'; input.value = key;
      const sites = document.createElement('span');
      sites.className = 'muted';
      sites.textContent = '(' + p.sites.join(', ') + ')';
      label.append(input, ' ' + p.label + ' ', sites);
      pc.appendChild(label);
      $('filterPlatform').add(new Option(p.label, key));
    }
    const sc = $('seniorityChecks');
    for (const [key, s] of Object.entries(D.SENIORITY)) {
      const label = document.createElement('label');
      label.className = 'check';
      const input = document.createElement('input');
      input.type = 'checkbox'; input.name = 'excludeSeniority'; input.value = key;
      label.append(input, ' ' + s.label);
      sc.appendChild(label);
    }
    for (const [key, label] of Object.entries(D.TIME_FILTERS)) $('timeFilter').add(new Option(label, key));
    for (const [key, label] of Object.entries(D.ENGINES)) $('engine').add(new Option(label, key));
  }

  function readForm() {
    const checked = (name) => [...document.querySelectorAll('input[name="' + name + '"]:checked')].map((i) => i.value);
    return {
      keywords: $('keywords').value,
      platforms: checked('platform'),
      scopes: checked('scope'),
      strictOnsite: $('strictOnsite').checked,
      combineBoards: $('combineBoards').checked,
      countriesAsLocations: $('countriesAsLocations').checked,
      extraLocations: $('extraLocations').value,
      includeNoLocation: $('includeNoLocation').checked,
      titleOnly: $('titleOnly').checked,
      requireTerms: $('requireTerms').value,
      excludeTerms: $('excludeTerms').value,
      excludeSeniority: checked('excludeSeniority'),
      time: $('timeFilter').value,
      engine: $('engine').value,
      mode: (document.querySelector('input[name="mode"]:checked') || {}).value || 'boolean',
      maxWords: Number($('maxWords').value) || D.DEFAULTS.maxWords,
      maxPerQuery: Number($('maxPerQuery').value) || D.DEFAULTS.maxPerQuery,
      pages: Number($('pages').value) || 1,
      showOmitted: $('showOmitted').checked,
      batchSize: Number($('batchSize').value) || 10,
    };
  }

  function writeForm(s) {
    const o = Object.assign({}, D.DEFAULTS, { batchSize: 10 }, s || {});
    $('keywords').value = o.keywords || '';
    for (const i of document.querySelectorAll('input[name="platform"]')) i.checked = o.platforms.includes(i.value);
    for (const i of document.querySelectorAll('input[name="scope"]')) i.checked = o.scopes.includes(i.value);
    for (const i of document.querySelectorAll('input[name="mode"]')) i.checked = i.value === o.mode;
    $('strictOnsite').checked = !!o.strictOnsite;
    $('combineBoards').checked = o.combineBoards !== false;
    $('countriesAsLocations').checked = !!o.countriesAsLocations;
    $('extraLocations').value = o.extraLocations || '';
    $('includeNoLocation').checked = !!o.includeNoLocation;
    $('titleOnly').checked = !!o.titleOnly;
    $('requireTerms').value = o.requireTerms || '';
    $('excludeTerms').value = o.excludeTerms || '';
    for (const i of document.querySelectorAll('input[name="excludeSeniority"]')) {
      i.checked = (o.excludeSeniority || []).includes(i.value);
    }
    $('timeFilter').value = o.time;
    $('engine').value = o.engine;
    $('maxWords').value = o.maxWords;
    $('maxPerQuery').value = o.maxPerQuery;
    $('pages').value = o.pages;
    $('showOmitted').checked = !!o.showOmitted;
    $('batchSize').value = o.batchSize;
  }

  // ---- tabs
  //
  // The two outputs answer the same question and were stacked as two
  // full panels, which put the second one below the fold and made the
  // page read as one long wall. They share a panel now.
  const TABS = [['tabSearches', 'paneSearches'], ['tabJobs', 'paneJobs']];
  function showTab(tabId) {
    for (const [tab, pane] of TABS) {
      const on = tab === tabId;
      $(tab).setAttribute('aria-selected', on ? 'true' : 'false');
      $(pane).hidden = !on;
    }
  }

  // ---- render
  function setStatus(msg, isError) {
    const el = $('status');
    el.textContent = msg || '';
    el.classList.toggle('error', !!isError);
  }

  function refreshFilters() {
    const scopeSel = $('filterScope');
    const prev = scopeSel.value;
    const labels = [...new Set(current.searches.map((s) => s.scope + '|' + s.scopeLabel))];
    scopeSel.length = 1;
    for (const l of labels) { const [v, t] = l.split('|'); scopeSel.add(new Option(t, v)); }
    scopeSel.value = labels.some((l) => l.startsWith(prev + '|')) ? prev : '';
  }

  function applyFilters() {
    const plat = $('filterPlatform').value;
    const scope = $('filterScope').value;
    const text = $('filterText').value.trim().toLowerCase();
    visible = current.searches.filter((s) =>
      (!plat || s.platform === plat) &&
      (!scope || s.scope === scope) &&
      (!text || s.query.toLowerCase().includes(text) || s.location.toLowerCase().includes(text)));
  }

  function renderTable() {
    const body = $('resultsBody');
    body.textContent = '';
    const frag = document.createDocumentFragment();
    visible.forEach((s, i) => {
      const tr = document.createElement('tr');
      if (opened.has(s.url)) tr.className = 'opened';
      const cells = [
        [String(i + 1), 'num'],
        [s.platformLabel, 'nowrap'],
        [s.scopeLabel, 'nowrap'],
        [s.location || '—', 'nowrap'],
        [s.query + (s.page > 1 ? '  (page ' + s.page + ')' : ''), 'query'],
      ];
      for (const [text, cls] of cells) {
        const td = document.createElement('td');
        td.className = cls; td.textContent = text;
        tr.appendChild(td);
      }
      const td = document.createElement('td');
      const a = document.createElement('a');
      a.href = s.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.textContent = 'Open';
      a.title = s.keywords.length + ' keyword' + (s.keywords.length === 1 ? '' : 's');
      a.addEventListener('click', () => { opened.add(s.url); tr.className = 'opened'; });
      td.appendChild(a);
      tr.appendChild(td);
      frag.appendChild(tr);
    });
    body.appendChild(frag);
    $('emptyState').style.display = visible.length ? 'none' : '';
    $('emptyState').textContent = current.searches.length
      ? 'No searches match this filter.'
      : 'Paste keywords and pick at least one job board and remote option.';
    const filtered = visible.length !== current.searches.length;
    $('searchCount').textContent = filtered ? visible.length + ' / ' + current.searches.length : String(current.searches.length);
    $('tabSearchCount').textContent = String(current.searches.length);
    const st = current.stats || {};
    const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
    // Say where the number comes from. It is arithmetic -- batches times
    // location runs times pages -- and reading it as a job count is the
    // obvious mistake when nothing says otherwise.
    $('summaryText').textContent = current.searches.length
      ? plural(st.keywords, 'keyword') + ' across ' + plural(st.platforms, 'board')
        + ', ' + plural(st.locationRuns, 'location run')
      : '';
    updateJobsSoFar();
    for (const id of ['copyUrls', 'copyQueries', 'downloadTxt', 'downloadCsv',
      'downloadJson', 'downloadSearchScraperCsv', 'openBatch']) $(id).disabled = !visible.length;
    $('collectAll').disabled = collecting || !visible.length;
    updateBatchStatus();
  }

  function renderLocations() {
    const box = $('detectedLocations');
    box.textContent = '';
    for (const loc of current.locations || []) {
      const c = document.createElement('span');
      c.className = 'chip'; c.textContent = loc;
      box.appendChild(c);
    }
  }

  let saveTimer = null;
  function regenerate() {
    const form = readForm();
    current = D.generate(form);
    const kwCount = current.titles.length;
    const locCount = form.countriesAsLocations ? D.splitLocations(D.parseKeywords(form.keywords)).locations.length : 0;
    $('keywordCount').textContent = kwCount + ' keyword' + (kwCount === 1 ? '' : 's') + (locCount ? ' + ' + locCount + ' location' + (locCount === 1 ? '' : 's') : '');
    // Every filter term rides in every search, so it spends part of the
    // same 32 words the keywords need. Saying so is cheaper than letting
    // the search count move for no visible reason.
    const filterTerms = D.parseKeywords(form.requireTerms).length
      + D.parseKeywords(form.excludeTerms).length
      + D.seniorityTerms(form.excludeSeniority).length;
    $('filterCost').textContent = filterTerms
      ? filterTerms + ' filter term' + (filterTerms === 1 ? '' : 's') + ' in every search. '
        + 'Fewer keywords fit per search, so the list gets longer.'
      : '';
    batchCursor = 0;
    renderLocations();
    refreshFilters();
    applyFilters();
    renderTable();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => save(SETTINGS_KEY, form), 300);
  }

  // ---- export
  async function copy(text, what, where) {
    const say = where || setStatus;
    try {
      await navigator.clipboard.writeText(text);
      say('Copied ' + what + '.');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      say(ok ? 'Copied ' + what + '.' : 'Could not copy. Use a download instead.', !ok);
    }
  }

  function downloadAs(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function download(content, ext, mime) {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadAs(content, 'daily-job-search-' + stamp + '.' + ext, mime);
    setStatus('Downloaded ' + visible.length + ' searches as .' + ext + '.');
  }

  // A file with a header row and nothing under it opens as an empty
  // spreadsheet, which reads as a broken export rather than an empty
  // list. Say which it is instead of writing the file.
  function refuseEmpty(count, what, say) {
    if (count) return false;
    say('Nothing to export yet: ' + what, true);
    return true;
  }

  // ---- open in tabs, a batch at a time so the browser isn't flooded
  function updateBatchStatus() {
    $('batchStatus').textContent = visible.length ? Math.min(batchCursor, visible.length) + ' of ' + visible.length + ' opened' : '';
    $('openBatch').disabled = !visible.length || batchCursor >= visible.length;
  }
  // A search tab is opened only so its job links can be read. It closes
  // itself once they are (see board-token-harvest.js).
  const SEARCH_TABS_KEY = 'jg_daily_search_tabs';
  function openUrl(url) {
    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
      chrome.tabs.create({ url, active: false }, async (t) => {
        if (!t || !t.id) return;
        try {
          const list = (await chrome.storage.local.get([SEARCH_TABS_KEY]))[SEARCH_TABS_KEY] || [];
          await chrome.storage.local.set({ [SEARCH_TABS_KEY]: list.concat(t.id).slice(-200) });
        } catch (e) {}
      });
    } else window.open(url, '_blank', 'noopener');
  }
  function openBatch() {
    const size = Math.min(50, Math.max(1, Number($('batchSize').value) || 10));
    const slice = visible.slice(batchCursor, batchCursor + size);
    for (const s of slice) { openUrl(s.url); opened.add(s.url); }
    batchCursor += slice.length;
    renderTable();
    setStatus('Opened ' + slice.length + ' tab' + (slice.length === 1 ? '' : 's') + '.');
  }

  // ---- the boards' own APIs
  //
  // A search engine returns what it crawled. Greenhouse, Lever and Ashby
  // return what is actually open, with the real posted date. All they
  // need is the company, which is the part the searches above are good
  // at finding, so a company learned once is kept and polled from then on.
  /**
   * Every distinct job URL known, from either route.
   *
   * Shown beside the search count so the two are never read as the same
   * thing: 114 searches with 0 jobs is a perfectly normal state and used
   * to look like 114 jobs.
   */
  function jobsKnown() {
    const seen = new Set();
    for (const j of jobs) if (j && j.url) seen.add(String(j.url).toLowerCase());
    for (const h of harvested) if (h && h.url) seen.add(String(h.url).toLowerCase());
    return seen.size;
  }

  function updateJobsSoFar() {
    const n = jobsKnown();
    $('jobsSoFar').textContent = String(n);
    $('tabJobCount').textContent = String(n);
  }

  function setJobStatus(msg, isError) {
    const el = $('jobStatus');
    el.textContent = msg || '';
    el.classList.toggle('error', !!isError);
  }

  function renderCompanies() {
    const box = $('companyChips');
    box.textContent = '';
    companies.forEach((c, i) => {
      const chip = document.createElement('span');
      chip.className = 'chip removable';
      // A Workday site's address is long: its employer's name reads better.
      chip.append(c.name || (c.board === 'workday' && A.workdayParts && A.workdayParts(c.token) ? A.workdayParts(c.token).tenant : c.token));
      const tag = document.createElement('span');
      tag.className = 'board-tag';
      tag.textContent = (A.BOARDS[c.board] || {}).label || c.board;
      const drop = document.createElement('button');
      drop.type = 'button'; drop.className = 'drop'; drop.textContent = '×';
      drop.title = 'Forget ' + c.token;
      drop.addEventListener('click', async () => {
        companies.splice(i, 1);
        await save(COMPANIES_KEY, companies);
        renderCompanies();
      });
      chip.append(tag, drop);
      box.appendChild(chip);
    });
    $('companyCount').textContent = companies.length + ' compan' + (companies.length === 1 ? 'y' : 'ies');
    $('fetchJobs').disabled = !companies.length;
  }

  // ---- postings picked up off the results pages
  //
  // The searches were never the deliverable. A result IS a job URL, and
  // the content script reads them off the pages as they load, so opening
  // a batch of tabs fills this list without anything being pasted.
  async function loadHarvested() {
    harvested = (await load(HARVEST_KEY)) || [];
    $('harvestCount').textContent = String(harvested.length);
    $('useHarvested').disabled = !harvested.length;
    $('clearHarvested').disabled = !harvested.length;
    updateJobsSoFar();
  }

  // Awaited, not fired and forgotten. localStorage writes synchronously
  // so a missing await is invisible in a browser test, but chrome.storage
  // is async: close the page on the next tick and the list is gone.
  async function useHarvested() {
    // Straight into the same list the board fetch fills, so one export
    // covers both routes and the dedupe is shared.
    jobs = A.dedupe(harvested.map((h) => ({
      board: h.board || A.BOARDS[A.boardOf(h.url)] && A.BOARDS[A.boardOf(h.url)].label || '',
      company: h.company || '',
      title: '', location: '', department: '', remote: false,
      postedAt: '', id: '', url: h.url,
    })).concat(jobs));
    await save(JOBS_KEY, jobs);
    renderJobs();
    setJobStatus('Added ' + harvested.length + ' job URL'
      + (harvested.length === 1 ? '' : 's') + ' picked up from results pages. '
      + jobs.length + ' in the list.');
  }

  async function addCompanies() {
    const urls = $('postingUrls').value.split(/[\s,;]+/).filter(Boolean);
    const found = A.harvestTokens(urls);
    const have = new Set(companies.map((c) => c.board + ':' + c.token.toLowerCase()));
    const added = found.filter((c) => !have.has(c.board + ':' + c.token.toLowerCase()));
    companies = companies.concat(added);
    await save(COMPANIES_KEY, companies);
    renderCompanies();
    $('postingUrls').value = '';
    if (added.length) setJobStatus('Added ' + added.length + ' compan' + (added.length === 1 ? 'y' : 'ies') + '.');
    else if (found.length) setJobStatus('Already had all ' + found.length + ' of those.');
    else setJobStatus('No Greenhouse, Lever or Ashby URLs in that.', true);
  }

  /** What the table shows: everything, or only what has not gone out. */
  let seen = {};
  // What was shown on an earlier day is not shown as new again.
  function isNewJob(j) { return !j.firstSeen || Date.now() - j.firstSeen < A.NEW_FOR_MS; }
  function shownJobs() {
    let rows = $('freshOnly').checked ? A.freshOnly(jobs, taken) : jobs;
    if ($('newOnly').checked) rows = rows.filter(isNewJob);
    return rows;
  }

  function fitOf(j) { const f = fit[j.url]; return f && typeof f.score === 'number' ? f.score : -1; }

  /** What the table shows, in the order it shows it. */
  function sortedJobs() {
    const rows = shownJobs().slice();
    if ($('sortJobs').value === 'fit') rows.sort((a, b) => fitOf(b) - fitOf(a) || String(b.postedAt || '').localeCompare(String(a.postedAt || '')));
    // New ones first, whatever the sort.
    rows.sort((a, b) => (isNewJob(b) ? 1 : 0) - (isNewJob(a) ? 1 : 0));
    return rows;
  }

  function renderJobs() {
    const body = $('jobsBody');
    body.textContent = '';
    const frag = document.createDocumentFragment();
    const rows = sortedJobs();
    rows.forEach((j, i) => {
      const tr = document.createElement('tr');
      const tdTick = document.createElement('td');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = ticked.has(j.url);
      box.setAttribute('aria-label', 'Tick ' + (j.title || j.url));
      box.addEventListener('change', () => { if (box.checked) ticked.add(j.url); else ticked.delete(j.url); updateSendButton(); });
      tdTick.appendChild(box);
      tr.appendChild(tdTick);
      // Dim what has already gone out, so it reads as taken rather than
      // as new even when the filter is off.
      if (opened.has(j.url) || A.wasExported(taken, j.url)) tr.className = 'opened';
      const posted = (j.postedAt ? j.postedAt.slice(0, 10) : '—') + (isNewJob(j) && j.firstSeen ? '  New' : '');
      // A harvested posting has a URL and a company and nothing else --
      // a search result carries no posted date. Showing the URL's own
      // tail beats an empty cell.
      const title = j.title || (j.url || '').split('/').filter(Boolean).pop() || '—';
      const tdFit = document.createElement('td');
      const f = fit[j.url];
      const chip = document.createElement('span');
      if (f && typeof f.score === 'number') {
        chip.className = 'fit ' + (f.score >= 60 ? 'high' : f.score >= 35 ? 'mid' : 'low');
        chip.textContent = f.score + '%';
        if (f.missing && f.missing.length) chip.title = 'Not in your profile yet: ' + f.missing.slice(0, 12).join(', ');
      } else {
        chip.className = 'fit none';
        chip.textContent = corpus ? '-' : '';
        chip.title = corpus ? 'No requirements could be read from this posting.' : 'Log in to Job Genie to see how each job fits your profile.';
      }
      tdFit.appendChild(chip);
      for (const [text, cls] of [[String(i + 1), 'num'], ['', 'fitcell'], [j.board || '—', 'nowrap'],
        [j.company || '—', 'nowrap'],
        [title, ''], [j.location || '—', ''], [posted, 'nowrap']]) {
        if (cls === 'fitcell') { tr.appendChild(tdFit); continue; }
        const td = document.createElement('td');
        td.className = cls; td.textContent = text;
        tr.appendChild(td);
      }
      const td = document.createElement('td');
      const a = document.createElement('a');
      a.href = j.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.textContent = 'Open';
      a.addEventListener('click', () => { opened.add(j.url); tr.className = 'opened'; });
      td.appendChild(a);
      tr.appendChild(td);
      frag.appendChild(tr);
    });
    body.appendChild(frag);
    $('jobsEmpty').style.display = rows.length ? 'none' : '';
    $('jobsEmpty').textContent = jobs.length
      ? 'Every job here has already been exported. Untick the box to see them.'
      : 'Add a company, then fetch.';
    $('jobCount').textContent = String(rows.length);
    const firms = new Set(rows.map((j) => j.company).filter(Boolean)).size;
    $('jobSummary').textContent = rows.length && firms
      ? 'across ' + firms + ' compan' + (firms === 1 ? 'y' : 'ies') : '';
    // Never hide silently: say how many are being held back and why.
    const exported = $('freshOnly').checked ? jobs.length - A.freshOnly(jobs, taken).length : 0;
    const seenBefore = $('newOnly').checked ? A.freshOnly(jobs, $('freshOnly').checked ? taken : {}).filter((j) => !isNewJob(j)).length : 0;
    $('takenCount').textContent = exported ? '(' + exported + ' hidden)' : '';
    $('seenCount').textContent = seenBefore ? '(' + seenBefore + ' seen on an earlier day, hidden)' : '';
    updateJobsSoFar();
    for (const id of ['downloadJobsCsv', 'downloadJobsScraperCsv', 'copyJobUrls', 'tickTop']) $(id).disabled = !rows.length;
    $('downloadAllJobsCsv').disabled = !jobs.length;
    $('tickAll').checked = rows.length > 0 && rows.every((j) => ticked.has(j.url));
    updateSendButton();
  }

  function updateSendButton() {
    const shown = new Set(shownJobs().map((j) => j.url));
    const n = [...ticked].filter((u) => shown.has(u)).length;
    $('sendToBulk').disabled = !n;
    $('sendToBulk').textContent = n ? 'Send ' + n + ' to Bulk Apply' : 'Send to Bulk Apply';
  }

  // ---- how well each posting fits the profile
  //
  // Read once per posting and remembered, a few at a time so the page
  // stays responsive while a few hundred are scored.
  let scoring = false;
  async function scoreJobs() {
    if (scoring || !M || !corpus) { $('fitStatus').textContent = corpus ? '' : 'Log in to Job Genie to sort by fit.'; return; }
    const todo = jobs.filter((j) => j && j.url && !fit[j.url] && j.text);
    if (!todo.length) { $('fitStatus').textContent = ''; return; }
    scoring = true;
    let done = 0;
    for (const j of todo) {
      const r = M.score(j.text, corpus);
      fit[j.url] = r ? { score: r.score, missing: r.missing.slice(0, 15) } : { score: null };
      done++;
      if (done % 8 === 0) {
        $('fitStatus').textContent = 'Checking fit: ' + done + ' of ' + todo.length + '...';
        await new Promise((r2) => setTimeout(r2, 0));
      }
    }
    // Only the postings still listed are kept.
    const live = new Set(jobs.map((j) => j.url));
    for (const u of Object.keys(fit)) if (!live.has(u)) delete fit[u];
    await save(FIT_KEY, fit);
    scoring = false;
    $('fitStatus').textContent = 'Fit checked against your profile.';
    renderJobs();
  }

  async function loadProfile() {
    profile = (await load('ats_profile')) || null;
    corpus = M && profile ? M.profileText(profile) : '';
  }

  /** Your past job titles and your city, from the Job Genie profile. */
  function fillFromProfile(auto) {
    if (!profile || !M) {
      if (!auto) setStatus('No profile found. Log in to Job Genie from the popup first.', true);
      return false;
    }
    const titles = M.profileTitles(profile, 12);
    if (!titles.length) { if (!auto) setStatus('Your profile has no job titles yet.', true); return false; }
    $('keywords').value = titles.join(', ');
    const place = [profile.city, profile.country].filter(Boolean).join(', ');
    if (place && !$('extraLocations').value.trim()) $('extraLocations').value = place;
    for (const i of document.querySelectorAll('input[name="scope"]')) i.checked = true;
    if ($('timeFilter').value === 'all' || auto) $('timeFilter').value = '72hours';
    regenerate();
    setStatus((auto ? 'Started from your profile: ' : 'Filled from your profile: ') + titles.length + ' job title'
      + (titles.length === 1 ? '' : 's') + (place ? ', ' + place : '') + ', remote and on-site, last 72 hours. Edit anything.');
    return true;
  }

  // ---- the morning fetch
  function describeAuto(cfg, last) {
    const bits = [];
    if (cfg && cfg.enabled) {
      bits.push('On: every day at ' + String(cfg.hour == null ? 8 : cfg.hour).padStart(2, '0') + ':00, while Chrome is open.');
    }
    if (last && last.at) {
      const when = new Date(last.at).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
      bits.push('Last morning fetch ' + when + ': ' + (last.note || (last.newCount + ' new of ' + last.matched + ' matching')) + '.');
    }
    $('autoFetchStatus').textContent = bits.join(' ');
  }

  async function saveAuto() {
    const cfg = { enabled: $('autoFetch').checked, hour: Number($('autoFetchHour').value) };
    await save(AUTO_KEY, cfg);
    try { chrome.runtime.sendMessage({ action: 'JG_DAILY_SCHEDULE' }, () => void chrome.runtime.lastError); } catch (e) {}
    describeAuto(cfg, await load(LAST_AUTO_KEY));
  }

  async function fetchJobs() {
    const form = readForm();
    const btn = $('fetchJobs');
    btn.disabled = true;
    const all = [];
    const failed = [];
    let unreadable = 0;
    let done = 0;

    // Several at a time, through the same code the morning fetch uses.
    // Workday sites are searched by your title words, in your countries.
    const got = await F.fetchCompanies(companies, Object.assign(F.workdayOpts ? F.workdayOpts(form) : {}, {
      onProgress: (done, total) => setJobStatus('Asking the boards… (' + done + ' of ' + total + ')'),
    }));
    all.push.apply(all, got.all);
    failed.push.apply(failed, got.failed);
    unreadable += got.unreadable;
    // Your Euro Top Tech member board, through your website: the newest
    // postings it keeps, through the same filters as every board.
    if (window.EuroTopTech) {
      setJobStatus('Asking Euro Top Tech for the newest postings…');
      const ett = await window.EuroTopTech.fetchJobs({ days: window.EuroTopTech.daysFor(form.time) });
      all.push.apply(all, ett.jobs);
      if (ett.error) failed.push('Euro Top Tech (' + ett.error + ')');
    }

    const fetched = all.length;
    // The same filters the searches use. A board reply is structured, so
    // these are applied to the real title and the real description
    // rather than to whatever Google indexed.
    const filters = {
      titles: current.titles || [],
      locations: current.locations || [],
      remote: F.remoteMode(form),
      exclude: D.parseKeywords(form.excludeTerms).concat(D.seniorityTerms(form.excludeSeniority)),
      require: D.parseKeywords(form.requireTerms),
    };
    jobs = A.dedupe(A.matchJobs(A.recentOnly(all, form.time), filters));
    // Workday lists carry no descriptions: read for the matches, then the
    // same filters again on the full postings.
    if (F.fillWorkday && jobs.some((j) => j.board === 'Workday')) {
      setJobStatus('Reading the Workday postings that match…');
      jobs = A.dedupe(A.matchJobs(A.recentOnly(await F.fillWorkday(jobs, { max: 60 }), form.time), filters));
    }
    seen = A.markSeen((await load(SEEN_KEY)) || {}, jobs, Date.now());
    await save(SEEN_KEY, seen);
    await save(JOBS_KEY, jobs);
    renderJobs();
    scoreJobs();
    btn.disabled = !companies.length;

    const fresh = jobs.filter(isNewJob).length;
    const bits = [jobs.length + ' of ' + fetched + ' postings match your keywords, '
      + (D.TIME_FILTERS[form.time] || form.time).toLowerCase() + '; ' + fresh + ' new since your last visit.'];
    if (unreadable) bits.push(unreadable + ' record' + (unreadable === 1 ? '' : 's') + ' could not be read.');
    if (failed.length) bits.push('No answer from ' + failed.join(', ') + '.');
    setJobStatus(bits.join(' '), !!failed.length && !jobs.length);
  }

  // ---- wire up
  async function init() {
    buildControls();
    // YOUR LIST IS THE DEFAULT, applied once over what was saved: the page
    // opens on it every day, and your edits after that are kept.
    let savedSettings = await window.MySearchList.applyOnce().catch(() => null);
    savedSettings = (await window.MySearchList.widenWindowOnce().catch(() => null)) || savedSettings;
    if (!savedSettings) savedSettings = await load(SETTINGS_KEY);
    writeForm(savedSettings);
    await loadProfile();
    document.querySelector('.settings').addEventListener('input', regenerate);
    document.querySelector('.settings').addEventListener('change', regenerate);
    $('batchSize').addEventListener('change', () => save(SETTINGS_KEY, readForm()));
    for (const id of ['filterPlatform', 'filterScope']) $(id).addEventListener('change', () => { batchCursor = 0; applyFilters(); renderTable(); });
    $('filterText').addEventListener('input', () => { batchCursor = 0; applyFilters(); renderTable(); });

    // One click back to your list: the titles and the places.
    $('loadPreset').addEventListener('click', async () => {
      const saved = await load(PRESET_KEY);
      const kw = saved && typeof saved === 'object' ? saved.keywords : saved;
      const places = saved && typeof saved === 'object' ? saved.extraLocations : null;
      $('keywords').value = kw || DEFAULT_PRESET;
      $('extraLocations').value = places != null ? places : DEFAULT_PLACES;
      regenerate();
      setStatus('Loaded your list.');
    });
    $('savePreset').addEventListener('click', async () => {
      await save(PRESET_KEY, { keywords: $('keywords').value, extraLocations: $('extraLocations').value });
      setStatus('Saved these job titles and places as your list.');
    });
    $('clearKeywords').addEventListener('click', () => { $('keywords').value = ''; regenerate(); $('keywords').focus(); });

    // The list rebuilds as you type, so this button is not what makes
    // the searches exist. It is what tells you they do: something to
    // press when you have finished typing, which is what the page was
    // missing entirely.
    $('runSearch').addEventListener('click', () => {
      regenerate();
      showTab('tabSearches');
      // Only scroll if the list is actually off-screen, which it is on a
      // narrow window where the columns stack. On a wide one the results
      // are already beside the button and scrolling just moves the page
      // out from under you.
      const box = $('paneSearches').getBoundingClientRect();
      if (box.top > window.innerHeight - 80) $('paneSearches').scrollIntoView({ block: 'start' });
      setStatus(current.searches.length
        ? 'Built ' + current.searches.length + ' search' + (current.searches.length === 1 ? '' : 'es') + '.'
        : 'Add some keywords and pick at least one job board and remote option.',
      !current.searches.length);
    });
    for (const [tab] of TABS) $(tab).addEventListener('click', () => showTab(tab));
    // The jobs figure on the search tab is the answer to "where are the
    // actual jobs", so it takes you there.
    $('goToJobs').addEventListener('click', () => showTab('tabJobs'));

    $('copyUrls').addEventListener('click', () => copy(D.toText(visible), visible.length + ' URLs'));
    $('copyQueries').addEventListener('click', () => copy(visible.map((s) => s.query).join('\n') + '\n', visible.length + ' queries'));
    $('downloadTxt').addEventListener('click', () => download(D.toText(visible), 'txt', 'text/plain'));
    $('downloadCsv').addEventListener('click', () => download(D.toCsv(visible), 'csv', 'text/csv'));
    $('downloadJson').addEventListener('click', () => download(JSON.stringify(visible, null, 2), 'json', 'application/json'));

    // EVERY SEARCH IN ONE FILE FOR THE SCRAPER, AND ITS RESULTS BACK IN.
    //
    // An earlier export of these search URLs was removed: imported into an
    // application queue, a file of search pages is zero jobs. This one is a
    // round trip. Ultimate Web Scraper (Extract lists, Upload CSV) opens
    // each search and writes every result into one CSV; "Import scraped
    // .csv" on the Actual jobs tab reads the jobs out of that file. Same
    // format as the jobs export: nothing in a cell its importer can trip on.
    $('downloadSearchScraperCsv').addEventListener('click', () => {
      if (refuseEmpty(visible.length, 'press Build searches first.', setStatus)) return;
      const stamp = new Date().toISOString().slice(0, 10);
      const rows = visible.map((s) => ({ url: s.url, location: s.location || 'any', remote: s.scope || '', page: s.page || 1 }));
      downloadAs(A.toScraperCsv(rows, ['location', 'remote', 'page']), 'searches-for-scraper-' + stamp + '.csv', 'text/csv');
      const engine = ($('engine') && $('engine').value) || 'google';
      setStatus('Downloaded ' + rows.length + ' search URLs for the scraper. In Ultimate Web Scraper: Extract lists, Upload CSV, pick the result links on the first page, set a delay between pages, run, export one CSV, then use "Import scraped .csv" on the Actual jobs tab.'
        + (engine === 'google' && rows.length > 100 ? ' Google shows a robot check after many pages in a row: for a big run, pick DuckDuckGo under Search engine first, or export a smaller batch with the filter.' : ''));
    });
    // COLLECT EVERY JOB AUTOMATICALLY.
    //
    // The searches below, read in the background (search-collect.js): no
    // tabs, no scraper, nothing to press after this. The jobs land in
    // Actual jobs as they are found, and one CSV of all of them is saved
    // to your Downloads at the end.
    let collectWasRunning = false;
    function showCollect(p) {
      const running = !!(p && p.running && Date.now() - (p.at || 0) < 10 * 60 * 1000);
      collecting = running;
      $('collectAll').disabled = running || !visible.length;
      $('collectStop').style.display = running ? '' : 'none';
      $('collectStatus').textContent = p && p.message ? p.message : '';
      if (collectWasRunning && !running) {
        load(JOBS_KEY).then((j) => { jobs = j || []; renderJobs(); scoreJobs(); });
        loadHarvested();
      }
      collectWasRunning = running;
    }
    $('collectAll').addEventListener('click', () => {
      if (refuseEmpty(visible.length, 'press Build searches first.', setStatus)) return;
      const searches = visible.map((s) => ({ query: s.query, time: s.time, page: s.page }));
      showCollect({ running: true, at: Date.now(), message: 'Starting ' + searches.length + ' searches...' });
      try { chrome.runtime.sendMessage({ action: 'JG_COLLECT_START', searches }, () => void chrome.runtime.lastError); } catch (e) {}
    });
    $('collectStop').addEventListener('click', () => {
      $('collectStatus').textContent = 'Stopping...';
      try { chrome.runtime.sendMessage({ action: 'JG_COLLECT_STOP' }, () => void chrome.runtime.lastError); } catch (e) {}
    });
    if (hasChromeStorage) {
      load('jg_collect_progress').then((p) => showCollect(p || null));
      if (chrome.storage.onChanged) chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes.jg_collect_progress) showCollect(changes.jg_collect_progress.newValue);
      });
    }
    $('openBatch').addEventListener('click', openBatch);
    $('resetBatch').addEventListener('click', () => { batchCursor = 0; opened.clear(); renderTable(); setStatus(''); });

    try { await F.addKnownEmployers(); } catch (e) {}
    companies = (await load(COMPANIES_KEY)) || [];
    // THE STARTER EMPLOYERS, HERE TOO.
    //
    // Every board API needs the company, and this list was only ever built
    // from Google results you opened, so "Actual jobs" asked a handful of
    // companies and found a handful of jobs. The built-in employers join
    // once, shared with Apply for me: one you remove does not come back.
    if (hasChromeStorage && Array.isArray(window.StarterCompanies)) {
      try {
        const STARTER_KEY = 'jg_starter_seen';
        const seen = new Set((await load(STARTER_KEY)) || []);
        const have = new Set(companies.map((x) => x.board + ':' + String(x.token).toLowerCase()));
        const add = [];
        for (const x of window.StarterCompanies) {
          const k = x.board + ':' + String(x.token).toLowerCase();
          if (!seen.has(k) && !have.has(k)) add.push({ board: x.board, token: x.token });
          seen.add(k);
        }
        if (add.length) {
          companies = companies.concat(add);
          await save(COMPANIES_KEY, companies);
        }
        await save(STARTER_KEY, [...seen]);
      } catch (e) {}
    }
    renderCompanies();
    // Real job links are what this page is for; the Google searches are
    // the way to find more employers, one tab over.
    showTab('tabJobs');

    // THE LIST SURVIVES CLOSING THE PAGE.
    //
    // A fetch lived in a local variable, so shutting the tab threw away
    // every job it had just collected and the next visit started at
    // zero. Both the list and the record of what has been exported are
    // pruned on load: a posting nobody applied to in a month is filled,
    // and an unbounded list turns a daily run into an archive crawl.
    const now = new Date();
    jobs = A.pruneOlderThan((await load(JOBS_KEY)) || [], KEEP_DAYS, now, 'postedAt');
    taken = A.pruneExported((await load(TAKEN_KEY)) || {}, KEEP_DAYS * 3, now);
    fit = (await load(FIT_KEY)) || {};
    $('freshOnly').addEventListener('change', renderJobs);
    $('newOnly').addEventListener('change', renderJobs);
    $('sortJobs').addEventListener('change', renderJobs);
    $('tickAll').addEventListener('change', () => {
      for (const j of shownJobs()) { if ($('tickAll').checked) ticked.add(j.url); else ticked.delete(j.url); }
      renderJobs();
    });
    $('tickTop').addEventListener('click', () => {
      for (const j of sortedJobs().slice(0, 10)) ticked.add(j.url);
      renderJobs();
    });
    $('fillFromProfile').addEventListener('click', () => fillFromProfile(false));
    renderJobs();
    scoreJobs();

    for (let h = 5; h <= 12; h++) $('autoFetchHour').add(new Option(String(h).padStart(2, '0') + ':00', String(h)));
    const autoCfg = (await load(AUTO_KEY)) || {};
    $('autoFetch').checked = !!autoCfg.enabled;
    $('autoFetchHour').value = String(autoCfg.hour == null ? 8 : autoCfg.hour);
    describeAuto(autoCfg, await load(LAST_AUTO_KEY));
    $('autoFetch').addEventListener('change', saveAuto);
    $('autoFetchHour').addEventListener('change', saveAuto);
    // The number on the toolbar icon is read by opening this page.
    try { chrome.runtime.sendMessage({ action: 'JG_DAILY_CLEAR_BADGE' }, () => void chrome.runtime.lastError); } catch (e) {}
    await loadHarvested();
    $('useHarvested').addEventListener('click', useHarvested);
    $('clearHarvested').addEventListener('click', async () => {
      await save(HARVEST_KEY, []);
      await loadHarvested();
      setJobStatus('Cleared the picked-up URLs.');
    });
    // The content script writes while this page is open, so the count
    // must not be a snapshot taken once at load.
    if (hasChromeStorage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes[HARVEST_KEY]) loadHarvested();
        // The morning fetch ran while this page was open.
        if (area === 'local' && changes[LAST_AUTO_KEY]) {
          load(JOBS_KEY).then((j) => { jobs = j || []; renderJobs(); scoreJobs(); });
          load(AUTO_KEY).then((cfg) => describeAuto(cfg || {}, changes[LAST_AUTO_KEY].newValue));
        }
        if (area === 'local' && changes.ats_profile) loadProfile().then(() => { fit = {}; scoreJobs(); });
        if (area === 'local' && changes[COMPANIES_KEY]) {
          load(COMPANIES_KEY).then((c) => { companies = c || []; renderCompanies(); });
        }
      });
    }
    $('addCompanies').addEventListener('click', addCompanies);
    $('clearCompanies').addEventListener('click', async () => {
      companies = [];
      await save(COMPANIES_KEY, companies);
      renderCompanies();
      setJobStatus('Forgot every company.');
    });
    $('fetchJobs').addEventListener('click', fetchJobs);
    // EXPORTING IS TAKING.
    //
    // Whatever leaves in a file is on its way into an application queue,
    // so it is recorded as taken and drops out of tomorrow's list. That
    // is what makes a daily run daily rather than the same list again.
    async function recordTaken(rows) {
      taken = A.markExported(taken, rows.map((j) => j.url));
      await save(TAKEN_KEY, taken);
      renderJobs();
    }

    // EVERY JOB, AND NOTHING TAKEN.
    //
    // The whole list, whatever the filters show, as a copy: nothing is
    // marked exported, so tomorrow's list and Find jobs for me still have
    // them. The same file a Collect run saves at the end.
    $('downloadAllJobsCsv').addEventListener('click', () => {
      if (refuseEmpty(jobs.length, companies.length
        ? 'press "Fetch today\'s postings" or Collect first.'
        : 'add a company, then fetch.', setJobStatus)) return;
      const stamp = new Date().toISOString().slice(0, 10);
      downloadAs(A.toCsv(jobs), 'all-jobs-' + stamp + '.csv', 'text/csv');
      setJobStatus('Downloaded all ' + jobs.length + ' job' + (jobs.length === 1 ? '' : 's') + '. Nothing was marked exported.');
    });
    $('downloadJobsCsv').addEventListener('click', async () => {
      const rows = shownJobs();
      if (refuseEmpty(rows.length, companies.length
        ? 'press "Fetch today\'s postings" first.'
        : 'add a company, then fetch.', setJobStatus)) return;
      const stamp = new Date().toISOString().slice(0, 10);
      downloadAs(A.toCsv(rows), 'jobs-' + stamp + '.csv', 'text/csv');
      await recordTaken(rows);
      setJobStatus('Downloaded ' + rows.length + ' job' + (rows.length === 1 ? '' : 's')
        + '. Marked as exported, so they will not come back tomorrow.');
    });
    // Real posting URLs, in the format the scraper can read. This is the
    // shorter route to the same place: no Google, no result pages, just
    // the jobs.
    $('downloadJobsScraperCsv').addEventListener('click', async () => {
      const rows = shownJobs();
      if (refuseEmpty(rows.length, companies.length
        ? 'press "Fetch today\'s postings" first.'
        : 'add a company, then fetch.', setJobStatus)) return;
      const stamp = new Date().toISOString().slice(0, 10);
      downloadAs(A.toScraperCsv(rows, ['board', 'company', 'title', 'location', 'postedAt']),
        'job-urls-for-scraper-' + stamp + '.csv', 'text/csv');
      await recordTaken(rows);
      setJobStatus('Downloaded ' + rows.length + ' job URL'
        + (rows.length === 1 ? '' : 's') + ', ready to import. Marked as exported.');
    });
    // Straight into the Bulk Apply queue. Sending is exporting, so the
    // rows are recorded as taken like every other export.
    $('sendToBulk').addEventListener('click', async () => {
      let rows = shownJobs().filter((j) => ticked.has(j.url));
      if (refuseEmpty(rows.length, 'tick the jobs to send first.', setJobStatus)) return;
      // Euro Top Tech: one apply link per job sent.
      const ett = window.EuroTopTech && rows.some((j) => j.ettJobId) ? await window.EuroTopTech.resolveForBulk(rows) : { rows, failed: [] };
      rows = rows.filter((j) => !j.ettJobId || ett.rows.some((x) => x.ettJobId === j.ettJobId));
      if (!rows.length) { setJobStatus('Not sent: ' + ett.failed.join('; ') + '.', true); return; }
      const r = await new Promise((resolve) => {
        try {
          chrome.runtime.sendMessage({ action: 'JG_BULK_ADD', items: ett.rows.map((j) => ({ url: j.url, title: j.title, company: j.company, source: 'Daily Job Search' })) },
            (x) => { void chrome.runtime.lastError; resolve(x || { error: 'Job Genie did not answer.' }); });
        } catch (e) { resolve({ error: e.message }); }
      });
      if (r.error) { setJobStatus('Could not send to Bulk Apply: ' + r.error, true); return; }
      for (const j of rows) ticked.delete(j.url);
      await recordTaken(rows);
      const bits = ['Sent ' + r.added + ' job' + (r.added === 1 ? '' : 's') + ' to Bulk Apply'];
      if (ett.failed.length) bits.push('not sent: ' + ett.failed.join('; '));
      if (r.already) bits.push(r.already + ' you already applied to were marked Skipped');
      if (r.duplicates) bits.push(r.duplicates + ' were already in the queue');
      setJobStatus(bits.join(', ') + '. Open Bulk Apply and press Start.');
    });
    // The scraper's file, any columns: every job in it joins this list (and
    // "job URLs found so far"), and every employer in it joins the
    // companies whose boards are asked each day.
    $('importScraped').addEventListener('click', () => $('importScrapedFile').click());
    $('importScrapedFile').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      let text = '';
      try { text = await f.text(); } catch (err) { setJobStatus('Could not read ' + f.name + '.', true); return; }
      const found = A.postingsInText(text);
      if (!found.length) {
        setJobStatus('No Greenhouse, Lever or Ashby job links in ' + f.name + '. In the scraper, make sure the column with each result\'s link is included.', true);
        return;
      }
      const now = Date.now();
      const before = new Set(harvested.map((h) => String(h.url).toLowerCase()));
      const add = found.filter((j) => !before.has(j.url.toLowerCase())).map((j) => ({ url: j.url, board: j.board, company: j.company, seenAt: now }));
      harvested = harvested.concat(add);
      await save(HARVEST_KEY, harvested);
      const hits = A.harvestTokens(found.map((j) => j.url));
      const have = new Set(companies.map((c) => c.board + ':' + String(c.token).toLowerCase()));
      const newCompanies = hits.filter((c) => !have.has(c.board + ':' + String(c.token).toLowerCase()));
      if (newCompanies.length) { companies = companies.concat(newCompanies); await save(COMPANIES_KEY, companies); renderCompanies(); }
      await loadHarvested();
      await useHarvested();
      setJobStatus('Imported ' + found.length + ' job' + (found.length === 1 ? '' : 's') + ' from ' + f.name
        + ' (' + add.length + ' new)' + (newCompanies.length ? ', and ' + newCompanies.length + ' new employer' + (newCompanies.length === 1 ? '' : 's') + ' whose boards are now checked each day' : '')
        + '. Press "Fetch today\'s postings" for their titles and dates, or send them to Bulk Apply.');
    });
    $('copyJobUrls').addEventListener('click', async () => {
      const rows = shownJobs();
      await copy(rows.map((j) => j.url).join('\n') + '\n', rows.length + ' job URLs', setJobStatus);
      await recordTaken(rows);
    });

    regenerate();
    // First visit, nothing typed or saved yet: start from the profile.
    if (!savedSettings && !$('keywords').value.trim()) fillFromProfile(true);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
