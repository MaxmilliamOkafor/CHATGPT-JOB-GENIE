/* Daily Job Search (Boolean) -- page controller.
 * Query building lives in daily-job-search-engine.js; this file only
 * reads the form, renders the list and exports it. */
(function () {
  'use strict';
  const D = window.DailyJobSearch;
  const SETTINGS_KEY = 'dailyJobSearchSettings';
  const PRESET_KEY = 'dailyJobSearchPreset';

  // Built-in starting list, used by "Load my saved list" until one is saved.
  const DEFAULT_PRESET = 'Risk, Security, Fraud, Analyst, Business, Reporting, Compliance, Privacy, Regulatory, Customer, Client, Account, Consultant, Advisory, Presales, Governance, Audit, Assurance, Delivery, Service, Operations, Project, Programme, Scrum, Deployment, Implementation, Onboarding, Product, Strategy, Transformation, Risk Analyst, Risk Manager, GRC, Business Analyst, Systems Analyst, Reporting Analyst, Compliance Analyst, Compliance Manager, Customer Success, Account Manager, Client Manager, Technology Consultant, Solutions Consultant, Implementation Specialist, IT Audit, Controls Analyst, Service Delivery, Operations Manager, IT Service Manager, Project Manager, Program Manager, Project Coordinator, Operations Analyst, Business Operations, Operations Specialist, Product Owner, Product Manager, Onboarding Specialist, GRC Analyst, IT Risk Analyst, Third Party Risk, Business Systems Analyst, Functional Consultant, Data Privacy Analyst, Regulatory Technology, Customer Success Manager, Technical Account Manager, Client Services Manager, Implementation Consultant, Presales Consultant, AI Governance, IT Governance, IT Auditor, Service Delivery Manager, IT Operations Manager, Incident Manager, IT Project Manager, Technical Program Manager, Scrum Master, Product Operations, Revenue Operations, Onboarding Manager, Partner Manager, Data, Healthcare, Technology, Python, SQL, Technical, Cybersecurity, Management, Switzerland, AWS, Cloud, Germany, AI, Digital, Solutions, Quant, Fintech, Azure, Computer Science';

  const $ = (id) => document.getElementById(id);
  let current = { searches: [] };
  let visible = [];
  let batchCursor = 0;
  const opened = new Set();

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
    $('timeFilter').value = o.time;
    $('engine').value = o.engine;
    $('maxWords').value = o.maxWords;
    $('maxPerQuery').value = o.maxPerQuery;
    $('pages').value = o.pages;
    $('showOmitted').checked = !!o.showOmitted;
    $('batchSize').value = o.batchSize;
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
    const st = current.stats || {};
    const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
    $('summaryText').textContent = current.searches.length
      ? 'searches: ' + plural(st.keywords, 'keyword') + ' across ' + plural(st.platforms, 'board') + ', ' + plural(st.scopes, 'remote option') + ', ' + plural(st.locationRuns, 'location run')
      : 'searches';
    for (const id of ['copyUrls', 'copyQueries', 'downloadTxt', 'downloadCsv', 'downloadJson', 'openBatch']) $(id).disabled = !visible.length;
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
    batchCursor = 0;
    renderLocations();
    refreshFilters();
    applyFilters();
    renderTable();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => save(SETTINGS_KEY, form), 300);
  }

  // ---- export
  async function copy(text, what) {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('Copied ' + what + '.');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      setStatus(ok ? 'Copied ' + what + '.' : 'Could not copy. Use a download instead.', !ok);
    }
  }

  function download(content, ext, mime) {
    const stamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'daily-job-search-' + stamp + '.' + ext;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setStatus('Downloaded ' + visible.length + ' searches as .' + ext + '.');
  }

  // ---- open in tabs, a batch at a time so the browser isn't flooded
  function updateBatchStatus() {
    $('batchStatus').textContent = visible.length ? Math.min(batchCursor, visible.length) + ' of ' + visible.length + ' opened' : '';
    $('openBatch').disabled = !visible.length || batchCursor >= visible.length;
  }
  function openUrl(url) {
    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) chrome.tabs.create({ url, active: false });
    else window.open(url, '_blank', 'noopener');
  }
  function openBatch() {
    const size = Math.min(50, Math.max(1, Number($('batchSize').value) || 10));
    const slice = visible.slice(batchCursor, batchCursor + size);
    for (const s of slice) { openUrl(s.url); opened.add(s.url); }
    batchCursor += slice.length;
    renderTable();
    setStatus('Opened ' + slice.length + ' tab' + (slice.length === 1 ? '' : 's') + '.');
  }

  // ---- wire up
  async function init() {
    buildControls();
    writeForm(await load(SETTINGS_KEY));
    document.querySelector('.settings').addEventListener('input', regenerate);
    document.querySelector('.settings').addEventListener('change', regenerate);
    $('batchSize').addEventListener('change', () => save(SETTINGS_KEY, readForm()));
    for (const id of ['filterPlatform', 'filterScope']) $(id).addEventListener('change', () => { batchCursor = 0; applyFilters(); renderTable(); });
    $('filterText').addEventListener('input', () => { batchCursor = 0; applyFilters(); renderTable(); });

    $('loadPreset').addEventListener('click', async () => {
      const saved = await load(PRESET_KEY);
      $('keywords').value = saved || DEFAULT_PRESET;
      regenerate();
      setStatus(saved ? 'Loaded your saved list.' : 'Loaded the starter list. Edit it and press "Save as my list".');
    });
    $('savePreset').addEventListener('click', async () => {
      await save(PRESET_KEY, $('keywords').value);
      setStatus('Saved this keyword list.');
    });
    $('clearKeywords').addEventListener('click', () => { $('keywords').value = ''; regenerate(); $('keywords').focus(); });

    $('copyUrls').addEventListener('click', () => copy(D.toText(visible), visible.length + ' URLs'));
    $('copyQueries').addEventListener('click', () => copy(visible.map((s) => s.query).join('\n') + '\n', visible.length + ' queries'));
    $('downloadTxt').addEventListener('click', () => download(D.toText(visible), 'txt', 'text/plain'));
    $('downloadCsv').addEventListener('click', () => download(D.toCsv(visible), 'csv', 'text/csv'));
    $('downloadJson').addEventListener('click', () => download(JSON.stringify(visible, null, 2), 'json', 'application/json'));
    $('openBatch').addEventListener('click', openBatch);
    $('resetBatch').addEventListener('click', () => { batchCursor = 0; opened.clear(); renderTable(); setStatus(''); });

    regenerate();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
