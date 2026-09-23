// WHAT YOU ALREADY TOOK IS NOT FRESH.
//
// "accurate fresh real jobs daily". The boards return every live
// posting, which is the point of asking them — and also means a run on
// Tuesday returns Monday's list plus whatever appeared overnight. With
// no memory of what has already gone into the queue, day two is day one
// again, and the same job gets applied to twice from the same address.
// The employer sees both.
//
// So exporting is taking: whatever leaves in a file is recorded, and
// drops out of tomorrow's list. Keyed on the canonical URL, so the same
// posting behind a different tracking tag is still recognised.
//
// Two other things that made a daily run impossible. The fetched list
// lived in a local variable, so closing the tab threw away everything
// just collected. And nothing aged out, so a list that only ever grew
// turned a daily run into an archive crawl over filled postings.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const A = require(path.join(DIR, 'job-board-api.js'));

const job = (u, extra) => Object.assign({ url: u, board: 'Lever', company: 'acme' }, extra || {});

console.log('EXPORTING IS TAKING');
{
  const jobs = [
    job('https://jobs.lever.co/acme/aaa-111'),
    job('https://jobs.lever.co/acme/bbb-222'),
    job('https://jobs.ashbyhq.com/ramp/ccc-333'),
  ];
  let taken = {};
  t('  nothing is taken to begin with', A.freshOnly(jobs, taken).length === 3,
    String(A.freshOnly(jobs, taken).length));

  taken = A.markExported(taken, [jobs[0].url, jobs[1].url]);
  t('  two go out, one is left', A.freshOnly(jobs, taken).length === 1,
    JSON.stringify(A.freshOnly(jobs, taken).map((j) => j.url)));
  t('  ...and it is the right one',
    A.freshOnly(jobs, taken)[0].url === 'https://jobs.ashbyhq.com/ramp/ccc-333',
    A.freshOnly(jobs, taken)[0].url);
  t('  wasExported agrees', A.wasExported(taken, jobs[0].url) && !A.wasExported(taken, jobs[2].url),
    'the two views disagree');
}

console.log('\nAND THE SAME POSTING IS RECOGNISED HOWEVER IT ARRIVES');
{
  // Tomorrow the board may hand back the same job with a different
  // tracking tag, or over http, or with a trailing slash. Matching the
  // raw string would let every one of those through as new.
  const taken = A.markExported({}, ['https://boards.greenhouse.io/klaviyo/jobs/1234567']);
  for (const spelling of [
    'https://boards.greenhouse.io/klaviyo/jobs/1234567',
    'http://boards.greenhouse.io/klaviyo/jobs/1234567',
    'https://boards.greenhouse.io/klaviyo/jobs/1234567/',
    'https://boards.greenhouse.io/klaviyo/jobs/1234567?gh_src=xyz',
    'https://boards.greenhouse.io/klaviyo/jobs/1234567#apply',
  ]) t('  ' + spelling.slice(8, 70), A.wasExported(taken, spelling), 'it would be queued twice');
  t('  but a different job is still new',
    !A.wasExported(taken, 'https://boards.greenhouse.io/klaviyo/jobs/7654321'),
    'a real posting suppressed');
}

console.log('\nAND TAKING IS RECORDED ONCE, AT THE FIRST TIME');
{
  const day1 = A.markExported({}, ['https://jobs.lever.co/acme/aaa'], '2026-09-01T10:00:00Z');
  const day2 = A.markExported(day1, ['https://jobs.lever.co/acme/aaa'], '2026-09-20T10:00:00Z');
  t('  the first date stands', day2['https://jobs.lever.co/acme/aaa'] === '2026-09-01T10:00:00.000Z',
    JSON.stringify(day2));
  t('  and junk does not become an entry',
    Object.keys(A.markExported({}, ['not-a-url', '', null])).length === 0,
    JSON.stringify(A.markExported({}, ['not-a-url', '', null])));
}

