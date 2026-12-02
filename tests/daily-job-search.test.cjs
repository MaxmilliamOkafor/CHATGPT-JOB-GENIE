const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const D = require('../daily-job-search-engine.js');

// pages/showOmitted are pinned here so these measure the QUERY SHAPE
// rather than the defaults, which are tested separately below.
const base = { mode: 'exact', platforms: ['greenhouse'], scopes: ['remote'],
  includeNoLocation: true, pages: 1, showOmitted: false, combineBoards: false };

test('exact mode builds the same Google URL as briansjobsearch.com', () => {
  const r = D.generate({ ...base, time: '24hours', keywords: 'Risk Analyst', platforms: ['greenhouse', 'lever', 'ashby', 'rippling'], extraLocations: 'switzerland', includeNoLocation: false });
  assert.deepEqual(r.searches.map((s) => s.url), [
    'https://www.google.com/search?q=%22Risk%20Analyst%22%20site%3Agreenhouse.io%20remote%20switzerland&tbs=qdr:d',
    'https://www.google.com/search?q=%22Risk%20Analyst%22%20site%3Alever.co%20remote%20-jobgether%20switzerland&tbs=qdr:d',
    'https://www.google.com/search?q=%22Risk%20Analyst%22%20site%3Aashbyhq.com%20remote%20switzerland&tbs=qdr:d',
    'https://www.google.com/search?q=%22Risk%20Analyst%22%20(site%3Arippling.com%20OR%20site%3Arippling-ats.com)%20remote%20switzerland&tbs=qdr:d',
  ]);
});

test('non-remote omits the remote word; strict mode adds -remote', () => {
  const any = D.generate({ ...base, keywords: 'GRC Analyst', scopes: ['any'] }).searches[0];
  assert.equal(any.query, '"GRC Analyst" site:greenhouse.io');
  const strict = D.generate({ ...base, keywords: 'GRC Analyst', scopes: ['any'], strictOnsite: true }).searches[0];
  assert.equal(strict.query, '"GRC Analyst" site:greenhouse.io -remote');
});

test('remote is a subset of no-filter, so both selected runs once', () => {
  // A search WITHOUT the word "remote" returns remote and on-site
  // postings; adding it only narrows. Running both was running the
  // narrower one for nothing, and it doubled every list.
  const r = D.generate({ ...base, keywords: 'A, B, C', scopes: ['remote', 'any'] });
  assert.equal(r.searches.length, 3);
  assert.ok(r.searches.every((s) => !/\bremote\b/.test(s.query)));
  // Unless non-remote is the strict -remote form, which excludes what
  // the remote run includes: then they are genuinely different searches.
  const strict = D.generate({ ...base, keywords: 'A, B, C', scopes: ['remote', 'any'], strictOnsite: true });
  assert.equal(strict.searches.length, 6);
});

test('all boards collapse into one site: clause', () => {
  const r = D.generate({ keywords: 'Risk Analyst', platforms: Object.keys(D.PLATFORMS),
    scopes: ['any'], mode: 'exact', pages: 1, showOmitted: false });
  assert.equal(r.searches.length, 1, 'four boards should be one search, not four');
  assert.equal(r.searches[0].query,
    '"Risk Analyst" (site:greenhouse.io OR site:lever.co OR site:ashbyhq.com OR site:rippling.com OR site:rippling-ats.com OR site:myworkdayjobs.com) -jobgether');
  assert.equal(r.searches[0].platformLabel, 'Greenhouse + Lever + Ashby + Rippling + Workday');
  // And turning it off restores one search per board.
  const split = D.generate({ keywords: 'Risk Analyst', platforms: Object.keys(D.PLATFORMS),
    scopes: ['any'], mode: 'exact', pages: 1, showOmitted: false, combineBoards: false });
  assert.equal(split.searches.length, Object.keys(D.PLATFORMS).length);
});

test('keywords are split, trimmed, unquoted and deduplicated', () => {
  assert.deepEqual(D.parseKeywords(' Risk ,risk;"Product Owner"\nSQL|  |Data '), ['Risk', 'Product Owner', 'SQL', 'Data']);
});

