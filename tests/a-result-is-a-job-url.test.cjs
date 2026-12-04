// A RESULT IS A JOB URL.
//
// "you got it wrong it not meant to be a search url, but an actual job
// url". Correct, and it had been correct for a while.
//
// The page exported google.com/search pages and called it a scraper
// feed. Nothing downstream takes those: an application queue queues job
// postings, and a file of search pages imports as zero every time, which
// is exactly what happened. That export is gone.
//
// The job URLs were never far away. They are what a search RESULT is.
// The results pages get opened anyway, by the button on the other tab,
// so a content script reads the postings off the pages already loaded in
// those tabs. It issues no requests: it reads hrefs out of a DOM the
// user opened themselves, so there is nothing for a rate limiter to
// see.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const A = require(path.join(DIR, 'job-board-api.js'));

console.log('A POSTING IS NOT A BOARD');
{
  // A careers page cannot be applied to. A queue full of them is a queue
  // full of dead ends, and they look identical to a host check.
  for (const [url, want] of [
    ['https://boards.greenhouse.io/klaviyo/jobs/1234567', true],
    ['https://job-boards.greenhouse.io/klaviyo/jobs/1234567', true],
    ['https://boards.greenhouse.io/klaviyo', false],
    ['https://boards.greenhouse.io/', false],
    ['https://job-boards.greenhouse.io/embed/job_app?for=klaviyo', false],
    ['https://jobs.lever.co/matillion/8f1a2b3c-1111-2222', true],
    ['https://jobs.lever.co/matillion', false],
    ['https://jobs.ashbyhq.com/ramp/9a8b7c6d-42', true],
    ['https://jobs.ashbyhq.com/ramp', false],
    ['https://www.google.com/search?q=x', false],
    ['not a url', false],
  ]) t('  ' + (want ? 'job  ' : 'board') + '  ' + url.slice(0, 62),
    A.isPostingUrl(url) === want, String(A.isPostingUrl(url)));
}

console.log('\nAND THE SAME POSTING IS THE SAME POSTING');
{
  // Seen on three results pages with three different tracking tags, it
  // is still one application.
  const same = [
    'https://boards.greenhouse.io/klaviyo/jobs/1234567',
    'http://boards.greenhouse.io/klaviyo/jobs/1234567',
    'https://boards.greenhouse.io/klaviyo/jobs/1234567/',
    'https://boards.greenhouse.io/klaviyo/jobs/1234567?gh_src=abc123',
    'https://boards.greenhouse.io/klaviyo/jobs/1234567#apply',
    'https://boards.greenhouse.io/klaviyo/jobs/1234567?utm_source=google&utm_medium=cpc',
  ];
  const canon = same.map(A.canonicalPostingUrl);
  t('  six spellings, one URL', new Set(canon).size === 1, JSON.stringify([...new Set(canon)]));
  t('  ...and it is the https one', canon[0] === 'https://boards.greenhouse.io/klaviyo/jobs/1234567',
    canon[0]);
  t('  harvesting them yields one row', A.harvestPostings(same).length === 1,
    JSON.stringify(A.harvestPostings(same).map((j) => j.url)));

  // A parameter that is part of the posting's identity must survive.
  t('  a meaningful query parameter is kept',
    A.canonicalPostingUrl('https://jobs.ashbyhq.com/ramp/9a8b-42?embed=js')
      === 'https://jobs.ashbyhq.com/ramp/9a8b-42?embed=js',
    A.canonicalPostingUrl('https://jobs.ashbyhq.com/ramp/9a8b-42?embed=js'));
  t('  and junk is not a URL', A.canonicalPostingUrl('javascript:alert(1)') === '',
    JSON.stringify(A.canonicalPostingUrl('javascript:alert(1)')));
}

console.log('\nAND A SEARCH ENGINE WRAPS ITS RESULTS');
{
  // Google hands out /url?q=<the real one>. Judged unwrapped, that is a
  // posting; judged as-is, it is a google.com URL and thrown away.
  const wrapped = 'https://www.google.com/url?q=https://jobs.lever.co/matillion/8f1a2b3c-1111'
    + '&sa=U&ved=2ahUKEwi';
  t('  it is unwrapped', A.unwrapRedirect(wrapped) === 'https://jobs.lever.co/matillion/8f1a2b3c-1111',
    A.unwrapRedirect(wrapped));
  t('  ...and then harvested', A.harvestPostings([wrapped]).length === 1,
    JSON.stringify(A.harvestPostings([wrapped])));
  t('  an unwrapped-to-nothing link is left alone',
    A.unwrapRedirect('https://www.google.com/search?q=risk') === 'https://www.google.com/search?q=risk',
    A.unwrapRedirect('https://www.google.com/search?q=risk'));
}

