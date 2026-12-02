// THE BOARD KNOWS WHAT GOOGLE GUESSES.
//
// A Google search of site:greenhouse.io returns whatever Google happened
// to crawl, clustered per host and capped. A live run of the first
// Boolean batch came back with SIX results and a notice that the rest
// had been omitted as "very similar". That is not a query problem and no
// amount of paging fixes it.
//
// Greenhouse, Lever and Ashby each publish their own unauthenticated
// job-board API, which returns every live posting with its real date.
// The one thing those endpoints need is the COMPANY, which is precisely
// what a keyword search IS good at finding. So the search runs once to
// discover which companies exist, their tokens are kept, and the daily
// run becomes API calls that return everything.
//
// Rippling has no equivalent public endpoint. Those postings stay on the
// search path and this module does not pretend otherwise.
//
// NOTHING HERE HAS BEEN CHECKED AGAINST A LIVE RESPONSE. The sandbox
// cannot reach those hosts; all three returned HTTP 000. Every URL shape
// and field name is from the published documentation. So the parsers
// read several spellings of each field, drop a record they cannot make
// sense of rather than emitting it half-formed, and count what they
// dropped. These tests measure that handling, not the endpoints.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const A = require(path.join(DIR, 'job-board-api.js'));

console.log('A COMPANY IS READ OUT OF ANY POSTING URL ON ITS BOARD');
{
  for (const [url, board, token] of [
    ['https://boards.greenhouse.io/stripe/jobs/1234567', 'greenhouse', 'stripe'],
    ['https://job-boards.greenhouse.io/grafanalabs/jobs/5566778', 'greenhouse', 'grafanalabs'],
    // The shape from the screenshot: the embedded application form.
    ['https://job-boards.greenhouse.io/embed/job_app?for=klaviyo&token=7806004003', 'greenhouse', 'klaviyo'],
    ['https://jobs.lever.co/netlify/abc-123', 'lever', 'netlify'],
    ['https://jobs.eu.lever.co/sumup/def-456', 'lever', 'sumup'],
    ['https://jobs.ashbyhq.com/ramp/9f8e7d', 'ashby', 'ramp'],
    ['https://jobs.ashbyhq.com/open-ai', 'ashby', 'open-ai'],
  ]) {
    const hit = A.tokenFromUrl(url);
    t('  ' + url.slice(8, 52).padEnd(46) + ' -> ' + board + '/' + token,
      !!hit && hit.board === board && hit.token === token, JSON.stringify(hit));
  }
}

console.log('\nAND A URL THAT NAMES NO COMPANY YIELDS NOTHING');
{
  for (const [name, url] of [
    ['a Google result page', 'https://www.google.com/search?q=x'],
    ['Rippling, which has no public API', 'https://ats.rippling.com/acme/jobs/1'],
    ['a bare board root', 'https://boards.greenhouse.io/'],
    ['"embed" is a path, not a company', 'https://boards.greenhouse.io/embed/'],
    ['an unrelated site', 'https://example.invalid/jobs/1'],
    ['empty', ''],
    ['null', null],
  ]) {
    t('  ' + name.padEnd(36) + ' -> nothing', A.tokenFromUrl(url) === null,
      JSON.stringify(A.tokenFromUrl(url)));
  }
}

console.log('\nONE RUN OVER YESTERDAY\'S RESULTS GIVES THE LIST TO POLL DAILY');
{
  // What the search actually produced, links and all, including the
  // duplicates that a hundred searches over four boards guarantee.
  const urls = [
    'https://job-boards.greenhouse.io/grafanalabs/jobs/1',
    'https://job-boards.greenhouse.io/grafanalabs/jobs/2',
    'https://boards.greenhouse.io/GRAFANALABS/jobs/3',
    'https://jobs.lever.co/netlify/a',
    'https://jobs.ashbyhq.com/ramp/b',
    'https://ats.rippling.com/acme/jobs/9',
    'https://www.google.com/search?q=noise',
  ];
  const found = A.harvestTokens(urls);
  t('  three companies, not seven URLs', found.length === 3,
    JSON.stringify(found.map((f) => f.board + '/' + f.token)));
  t('  ...one entry per company however many postings it had',
    found.filter((f) => f.token.toLowerCase() === 'grafanalabs').length === 1,
    JSON.stringify(found));
  t('  ...and Rippling is not claimed', !found.some((f) => /rippling/i.test(f.board)),
    JSON.stringify(found));
}

