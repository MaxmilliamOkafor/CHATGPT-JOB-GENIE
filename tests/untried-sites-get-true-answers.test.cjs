// The sites never tried on a real job (26 Dec 2026, live): DOCOsoft on
// BambooHR, BlueVoyant on JazzHR, Zinc on Pinpoint, Post Acute Analytics on
// Paylocity, Ornua and EY on SuccessFactors.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const ROOT = process.env.JG_DIR || path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const P = { first_name: 'Sam', last_name: 'Lee', address: '1 Test Street, Lucan', city: 'Lucan', state: 'Dublin', country: 'Ireland', citizenship: 'EU citizen',
  zip_code: 'D01 X000', expected_salary: '60,000', notice_period: '1 month', willing_to_relocate: true, skills: [{ name: 'Python' }, { name: 'AWS' }] };
function page(html, url) {
  const w = new JSDOM('<body>' + html + '</body>', { url: url || 'https://acme.bamboohr.com/careers/1', runScripts: 'outside-only', pretendToBeVisual: true }).window;
  w.HTMLElement.prototype.getClientRects = function () { return [1]; };
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 200, height: 30, top: 10, left: 10, right: 210, bottom: 40 });
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentElement; } });
  w.CSS = w.CSS || { escape: (s) => String(s).replace(/["\\]/g, '\\$&') };
  for (const f of ['ats-platforms.js', 'autofill-core.js']) w.eval(read(f));
  return w;
}
const box = (id, l) => `<div><label for="${id}">${l}</label><input type="text" id="${id}"></div>`;

test('BambooHR: the street alone, and the province of an Irish county', async () => {
  const w = page('<form>' + box('a', 'Address') + box('c', 'City') + box('p', 'Province') + box('z', 'Postal Code') + '</form>');
  await w.AutofillCore.fillContainer(w.document, P, {});
  const v = (i) => w.document.getElementById(i).value;
  assert.deepEqual([v('a'), v('c'), v('p'), v('z')], ['1 Test Street', 'Lucan', 'Leinster', 'D01 X000']);
  w.close();
});
test('a county box beside it: the province stays empty', async () => {
  const w = page('<form>' + box('k', 'County') + box('p', 'Province') + '</form>');
  await w.AutofillCore.fillContainer(w.document, P, {});
  assert.equal(w.document.getElementById('p').value, '');
  w.close();
});
test('Pinpoint: holidays that clash, the salary, the office', () => {
  const w = page(''), C = w.AutofillCore;
  const yn = (q, more) => C.yesNoFor(q, Object.assign({ _jobLocation: 'London, England, GB' }, P, more));
  assert.equal(yn('Do you have any planned holidays, travel, or other commitments over the next 6 weeks that might clash with interview scheduling?'), 'No');
  assert.equal(yn('Are you happy to come into our office in Old Street on Mondays & Thursdays?'), 'Yes');
  const pay = 'Are you happy with the salary for this role?';
  assert.equal(yn(pay, { _jobText: 'Salary: £70,000 - £90,000 a year' }), 'Yes');
  assert.notEqual(yn(pay, { _jobText: 'Salary: £30,000 - £35,000 a year' }), 'Yes');
  assert.equal(C.answerFor('Please share your availability conflicts', P), '');
  assert.equal(C.answerFor('What is your notice period?', P), '1 month');
  w.close();
});
test('Paylocity: every skill is its own entry', async () => {
  const w = page('<form><div class="form-group"><label>Skills</label><div class="react-tagsinput"><span><input type="text" class="react-tagsinput-input" placeholder="Type a skill and press enter" id="info.skills"></span></div></div></form>', 'https://recruiting.paylocity.com/Recruiting/Jobs/Apply/1');
  const el = w.document.getElementById('info.skills');
  el.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || !el.value) return; const t = w.document.createElement('b'); t.className = 'react-tagsinput-tag'; t.textContent = el.value; el.parentElement.before(t); el.value = ''; });
  await w.AutofillCore.fillContainer(w.document, P, {});
  assert.deepEqual(Array.from(w.document.querySelectorAll('.react-tagsinput-tag'), (t) => t.textContent), ['Python', 'AWS']);
  assert.equal(el.value, '');
  w.close();
});
const SF = `<img src="https://rmkcdn.successfactors.com/x/logo.png"><div itemscope itemtype="http://schema.org/JobPosting"><h1><span itemprop="title">Data Analyst</span></h1>
  <meta itemprop="hiringOrganization" content="Ornua Co-operative Limited"><span itemprop="jobLocation"><meta itemprop="streetAddress" content="Dublin, IE, D02 H638"></span>
  <span itemprop="description"><p>${'You build reports for the audit team. '.repeat(8)}</p><ul><li>SQL</li></ul></span></div>`;
test('SuccessFactors on the employer\'s address: starts, with employer and place', () => {
  const u = 'https://careers.ornua.com/job/Dublin-Data-Analyst-D02-H638/1380722857/';
  const w = page(SF, u);
  const got = w.ATSPlatforms.fromMicrodata(w.document);
  assert.deepEqual([got.title, got.company, got.location], ['Data Analyst', 'Ornua Co-operative Limited', 'Dublin, Ireland']);
  assert.match(got.description, /- SQL/);
  w.chrome = { runtime: { sendMessage: (m) => { w.__sent = m; } } };
  w.eval(read('careers-site-form.js'));
  assert.equal(w.__sent && w.__sent.action, 'JG_CAREERS_SITE_FORM');
  assert.equal(w.JGCareersSiteForm.adOf(w.document, '/search/'), '');
  w.close();
  const none = page('<h1>About us</h1>', u);
  assert.equal(none.ATSPlatforms.fromMicrodata(none.document).found, false);
  none.close();
});
test('"press go on everything" is not the language', () => {
  const w = {}; global.window = w; w.KeywordTaxonomy = global.KeywordTaxonomy = require(path.join(ROOT, 'keyword-taxonomy.js'));
  const J = require(path.join(ROOT, 'jd-requirements.js'));
  const has = (t) => J.toKeywords(J.extract(t, 'Engineer', 'Zinc')).all.includes('Go');
  const ad = (x) => 'What you will do\n- ' + x + '\n\nRequirements\n- You code in a language such as Python or TypeScript.\n';
  assert.equal(has(ad('Build it so people stop being the person who has to press go on everything in Python.')), false);
  assert.equal(has(ad('Build services in Go, Python and Java.')), true);
});
test('JazzHR: the folded upload box opens, so the CV shows by name', () => {
  assert.match(read('document-attachments.js'), /resumator-choose-upload/);
});
test('a save answered with nothing in it is a save', () => {
  assert.doesNotMatch(read('document-sync.js'), /=== 204 \? null : res\.json\(\)/);
});
