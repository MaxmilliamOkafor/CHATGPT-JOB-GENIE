// "Collect every job automatically": every search read in the background
// through Bing and DuckDuckGo, every job kept, one CSV saved, no scraper.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const path = require('path');
const DIR = path.join(__dirname, '..');
global.self = globalThis;
const store = {};
const downloads = [];
global.chrome = {
  storage: { local: {
    get: async (keys) => { const o = {}; for (const k of [].concat(keys)) if (k in store) o[k] = JSON.parse(JSON.stringify(store[k])); return o; },
    set: async (o) => { Object.assign(store, JSON.parse(JSON.stringify(o))); },
  } },
  downloads: { download: async (d) => { downloads.push(d); return 1; } },
};
require(path.join(DIR, 'daily-job-search-engine.js'));
require(path.join(DIR, 'job-board-api.js'));
const S = require(path.join(DIR, 'search-collect.js'));

const page = (links) => '<html><body>' + links.map((u) => '<a href="' + u + '">Job</a>').join('') + '</body></html>';
const searches = Array.from({ length: 6 }, (_, i) => ({ query: '("Risk Analyst" OR "GRC") site:greenhouse.io ' + i, time: 'week', page: 1 }));

(async () => {
  // Plan
  const items = S.plan(searches.concat(searches[0], { query: searches[0].query, page: 2 }));
  t('one item per search and page', items.length === 7, items.length);
  t('DuckDuckGo only, as chosen, never Google', S.ENGINES.join() === 'duckduckgo' && /^https:\/\/html\.duckduckgo\.com\/html\/\?q=/.test(S.urlFor('duckduckgo', items[0], new Date())));
  t('a second page is DuckDuckGo\'s next 30', /&s=30&dc=31$/.test(S.urlFor('duckduckgo', items[6], new Date())), S.urlFor('duckduckgo', items[6], new Date()));

  // Taking turns, and reading the jobs
  const asked = [];
  const ok = async (u) => { asked.push(/bing/.test(u) ? 'bing' : 'ddg'); return { ok: true, status: 200, text: async () => page(['https://job-boards.greenhouse.io/acme/jobs/' + (100 + asked.length)]) }; };
  const got = [];
  const r = await S.collect(items.slice(0, 4), { fetch: ok, gapMs: 0, onStep: (jobs) => { got.push(...jobs); } });
  t('every search goes to DuckDuckGo', asked.join(',') === 'ddg,ddg,ddg,ddg', asked.join(','));
  t('every job on each results page is kept', got.length === 4 && got.every((j) => /greenhouse\.io\/acme\/jobs\/\d+$/.test(j.url)), JSON.stringify(got));
  t('and it finishes', r.done && r.next === 4);

  // A robot check: it stops there, asks nothing more and solves nothing
  let asked2 = 0;
  const ddgBlocks = async () => { asked2++; return asked2 < 3
    ? { ok: true, status: 200, text: async () => page(['https://jobs.lever.co/acme/1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6' + asked2]) }
    : { ok: true, status: 202, text: async () => '<div class="anomaly-modal">Unfortunately, bots use DuckDuckGo too</div>' }; };
  const r2 = await S.collect(items, { fetch: ddgBlocks, gapMs: 0 });
  t('a robot check stops the run where it was', r2.reason === 'blocked' && r2.next === 2 && asked2 === 3 && !r2.done, JSON.stringify(r2) + ' ' + asked2);
  const r3 = await S.collect(items, { fetch: async () => ({ ok: false, status: 429, text: async () => '' }), gapMs: 0 });
  t('"too many requests" stops it too', r3.reason === 'blocked' && r3.next === 0 && !r3.done);

  // Offline: nothing is counted as read, and the run stops to wait.
  const r4 = await S.collect(items, { fetch: async () => { throw new Error('offline'); }, gapMs: 0 });
  t('offline, it stops and no search is counted as read', r4.reason === 'offline' && r4.next === 0 && !r4.done, JSON.stringify(r4));
  let n4 = 0;
  const flaky = async () => { n4++; if (n4 === 2) throw new Error('blip'); return { ok: true, status: 200, text: async () => page([]) }; };
  const r5 = await S.collect(items.slice(0, 4), { fetch: flaky, gapMs: 0 });
  t('one dropped answer does not stop the run', r5.done && r5.next === 4, JSON.stringify(r5));
  // DuckDuckGo's 202 "are you a bot" page
  const r6 = await S.collect(items, { fetch: async () => ({ ok: true, status: 202, text: async () => '<html>Unfortunately, bots use DuckDuckGo too.</html>' }), gapMs: 0 });
  t('DuckDuckGo\'s bot page stops the run', r6.reason === 'blocked' && r6.next === 0);

  // The whole run in the background worker
  store.dailyJobSearchJobs = [];
  let n = 0;
  const fresh = async () => { n++; return { ok: true, status: 200, text: async () => page(['https://jobs.ashbyhq.com/acme/0f1e2d3c-4b5a-6789-abcd-ef01234567' + String(n).padStart(2, '0'), 'https://www.google.com/search?q=x']) }; };
  const out = await S.run({ searches, fetch: fresh, gapMs: 0 });
  t('the jobs land in Actual jobs', (store.dailyJobSearchJobs || []).length === 6 && (store.dailyJobSearchHarvestedJobs || []).length === 6, JSON.stringify(out));
  const csvText = downloads[0] ? Buffer.from(downloads[0].url.split('base64,')[1] || '', 'base64').toString('utf8') : '';
  t('one CSV of all of them is saved to Downloads, nothing marked exported',
    downloads.length === 1 && /^Job Genie\/all-jobs-\d{4}-\d{2}-\d{2}\.csv$/.test(downloads[0].filename) && (csvText.match(/ashbyhq/g) || []).length === 6 && !store.dailyJobSearchExported, csvText.slice(0, 200));
  t('and the page is told it is done', store.jg_collect_progress.running === false && /Done: 6 searches read, 6 new jobs/.test(store.jg_collect_progress.message), store.jg_collect_progress.message);

  // Stop, then carry on where it stopped
  const many = Array.from({ length: 30 }, (_, i) => ({ query: 'q' + i, time: 'week', page: 1 }));
  let k = 0;
  const slow = async () => { k++; if (k === 5) S.stop(); return { ok: true, status: 200, text: async () => page([]) }; };
  const st = await S.run({ searches: many, fetch: slow, gapMs: 0 });
  t('Stop ends it', st.reason === 'stopped' && st.done < 30 && /Stopped by you/.test(st.message), JSON.stringify(st));
  const before = k;
  const again = await S.run({ searches: many, fetch: async () => { k++; return { ok: true, status: 200, text: async () => page([]) }; }, gapMs: 0 });
  t('Collect again carries on, not from the start', again.done === 30 && k - before === 30 - st.done, (k - before) + ' asked, stopped at ' + st.done);

  // The morning share
  store.dailyJobSearchSettings = { keywords: 'Risk Analyst, GRC Analyst, Compliance Analyst', platforms: ['greenhouse'], scopes: ['any'], pages: 1 };
  const m = await (async () => { const real = global.fetch; global.fetch = fresh; try { return await S.morning(); } finally { global.fetch = real; } })();
  t('each morning reads the next share of your saved searches', m && m.read > 0 && store.jg_collect_morning && store.jg_collect_morning.next === m.read, JSON.stringify(m));

  // Wired in
  const fs = require('fs');
  const bg = fs.readFileSync(path.join(DIR, 'background.js'), 'utf8');
  t('the worker loads it and answers Start and Stop', /'search-collect\.js'/.test(bg) && /JG_COLLECT_START/.test(bg) && /JG_COLLECT_STOP/.test(bg));
  t('the morning fetch reads its share first', /SearchCollect\.morning\(\)/.test(fs.readFileSync(path.join(DIR, 'daily-job-auto.js'), 'utf8')));
  const html = fs.readFileSync(path.join(DIR, 'daily-job-search.html'), 'utf8');
  const ml = fs.readFileSync(path.join(DIR, 'my-search-list.js'), 'utf8');
  t('your searches switch to DuckDuckGo once', /next\.engine = 'duckduckgo'/.test(ml) && /engineSetV1/.test(ml));
  const man = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
  t('DuckDuckGo results tabs are read for jobs', man.content_scripts.some((c) => c.js.includes('board-token-harvest.js') && c.matches.includes('https://duckduckgo.com/*') && c.matches.includes('https://html.duckduckgo.com/*')));
  t('the page has Collect and Stop', /id="collectAll"/.test(html) && /id="collectStop"/.test(html));

  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
