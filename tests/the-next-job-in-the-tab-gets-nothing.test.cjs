// THE NEXT JOB IN THE TAB GETS NOTHING, AND "THANKS FOR APPLYING" IS NOT A REPLY.
//
// From the screen recording of 2 Nov: LazyApply moved one tab from Signal
// & Strand's Account Executive job to Tide's IT Platforms Engineer job,
// both on job-boards.greenhouse.io, and the CV tailored for the first
// was attached to the second. And the follow-up to Tide was skipped as
// "talent@tide.co replied to you", when what came from talent@tide.co
// was Greenhouse's own acknowledgement.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
globalThis.window = globalThis;
const Q = require('../bulk-queue.js');
const PA = require('../pending-attach.js');

const SIGNAL = 'https://job-boards.greenhouse.io/signalandstrand/jobs/4475339009#/';
const TIDE = 'https://job-boards.greenhouse.io/tide/jobs/8037273003-8#/';

test('another Greenhouse job in the same tab is another posting', () => {
  assert.equal(Q.anotherPosting(SIGNAL, TIDE), true);
  assert.equal(Q.anotherPosting(SIGNAL, 'https://job-boards.greenhouse.io/signalandstrand/jobs/4475339009/confirmation#/'), false);
  assert.equal(Q.anotherPosting(SIGNAL, SIGNAL.replace('#/', '?gh_src=abc')), false);
});

test('Workday, Lever and Ashby: the same job on its apply pages, another job is another', () => {
  const wd = 'https://nvidia.wd5.myworkdayjobs.com/en-US/x/job/Remote/Solution-Architect_JR2026891';
  assert.equal(Q.anotherPosting(wd, wd + '/apply/applyManually'), false);
  assert.equal(Q.anotherPosting(wd, 'https://nvidia.wd5.myworkdayjobs.com/en-US/x/job/Remote/Engineer_JR2026999'), true);
  const lv = 'https://jobs.lever.co/acme/0b5c8f7e-1a2b-4c3d-9e8f-001122334455';
  assert.equal(Q.anotherPosting(lv, lv + '/apply'), false);
  assert.equal(Q.anotherPosting(lv, 'https://jobs.lever.co/acme/aa5c8f7e-1a2b-4c3d-9e8f-001122334455'), true);
});

test('a page that names no job is never called another job', () => {
  assert.equal(Q.anotherPosting(SIGNAL, 'https://job-boards.greenhouse.io/signalandstrand'), false);
  assert.equal(Q.anotherPosting('https://acme.com/careers', TIDE), false);
});

test('the waiting CV is not attached once the tab is on another job', () => {
  const entry = { host: 'job-boards.greenhouse.io', url: SIGNAL };
  assert.equal(PA.allowed(entry, TIDE), false);
  assert.equal(PA.movedOn(entry, TIDE), true);
  // The same job's application page still gets it.
  assert.equal(PA.allowed(entry, 'https://job-boards.greenhouse.io/signalandstrand/jobs/4475339009?apply=1'), true);
  // A careers page handing you to its ATS is the same job, whatever number the ATS uses.
  assert.equal(PA.allowed({ host: 'careers.acme.com', url: 'https://careers.acme.com/jobs/123456' }, 'https://job-boards.greenhouse.io/acme/jobs/7654321'), true);
});

test('the popup checks the tab is still on the tailored job before attaching', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
  assert.match(src, /Q\.anotherPosting\(this\._jobTabUrl, tab\.url\)/);
});

test('an acknowledgement from the talent inbox is not a reply', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'mailbox-codes.js'), 'utf8');
  const NOT_A_REPLY = new RegExp(src.match(/const NOT_A_REPLY = \/(.+)\/i;/)[1], 'i');
  for (const s of ['Thank you for applying to Tide', 'Thanks for your application - IT Platforms Engineer',
    'We have received your application for Staff Platform Engineer', 'Application received', 'Your application has been received'])
    assert.ok(NOT_A_REPLY.test(s), s);
  for (const s of ['Re: Staff Platform Engineer - quick note', 'Interview availability next week', 'Following up on your note'])
    assert.ok(!NOT_A_REPLY.test(s), s);
});
