// DAILY JOB SEARCH GIVES REAL JOB LINKS, FROM EVERY BUILT-IN EMPLOYER.
//
// Reported: the goal is a CSV of actual, fresh job URLs to import into
// other software, not 3720 Google searches with 12 jobs behind them. The
// page's "Actual jobs" tab already asks the boards' own APIs, but only for
// companies found through opened Google searches; the 149 built-in
// employers were only ever loaded by Apply for me. Checked in Chromium
// with stand-in Greenhouse, Lever and Ashby APIs: 149 employers asked,
// only fresh postings matching the titles kept, and the CSV holds them.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const page = read('daily-job-search.js'), html = read('daily-job-search.html');

t('the page loads the built-in employers', html.indexOf('starter-companies.js') > 0 && html.indexOf('starter-companies.js') < html.indexOf('daily-job-search.js"'), 'not loaded');
t('...once, shared with Apply for me, so one you remove stays removed', /const STARTER_KEY = 'jg_starter_seen';/.test(page) && /if \(!seen\.has\(k\) && !have\.has\(k\)\) add\.push/.test(page)
  && /starter: 'jg_starter_seen'/.test(read('autopilot.js')), 'separate list');
t('the page opens on the real jobs', /renderCompanies\(\);\s*(?:\/\/[^\n]*\n\s*)*showTab\('tabJobs'\);/.test(page), 'opens on searches');
const S = require('../starter-companies.js');
t('the built-in list covers all three boards', S.length >= 140 && ['greenhouse', 'lever', 'ashby'].every((b) => S.some((x) => x.board === b)), String(S.length));

const A = require('../job-board-api.js');
const jobs = A.parseJobs('ashby', { jobs: [{ id: 'b1', title: 'Risk Analyst', jobUrl: 'https://jobs.ashbyhq.com/acme/b1', location: 'Remote - Europe', isRemote: true, publishedAt: new Date().toISOString() }] }, 'acme');
const list = Array.isArray(jobs) ? jobs : (jobs.jobs || []);
const csv = A.toCsv(list);
t('the CSV has the real posting link', /https:\/\/jobs\.ashbyhq\.com\/acme\/b1/.test(csv), csv);
t('...and a missing department is blank, never "false"', !/,false,/.test(csv.split('\n')[1] || ''), csv.split('\n')[1]);
console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
