// ABEC on Paylocity (26 Dec 2026, live): the form page was read as the job,
// so the employer was "Recruiting" and the CV answered a drug-screening notice.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const ROOT = process.env.JG_DIR || path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const w = new JSDOM('<p></p>', { url: 'https://recruiting.paylocity.com/', runScripts: 'outside-only' }).window;
w.eval(read('ats-platforms.js')); w.eval(read('job-key.js'));
const AD = 'https://recruiting.paylocity.com/Recruiting/Jobs/Details/4429949', FORM = 'https://recruiting.paylocity.com/Recruiting/Jobs/Apply/4429949';
test('the ad page gives the job, the employer, the place and the work', () => {
  const doc = new w.DOMParser().parseFromString(fs.readFileSync(path.join(__dirname, 'fixtures', 'paylocity-abec', 'details.html'), 'utf8'), 'text/html');
  const j = w.ATSPlatforms.fromPaylocityPage(doc);
  assert.equal(j.title, 'Bioprocess Solutions Engineer, Custom Single-Use Technologies - IRELAND');
  assert.equal(j.company, 'ABEC Inc');
  assert.equal(j.location, 'Fermoy, IRL');
  assert.match(j.description, /\n- Develop technical and commercial proposals/);
  assert.doesNotMatch(j.description, /urinalysis|Powered by/);
  assert.equal(w.ATSPlatforms.fromPaylocityPage(new w.DOMParser().parseFromString('<title>x Application</title><p>I acknowledge</p>', 'text/html')).found, false);
});
test('the form leads to its ad, and both are one job', () => {
  assert.equal(w.ATSPlatforms.paylocityAdPath(FORM), '/Recruiting/Jobs/Details/4429949');
  assert.equal(w.ATSPlatforms.paylocityAdPath('https://acme.com/Recruiting/Jobs/Apply/1'), '');
  assert.ok(w.JobKey.same(AD, FORM));
  assert.ok(!w.JobKey.same(AD, FORM.replace('4429949', '4429950')));
  for (const f of ['content.js', 'popup.js']) assert.match(read(f), /fromPaylocityPage\(/);
});
test('a wrong reading remembered from the form gives way to the ad', () => {
  const J = require(path.join(ROOT, 'jd-context.js'));
  const m = J.merge({ title: 'Bioprocess Solutions Engineer', company: 'ABEC Inc', description: 'Develop technical proposals.', url: FORM, _fromAd: true },
    { title: 'ABEC Inc - Bioprocess Solutions Engineer Application', company: 'Recruiting', description: 'I acknowledge notice of the screening programme and consent to it in full.', url: FORM }, { isApplicationPage: true });
  assert.equal(m.title, 'Bioprocess Solutions Engineer');
  assert.equal(m.company, 'ABEC Inc');
  assert.equal(m.description, 'Develop technical proposals.');
});
