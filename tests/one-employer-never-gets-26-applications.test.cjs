// ONE EMPLOYER NEVER GETS 26 APPLICATIONS IN A DAY.
//
// A real run sent 26 applications to Grafana Labs and 7 to Affirm in one
// afternoon. The limit (two per employer in 30 days) compared company
// names, and a blank name switched it off; a cleared queue forgot what
// had been sent. Every one of those applications sits in one list in
// front of the same recruiters. Now the employer is read from the job
// link itself, what Job Genie submitted is counted after the queue is
// cleared, and Autopilot never picks what the limit would hold.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
require(path.join(DIR, 'posting-gates.js'));
const Q = require(path.join(DIR, 'bulk-queue.js'));
const now = Date.now();
const gh = (id, board) => 'https://job-boards.greenhouse.io/' + (board || 'grafanalabs') + '/jobs/' + id;

// ---- the employer, from the link
const E = Q.employerOf;
t('Greenhouse names the employer in the link, whatever the page called it',
  E(gh(1)) === E('https://boards.greenhouse.io/grafanalabs/jobs/2') && E(gh(1), 'Grafana') === E(gh(3), ''), E(gh(1)) + ' / ' + E('https://boards.greenhouse.io/grafanalabs/jobs/2'));
t('...and an embedded Greenhouse form names it in "for="', E('https://job-boards.greenhouse.io/embed/job_app?for=mongodb&token=1') === 'gh:mongodb', E('https://job-boards.greenhouse.io/embed/job_app?for=mongodb&token=1'));
t('Lever, Ashby and Workday too', E('https://jobs.lever.co/acme/1') === 'gh:acme' && E('https://jobs.ashbyhq.com/acme/1') === 'gh:acme'
  && E('https://nvidia.wd5.myworkdayjobs.com/en-US/External/job/1') === 'gh:nvidia', 'not read');
t('a company\'s own careers page falls back to its name, matching its board', E('https://stripe.com/careers/listing/x/1', 'Stripe') === E(gh(9, 'stripe')), E('https://stripe.com/careers/listing/x/1', 'Stripe'));

// ---- the limit holds with a blank name and after the queue is cleared
const sent = {};
sent[gh(6228511004)] = now - 3600e3;
sent[gh(6228510004)] = now - 7200e3;
t('a blank company name no longer switches the limit off',
  /already applied to 2 jobs/.test(Q.holdFor({ url: gh(6228514004), company: '', title: 'Senior Engineer' }, [], { submitted: sent })), 'not held');
const queued = [{ url: gh(6228509004), company: '', title: 'Staff Engineer', status: 'submitted', finishedAt: now - 60e3 },
  { url: gh(6228011004), company: 'Grafana Labs', title: 'Engineer', status: 'submitted', finishedAt: now - 60e3 }];
t('queued jobs at the employer count even when one of them has no name',
  /already applied to 2 jobs/.test(Q.holdFor({ url: gh(6228459004), company: 'Grafana Labs', title: 'Data Engineer' }, queued, {})), 'not held');
t('what was submitted still counts after the queue is cleared', !!Q.holdFor({ url: gh(1), company: 'Grafana Labs', title: 'Engineer' }, [], { submitted: sent }), 'forgotten');
t('...a submission is not counted twice when it is also in the queue',
  /already applied to 2 jobs/.test(Q.holdFor({ url: gh(5), company: '', title: 'X' }, [{ url: gh(6228511004), company: '', title: 'Y', status: 'submitted', finishedAt: now }], { submitted: sent })), 'double counted');
t('another employer is not held', Q.holdFor({ url: gh(1, 'affirm'), company: '', title: 'Engineer' }, [], { submitted: sent }) === '', 'held');
const old = {};
old[gh(1)] = now - 40 * 864e5; old[gh(2)] = now - 41 * 864e5;
t('applications older than 30 days no longer count', Q.holdFor({ url: gh(3), company: 'Grafana Labs', title: 'Engineer' }, [], { submitted: old }) === '', 'held');

// ---- the runner and Autopilot both use it
const runner = fs.readFileSync(path.join(DIR, 'bulk-runner.js'), 'utf8');
t('the runner gives the limit what was submitted and the queued link', /submitted: store\.jg_submitted \|\| \{\}/.test(runner) && /url: \(qj && qj\.url\) \|\| app\.currentJob\.url/.test(runner), 'not passed');
const ap = fs.readFileSync(path.join(DIR, 'autopilot.js'), 'utf8');
t('Autopilot never picks a job the limit would hold, counting its own picks',
  /Q\.holdFor\(\{ url: x\.j\.url, title: x\.j\.title, company: x\.j\.company \}, queue\.jobs\.concat\(chosen\)/.test(ap), 'not applied');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
