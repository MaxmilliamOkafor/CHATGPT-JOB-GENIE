// THE IMPORTER PICKED THE WRONG COLUMN.
//
// Reported as "csv export file showing nothing in it". The file was not
// empty -- 114 rows, 105KB -- but Ultimate Web Scraper imported garbage
// from it, which on screen is the same thing.
//
// UWS imports a CSV as its list of pages to visit. Its parser, lifted
// verbatim from sidepanel.bundle.js, tokenises every row with
//
//   /(".*?"|[^",\s]+)(?=\s*,|\s*$)/g
//
// and then guesses which column holds the URLs by counting URL-looking
// values in the first fifty rows. That tokeniser understands neither a
// doubled "" escape nor a space inside an unquoted field. Our ordinary
// CSV has both, in the query column: ("Risk" OR "Security") escapes to
// (""Risk"" OR ""Security""), the non-greedy ".*?" matches the empty
// string between the doubled quotes, the row misaligns, and the
// detector concluded the QUERY column held the URLs. 36 fragments
// imported out of 114 rows.
//
// So the fix is not a tweak to the escaping. It is a second export that
// never produces anything that tokeniser can trip on: no commas, no
// quotes and no spaces in any cell, the URL first, and nothing but the
// URL column able to look like a URL.
//
// The parser below is UWS's, not a reimplementation of it. If they ship
// a different one this test goes stale, which is a smaller risk than
// checking the format by eye.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const path = require('path');
const DIR = path.join(__dirname, '..');
const D = require(path.join(DIR, 'daily-job-search-engine.js'));
const A = require(path.join(DIR, 'job-board-api.js'));