console.log('\nWHAT A RESULTS PAGE ACTUALLY GIVES YOU');
{
  // The mix of links on one page: navigation, the engine's own chrome,
  // board home pages, and the three postings that are the point.
  const page = [
    'https://www.google.com/preferences',
    '#main',
    'https://policies.google.com/privacy',
    'https://www.google.com/url?q=https://boards.greenhouse.io/klaviyo/jobs/1234567&sa=U',
    'https://jobs.lever.co/matillion/8f1a2b3c-1111-2222',
    'https://jobs.lever.co/matillion',
    'https://jobs.ashbyhq.com/ramp/9a8b7c6d-42?utm_source=google',
    'https://jobs.ashbyhq.com/ramp/9a8b7c6d-42',
    'https://www.linkedin.com/jobs/view/999',
  ];
  const got = A.harvestPostings(page);
  t('  three postings out of nine links', got.length === 3, JSON.stringify(got.map((j) => j.url)));
  t('  the wrapped Greenhouse one is there',
    got.some((j) => j.url === 'https://boards.greenhouse.io/klaviyo/jobs/1234567'),
    JSON.stringify(got.map((j) => j.url)));
  t('  the Lever careers page is not', !got.some((j) => j.url.endsWith('/matillion')),
    JSON.stringify(got.map((j) => j.url)));
  t('  the Ashby one appears once despite two spellings',
    got.filter((j) => /ashbyhq/.test(j.url)).length === 1, JSON.stringify(got));
  t('  every row knows its board and company',
    got.every((j) => j.board && j.company), JSON.stringify(got));
  t('  and the companies come out for the daily fetch',
    A.harvestTokens(got.map((j) => j.url)).length === 3,
    JSON.stringify(A.harvestTokens(got.map((j) => j.url))));
  t('  nothing throws on junk',
    A.harvestPostings(null).length === 0 && A.harvestPostings([null, 1, {}]).length === 0, 'it threw');
}

console.log('\nTHESE URLS ARE THE ONES A QUEUE ACCEPTS');
{
  // The receiving end, copied from the tool that rejected the old file:
  // it takes postings on these four platforms and nothing else.
  const ATS_HOSTS = [
    /^(?:job-)?boards\.(?:eu\.)?greenhouse\.io$/i,
    /^jobs\.(?:eu\.)?lever\.co$/i,
    /^jobs\.ashbyhq\.com$/i,
    /^ats\.rippling\.com$/i,
    /^(?:[a-z0-9-]+\.)?rippling-ats\.com$/i,
  ];
  const accepted = (u) => {
    try { return ATS_HOSTS.some((re) => re.test(new URL(u).hostname.replace(/^www\./, ''))); }
    catch (_) { return false; }
  };
  const got = A.harvestPostings([
    'https://www.google.com/url?q=https://boards.greenhouse.io/klaviyo/jobs/1&sa=U',
    'https://jobs.lever.co/matillion/8f1a2b3c-1111',
    'https://jobs.ashbyhq.com/ramp/9a8b7c6d-42',
  ]);
  t('  every harvested URL is accepted', got.length === 3 && got.every((j) => accepted(j.url)),
    JSON.stringify(got.map((j) => j.url)));
  const csv = A.toScraperCsv(got, ['board', 'company']);
  t('  ...and the export carries them', (csv.match(/https:/g) || []).length === 3, csv);
  t('  ...with url first', csv.split(/\r?\n/)[0] === 'url,board,company', csv.split(/\r?\n/)[0]);
}

// The search URLs go to the scraper again, but only as half of a round
// trip: what the scraper makes of them is imported back as jobs. A file of
// search pages on its own is still never offered as a list of jobs.
console.log('\nAND THE SEARCH TAB FEEDS THE SCRAPER ONLY AS A ROUND TRIP');
{
  const html = fs.readFileSync(path.join(DIR, 'daily-job-search.html'), 'utf8');
  const js = fs.readFileSync(path.join(DIR, 'daily-job-search.js'), 'utf8');
  t('  the old search export stays gone', !/id="downloadScraperCsv"/.test(html) && !/\$\('downloadScraperCsv'\)/.test(js), 'it came back');
  t('  the searches export for the scraper', /id="downloadSearchScraperCsv"/.test(html) && /\$\('downloadSearchScraperCsv'\)/.test(js), 'missing');
  t('  ...and what it scraped comes back as jobs', /id="importScraped"/.test(html) && /A\.postingsInText\(text\)/.test(js), 'no way back');
  t('  the jobs one stays', /id="downloadJobsScraperCsv"/.test(html), 'the real export went too');
  t('  and the round trip is explained where someone would change it',
    /AND ITS RESULTS BACK IN/.test(js), 'unexplained');
}

console.log('\nAND THE HARVESTER IS LOADED WHERE THE RESULTS ARE');
{
  const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
  const group = (manifest.content_scripts || [])
    .find((g) => (g.js || []).includes('board-token-harvest.js'));
  t('  there is a content script for it', !!group, 'it never runs');
  t('  ...on search results', !!group && group.matches.some((m) => /google\.com\/search/.test(m)),
    JSON.stringify(group && group.matches));
  t('  ...with the module it needs, first',
    !!group && group.js[0] === 'job-board-api.js',
    JSON.stringify(group && group.js));
  const granted = manifest.host_permissions || [];
  t('  ...and permission to be there',
    !!group && group.matches.every((m) => granted.includes('<all_urls>')
      || granted.some((p) => m.includes(p.replace(/^https:\/\/\*\./, '').replace(/\/\*$/, '')))),
    JSON.stringify(group && group.matches));

  const harvester = fs.readFileSync(path.join(DIR, 'board-token-harvest.js'), 'utf8');
  t('  it makes no request of its own',
    !/fetch\(|XMLHttpRequest|sendBeacon/.test(harvester),
    'reading an open page is not the same as hitting the engine');
  t('  it re-reads when the page changes',
    /MutationObserver/.test(harvester), 'paging through results would be missed');
  t('  ...but not forever', /runs > \d+/.test(harvester), 'an unbounded observer loop');
  t('  and it caps what it stores', /MAX_JOBS/.test(harvester), 'storage could run away');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
