// The page tailored an ad, then the popup opened on it tailored it again
// (26 Dec 2026): the page never noted which job its files were for, and it
// handed the popup the draft instead of the finished text.
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const dir = process.env.JG_DIR || path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
const popup = read('popup.js'), content = read('content.js');

const m = popup.match(/  async alreadyDoneFor\(rawUrl\) \{[\s\S]*?\n  \}\n/);
let store = {};
const win = {};
new Function('window', 'self', 'globalThis', 'module', read('job-key.js'))(win, win, win, undefined);
new Function('window', 'self', 'globalThis', 'module', read('bulk-queue.js'))(win, win, win, undefined);
const Cls = new Function('window', 'chrome', 'return class { ' + m[0] + ' }')(win, { storage: { local: { get: async () => store } } });
const popupWith = (o) => Object.assign(new Cls(), { generatedDocuments: {} }, o);

test('the helpers are the real ones', () => { assert.ok(win.JobKey && win.JobKey.of); assert.ok(win.BulkQueue && win.BulkQueue.samePosting); });

test('the page notes the job and hands over the finished text', () => {
  const at = content.indexOf('ats_lastGeneratedDocuments: {');
  const near = content.slice(at - 1400, at + 300);
  assert.match(near, /jg_last_tailored_for: \{ url: currentJobUrl/);
  assert.match(near, /cv: cvTextOut,\s*coverLetter: coverTextOut,/);
});

test('opened on the ad the page tailored: ready, no second run', async () => {
  store = { jg_last_tailored_for: { url: 'https://acme.teamtailor.com/jobs/818-engineer', at: Date.now() }, ats_lastGeneratedDocuments: { cv: 'x' } };
  assert.strictEqual(await popupWith().alreadyDoneFor('https://acme.teamtailor.com/jobs/818-engineer?utm_source=a'), 'tailored');
});

test('two jobs on one careers page are two jobs', async () => {
  const a = 'https://careers.acme.com/jobs?gh_jid=8068781', b = 'https://careers.acme.com/jobs?gh_jid=8068999';
  store = { jg_last_tailored_for: { url: a, at: Date.now() }, ats_lastGeneratedDocuments: { cv: 'x' } };
  assert.strictEqual(await popupWith().alreadyDoneFor(a), 'tailored');
  assert.strictEqual(await popupWith().alreadyDoneFor(b), '');
  store = { jg_submitted: { [a]: Date.now() } };
  assert.strictEqual(await popupWith().alreadyDoneFor(a), 'submitted');
  assert.strictEqual(await popupWith().alreadyDoneFor(b), '');
});

test('the ad, its form and its Workday language prefix stay one job', async () => {
  store = { jg_last_tailored_for: { url: 'https://adi.wd1.myworkdayjobs.com/External/job/Dublin/Analyst_R268212', at: Date.now() }, ats_lastGeneratedDocuments: { cv: 'x' } };
  assert.strictEqual(await popupWith().alreadyDoneFor('https://adi.wd1.myworkdayjobs.com/en-US/External/job/Dublin/Analyst_R268212/apply/applyManually'), 'tailored');
  store = { jg_last_tailored_for: { url: 'https://job-boards.greenhouse.io/toast/jobs/8068781', at: Date.now() }, ats_lastGeneratedDocuments: { cv: 'x' } };
  assert.strictEqual(await popupWith().alreadyDoneFor('https://careers.toasttab.com/jobs?gh_jid=8068781'), 'tailored');
});

test('a popup holding another job\'s files takes this one\'s', async () => {
  store = { jg_last_tailored_for: { url: 'https://acme.teamtailor.com/jobs/818-engineer', at: Date.now() }, ats_lastGeneratedDocuments: { cv: 'new', coverLetter: 'letter' } };
  const p = popupWith({ generatedDocuments: { cv: 'old', cvExportText: 'old' }, _docsForUrl: 'https://acme.teamtailor.com/jobs/1-other' });
  await p.alreadyDoneFor('https://acme.teamtailor.com/jobs/818-engineer');
  assert.deepStrictEqual(p.generatedDocuments, { cv: 'new', coverLetter: 'letter' });
});

test('files ready and the form on screen: the form is filled, an ad is not', async () => {
  const f = popup.match(/  async fillReadyForm\(tab, look, how\) \{[\s\S]*?\n  \}\n/);
  assert.ok(f, 'fillReadyForm exists');
  let form = false;
  const C = new Function('chrome', 'return class { ' + f[0] + ' }')({ scripting: { executeScript: async () => [{ result: form }] } });
  const run = async (url, look) => { const p = new C(); let filled = 0; p.generatedDocuments = { cv: 'x' }; p.fillFormAfterTailor = async () => { filled++; }; await p.fillReadyForm({ id: 1, url }, look); return filled; };
  assert.strictEqual(await run('https://personio.jobs.personio.de/job/2927676/apply?language=en', true), 1);
  assert.strictEqual(await run('https://personio.jobs.personio.de/job/2927676?language=en', true), 0);
  form = true;
  assert.strictEqual(await run('https://job-boards.greenhouse.io/toast/jobs/8068781', true), 1);
  assert.match(popup, /if \(done === 'tailored'\) \{\s*try \{[^\n]*fillReadyForm\(tab, true\)/);
});

test('opened later on the form: a button is offered, nothing is filled or sent by itself', () => {
  assert.match(popup, /if \(this\.offerToFill\) await this\.offerToFill\(\);\n  \}/);
  assert.match(popup, /fillReadyForm\(tab, true, \{ offer: true \}\)/);
  const at = popup.indexOf('if (opts.offer) {'), run = popup.indexOf('ApplyDriver.run', at);
  assert.ok(at > 0 && run > at && /return \{ state: 'offered' \}/.test(popup.slice(at, at + 200)));
});
