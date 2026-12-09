// APPLICATIONS THAT READ AS FOCUSED, NOT DESPERATE.
//
// One employer's recruiters see every application you send them, in one
// list. Per employer and per 30 days Bulk Apply now sends at most two,
// both in the same field, and holds a job well below your level. Each
// hold says why and Run anyway still goes ahead. The CV is never set in
// shrunken type, and the cover letter on a follow-up greets the person it
// is sent to.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const Q = require('../bulk-queue.js');
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'contact-enrichment.js'), 'utf8'));
const fieldOf = global.ContactEnrichment.disciplineOf;
const now = Date.parse('2026-10-04T10:00:00Z');
const done = (title, company, daysAgo, url) => ({ title, company, url: url || 'https://job-boards.greenhouse.io/x/jobs/' + Math.random().toString(36).slice(2), status: 'submitted', finishedAt: now - daysAgo * 86400000 });

test('a third job at the same employer within 30 days is held', () => {
  const jobs = [done('Risk Analyst', 'Acme Ltd', 3), done('GRC Analyst', 'ACME', 10)];
  assert.match(Q.holdFor({ title: 'Risk Manager', company: 'Acme', url: 'https://x/1' }, jobs, { now, fieldOf }), /already applied to 2 jobs at Acme/);
  assert.equal(Q.holdFor({ title: 'Risk Manager', company: 'Other Co', url: 'https://x/2' }, jobs, { now, fieldOf }), '');
});
test('older applications do not count', () => {
  const jobs = [done('Risk Analyst', 'Acme', 40), done('GRC Analyst', 'Acme', 45)];
  assert.equal(Q.holdFor({ title: 'Risk Manager', company: 'Acme', url: 'https://x/3' }, jobs, { now, fieldOf }), '');
});
test('a second job at the same employer in another field is held', () => {
  const jobs = [done('Risk Analyst', 'Acme', 5)];
  assert.match(Q.holdFor({ title: 'Product Manager', company: 'Acme', url: 'https://x/4' }, jobs, { now, fieldOf }), /another field/);
  assert.equal(Q.holdFor({ title: 'Third Party Risk Manager', company: 'Acme', url: 'https://x/5' }, jobs, { now, fieldOf }), '');
});
test('a job well below your level is held, but not when you are early in your career', () => {
  assert.match(Q.holdFor({ title: 'Junior Risk Analyst', company: 'Acme' }, [], { now, years: 8 }), /below your level/);
  assert.equal(Q.holdFor({ title: 'Junior Risk Analyst', company: 'Acme' }, [], { now, years: 1 }), '');
});
test('a held job shows as skipped with its reason, and Run anyway is not held again', () => {
  let s = Q.addJobs(Q.empty(), [{ url: 'https://job-boards.greenhouse.io/acme/jobs/9', title: 'Risk Manager', company: 'Acme' }], {}, now).state;
  const id = s.jobs[0].id;
  s = Q.finish(s, id, { ok: true, apply: { state: 'held', reason: 'Held: test.' } }, now);
  assert.equal(s.jobs[0].status, 'skipped'); assert.equal(s.jobs[0].reason, 'Held: test.'); assert.equal(s.jobs[0].alreadyApplied, true);
  s = Q.requeue(s, id);
  assert.equal(s.jobs[0].status, 'queued'); assert.equal(s.jobs[0].override, true);
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'bulk-runner.js'), 'utf8'), /!\(qj && qj\.override\)/);
});
test('the CV type is never shrunk: only full-size profiles exist', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'docx-generator.js'), 'utf8');
  const block = src.slice(src.indexOf('const DENSITY = ['), src.indexOf('];', src.indexOf('const DENSITY = [')));
  assert.doesNotMatch(block, /sz: -\d/);
});
test('the cover letter on a follow-up greets the named recipient, and only them', () => {
  const pop = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
  assert.match(pop, /const cover = this\.followupNamedCover\(\) \|\| pick\(/);
  assert.match(pop, /String\(d\.email \|\| ''\)\.toLowerCase\(\) !== to\) return null;/);
});
test('Daily Job Search leaves out intern and junior jobs once by default', () => {
  const ml = fs.readFileSync(path.join(__dirname, '..', 'my-search-list.js'), 'utf8');
  assert.match(ml, /for \(const k of \['intern', 'junior'\]\)/);
});

// The tailoring only loads the full website profile when the extension
// sends none, and the copy it sent left out what the right-to-work line,
// the notice period and the languages line are built from.
test('the tailoring request carries citizenship, work rights, notice period and languages', () => {
  const pop = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
  const req = pop.slice(pop.indexOf("fetch(`${SUPABASE_URL}/functions/v1/tailor-application?keepalive=1`"), pop.indexOf("}).finally(() => clearTimeout(tailorTimeoutId));"));
  for (const k of ['citizenship:', 'workAuthorizedCountries:', 'noticePeriod:', 'languages:']) assert.ok(req.includes(k), k + ' is sent');
});
