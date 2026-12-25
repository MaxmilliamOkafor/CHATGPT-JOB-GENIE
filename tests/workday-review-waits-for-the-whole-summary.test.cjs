// Fidelity Workday, 25 Dec 2026: Review draws My Information first and the
// jobs a moment later. The check ran in between and flagged a correct
// summary as "not on the summary: Meta, Solim Health, Accenture".
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const DIR = process.env.JG_DIR || path.join(__dirname, '..');
const STEPS = ['My Information', 'My Experience', 'Application Questions', 'Voluntary Disclosures', 'Review'];
function page(lateMs) {
  const bar = '<ol data-automation-id="progressBar">' + STEPS.map((s, i) => '<li data-automation-id="' + (s === 'Review' ? 'progressBarActiveStep' : 'progressBarInactiveStep') + '"><label>' + s + '</label></li>').join('') + '</ol>';
  const dom = new JSDOM('<body>' + bar + '<h2>Review</h2><div id="info">Maxmilliam Okafor</div><div id="jobs"></div><footer><button data-automation-id="pageFooterBackButton">Back</button><button data-automation-id="pageFooterNextButton">Submit</button></footer></body>',
    { url: 'https://fmr.wd1.myworkdayjobs.com/en-US/targeted/job/Dublin/X_2138409/apply', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.getBoundingClientRect = function () { return { width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 }; };
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.document.elementFromPoint = () => null;
  w.AutofillCore = { loadProfile: async () => ({ first_name: 'Maxmilliam', last_name: 'Okafor', country: 'Ireland',
    professional_experience: [{ company: 'Meta', title: 'Software Engineer', startDate: '2023-01', endDate: 'Present' }, { company: 'Solim Health', title: 'AI Product Manager', startDate: '2022-08', endDate: '2022-12' }] }), answerFor: () => '' };
  for (const f of ['workday-engine.js', 'workday-steps.js']) w.eval(fs.readFileSync(path.join(DIR, f), 'utf8'));
  w.setTimeout(() => { w.document.getElementById('jobs').textContent = 'Work Experience 1 Software Engineer Meta Work Experience 2 AI Product Manager Solim Health'; }, lateMs);
  return w;
}
const missing = (r) => ((r && r.check && r.check.missing) || []).filter((m) => /not on the summary/.test(m));

test('jobs that appear a moment after Review opens are not flagged', async () => {
  const w = page(1500);
  const r = await w.JGWorkday.step({ submit: false, docs: {} });
  assert.strictEqual(missing(r).length, 0, JSON.stringify(r && r.check));
  w.close();
});
test('a job that never appears is still flagged', async () => {
  const w = page(60000);
  const r = await w.JGWorkday.step({ submit: false, docs: {} });
  assert.ok(missing(r).some((m) => /Meta/.test(m)), JSON.stringify(r));
  w.close();
});
