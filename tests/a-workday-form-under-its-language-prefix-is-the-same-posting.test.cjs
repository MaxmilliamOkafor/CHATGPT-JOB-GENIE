// Analog Devices Workday live test, 25 Dec 2026: the ad was opened as
// /External/job/..._R268212-1 and Workday moved the form to
// /en-US/External/job/..._R268212-1/apply. Resuming the half-filled
// application was held as "you already applied for this same role ...
// posted for another place".
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const DIR = process.env.JG_DIR || path.join(__dirname, '..');
const w = new JSDOM('', { runScripts: 'outside-only' }).window;
try { w.eval(fs.readFileSync(path.join(DIR, 'posting-gates.js'), 'utf8')); } catch (e) {}
w.eval(fs.readFileSync(path.join(DIR, 'bulk-queue.js'), 'utf8'));
const B = w.BulkQueue;
const AD = 'https://analogdevices.wd1.myworkdayjobs.com/External/job/Ireland-Dublin-Glasnevin/Azure-DevOps-Engineer_R268212-1';
const FORM = 'https://analogdevices.wd1.myworkdayjobs.com/en-US/External/job/Ireland-Dublin-Glasnevin/Azure-DevOps-Engineer_R268212-1/apply';
test('the ad and its form under /en-US/ are one posting', () => {
  assert.strictEqual(B.samePosting(AD, FORM), true);
  assert.strictEqual(B.samePosting(AD + '/apply/applyManually', FORM), true);
});
test('the same role in another city (another requisition) is still another posting', () => {
  assert.strictEqual(B.samePosting(AD, FORM.replace('R268212-1', 'R268212-2')), false);
  assert.strictEqual(B.samePosting(AD, 'https://analogdevices.wd1.myworkdayjobs.com/en-US/External/job/Ireland-Limerick/Azure-DevOps-Engineer_R268299'), false);
});
test('resuming this application is not held', () => {
  const now = Date.now();
  const earlier = { url: AD + '/apply/applyManually', title: 'Azure DevOps Engineer', company: 'ADBV Ireland', status: 'needs-you', finishedAt: now - 60000 };
  const job = { url: FORM, title: 'Azure DevOps Engineer', company: 'ADBV Ireland' };
  assert.strictEqual(B.holdFor(job, [earlier, job], { now }), '');
});