console.log('\nAND WHAT IS TOO OLD TO BE OPEN IS DROPPED');
{
  const now = new Date('2026-09-22T12:00:00Z');
  const daysAgo = (d) => new Date(now.getTime() - d * 86400000).toISOString();
  const rows = [
    { url: 'a', seenAt: daysAgo(1) },
    { url: 'b', seenAt: daysAgo(29) },
    { url: 'c', seenAt: daysAgo(31) },
    { url: 'd', seenAt: daysAgo(400) },
  ];
  const kept = A.pruneOlderThan(rows, 30, now).map((r) => r.url).join();
  t('  a month is kept, older goes', kept === 'a,b', kept);
  // A posting with no date is not evidence of being old. Dropping it
  // would silently lose rows the harvester wrote before dates existed.
  t('  an undated row is kept, not guessed at',
    A.pruneOlderThan([{ url: 'x' }], 30, now).length === 1, 'it was dropped');
  t('  the field is selectable',
    A.pruneOlderThan([{ url: 'y', postedAt: daysAgo(2) }], 30, now, 'postedAt').length === 1,
    'the jobs list dates on postedAt, the harvest on seenAt');
  t('  and nothing throws on junk',
    A.pruneOlderThan(null, 30, now).length === 0 && A.pruneOlderThan([null], 30, now).length === 0,
    'it threw');

  // The memory outlives the listing on purpose: a job can reappear after
  // it drops off the list, and re-queueing it is the thing to avoid.
  const old = A.pruneExported({ a: daysAgo(10), b: daysAgo(100) }, 90, now);
  t('  the taken-record ages out too', Object.keys(old).join() === 'a', JSON.stringify(old));
}

console.log('\nAND THE PAGE ACTUALLY USES ALL OF IT');
{
  const js = fs.readFileSync(path.join(DIR, 'daily-job-search.js'), 'utf8');
  const html = fs.readFileSync(path.join(DIR, 'daily-job-search.html'), 'utf8');

  t('  the fetched list is saved', /save\(JOBS_KEY, jobs\)/.test(js),
    'closing the tab throws away the fetch');
  // localStorage writes synchronously, so a missing await is invisible in
  // a browser test; chrome.storage does not, and the page can close on
  // the next tick. Both writes are awaited.
  t('  ...and the write is awaited, both times',
    (js.match(/await save\(JOBS_KEY, jobs\)/g) || []).length === 2,
    String((js.match(/save\(JOBS_KEY, jobs\)/g) || []).length) + ' writes, not all awaited');
  t('  ...and loaded back', /load\(JOBS_KEY\)/.test(js), 'it is written and never read');
  t('  ...pruned on the way in', /pruneOlderThan\(\(await load\(JOBS_KEY\)\)/.test(js),
    'the list grows forever');
  t('  the taken-record is saved and loaded',
    /save\(TAKEN_KEY, taken\)/.test(js) && /load\(TAKEN_KEY\)/.test(js), 'no memory between days');

  // Counted as CALLS. The earlier spelling of this also matched the
  // function's own definition and the one in renderJobs, so it passed or
  // failed for arithmetic reasons rather than real ones.
  // Four exports: the two files, the copy, and Send to Bulk Apply.
  t('  every export records what left', (js.match(/await recordTaken\(rows\)/g) || []).length === 4,
    String((js.match(/await recordTaken\(rows\)/g) || []).length) + ' of 4 exports mark their rows');
  {
    const body = js.slice(js.indexOf("$('sendToBulk').addEventListener"), js.indexOf("$('sendToBulk').addEventListener") + 1200);
    t('  sendToBulk              sends the ticked rows on screen and marks them',
      /shownJobs\(\)\.filter\(\(j\) => ticked\.has\(j\.url\)\)/.test(body) && /await recordTaken\(rows\)/.test(body),
      'it would send rows that are not shown, or not mark them');
  }
  for (const id of ['downloadJobsCsv', 'downloadJobsScraperCsv', 'copyJobUrls']) {
    const body = js.slice(js.indexOf("$('" + id + "')"), js.indexOf("$('" + id + "')") + 800);
    t('  ' + id.padEnd(23) + ' sends what is on screen',
      /const rows = shownJobs\(\)/.test(body) && /recordTaken\(rows\)/.test(body),
      'it would export the whole list and not mark it');
  }

  t('  the filter exists', /id="freshOnly"/.test(html), 'no way to see only new jobs');
  t('  ...and defaults to on, which is what "daily" means',
    /id="freshOnly" checked/.test(html), 'day two would repeat day one');
  // A filter that hides things without saying so is how rows go missing
  // for reasons nobody can see.
  t('  ...and never hides silently', /hidden\b.*takenCount|takenCount.*hidden/.test(js)
    || /\$\('takenCount'\)\.textContent = hidden/.test(js),
    'rows would vanish with no count');
  t('  ...and the empty state explains itself',
    /already been exported\. Untick/.test(js), '"no jobs" when there are jobs');
  t('  taken rows are dimmed even with the filter off',
    /A\.wasExported\(taken, j\.url\)\) tr\.className/.test(js), 'no way to tell them apart');

  const harvester = fs.readFileSync(path.join(DIR, 'board-token-harvest.js'), 'utf8');
  t('  the harvest ages out as well', /pruneOlderThan\(jobs, KEEP_DAYS/.test(harvester),
    'the picked-up list only ever grows');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
