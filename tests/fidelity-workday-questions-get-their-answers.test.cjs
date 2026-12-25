// Fidelity Workday live test, 25 Dec 2026 (Principal Software Engineer,
// Dublin): three required Application Questions came back wrong or blank.
//  - "existing immigration permission" was answered "No" and left blank
//  - "ever accepted an offer to work at Fidelity" was left blank
//  - the office question took Galway for a Dublin job (you live in Lucan)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const DIR = process.env.JG_DIR || path.join(__dirname, '..');
const dom = new JSDOM('<body></body>', { runScripts: 'outside-only' });
dom.window.eval(fs.readFileSync(path.join(DIR, 'autofill-core.js'), 'utf8'));
const C = dom.window.AutofillCore;
const P = {
  first_name: 'Test', last_name: 'Person', city: 'Lucan', country: 'Ireland', citizenship: 'EU Citizen', visa_required: false,
  work_authorized_countries: ['IE', 'FR', 'DE', 'NL', 'ES', 'IT'], authorized_countries: ['United Kingdom', 'United States'],
  professional_experience: [
    { company: 'Meta', title: 'Software Engineer', startDate: '2023-01', endDate: 'Present' },
    { company: 'Accenture', title: 'Solutions Architect', startDate: '2021-04', endDate: '2022-07' },
    { company: 'Citi', title: 'Data Analyst', startDate: '2019-05', endDate: '2021-03' },
  ],
  _company: 'FISC Ireland Limited', _jobLocation: '1 Waterside, Kingswood Ave, Dublin Ireland, Ireland',
};
const IMMIGRATION = ['Select One', 'Irish / EEA / EU / UK Passport Holder', 'Application submitted for Stamp 4', 'Stamp 4', 'Stamp 4 EU Fam', 'Critical Skills Employment Permit', 'General Work Permit', 'Stamp 2', 'Existing/Valid: Stamp 1G Graduate', 'Temporary Protection Visa', 'Intra-Company Transfer Employment Permit', '90 day Short Stay (e.g. Atypical, Tourist or business visa)', 'None of the Above'];
const OFFICE_Q = 'Fidelity’s hybrid working model blends the best of both onsite and offsite work experiences. Typically, our pattern will see you and your team scheduled to be in office for 1 business week (5 consecutive days) and then 3 weeks remote from within the Republic of Ireland. While we have offices in both Dublin and Galway, your scheduled week is specifically tied to the location listed for this role. All employees are expected to adhere to this schedule. Please confirm you can meet this requirement and select which office location you are applying to:*';
const OFFICES = ['Select One', 'Yes I can meet this requirement for Galway', 'Yes I can meet this requirement for Dublin', 'I can not meet this requirement'];

test('an EU citizen in Ireland holds an Irish / EEA / EU / UK passport', () => {
  assert.strictEqual(C.chooseOption('Which of the following best describes your existing immigration permission?*', IMMIGRATION, P, 'No'), 'Irish / EEA / EU / UK Passport Holder');
});
test('someone who never worked at Fidelity never accepted an offer there', () => {
  const q = 'Have you ever accepted an offer to work at Fidelity in any capacity (regular, intern, temp, consultant, third party contractor, etc.)?*';
  assert.strictEqual(C.yesNoFor(q, P), 'No');
  assert.strictEqual(C.yesNoFor('Have you ever accepted an offer to work at Meta?', P), 'Yes');
});
test('the office is the role\'s own city, not the first one listed', () => {
  assert.strictEqual(C.chooseOption(OFFICE_Q, OFFICES, P, ''), 'Yes I can meet this requirement for Dublin');
  assert.strictEqual(C.chooseOption(OFFICE_Q, OFFICES, Object.assign({}, P, { _jobLocation: 'Galway, Ireland' }), ''), 'Yes I can meet this requirement for Galway');
});
test('with no job location, your own city decides', () => {
  assert.strictEqual(C.chooseOption('Which office location are you applying to?', ['London office', 'Dublin office'], Object.assign({}, P, { city: 'Dublin', _jobLocation: '' }), ''), 'Dublin office');
});