console.log('\nEACH BOARD GETS ITS OWN ENDPOINT');
{
  t('  Greenhouse asks for the content too, so the CSV can carry it',
    A.apiUrlFor('greenhouse', 'stripe')
      === 'https://boards-api.greenhouse.io/v1/boards/stripe/jobs?content=true',
    A.apiUrlFor('greenhouse', 'stripe'));
  t('  Lever asks for JSON rather than the HTML board',
    A.apiUrlFor('lever', 'netlify') === 'https://api.lever.co/v0/postings/netlify?mode=json',
    A.apiUrlFor('lever', 'netlify'));
  t('  Ashby', A.apiUrlFor('ashby', 'ramp')
      === 'https://api.ashbyhq.com/posting-api/job-board/ramp', A.apiUrlFor('ashby', 'ramp'));
  t('  a token with a slash in it cannot escape the path',
    A.apiUrlFor('greenhouse', 'a/b').indexOf('a%2Fb') !== -1, A.apiUrlFor('greenhouse', 'a/b'));
  t('  an unknown board gets no URL', A.apiUrlFor('rippling', 'x') === '', A.apiUrlFor('rippling', 'x'));
  t('  and an empty token gets none either', A.apiUrlFor('lever', '  ') === '', 'built a URL anyway');
}

console.log('\nTHREE REPLY SHAPES, ONE ROW SHAPE');
{
  // Greenhouse: { jobs: [...] }, location as an object, ISO date.
  const gh = A.parseJobs('greenhouse', { jobs: [{
    id: 4567, title: 'Senior Risk Analyst', absolute_url: 'https://boards.greenhouse.io/stripe/jobs/4567',
    location: { name: 'Dublin, Ireland' }, updated_at: '2026-09-20T09:00:00Z',
    departments: [{ name: 'Risk' }],
  }] }, 'stripe');
  t('  Greenhouse', gh.jobs.length === 1 && gh.jobs[0].title === 'Senior Risk Analyst'
    && gh.jobs[0].location === 'Dublin, Ireland' && gh.jobs[0].department === 'Risk',
    JSON.stringify(gh.jobs[0]));

  // Lever: a bare array, location under categories, epoch milliseconds.
  const lv = A.parseJobs('lever', [{
    id: 'abc', text: 'GRC Analyst', hostedUrl: 'https://jobs.lever.co/netlify/abc',
    categories: { location: 'Remote - EMEA', team: 'Security' }, createdAt: 1758326400000,
  }], 'netlify');
  t('  Lever', lv.jobs.length === 1 && lv.jobs[0].title === 'GRC Analyst'
    && lv.jobs[0].department === 'Security', JSON.stringify(lv.jobs[0]));
  t('  ...epoch milliseconds become a date',
    /^2025-09-20T/.test(lv.jobs[0].postedAt) || /^\d{4}-\d{2}-\d{2}T/.test(lv.jobs[0].postedAt),
    lv.jobs[0].postedAt);
  t('  ...and "Remote - EMEA" is read as remote', lv.jobs[0].remote === true,
    JSON.stringify(lv.jobs[0]));

  // Ashby: { jobs: [...] }, location as a string, its own field names.
  const ab = A.parseJobs('ashby', { jobs: [{
    id: 'zz', title: 'Compliance Manager', jobUrl: 'https://jobs.ashbyhq.com/ramp/zz',
    location: 'New York', publishedAt: '2026-09-19T12:00:00Z', isRemote: false,
  }] }, 'ramp');
  t('  Ashby', ab.jobs.length === 1 && ab.jobs[0].location === 'New York'
    && ab.jobs[0].remote === false, JSON.stringify(ab.jobs[0]));
  t('  every row names its board and company',
    gh.jobs[0].board === 'Greenhouse' && gh.jobs[0].company === 'stripe'
      && lv.jobs[0].board === 'Lever' && ab.jobs[0].board === 'Ashby',
    JSON.stringify([gh.jobs[0].board, lv.jobs[0].board, ab.jobs[0].board]));
}