test('country names become locations, not phrases', () => {
  const r = D.generate({ ...base, keywords: 'Risk Analyst, Switzerland, Germany' });
  assert.deepEqual(r.titles, ['Risk Analyst']);
  assert.deepEqual(r.locations, ['Switzerland', 'Germany']);
  assert.deepEqual(r.searches.map((s) => s.location), ['', 'Switzerland', 'Germany']);
  const off = D.generate({ ...base, keywords: 'Risk Analyst, Switzerland', countriesAsLocations: false });
  assert.deepEqual(off.titles, ['Risk Analyst', 'Switzerland']);
});

test('boolean batches OR keywords and stay within the 32-word Google limit', () => {
  const kws = Array.from({ length: 60 }, (_, i) => 'Keyword ' + i).join(', ');
  const r = D.generate({ ...base, mode: 'boolean', keywords: kws, platforms: ['rippling'], extraLocations: 'Germany' });
  assert.ok(r.searches.length > 1);
  for (const s of r.searches) {
    assert.ok(D.wordCount(s.query) <= 32, s.query);
    assert.match(s.query, /^\("Keyword \d+"( OR "Keyword \d+")*\) \(site:rippling.com OR site:rippling-ats.com\) remote/);
  }
  const covered = new Set(r.searches.filter((s) => !s.location).flatMap((s) => s.keywords));
  assert.equal(covered.size, 60);
});

test('a single keyword longer than the budget still gets its own search', () => {
  const long = Array.from({ length: 40 }, (_, i) => 'w' + i).join(' ');
  const r = D.generate({ ...base, mode: 'boolean', keywords: long + ', Short' });
  assert.equal(r.searches.length, 2);
  assert.deepEqual(r.searches[1].keywords, ['Short']);
});

test('the full pasted list collapses to far fewer boolean searches than exact', () => {
  const list = require(path.join(__dirname, '..', 'my-search-list.js')).TITLES;
  const opts = { keywords: list, platforms: Object.keys(D.PLATFORMS), scopes: ['remote', 'any'],
    pages: 1, showOmitted: false, combineBoards: false };
  const exact = D.generate({ ...opts, mode: 'exact' });
  const bool = D.generate({ ...opts, mode: 'boolean' });
  // The owner's list: 157 job titles, the places kept apart in Locations.
  assert.equal(exact.titles.length, 157);
  assert.deepEqual(exact.locations, []);
  // 1 scope, not 2: remote and no-filter collapse to the no-filter run,
  // which already returns both. Asserted on its own above.
  assert.equal(exact.searches.length, 157 * Object.keys(D.PLATFORMS).length * 1 * 1);
  assert.ok(bool.searches.length < exact.searches.length / 5);
  assert.equal(new Set(bool.searches.map((s) => s.url)).size, bool.searches.length);
});

test('the owner\'s 157-title list fits in a workable number of URLs', () => {
  const list = require(path.join(__dirname, '..', 'my-search-list.js')).TITLES;
  const r = D.generate({ keywords: list, platforms: Object.keys(D.PLATFORMS), scopes: ['remote', 'any'] });
  assert.ok(r.searches.length < 150, r.searches.length + ' URLs');
  // Nothing is lost to the reduction: every keyword still appears.
  const covered = new Set(r.searches.filter((s) => !s.location && s.page === 1).flatMap((s) => s.keywords));
  assert.equal(covered.size, 157);
  // And every query is inside Google's limit, where terms past the 32nd
  // are ignored rather than reported as missing.
  assert.ok(r.searches.every((s) => D.wordCount(s.query) <= 32));
  assert.ok(r.searches.every((s) => /greenhouse\.io/.test(s.query) && /lever\.co/.test(s.query)
    && /ashbyhq\.com/.test(s.query) && /rippling/.test(s.query)));
});

