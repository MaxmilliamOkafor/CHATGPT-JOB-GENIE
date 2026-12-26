// Hostaway (26 Dec 2026, live): "the latest AI feature you deployed" got the
// mentoring and roadmap lines, "What tech stack" was left empty, a pay range
// got one bare figure and the phone box was wiped to "+1" (Jamaica).
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const ROOT = process.env.JG_DIR || path.join(__dirname, '..');
const W = require(path.join(ROOT, 'written-answers.js'));
const CV = `Sam Lee
Engineer

PROFESSIONAL SUMMARY
Developer with 7+ years at Meta and Acme. Skilled in CI/CD and distributed systems, with TypeScript, Python, C++, Node.js and AWS. At Acme, cut costs.

PROFESSIONAL EXPERIENCE
Meta	Dublin, Ireland
Software Engineer
January 2023 - Present
- Mentored 2 junior engineers and an intern who converted to a permanent role, and authored the design documents.
- Delivered AI ranking model improvements in Python and PyTorch, which produced a revenue increase over a 4-week live test.

Acme	Dallas, United States
Product Manager
August 2022 - December 2022
- Owned the product roadmap and wrote requirements for every release across a 5-month contract.
- Designed and delivered AI and NLP systems for a detection product.

EDUCATION
BSc`;
const P = { first_name: 'Sam', last_name: 'Lee', phone: '+353 87 111 2222', country: 'Ireland', city: 'Dublin', expected_salary: '60,000', salary_currency: 'EUR', skills: ['Python', 'Stakeholder management', 'SQL', 'React', 'AWS'] };
function core(html, url) {
  const d = new JSDOM(html || '<p></p>', { url: url || 'https://careers.hostaway.com/o/x/c/new', runScripts: 'outside-only', pretendToBeVisual: true });
  d.window.HTMLElement.prototype.getClientRects = function () { return [1]; };
  d.window.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 200, height: 30, top: 10, left: 10, right: 210, bottom: 40 });
  Object.defineProperty(d.window.HTMLElement.prototype, 'offsetParent', { get() { return this.parentElement; } });
  d.window.eval(fs.readFileSync(path.join(ROOT, 'autofill-core.js'), 'utf8'));
  return d.window;
}
test('a question about AI work is answered with the AI work, each at its own employer', () => {
  const a = W.compose('What was the latest AI feature you deployed in a professional setting? What was the business impact of this feature?', { cv: CV, title: 'Backend Engineer', description: 'mentoring roadmap engineers' }, { required: true });
  assert.match(a, /^At Meta, I delivered AI ranking model/);
  assert.match(a, /At Acme, I designed and delivered AI/);
  assert.doesNotMatch(a, /mentored|roadmap/i);
});
test('the tech stack comes from the tailored CV, else your skills', () => {
  const w = core(), f = w.AutofillCore.answerFor;
  assert.equal(f('What tech stack are you most familiar with?', Object.assign({ _docText: CV }, P)), 'TypeScript, Python, C++, Node.js and AWS');
  assert.equal(f('What tech stack are you most familiar with?', P), 'Python, SQL, React and AWS');
  assert.equal(f('Which programming languages are you proficient in?', P), 'Python, SQL, React and AWS');
  assert.doesNotMatch(String(f('Why do you like our tech stack and want to work with us?', P)), /^Python, SQL/);
  w.close();
});
test('one box for a minimum and a maximum: your figure, no maximum made up', () => {
  const w = core(), f = w.AutofillCore.answerFor;
  assert.equal(f('What is your expected annual total compensation range (excluding equity)? Please specify a minimum and maximum.', P), 'Minimum 60,000 EUR, maximum open to discussion');
  assert.match(f('What is your expected annual salary?', P), /^60,?000$/);
  w.close();
});
test('the flag list beside a number box that holds its own code is left alone', async () => {
  const w = core(`<form><label for="ph">Phone number</label><div class="PhoneInput"><div><button type="button" role="combobox" aria-haspopup="listbox" aria-label="Select country calling code: Austria">Austria</button></div>
    <input id="ph" type="tel" name="candidate.phone" value="+43"></div></form>`);
  let clicks = 0;
  w.document.querySelector('button').addEventListener('click', () => { clicks++; });
  await w.AutofillCore.fillContainer(w.document, P, {});
  assert.equal(clicks, 0);
  assert.equal(w.document.getElementById('ph').value.replace(/\s/g, ''), '+353871112222');
  w.close();
});
