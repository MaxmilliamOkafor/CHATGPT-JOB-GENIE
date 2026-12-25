// Salesforce, 24 Dec 2026: opening the popup listed the job under "Recent
// jobs" and Bulk Apply / Autopilot counted it as applied to; and a run that
// reached no form still said "Your CV and cover letter are attached".
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8').replace(/\r/g, '');
const method = (head) => { const a = src.indexOf('\n  ' + head) + 3; assert.ok(a > 2, head); return src.slice(a, src.indexOf('\n  }\n', a) + 4); };
const Q = require('../bulk-queue.js');
const appliedIndex = Q.appliedIndex || globalThis.BulkQueue.appliedIndex;
const make = (store) => {
  const chrome = { storage: { local: { get: (k, cb) => { const r = JSON.parse(JSON.stringify(store)); if (cb) return cb(r); return Promise.resolve(r); }, set: async (o) => { Object.assign(store, JSON.parse(JSON.stringify(o))); } } } };
  const o = new Function('chrome', 'ATSTailor', 'return {' + ['addToHistory(job, tailored = true) {', 'async _writeHistory(job, tailored) {', 'async getJobHistory() {', '_filesLine(tabId, ran) {'].map(method).join(',\n') + '}')(chrome, { cleanJobTitle: (t) => t });
  return o;
};
const A = { title: 'Engineer', company: 'Acme', url: 'https://jobs.lever.co/acme/0f1e2d3c-aaaa-4bbb-8ccc-123456789012' };
const applied = (s) => Object.keys(appliedIndex(s.ats_job_history, [])).length;

test('a job that was only opened is not applied to', async () => {
  const s = {}; await make(s).addToHistory(A, false);
  assert.equal(s.ats_job_history.length, 1); assert.equal(applied(s), 0);
});
test('tailoring it counts, and opening it again changes nothing', async () => {
  const s = {}, o = make(s);
  await Promise.all([o.addToHistory(A, false), o.addToHistory(A), o.addToHistory(A, false)]);
  assert.equal(s.ats_job_history.length, 1); assert.equal(s.ats_job_history[0].tailored, true); assert.equal(applied(s), 1);
});
test('entries from an older version still count', () => assert.equal(applied({ ats_job_history: [{ url: A.url, timestamp: 5 }] }), 1));
test('opened jobs never push tailored ones out', async () => {
  const s = {}, o = make(s); await o.addToHistory(A);
  for (let i = 0; i < 30; i++) await o.addToHistory({ title: 'x', url: 'https://x.test/' + i }, false);
  assert.equal(applied(s), 1); assert.equal(s.ats_job_history.length, 21);
});
test('"attached" is said only of files that went in, for this job and tab', () => {
  const o = make({}); o.currentJob = A;
  assert.match(o._filesLine(1), /not attached yet/);
  assert.match(o._filesLine(1, { cv: true, cover: true }), /letter are attached/);
  o._lastAttach = { tabId: 1, job: A.url, cv: true, cover: false };
  assert.match(o._filesLine(1), /CV is attached. The cover letter is not/);
  o._lastAttach.job = 'https://other.test/'; assert.match(o._filesLine(1), /not attached yet/);
});