test('time filters map to each engine', () => {
  const url = (engine, time) => D.buildUrl(engine, '"x" site:lever.co', time, 0, new Date('2026-09-21T12:00:00Z'));
  assert.match(url('google', '1hour'), /&tbs=qdr:h$/);
  assert.match(url('google', 'week'), /&tbs=qdr:w$/);
  assert.match(url('google', 'older3months'), /&tbs=cdr:1,cd_max:6\/21\/2026$/);
  assert.doesNotMatch(url('google', 'all'), /tbs/);
  assert.match(url('bing', '24hours'), /^https:\/\/www\.bing\.com\/search\?q=.*&filters=ex1:%22ez1%22$/);
  assert.match(url('duckduckgo', 'month'), /&df=m$/);
  assert.match(url('brave', '24hours'), /&tf=pd$/);
  assert.match(url('bing', 'older1month'), /before%3A2026-08-21/);
});

test('extra result pages add start offsets', () => {
  const r = D.generate({ ...base, keywords: 'Scrum Master', pages: 3 });
  assert.deepEqual(r.searches.map((s) => (s.url.match(/start=(\d+)/) || [])[1]), [undefined, '10', '20']);
});

test('Google filter=0 is on by default, and can be turned off', () => {
  // A live run returned SIX results and "we have omitted some entries very
  // similar to the 6 already displayed". Every query here carries site:,
  // so every query is one host and Google clusters it hard. Without
  // filter=0 there is nothing for extra pages to page through.
  const on = D.generate({ ...base, keywords: 'x', showOmitted: undefined }).searches[0].url;
  assert.match(D.generate({ keywords: 'x', platforms: ['greenhouse'], scopes: ['remote'], mode: 'exact' })
    .searches[0].url, /&filter=0/);
  assert.doesNotMatch(D.generate({ ...base, keywords: 'x', showOmitted: false }).searches[0].url, /filter=0/);
  // Not a Google parameter, so it never reaches another engine.
  assert.doesNotMatch(D.generate({ ...base, keywords: 'x', showOmitted: true, engine: 'bing' }).searches[0].url, /filter=0/);
  assert.ok(typeof on === 'string');
});

test('three pages by default, so a cleared filter has something to page through', () => {
  const r = D.generate({ keywords: 'Risk Analyst', platforms: ['greenhouse'], scopes: ['remote'], mode: 'exact' });
  assert.equal(r.searches.length, 3);
  assert.deepEqual(r.searches.map((s) => (s.url.match(/start=(\d+)/) || [])[1]), [undefined, '10', '20']);
  assert.ok(r.searches.every((s) => /filter=0/.test(s.url)));
});

test('CSV escapes quotes and commas; text export is one URL per line', () => {
  const r = D.generate({ ...base, keywords: 'Risk Analyst, Business Analyst' });
  const csv = D.toCsv(r.searches).split('\r\n');
  assert.equal(csv[0], 'platform,scope,location,time,engine,page,keyword_count,keywords,query,url');
  assert.ok(csv[1].includes('"""Risk Analyst"" site:greenhouse.io remote"'));
  assert.equal(D.toText(r.searches).trim().split('\n').length, 2);
});

test('the page is packaged and reachable from the popup', () => {
  const root = path.join(__dirname, '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  const resources = manifest.web_accessible_resources.flatMap((g) => g.resources);
  assert.ok(!resources.includes("daily-job-search.html"), "an extension page exposed to websites");
  for (const f of ['daily-job-search.html', 'daily-job-search.css', 'daily-job-search-engine.js', 'daily-job-search.js']) {
    assert.ok(fs.existsSync(path.join(root, f)), f);
  }
  const html = fs.readFileSync(path.join(root, 'daily-job-search.html'), 'utf8');
  assert.doesNotMatch(html, /<script>(?!<)/, 'MV3 pages cannot run inline scripts');
  assert.match(fs.readFileSync(path.join(root, 'popup.html'), 'utf8'), /id="openDailyJobSearch"/);
  // Opened inside the popup (popup-sheet.js), with a tab only as the fallback.
  assert.match(fs.readFileSync(path.join(root, 'popup.js'), 'utf8'), /inPopup\('daily', 'daily-job-search\.html'\)/);
  assert.match(fs.readFileSync(path.join(root, 'popup-sheet.js'), 'utf8'), /file: 'daily-job-search\.html'/);
});
