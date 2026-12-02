// A LAZYAPPLY DASHBOARD IS NOT A JOB.
//
// app.lazyapply.com came through into Bulk Apply as a job and was opened,
// "tailored" and reported like one. The apply tools' own dashboards, mail,
// documents and extension stores never enter the queue, and one already
// queued is dropped before it runs. Real postings are untouched.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const Q = require('../bulk-queue.js');

const NOT_JOBS = [
  'https://app.lazyapply.com/dashboard',
  'https://app.lazyapply.com/dashboard/linkedin',
  'https://mail.google.com/mail/u/0/#inbox',
  'https://docs.google.com/document/d/abc/edit',
  'https://app.apollo.io/#/people',
  'https://chromewebstore.google.com/detail/job-genie/abc',
];
const JOBS = [
  'https://jobs.ashbyhq.com/vercel/1a2b3c4d-0000-1111-2222-333344445555',
  'https://job-boards.greenhouse.io/dlrgroup/jobs/5435848008',
  'https://jobs.lever.co/acme/0f1e2d3c-aaaa-bbbb-cccc-111122223333',
  'https://careers.google.com/jobs/results/123-software-engineer/',
];

test('tool dashboards are not job links; postings are', () => {
  for (const u of NOT_JOBS) assert.equal(Q.isJobLink(u), false, u);
  for (const u of JOBS) assert.equal(Q.isJobLink(u), true, u);
});

test('pasted text keeps the postings and drops the dashboards', () => {
  const got = Q.jobsFromText(NOT_JOBS.concat(JOBS).join('\n')).map((j) => j.url);
  assert.deepEqual(got, JOBS);
});

test('a dashboard added any other way is refused, and one already queued is dropped', () => {
  const r = Q.addJobs(Q.empty(), NOT_JOBS.concat(JOBS), {}, 1);
  assert.equal(r.added, JOBS.length);
  const old = { jobs: [{ id: 'j1', url: 'https://app.lazyapply.com/dashboard', key: 'x', status: 'queued' },
    { id: 'j2', url: JOBS[0], key: 'y', status: 'queued' }], seq: 2 };
  assert.deepEqual(Q.normalise(old).jobs.map((j) => j.id), ['j2']);
});
