// Citi Workday live test, 25 Dec 2026 (Head of Solution Architecture,
// Dublin): two required Application Questions were left blank.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const DIR = process.env.JG_DIR || path.join(__dirname, '..');
const dom = new JSDOM('<body></body>', { runScripts: 'outside-only' });
dom.window.eval(fs.readFileSync(path.join(DIR, 'autofill-core.js'), 'utf8'));
const C = dom.window.AutofillCore;
const YN = ['Select One', 'Yes', 'No'];
const P = { first_name: 'Test', last_name: 'Person', city: 'Lucan', country: 'Ireland', citizenship: 'EU Citizen',
  professional_experience: [{ company: 'Citi', title: 'Data Analyst', startDate: '2019-05', endDate: '2021-03' }] };
const ask = (q, p) => C.chooseOption(q, YN, p || P, C.yesNoFor(q, p || P) || '');
test('relatives or covered relationships at Citi: No', () => {
  assert.strictEqual(ask('Do you have any relatives (1) or persons in any other Covered Relationships (2) currently working for Citi (3) (whether regular or temporary, or on assignment through a third party agency) or are part of Citi\u2019s Senior Management (4)? (1) Relatives mean spouses, domestic partners, civil union partners, parents.'), 'No');
});
test('referral of a Senior Commercial Person: No', () => {
  assert.strictEqual(ask('To the best of your knowledge, are you a referral of a current Senior Commercial Person (SCP)(1)?(1) SCP is an employee of a commercial (i.e. non-governmental) business organization.'), 'No');
});
test('a referral by an ordinary employee does not make you an SCP referral', () => {
  assert.strictEqual(ask('To the best of your knowledge, are you a referral of a current Senior Commercial Person (SCP)(1)?', Object.assign({}, P, { was_referred: 'Yes' })), 'No');
});
test('a relative you saved in your profile is still yours', () => {
  assert.strictEqual(ask('Do you have any relatives (1) currently working for Citi?', Object.assign({}, P, { related_to_employee: 'Yes' })), 'Yes');
});
