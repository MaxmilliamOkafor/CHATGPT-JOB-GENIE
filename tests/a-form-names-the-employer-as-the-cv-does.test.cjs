// Max, 27 Dec 2026: the CV printed the full company name and the form's
// Company box said "Meta". Both now say the same; letters and written
// answers keep the short name a person uses.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch (e) {}
const skip = JSDOM ? false : 'jsdom is not installed';
const ROOT = process.env.JG_DIR || path.join(__dirname, '..'), core = fs.readFileSync(path.join(ROOT, 'autofill-core.js'), 'utf8');
const role = (company, title, startDate, endDate) => ({ company, title, startDate, endDate, bullets: ['Built things.'] });
const P = { first_name: 'A', last_name: 'B', professional_experience: [role('Meta', 'Software Engineer', '2023-01', 'Present'), role('Solim Health', 'AI Product Manager', '2022-08', '2022-12'), role('Accenture', 'Solutions Architect', '2021-04', '2022-07'), role('Citi', 'Data Analyst', '2019-05', '2021-03')] };
const page = (html, url) => { const d = new JSDOM('<!doctype html><body>' + html, { url, runScripts: 'outside-only' }); d.window.eval(core); return d.window; };

test('the current employer box gets the name on the CV', { skip }, () => {
  const w = page('', 'https://x.example/'), A = w.AutofillCore;
  for (const q of ['Current company', 'Current employer', 'Company name']) assert.equal(A.answerFor(q, A.normaliseProfile(P), {}), 'Meta Platforms Inc', q);
});
test('another employer is left as you wrote it', { skip }, () => {
  const w = page('', 'https://x.example/'), A = w.AutofillCore, one = { ...P, professional_experience: [P.professional_experience[1]] };
  assert.equal(A.answerFor('Current company', A.normaliseProfile(one), {}), 'Solim Health');
});
test('the form list and the CV list are the same list', () => {
  const list = (f, n) => (new RegExp('const ' + n + ' = (\\{[^}]*\\})').exec(fs.readFileSync(path.join(ROOT, f), 'utf8')) || [])[1];
  const read = (s) => Object.fromEntries([...String(s).matchAll(/'?(\w+)'?: '([^']+)'/g)].map((m) => [m[1], m[2]]));
  const cv = read(list('aiapply-format.js', 'FULL_CO')), form = read(list('autofill-core.js', '_FULL_CO'));
  assert.equal(Object.keys(cv).length, 4);
  assert.deepStrictEqual(form, cv);
  for (const v of Object.values(cv)) assert.doesNotMatch(v, /[,.()]/, 'a careers site misreads "' + v + '"');
});
test('having worked at Citi before is still Yes', { skip }, () => {
  const w = page('', 'https://citi.example/'), A = w.AutofillCore;
  assert.equal(A.yesNoFor('Have you ever worked for Citi?', { ...A.normaliseProfile(P), _company: 'Citi' }), 'Yes');
});
