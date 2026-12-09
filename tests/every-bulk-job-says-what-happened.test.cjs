// EVERY BULK JOB SAYS WHAT HAPPENED.
//
// The old dashboard marked a job "success" when its tab had loaded,
// scored it with random numbers and a fixed list of "missing" keywords,
// and sent a message nothing listened for. The queue now records what
// the runner actually saw: the real match score and missing keywords,
// whether each document attached, whether the form still has empty
// required fields, and what happened to the follow-up.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const Q = require(path.join(DIR, 'bulk-queue.js'));

// ---- one spelling per posting
t('tracking tags do not make a new posting',
  Q.canonical('https://job-boards.greenhouse.io/acme/jobs/123?gh_src=abc&utm_source=li')
    === Q.canonical('http://job-boards.greenhouse.io/acme/jobs/123/#app'),
  Q.canonical('https://job-boards.greenhouse.io/acme/jobs/123?gh_src=abc'));
t('a LinkedIn job is its job id, whatever page it was opened from',
  Q.canonical('https://www.linkedin.com/jobs/collections/recommended/?currentJobId=4012345678')
    === Q.canonical('https://www.linkedin.com/jobs/view/4012345678/?trk=abc'),
  Q.canonical('https://www.linkedin.com/jobs/view/4012345678/'));
t('a query that picks the job is kept',
  Q.canonical('https://acme.wd3.myworkdayjobs.com/x/job/Dublin/Analyst_R1?source=li') !== ''
    && Q.canonical('https://careers.acme.com/job?id=1') !== Q.canonical('https://careers.acme.com/job?id=2'),
  'ids collapsed');

// ---- reading pasted text and CSV
const pasted = 'Title,Link\n"Risk Analyst","https://jobs.lever.co/acme/abc-123-def"\nsee https://jobs.ashbyhq.com/acme/9f8e7d6c-1234).\nnot a link';
const urls = Q.parseInput(pasted);
t('links are read out of a spreadsheet or a sentence', urls.length === 2
  && urls[1] === 'https://jobs.ashbyhq.com/acme/9f8e7d6c-1234', JSON.stringify(urls));

// ---- adding
let r = Q.addJobs(Q.empty(), ['https://jobs.lever.co/acme/aaa-111', 'https://jobs.lever.co/acme/aaa-111?lever-source=x', 'https://jobs.lever.co/acme/bbb-222'], {}, 1000);
t('the same posting pasted twice is queued once', r.added === 2 && r.duplicates === 1 && r.state.jobs.length === 2, JSON.stringify(r));
const applied = Q.appliedIndex([{ url: 'https://jobs.lever.co/acme/ccc-333', timestamp: Date.UTC(2026, 8, 12) }], []);
r = Q.addJobs(r.state, ['https://jobs.lever.co/acme/ccc-333/'], applied, 2000);
const skipped = r.state.jobs[2];
t('a posting already applied to is shown as Skipped, with the date, not queued',
  r.already === 1 && skipped.status === 'skipped' && /Already applied on 12 Sept?/.test(skipped.reason) && skipped.alreadyApplied,
  JSON.stringify(skipped));
t('Run anyway puts it back in the line', Q.requeue(r.state, skipped.id).jobs[2].status === 'queued', 'not requeued');
t('the next job is the first one waiting', Q.next(r.state).url === 'https://jobs.lever.co/acme/aaa-111', Q.next(r.state).url);

// ---- what a run means
const ok = {
  ok: true, title: 'Risk Analyst', company: 'Acme', matchScore: 96.4, missing: ['Tableau'],
  attached: { cv: true, cover: true }, form: { hasForm: true, complete: true, missing: [] },
  followup: { state: 'compose-opened', message: 'Gmail is open with the note and 2 attachment(s) ready.' },
};
let s = Q.start(r.state, 'j1', 5000);
t('starting a job marks it Working', s.jobs[0].status === 'running' && s.run.currentId === 'j1', JSON.stringify(s.run));
s = Q.finish(s, 'j1', ok, 65000);
const j1 = s.jobs[0];
t('a job that tailored, attached and filled is Ready to submit, with its real numbers',
  j1.status === 'ready' && j1.matchScore === 96 && j1.missing[0] === 'Tableau' && j1.title === 'Risk Analyst'
    && j1.followup.state === 'compose-opened' && s.run.currentId === null,
  JSON.stringify(j1));
t('empty required fields make it Needs you, naming them',
  Q.classify(Object.assign({}, ok, { form: { hasForm: true, complete: false, missing: ['Work authorisation', 'Salary expectation'] } })).reason
    === '2 required fields to fill: Work authorisation, Salary expectation',
  Q.classify(Object.assign({}, ok, { form: { hasForm: true, complete: false, missing: ['Work authorisation', 'Salary expectation'] } })).reason);
const noField = Q.classify(Object.assign({}, ok, { attached: { cv: false, cvMessage: 'No upload field found in any frame' } }));
t('a page with no upload field says to press Apply first', noField.status === 'needs-you' && /press Apply/i.test(noField.reason), noField.reason);
t('a failed run keeps the error', Q.classify({ ok: false, error: 'Tailoring failed: 429' }).reason === 'Tailoring failed: 429', 'lost');

// ---- time limit
t('a job past the time limit is stale', Q.isStale(Q.start(r.state, 'j2', 1), Q.JOB_TIMEOUT_MS + 2)
  && !Q.isStale(Q.start(r.state, 'j2', 1), 1000), 'timeout');

// ---- export
const csv = Q.toCsv(Q.finish(Q.start(r.state, 'j2', 0), 'j2', Object.assign({}, ok, { title: '=HYPERLINK("x")' }), 1));
t('the results export has the real columns', /^status,reason,match_score,missing_keywords,follow_up,title,company,url,finished_at\n/.test(csv), csv.split('\n')[0]);
t('a cell that looks like a formula is never run by a spreadsheet', csv.includes("\"'=HYPERLINK(\"\"x\"\")\""), csv);

// ---- nothing is invented any more
const dash = fs.readFileSync(path.join(DIR, 'bulk-apply.js'), 'utf8');
t('the dashboard has no random scores', !/Math\.random/.test(dash), 'Math.random');
t('the dashboard never writes page text as HTML', !/innerHTML/.test(dash), 'innerHTML');
t('the dashboard runs nothing itself: it asks the worker', /JG_BULK_START/.test(dash) && !/tabs\.create/.test(dash), 'dashboard creates tabs');

// ---- the runner uses the popup's own pipeline
const runner = fs.readFileSync(path.join(DIR, 'bulk-runner.js'), 'utf8');
const popupHtml = fs.readFileSync(path.join(DIR, 'popup.html'), 'utf8');
t('the runner is loaded before popup.js', popupHtml.indexOf('bulk-runner.js') > 0 && popupHtml.indexOf('bulk-runner.js') < popupHtml.indexOf('src="popup.js"'), 'order');
t('the runner calls the same tailorDocuments as a job done by hand', /app\.tailorDocuments\(\{ force: true \}\)/.test(runner), 'no tailorDocuments');
const content = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
t('the page stands aside on a Bulk Apply tab', /JG_BULK_IS_BULK_TAB/.test(content), 'no guard');
const bg = fs.readFileSync(path.join(DIR, 'background.js'), 'utf8');
t('the worker loads the queue and controller', /importScripts\('bulk-queue\.js', 'bulk-controller\.js'\)/.test(bg), 'not imported');

console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
