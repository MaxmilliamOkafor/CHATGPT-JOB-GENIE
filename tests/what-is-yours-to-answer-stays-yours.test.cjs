// Hugging Face on Workable (26 Dec 2026): the form asks for answers written
// by the applicant and for a declaration that they are. Job Genie leaves both.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const ROOT = process.env.JG_DIR || path.join(__dirname, '..');
const d = new JSDOM('', { runScripts: 'outside-only' });
for (const f of ['ats-platforms.js', 'written-answers.js', 'autofill-core.js']) d.window.eval(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const C = d.window.AutofillCore, W = d.window.WrittenAnswers;
const P = { first_name: 'Sam', last_name: 'Lee', github: 'https://github.com/sam', _coverLetter: 'Dear team,\n\nI am drawn to your work on open models because it helps people.\n\nRegards,\nSam' };
const docs = { cv: 'EXPERIENCE\nMeta | Engineer | 2023\n- Built Python services for ads delivery.\n', cover: P._coverLetter, company: 'Acme' };
const YOURS = [
  'Can you confirm that everything in this application is true and your own, including your experience and identity?',
  'Did you start your first written answer below with the exact phrase we asked for in the job description?',
  "Why Acme, and where would you make the biggest difference? Write it yourself, in your own words. Generic ones won't get far.",
  'Share 2\u20133 of your open-source contributions with links (GitHub PRs, issues, or projects you maintain), and a quick note on your role.',
  'Tell us about a project. Please do not use AI to answer.',
];
test('left for you', () => {
  for (const q of YOURS) {
    assert.strictEqual(C.answerFor(q, P), '', q);
    assert.strictEqual(C.yesNoFor(q, P), '', q);
    assert.strictEqual(W.compose(q, docs, { max: 900, required: true }), '', q);
  }
});
test('the usual questions are still answered', () => {
  assert.strictEqual(C.yesNoFor('I certify that the information in this application is true and complete', P), 'Yes');
  assert.ok(W.compose('Why do you want to work at Acme?', docs, { max: 900, required: true }));
  assert.ok(W.compose('In your own words, describe a project you built', docs, { max: 900, required: true }));
  assert.match(C.answerFor('Github profile', P), /github\.com\/sam/);
});
test('a declaration is never kept for the next employer', () => {
  const g = fs.readFileSync(path.join(ROOT, 'field-guide.js'), 'utf8'), e = fs.readFileSync(path.join(ROOT, 'apply-engine.js'), 'utf8');
  assert.match(g, /if \(keep && !onceOnly\(question\)\)/);
  assert.match(g, /tick\.checked = !once;/);
  assert.match(e, /function remember\([^)]*\) \{\n\s*if \(C\(\) && C\(\)\.yoursAlone/);
});
// The drawn Yes/No, the pick-only list and the letter box of the same form.
function page(html) {
  const w = new JSDOM(html, { runScripts: 'outside-only' }).window;
  w.CSS = w.CSS || { escape: (s) => String(s).replace(/[^\w-]/g, '\\$&') };
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 200, height: 30, top: 10, left: 10, right: 210, bottom: 40 });
  for (const f of ['ats-platforms.js', 'autofill-core.js', 'application-validator.js']) w.eval(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  return w;
}
test('required Yes/No drawn over a see-through radio is listed, by its question', () => {
  const w = page(`<fieldset role="radiogroup" aria-labelledby="q"><span id="q">Do you hold a licence?</span>
    <div role="radio" aria-checked="false"><label><input type="radio" name="a" value="true" required style="opacity:0"><span>YES</span></label></div>
    <div role="radio" aria-checked="false"><label><input type="radio" name="a" value="false" required style="opacity:0"><span>NO</span></label></div></fieldset>`);
  const got = w.ApplicationValidator.missingElements();
  assert.strictEqual(got.length, 1);
  assert.match(got[0].label, /licence/);
  w.document.querySelector('[role=radio]').setAttribute('aria-checked', 'true');
  assert.strictEqual(w.ApplicationValidator.missingElements().length, 0);
});
test('a pick-only list opens, and "One month" picks " 1 month"', async () => {
  const w = page(`<label id="l">Notice period / availability</label><input id="n" type="text" role="combobox" aria-haspopup="listbox" aria-controls="lb" aria-labelledby="l" readonly value="">
    <ul id="lb" role="listbox"><li role="option"> 1 week</li><li role="option"> 1 month</li><li role="option"> 2 months</li></ul>`);
  const n = w.document.getElementById('n');
  let picked = '';
  w.document.querySelectorAll('li').forEach((li) => li.addEventListener('click', () => { picked = li.textContent.trim(); n.value = picked; }));
  assert.strictEqual(w.AutofillCore.isVisible(n), true);
  await w.AutofillCore.fillCustomDropdown(n, 'One month', { question: 'Notice period / availability' });
  assert.strictEqual(picked, '1 month');
  w.close();
});
test('the page writes the letter from its greeting', () => {
  const c = fs.readFileSync(path.join(ROOT, 'content.js'), 'utf8');
  assert.match(c, /textarea\.value = letter;/);
  assert.ok(!/textarea\.value = coverLetterText;/.test(c));
});