// ---- Ultimate Web Scraper's importer, copied from its bundle.
const TOKEN = /(".*?"|[^",\s]+)(?=\s*,|\s*$)/g;
const looksLikeUrl = (s) => /^https?:\/\//i.test(String(s || '').trim());
const cells = (row) => (row.match(TOKEN) || []).map((c) => c.trim().replace(/^"(.*)"$/, '$1'));

function uwsImport(text) {
  const rows = String(text).split(/\r\n|\n/);
  const header = cells(rows[0] || '');
  const counts = {};
  header.forEach((name, i) => {
    let n = 0;
    const lim = Math.min(rows.length - 1, 50);
    for (let r = 1; r <= lim; r++) {
      if (!rows[r] || !rows[r].trim()) continue;
      const c = cells(rows[r]);
      if (i < c.length && looksLikeUrl(c[i])) n++;
    }
    if (n > 0) counts[name] = n;
  });
  const ranked = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  const picked = ranked[0];
  const gi = header.indexOf(picked);
  const urls = [];
  if (gi !== -1) {
    for (let r = 1; r < rows.length; r++) {
      if (!rows[r].trim()) continue;
      const c = cells(rows[r]);
      if (gi < c.length && looksLikeUrl(c[gi])) urls.push(c[gi]);
    }
  }
  return { header, ranked, picked, urls };
}

const searches = D.generate({
  keywords: 'Risk Analyst, GRC Analyst, Product Manager, Switzerland',
  platforms: ['greenhouse', 'lever', 'ashby', 'rippling'],
  scopes: ['remote', 'any'], combineBoards: true, pages: 3,
  mode: 'boolean', engine: 'google', time: '24hours',
}).searches;

console.log('THE ORDINARY CSV IS THE ONE THAT WAS REPORTED');
{
  // Kept as an assertion rather than deleted: it is the evidence, and if
  // someone later "fixes" the ordinary CSV into the scraper's shape they
  // should have to notice they are doing it.
  const r = uwsImport(D.toCsv(searches));
  t('  it does not import cleanly, which is why there is a second export',
    r.picked !== 'url' || r.urls.length !== searches.length,
    'the ordinary CSV now imports fine; this test and the extra button can go');
}

console.log('\nTHE SCRAPER CSV IMPORTS EVERY ROW, FROM THE RIGHT COLUMN');
{
  const rows = searches.map((s) => ({ url: s.url, board: s.platformLabel,
    remote: s.scopeLabel, location: s.location, page: s.page }));
  const csv = A.toScraperCsv(rows, ['board', 'remote', 'location', 'page']);
  const r = uwsImport(csv);

  t('  url is the first column', r.header[0] === 'url', JSON.stringify(r.header));
  t('  ...and it is the only one that looks like a URL',
    r.ranked.length === 1 && r.ranked[0] === 'url', JSON.stringify(r.ranked));
  t('  the importer picks it', r.picked === 'url', JSON.stringify(r.picked));
  t('  every row arrives', r.urls.length === searches.length,
    r.urls.length + ' of ' + searches.length);
  t('  ...and they are the real URLs, unmangled',
    r.urls.every((u, i) => u === searches[i].url),
    JSON.stringify(r.urls.find((u, i) => u !== searches[i].url) || '').slice(0, 120));
  t('  no cell can confuse the tokeniser',
    !/[",]/.test(csv.split(/\r\n/).slice(1).join('\n').replace(/[^",]/g, '') .replace(/,/g, ''))
      && csv.split(/\r\n/).filter(Boolean).every((row) => !/"/.test(row) && !/ /.test(row)),
    'a quote or a space survived into a cell');
}

console.log('\nAND THE SAME FOR REAL POSTING URLS');
{
  const jobs = [
    { board: 'Greenhouse', company: 'klaviyo', title: 'Senior Risk Analyst, EMEA',
      location: 'Dublin, Ireland', postedAt: '2026-09-20T09:00:00.000Z',
      url: 'https://job-boards.greenhouse.io/klaviyo/jobs/1234567' },
    { board: 'Lever', company: 'matillion', title: 'GRC Analyst',
      location: 'Remote', postedAt: '2026-09-21T08:00:00.000Z',
      url: 'https://jobs.lever.co/matillion/abc-123' },
  ];
  const r = uwsImport(A.toScraperCsv(jobs, ['board', 'company', 'title', 'location', 'postedAt']));
  t('  both posting URLs import', r.urls.length === 2, JSON.stringify(r.urls));
  t('  ...from the url column', r.picked === 'url', JSON.stringify(r.ranked));
  // The title is the field most likely to carry a comma, and it did.
  t('  a comma in the title does not split the row',
    r.urls[0] === jobs[0].url, JSON.stringify(r.urls[0]));
}

console.log('\nAND THE AWKWARD VALUES ARE HANDLED, NOT DROPPED');
{
  const csv = A.toScraperCsv([
    { url: 'https://example.com/a', title: 'Has, a comma' },
    { url: 'https://example.com/b', title: 'Has "quotes"' },
    { url: 'https://example.com/c', title: '' },
    { url: 'https://example.com/d?x=1,2', title: 'comma in the URL itself' },
    { url: 'not-a-url', title: 'dropped' },
    { url: '', title: 'dropped' },
    null,
  ], ['title']);
  const r = uwsImport(csv);
  // Four real URLs; the non-URL, the empty string and the null are not
  // rows and do not become rows.
  t('  four good rows in, four URLs out', r.urls.length === 4, JSON.stringify(r.urls));
  t('  the comma in a cell became an underscore', /Has_a_comma/.test(csv), csv);
  t('  the quotes are gone', !/"/.test(csv), csv);
  t('  an empty cell is a dash, not a hole', /,-$/m.test(csv.replace(/\r/g, '')), csv);
  t('  a comma inside the URL is encoded, not dropped',
    r.urls.includes('https://example.com/d?x=1%2C2'), JSON.stringify(r.urls));
  t('  a row that is not a URL is left out', !r.urls.some((u) => /not-a-url/.test(u)),
    JSON.stringify(r.urls));
  t('  and nothing throws on junk',
    typeof A.toScraperCsv(null) === 'string' && typeof A.toScraperCsv('x', null) === 'string',
    'it threw');
  t('  url is forced first even if asked for elsewhere',
    A.toScraperCsv([{ url: 'https://e.com/1', a: 'x' }], ['a', 'url']).split(/\r?\n/)[0] === 'url,a',
    A.toScraperCsv([{ url: 'https://e.com/1', a: 'x' }], ['a', 'url']).split(/\r?\n/)[0]);
}

console.log('\nAND AN EMPTY EXPORT SAYS SO INSTEAD OF WRITING A FILE');
{
  // "Showing nothing in it" was also literally true of the jobs CSV
  // before a fetch: a header row and no rows under it opens as an empty
  // spreadsheet, which reads as broken rather than as empty.
  const fs = require('fs');
  const js = fs.readFileSync(path.join(DIR, 'daily-job-search.js'), 'utf8');
  t('  there is a guard', /function refuseEmpty/.test(js), 'an empty file is still written');
  for (const id of ['downloadJobsCsv', 'downloadJobsScraperCsv']) {
    const body = js.slice(js.indexOf("$('" + id + "')"), js.indexOf("$('" + id + "')") + 600);
    t('  ' + id.padEnd(24) + ' checks first', /refuseEmpty\(/.test(body), body.slice(0, 120));
  }
  // There used to be a third, exporting the SEARCH urls in this format.
  // It is gone on purpose: the format was right and the contents were
  // not, and a scraper feed of google.com/search pages imports as zero
  // however well escaped it is. The escaping work above still matters,
  // because the jobs export uses it.
  const page = fs.readFileSync(path.join(DIR, 'daily-job-search.html'), 'utf8');
  t('  the jobs scraper export is reachable',
    /id="downloadJobsScraperCsv"/.test(page), 'the export is unreachable');
  t('  and the old search one is still absent',
    !/id="downloadScraperCsv"/.test(page),
    'the old search feed is back');
  // The new search export, read by the same importer: every search URL is
  // picked from the url column, whole.
  const rows = searches.map((s) => ({ url: s.url, location: s.location || 'any', remote: s.scope || '', page: s.page || 1 }));
  const csv = A.toScraperCsv(rows, ['location', 'remote', 'page']);
  const got = uwsImport(csv);
  t('  the search export imports every search, from the url column',
    got.picked === 'url' && got.urls.length === searches.length && got.urls.every((u, i) => decodeURIComponent(u) === decodeURIComponent(searches[i].url.replace(/,/g, '%2C').replace(/"/g, '%22').replace(/\s/g, '%20'))),
    got.picked + ' ' + got.urls.length + ' of ' + searches.length);
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
