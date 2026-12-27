// ABEC on Paylocity (26 Dec 2026, live): "[object Object]" in Skills, the
// expected pay as a past job's salary, the home town as the university's
// city, "Referred by: LinkedIn", and the job's dates left empty.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const ROOT = process.env.JG_DIR || path.join(__dirname, '..');
const P = { first_name: 'Sam', last_name: 'Lee', city: 'Dublin', country: 'Ireland', state: 'Dublin', expected_salary: '60,000', how_heard: 'LinkedIn',
  skills: [{ name: 'Python', years: 7 }, { name: 'AWS', years: 7 }],
  professional_experience: [{ company: 'Meta', title: 'Software Engineer', startDate: '2023-01', endDate: 'Present', bullets: ['Built Python services', 'Mentored engineers.'] }, { company: 'Citi', title: 'Analyst', startDate: '2017-08', endDate: '2021-03' }],
  education: [{ institution: 'Imperial College London', degree: 'MSc AI', endDate: '2021' }] };
const box = (id, label, attrs) => `<div class="form-group"><label>${label}</label><input id="${id}" type="text" ${attrs || ''}></div>`;
const HTML = `<title>ABEC Inc - Engineer - IRELAND Application</title><form><div class="form-group"><label>How did you hear about us?</label><div role="radiogroup" aria-required="true">
  ${['Company Website', 'LInkedIn', 'Indeed'].map((x) => `<label><div><input type="radio" name="hear" value="${x}"></div><div>${x}</div></label>`).join('')}</div></div>
  ${box('info.referredBy', 'Referred by (required)')}${box('info.skills', 'Skills')}
  ${box('workHistory.companyName.0', 'Company Name (required)')}${box('workHistory.position.0', 'Position (required)')}
  <div class="form-group"><label>Responsibilities</label><textarea id="workHistory.responsibilities.0"></textarea></div>
  ${box('txt-workHistory-startDate-0', 'Start Date', 'placeholder="MM/YYYY"')}${box('txt-workHistory-endDate-0', 'End Date', 'placeholder="MM/YYYY"')}
  <input type="checkbox" id="workHistory.currentlyWorkingHere.0"><label for="workHistory.currentlyWorkingHere.0">Currently Working Here</label>
  ${box('workHistory.startingSalary.0', 'Starting Salary')}${box('workHistory.endingSalary.0', 'Ending Salary')}
  ${box('educationHistory.city.0', 'City')}${box('educationHistory.state.0', 'State')}${box('txt-educationHistory-graduationDate-0', 'Graduation Date', 'placeholder="MM/YYYY"')}
  ${box('info.desiredSalaryDescription', 'Desired Salary')}</form>`;
async function fill() {
  const w = new JSDOM(HTML, { url: 'https://recruiting.paylocity.com/Recruiting/Jobs/Apply/1', runScripts: 'outside-only', pretendToBeVisual: true }).window;
  w.HTMLElement.prototype.getClientRects = function () { return [1]; };
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 200, height: 30, top: 10, left: 10, right: 210, bottom: 40 });
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentElement; } });
  w.eval(fs.readFileSync(path.join(ROOT, 'autofill-core.js'), 'utf8'));
  await w.AutofillCore.fillContainer(w.document, P, {});
  return w;
}
test('each box gets its own true answer', async () => {
  const w = await fill(), v = (id) => w.document.getElementById(id).value;
  assert.equal(v('info.skills'), 'Python, AWS');
  assert.equal(v('info.referredBy'), 'N/A');
  assert.equal(w.document.querySelector('input[name=hear]:checked').value, 'LInkedIn');
  assert.equal(v('workHistory.startingSalary.0'), '');
  assert.equal(v('workHistory.endingSalary.0'), '');
  assert.equal(v('educationHistory.city.0'), '');
  assert.equal(v('txt-educationHistory-graduationDate-0'), '');
  assert.match(v('info.desiredSalaryDescription'), /^60,?000$/);
  w.close();
});
test('your latest job goes in whole, still current', async () => {
  const w = await fill(), v = (id) => w.document.getElementById(id).value;
  assert.equal(v('workHistory.companyName.0'), 'Meta Platforms Inc');
  assert.equal(v('txt-workHistory-startDate-0'), '01/2023');
  assert.equal(v('txt-workHistory-endDate-0'), '');
  assert.equal(w.document.getElementById('workHistory.currentlyWorkingHere.0').checked, true);
  assert.equal(v('workHistory.responsibilities.0'), 'Built Python services. Mentored engineers.');
  w.close();
});
