// FRESH JOBS, AND TABS THAT CLOSE WHEN DONE.
//
// Reported: Daily Job Search and Apply for me kept showing the jobs from
// the day before. Greenhouse's updated_at was used as the posted date and
// moves whenever a listing is re-saved, and nothing remembered what had
// already been shown. Also asked for: close tabs when done.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
global.window = global;
const A = require(path.join(DIR, 'job-board-api.js'));

const gh = A.parseJobs('greenhouse', { jobs: [{ title: 'Risk Analyst', absolute_url: 'https://job-boards.greenhouse.io/acme/jobs/1', first_published: '2026-08-01T09:00:00Z', updated_at: '2026-09-24T09:00:00Z' }] }, 'acme').jobs[0];
t('a Greenhouse job is dated when it was first published, not last re-saved', gh.postedAt.startsWith('2026-08-01'), gh.postedAt);
const lever = A.parseJobs('lever', [{ text: 'PM', hostedUrl: 'https://jobs.lever.co/a/1', createdAt: Date.parse('2026-09-20T00:00:00Z') }], 'a').jobs[0];
t('...Lever by when it was created', lever.postedAt.startsWith('2026-09-20'), lever.postedAt);

const day = 86400000, now = Date.parse('2026-09-25T09:00:00Z');
const seen = A.markSeen({}, [{ url: 'https://jobs.lever.co/a/1' }], now - day);
t('a job first seen yesterday is not new today', !A.isNew(seen, 'https://jobs.lever.co/a/1', now), 'new again');
t('...a job never seen is new', A.isNew(seen, 'https://jobs.lever.co/a/2', now), 'not new');
t('...and one first seen an hour ago is still new (fetching twice does not hide it)', A.isNew(A.markSeen({}, [{ url: 'https://x.io/j/3' }], now - 3600000), 'https://x.io/j/3', now), 'hidden');

const page = read('daily-job-search.js');
t('Daily Job Search hides jobs seen on an earlier day, on by default', /id="newOnly" checked/.test(read('daily-job-search.html')) && /if \(\$\('newOnly'\)\.checked\) rows = rows\.filter\(isNewJob\);/.test(page) && /A\.markSeen\(/.test(page), 'no memory');
t('...and the morning fetch counts new the same way', /A\.markSeen\(before, m\.jobs/.test(read('daily-job-auto.js')), 'separate rule');
const ap = read('autopilot.js');
t('Apply for me never offers a job it offered on an earlier day', /A\.isNew\(offered, j\.url, Date\.now\(\)\)/.test(ap) && /\[K\.offered\]: A\.markSeen\(offered/.test(ap), 'offered again');

const ctl = read('bulk-controller.js');
t('a finished job tab closes: submitted, failed or skipped', /j\.status === 'failed' \|\| j\.status === 'submitted' \|\| j\.status === 'skipped'/.test(ctl), 'kept open');
t('the Bulk Apply window closes when the queue is done, unless a job waits on you', /await _closeFinishedWindow\(s\);/.test(ctl) && /j\.status === 'needs-you' \|\| j\.status === 'ready'/.test(ctl), 'left open');
t('a Google search tab opened by the Daily page closes once its links are read', /JG_SEARCH_TAB_DONE/.test(read('board-token-harvest.js')) && /jg_daily_search_tabs/.test(read('background.js')) && /jg_daily_search_tabs/.test(page), 'left open');
const eng = read('apply-engine.js');
t('a form that ends with "Apply" is submitted, not left at Ready to submit', /THE FORM'S OWN SUBMIT BUTTON/.test(eng) && /\^\(apply\|apply now\|/.test(eng)
  && /inputs\.length >= 3 && !!f\.querySelector\('input\[type="email"\], input\[type="file"\]/.test(eng)
  && /if \(own && !deepAll\(CLICKABLE, 300\)\.filter\(enabled\)\.some\(\(el\) => NEXT_RE\.test/.test(eng), 'not accepted, or accepted anywhere');
t('...and the CV is attached on any job site, so those jobs submit on their own', /attachByInjection\(tabId, message\)/.test(read('popup.js')), 'no attach');

console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
