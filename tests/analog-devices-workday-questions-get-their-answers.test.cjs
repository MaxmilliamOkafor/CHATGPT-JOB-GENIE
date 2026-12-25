// Analog Devices Workday live test, 25 Dec 2026 (Azure DevOps Engineer,
// Dublin): three required Application Questions were left blank.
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
const P = {
  first_name: 'Test', last_name: 'Person', city: 'Lucan', country: 'Ireland', citizenship: 'EU Citizen',
  work_authorized_countries: ['IE', 'FR', 'DE'], visa_required: false, _jobLocation: 'Ireland, Dublin, Glasnevin',
  professional_experience: [{ company: 'Acme', title: 'Engineer', startDate: '2017-08', endDate: 'Present' }],
};
const ask = (q, p) => C.chooseOption(q, YN, p || P, C.yesNoFor(q, p || P) || '');
const US = '1. Are you any of the following: US Citizen, Permanent resident of the United States (Green Card), or, Protected person under 8 USC 1324b(a)(3) (including but not limited to refugees and asylees with certain restrictions)?*';
test('US citizen / green card / protected person: No for an EU citizen', () => {
  assert.strictEqual(ask(US), 'No');
});
test('US citizen / green card: Yes when the profile says US citizen', () => {
  assert.strictEqual(ask(US, Object.assign({}, P, { citizenship: 'United States' })), 'Yes');
});
test('less than 65 years old: Yes', () => {
  assert.strictEqual(ask('Are you less than 65 years old?*'), 'Yes');
});
test('commitments to another organisation: No', () => {
  assert.strictEqual(ask('* Do you have any commitments to another organization that might affect your employment with Analog Devices?*'), 'No');
});
test('the right to work question is still Yes', () => {
  assert.strictEqual(ask('Can you, on your first day of employment, submit verification of eligibility of the legal right to work in the country or countries in which you are interested?*'), 'Yes');
});
