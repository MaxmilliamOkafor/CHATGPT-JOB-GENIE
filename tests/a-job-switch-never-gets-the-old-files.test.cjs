// A JOB SWITCH NEVER GETS THE OLD JOB'S FILES (13 Nov).
//
// A Greenhouse page that moved to another job while the first job's CV
// was still being made attached the first job's CV and cover letter to
// the second job, and never tailored the second one at all (proven in
// tests/e2e/job-switch-mid-tailoring.e2e.cjs against the old code). Now:
//   - job-key.js says which job a page is, the same way everywhere;
//   - the page follows the job on screen, drops a run started for an
//     earlier job, and re-tailors for the new one at once;
//   - stored files carry the job they were made for and are never
//     attached to another;
//   - the popup's files carry the job too, and are refused by a page (or
//     tab) that now shows a different job;
//   - nothing holds the submit button: another autofill tool can carry on.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const K = require(path.join(DIR, 'job-key.js'));

// ── Which job is this page? ───────────────────────────────────────────
const gh = 'gh:8129702';
t('a Greenhouse embedded form is its job id', K.of('https://job-boards.greenhouse.io/embed/job_app?for=stripe&token=8129702') === gh, K.of('https://job-boards.greenhouse.io/embed/job_app?for=stripe&token=8129702'));
t('...the same job on its board page', K.of('https://boards.greenhouse.io/stripe/jobs/8129702') === gh, K.of('https://boards.greenhouse.io/stripe/jobs/8129702'));
t('...and on the company careers page with ?gh_jid=', K.of('https://stripe.com/jobs/listing/ae/8129702?gh_jid=8129702') === gh, K.of('https://stripe.com/jobs/listing/ae/8129702?gh_jid=8129702'));
t('another Greenhouse job is another key', K.of('https://job-boards.greenhouse.io/stripe/jobs/7000001') !== gh, 'same');
t('a posting and its /apply form are one job', K.same('https://jobs.lever.co/acme/abc-123', 'https://jobs.lever.co/acme/abc-123/apply'), 'different');
t('Workday\'s apply steps are the same job', K.same('https://acme.wd5.myworkdayjobs.com/en-US/ext/job/Dublin/Engineer_R123', 'https://acme.wd5.myworkdayjobs.com/en-US/ext/job/Dublin/Engineer_R123/apply/applyManually'), 'different');
t('tracking parameters do not make a new job', K.same('https://jobs.ashbyhq.com/acme/uuid-1?utm_source=x', 'https://jobs.ashbyhq.com/acme/uuid-1/application'), 'different');
t('a job id parameter does', !K.same('https://careers.acme.com/job?jobId=1', 'https://careers.acme.com/job?jobId=2'), 'same');

// ── The page follows the job ──────────────────────────────────────────
const C = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
t('the job on screen is not fixed at page load', /let currentJobUrl = window\.location\.href;/.test(C) && !/const currentJobUrl = /.test(C), 'still const');
t('an address change for the same job keeps the run', /if \(newKey === jobKeyNow\) \{[\s\S]{0,900}?return;\s*\}/.test(C) && !/if \(newKey === jobKeyNow\) \{[\s\S]{0,900}?forceResetForNewJob[\s\S]{0,10}return;/.test(C), 'missing');
t('a different job counts a new epoch and re-tailors at once', /jobEpoch\+\+;[\s\S]{0,400}?forceResetForNewJob\(\);[\s\S]{0,900}?initAutoTailor\(\);[\s\S]{0,200}?\}, 400\);/.test(C), 'missing');
t('a pushState with no page change is caught within half a second', /setInterval\(\(\) => \{\s*if \(window\.location\.href !== lastProcessedUrl\) handleUrlChange/.test(C), 'missing');
const run = C.slice(C.indexOf('async function autoTailorDocuments'), C.indexOf('// ============ ULTRA BLAZING REPLACE LOOP'));
t('the run remembers its job', /const runEpoch = jobEpoch;/.test(run) && /const runKey = jobKeyNow;/.test(run), 'missing');
for (const where of ['after the CV came back', 'before storing the files', 'before attaching']) {
  t('...and stops if the job changed: ' + where, run.includes("if (stale()) { dropStale('" + where + "'); return; }"), 'missing');
}
t('a run for an old job never clears the new run\'s flag', /finally \{[\s\S]{0,200}?if \(!stale\(\)\) \{\s*tailoringInProgress = false;/.test(run), 'unguarded');
t('stored files carry their job', /jg_files_job_key: runKey,/.test(run), 'missing');
t('a cache hit counts only for files made for this job', /storedFor === runKey/.test(run), 'missing');
t('the run attaches its own files from memory, not the shared copy', /loadFilesAndStart\(\{\s*jg_files_job_key: runKey,/.test(run), 'missing');
t('cached files from before this change re-tailor once', /const TAILOR_CACHE_V = 3;/.test(C), 'not bumped');
const load = C.slice(C.indexOf('function loadFilesAndStart'), C.indexOf('// ============ INIT - AUTO-DETECT AND TAILOR'));
t('files for another job are never attached', /data\.jg_files_job_key && data\.jg_files_job_key !== jobKeyNow/.test(load) && load.indexOf('jg_files_job_key !== jobKeyNow') < load.indexOf('attachPreparedDocuments'), 'missing or after the attach');
t('the popup\'s files are refused by a page showing another job', /JG_SET_ATTACH_PAYLOAD'\) \{\s*if \(madeForAnotherJob\(message\.jobUrl\)\)/.test(C)
  && /if \(madeForAnotherJob\(message\.jobUrl\)\) \{\s*console\.log\('\[ATS Tailor\] 🔀 attachDocument refused/.test(C), 'missing');
t('nothing holds the submit button', !/holdSubmit|preventDefault\(\);\s*ev\.stopImmediatePropagation\(\);\s*holdSubmit/.test(C), 'a submit hold is back');

// ── The popup ─────────────────────────────────────────────────────────
const P = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
t('the popup\'s files say which job they were made for', (P.match(/jobUrl: \(this\.currentJob && this\.currentJob\.url\) \|\| ''/g) || []).length >= 2, 'missing');
t('and are not attached once the tab shows another job', /if \(tab && tab\.url && !JobKey\.same\(tab\.url, message\.jobUrl\)\)/.test(P), 'missing');
t('a frame that refuses is final (no injection fallback)', /if \(r && r\.reason === 'job-changed'\) return r;/.test(P), 'missing');
const html = fs.readFileSync(path.join(DIR, 'popup.html'), 'utf8');
t('the popup loads job-key.js before popup.js', html.indexOf('job-key.js') !== -1 && html.indexOf('job-key.js') < html.indexOf('src="popup.js"'), 'missing');
const man = require(path.join(DIR, 'manifest.json'));
const cs = man.content_scripts.find((c) => c.js.includes('content.js'));
t('the page loads job-key.js before content.js', cs.js.indexOf('job-key.js') !== -1 && cs.js.indexOf('job-key.js') < cs.js.indexOf('content.js'), JSON.stringify(cs.js.slice(-3)));

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
