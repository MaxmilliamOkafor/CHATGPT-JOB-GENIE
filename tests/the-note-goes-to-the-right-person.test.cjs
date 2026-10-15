// Who gets the one follow-up note when Apollo finds several people:
// someone in the job's country before anyone abroad; within that, the
// hiring manager before the recruiter; someone who cannot act on the job
// last of all.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');
global.chrome = { storage: { local: { get: (k, cb) => { cb?.({}); return Promise.resolve({}); }, set: (o, cb) => { cb?.(); return Promise.resolve(); } } } };
vm.runInThisContext(fs.readFileSync(path.join(root, 'contact-enrichment.js'), 'utf8'));
const B = require('../apollo-browser.js');

const ctx = { company: 'Acme', title: 'Senior Credit Risk Analyst', location: 'Dublin, Ireland' };
const p = (name, title, location, score) => ({ name, title, location, company: 'Acme', score: score || 50 });
const order = (list) => list.slice().sort(B.byPreference(ctx)).map((x) => x.name);

test('the hiring manager in the job\'s country comes first', () => {
  assert.deepEqual(order([
    p('Rec Dublin', 'Talent Acquisition Partner', 'Dublin, Ireland', 90),
    p('HM Dublin', 'Head of Credit Risk', 'Dublin, Ireland', 40),
  ]), ['HM Dublin', 'Rec Dublin']);
});

test('a recruiter in the job\'s country beats a manager abroad', () => {
  assert.deepEqual(order([
    p('HM New York', 'Head of Credit Risk', 'New York, United States', 95),
    p('Rec Dublin', 'Talent Acquisition Partner', 'Dublin, Ireland', 30),
  ]), ['Rec Dublin', 'HM New York']);
});

test('abroad, the hiring manager still comes before the recruiter', () => {
  assert.deepEqual(order([
    p('Rec London', 'Talent Acquisition Partner', 'London, United Kingdom', 90),
    p('HM London', 'Head of Credit Risk', 'London, United Kingdom', 20),
  ]), ['HM London', 'Rec London']);
});

test('someone who cannot act on this job is last, wherever they are', () => {
  assert.deepEqual(order([
    p('Sales Dublin', 'Sales Director', 'Dublin, Ireland', 99),
    p('HM New York', 'Head of Credit Risk', 'New York, United States', 10),
  ]), ['HM New York', 'Sales Dublin']);
});

test('no place on the person: treated as the job\'s country, not abroad', () => {
  assert.deepEqual(order([
    p('Rec Dublin', 'Talent Acquisition Partner', 'Dublin, Ireland', 90),
    p('HM unknown', 'Head of Credit Risk', '', 10),
  ]), ['HM unknown', 'Rec Dublin']);
});

test('the same role and place: the better match first', () => {
  assert.deepEqual(order([
    p('HM low', 'Head of Credit Risk', 'Dublin, Ireland', 10),
    p('HM high', 'Director of Credit Risk', 'Dublin, Ireland', 80),
  ]), ['HM high', 'HM low']);
});

// Ranking the hiring manager first is worth nothing if they are never
// searched for: the search stops once someone suitable shows, so the
// hiring manager's titles are asked for first.
test('Apollo asks for the hiring manager before the recruiters', () => {
  for (const domain of ['acme.com', '']) {
    const u = B.searchUrls({ ...ctx, domain }).map(decodeURIComponent);
    assert.match(u[0], /Head\+of\+Risk|Risk\+Manager/, domain || 'by name');
    assert.doesNotMatch(u[0], /recruit|talent/i);
    assert.ok(u.findIndex((x) => /recruit/i.test(x)) > 0);
  }
});