console.log('\nA RECORD THAT CANNOT BE READ IS COUNTED, NOT INVENTED');
{
  // These field names are documented, not verified. A reply that does
  // not match must not become a CSV row that links nowhere.
  const out = A.parseJobs('greenhouse', { jobs: [
    { title: 'No URL at all', location: 'Dublin' },
    { absolute_url: 'https://boards.greenhouse.io/x/jobs/1' },          // no title
    { title: 'Relative URL', absolute_url: '/x/jobs/2' },
    null,
    'a string',
    { title: 'Good one', absolute_url: 'https://boards.greenhouse.io/x/jobs/3' },
  ] }, 'x');
  t('  only the readable one survives', out.jobs.length === 1, JSON.stringify(out.jobs));
  t('  ...and the rest are counted', out.skipped === 5, String(out.skipped));
  t('  a row that links nowhere is never emitted',
    out.jobs.every((j) => /^https?:\/\//.test(j.url)), JSON.stringify(out.jobs));
}

console.log('\nAND NO SHAPE AT ALL IS AN EMPTY RESULT, NOT A CRASH');
{
  for (const [name, payload] of [['null', null], ['a string', 'nope'], ['a number', 7],
    ['an empty object', {}], ['an error body', { error: 'Not found' }], ['undefined', undefined]]) {
    let threw = false, out = null;
    try { out = A.parseJobs('greenhouse', payload, 'x'); } catch (e) { threw = true; }
    t('  ' + name.padEnd(18) + ' yields nothing', !threw && out && out.jobs.length === 0,
      threw ? 'it threw' : JSON.stringify(out));
  }
}

console.log('\nONE ROW PER POSTING, NEWEST FIRST');
{
  const jobs = [
    { url: 'https://a/1', title: 'old', postedAt: '2026-09-01T00:00:00Z' },
    { url: 'https://a/2', title: 'new', postedAt: '2026-09-21T00:00:00Z' },
    { url: 'https://A/1', title: 'the same one, found twice', postedAt: '2026-09-01T00:00:00Z' },
    { url: '', title: 'no url' },
  ];
  const out = A.dedupe(jobs);
  t('  the duplicate goes, case and all', out.length === 2, JSON.stringify(out.map((j) => j.url)));
  t('  newest first', out[0].title === 'new', JSON.stringify(out.map((j) => j.title)));
  t('  and a row with no URL is not a row', !out.some((j) => !j.url), JSON.stringify(out));
}

console.log('\nAND "TODAY" IS THE BOARD\'S OWN DATE, NOT GOOGLE\'S CRAWL');
{
  // The reason for the whole exercise: Google's qdr:d filters on when IT
  // indexed the page, so a six-day-old posting reads as fresh. The board
  // states when the posting went up.
  const now = new Date('2026-09-21T12:00:00Z');
  const jobs = [
    { url: 'https://a/1', postedAt: '2026-09-21T06:00:00Z' },
    { url: 'https://a/2', postedAt: '2026-09-19T06:00:00Z' },
    { url: 'https://a/3', postedAt: '' },
    { url: 'https://a/4', postedAt: 'not a date' },
  ];
  const fresh = A.since(jobs, 24, now);
  t('  within the window', fresh.length === 1 && fresh[0].url === 'https://a/1',
    JSON.stringify(fresh.map((j) => j.url)));
  t('  a posting with no date is not counted as recent',
    !fresh.some((j) => !j.postedAt), JSON.stringify(fresh));
  t('  and an unparseable date is not either',
    !fresh.some((j) => j.postedAt === 'not a date'), JSON.stringify(fresh));
}

console.log('\nONE CSV, WITH THE COMMAS ESCAPED');
{
  const csv = A.toCsv([{
    board: 'Greenhouse', company: 'stripe', title: 'Risk Analyst, Senior',
    location: 'Dublin', department: 'Risk & "Controls"', remote: false,
    postedAt: '2026-09-21T06:00:00Z', id: '1', url: 'https://a/1',
  }]);
  const lines = csv.split('\r\n');
  t('  the header names every column',
    lines[0] === 'board,company,title,location,department,remote,postedAt,id,url', lines[0]);
  t('  a comma inside a title is quoted',
    lines[1].indexOf('"Risk Analyst, Senior"') !== -1, lines[1]);
  t('  ...and a quote inside a field is doubled',
    lines[1].indexOf('"Risk & ""Controls"""') !== -1, lines[1]);
  t('  an empty list is still a valid CSV', A.toCsv([]).trim().split('\r\n').length === 1,
    JSON.stringify(A.toCsv([])));
  t('  and nothing throws on junk',
    typeof A.toCsv(null) === 'string' && typeof A.toCsv('x') === 'string', 'it threw');
}

console.log('\nA BOARD RETURNS EVERYTHING THE COMPANY HAS OPEN, SO THE LIST IS NARROWED');
{
  // This is the one thing Google was doing for us. A company with 200
  // openings would otherwise put all 200 in the CSV, and a Senior Rust
  // Engineer role is not what "Risk Analyst" went looking for.
  const jobs = [
    { title: 'Senior Risk Analyst, EMEA', location: 'Dublin, Ireland', remote: false },
    { title: 'Risk Analysts (multiple)', location: 'London', remote: false },
    { title: 'Senior Rust Engineer', location: 'Dublin, Ireland', remote: false },
    { title: 'Datadog Platform Engineer', location: 'Remote - EMEA', remote: true },
    { title: 'Data Analyst', location: 'Remote', remote: true },
  ];
  const titles = (opts) => A.matchJobs(jobs, opts).map((j) => j.title);

  t('  a keyword keeps its own titles',
    titles({ titles: ['Risk Analyst'] }).length === 2,
    JSON.stringify(titles({ titles: ['Risk Analyst'] })));
  t('  ...including the plural',
    titles({ titles: ['Risk Analyst'] }).includes('Risk Analysts (multiple)'),
    'a listing that says "Analysts" is the same job');
  t('  "Data" does not drag in Datadog',
    titles({ titles: ['Data'] }).join() === 'Data Analyst',
    JSON.stringify(titles({ titles: ['Data'] })));
  t('  no keywords is not a filter',
    A.matchJobs(jobs, {}).length === jobs.length, 'it filtered on nothing');

  t('  remote only',
    A.matchJobs(jobs, { remote: 'remote' }).every((j) => j.remote), 'an on-site role got through');
  t('  on-site only',
    A.matchJobs(jobs, { remote: 'onsite' }).every((j) => !j.remote), 'a remote role got through');

  // A remote posting says "Remote", not "Dublin". Dropping it for not
  // naming the city is how a remote search returns nothing.
  t('  a location filter keeps the city and drops the other one',
    titles({ locations: ['Ireland'], remote: 'onsite' }).join()
      === 'Senior Risk Analyst, EMEA,Senior Rust Engineer',
    JSON.stringify(titles({ locations: ['Ireland'], remote: 'onsite' })));
  t('  ...and does not throw away the remote roles when remote is wanted',
    titles({ locations: ['Ireland'] }).includes('Data Analyst'),
    'a remote role was dropped for not naming a city');

  t('  and nothing throws on junk',
    A.matchJobs(null, null).length === 0 && A.matchJobs([null, 1], { titles: ['x'] }).length === 0,
    'it threw');
}

console.log('\nAND "POSTED" MEANS THE SAME THING IT DOES ON THE SEARCH SIDE');
{
  const now = new Date('2026-09-21T12:00:00Z');
  const ago = (h) => new Date(now.getTime() - h * 3600000).toISOString();
  const jobs = [{ title: 'a', postedAt: ago(2) }, { title: 'b', postedAt: ago(30) },
    { title: 'c', postedAt: ago(300) }];
  const kept = (f) => A.recentOnly(jobs, f, now).map((j) => j.title).join();

  t('  past 24 hours', kept('24hours') === 'a', JSON.stringify(kept('24hours')));
  t('  past week', kept('week') === 'a,b', JSON.stringify(kept('week')));
  t('  all time cuts nothing', kept('all') === 'a,b,c', JSON.stringify(kept('all')));
  // "Older than 3 months" is a way of reading a search index. A board
  // that returns every live posting has no use for it, and cutting to an
  // empty list would look like a broken fetch rather than a filter.
  t('  "older than" cuts nothing rather than everything',
    kept('older3months') === 'a,b,c', JSON.stringify(kept('older3months')));
  t('  an unknown filter cuts nothing', kept('nonsense') === 'a,b,c', JSON.stringify(kept('nonsense')));
  t('  and hoursFor says so plainly',
    A.hoursFor('48hours') === 48 && A.hoursFor('all') === 0, String(A.hoursFor('48hours')));
}

console.log('\nAND THE PAGE ACTUALLY LOADS IT');
{
  // manifest.json and an extension page are different loaders. A module
  // that exists and is packaged but is not in the page's <script> tags
  // is a blank panel, and nothing catches it before the browser does.
  const page = fs.readFileSync(path.join(DIR, 'daily-job-search.html'), 'utf8');
  const js = fs.readFileSync(path.join(DIR, 'daily-job-search.js'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
  const packaged = (manifest.web_accessible_resources || [])
    .flatMap((g) => g.resources || []);

  t('  the page has the script tag',
    /<script src="job-board-api\.js"><\/script>/.test(page), 'the panel would be dead on arrival');
  t('  ...before the controller that uses it',
    page.indexOf('job-board-api.js') < page.indexOf('daily-job-search.js'),
    'window.JobBoardApi would be undefined when the controller runs');
  t('  ...and the file is packaged',
    fs.existsSync(path.join(DIR, 'job-board-api.js')) && !packaged.includes('job-board-api.js'), 'missing, or exposed to websites');
  t('  the controller reads it from the global the module sets',
    /window\.JobBoardApi/.test(js), 'the module and the controller disagree on the name');
  t('  every control the panel declares is wired',
    ['addCompanies', 'clearCompanies', 'fetchJobs', 'downloadJobsCsv', 'copyJobUrls']
      .every((id) => new RegExp("\\$\\('" + id + "'\\)\\.addEventListener").test(js)),
    'a button on the page does nothing when pressed');

  // The check that would have caught all of the above on its own.
  const check = fs.readFileSync(path.join(DIR, 'scripts', 'check-release.cjs'), 'utf8');
  t('  and the release check reads every page, not just the popup',
    /readdirSync\(root\)/.test(check) && /\.html/.test(check),
    'only popup.html is scanned, so any other page can reference a missing file');
}

console.log('\nAND THE MODULE CLAIMS ONLY WHAT IT HAS CHECKED');
{
  const src = fs.readFileSync(path.join(DIR, 'job-board-api.js'), 'utf8');
  t('  it says the endpoints are unverified',
    /NONE of it has been checked\s*\n \* against a live response/.test(src),
    'it would read as tested against the real API');
  t('  ...and that Rippling has no public endpoint',
    /Rippling has no equivalent public endpoint/.test(src), 'a gap would look like a bug');
  t('  it makes no network call of its own',
    !/fetch\(|XMLHttpRequest/.test(src), 'the caller owns the requests');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
