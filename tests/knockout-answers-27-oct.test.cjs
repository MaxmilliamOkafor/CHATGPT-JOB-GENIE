// THE KNOCKOUT QUESTIONS DOCUMENT OF 27 OCT 2026, AS ANSWERS.
//
// Example wording and the answers that passed, from Workday, SmartRecruiters,
// Greenhouse, ADP, Oracle Cloud, BambooHR and Mastercard. Each case below is
// a question the form filler answered wrongly or not at all before.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
globalThis.window = globalThis;
globalThis.chrome = { storage: { local: { get: (k, cb) => { if (cb) cb({}); return Promise.resolve({}); }, set: async () => {} } }, runtime: {} };
require('../autofill-core.js');
const C = globalThis.AutofillCore;

const me = (extra) => C.normaliseProfile(Object.assign({
  first_name: 'Maxmilliam', last_name: 'Okafor', city: 'Dublin', country: 'Ireland', citizenship: 'Irish',
  willing_to_relocate: 'Yes',
  professional_experience: [{ company: 'Meta', title: 'Senior Software Engineer', start_date: '2023-01', end_date: 'Present' }],
}, extra || {}));

test('"documents entitling you to work in the EU (valid work permits)" is Yes, not read as sponsorship', () => {
  assert.equal(C.yesNoFor('Do you have documents entitling you to work in the European Union (valid work permits)?', me()), 'Yes');
  // ...while needing a work permit is still the sponsorship question.
  assert.equal(C.yesNoFor('Will you require a work permit to work in Ireland?', me()), 'No');
});

test('export control: not a citizen or resident of the sanctioned places', () => {
  const q = 'Are you a citizen, national or permanent resident of Cuba, Iran, North Korea, Syria, or the Crimea, Donetsk People\'s Republic (DNR) or Luhansk People\'s Republic (LNR) regions of Ukraine?';
  assert.equal(C.yesNoFor(q, me()), 'No');
  // Never a No for someone who is one.
  assert.equal(C.yesNoFor(q, me({ citizenship: 'Syrian', country: 'Germany' })), '');
});

test('"an employee of the United States government" is No, as a government employee is', () => {
  assert.equal(C.yesNoFor('In the last five years, have you been an employee of the United States government or a state or local government?', me()), 'No');
});

test('"Is Workday your most recent employer?" is compared with your latest role', () => {
  assert.equal(C.yesNoFor('Is Workday your most recent employer?', me({ _company: 'Workday' })), 'No');
  assert.equal(C.yesNoFor('Is Meta your most recent employer?', me({ _company: 'Meta' })), 'Yes');
});

test('relocation: "I am local to where the job is posted" for a job in your city, else Yes', () => {
  const opts = ['Yes', 'No', 'I am local to where the job is posted'];
  const q = 'Would you consider relocating for this role?';
  assert.equal(C.chooseOption(q, opts, me({ _jobLocation: 'Dublin, Ireland' }), 'Yes'), 'I am local to where the job is posted');
  assert.equal(C.chooseOption(q, opts, me({ _jobLocation: 'Amsterdam, Netherlands' }), 'Yes'), 'Yes');
});

test('"please contact me about opportunities" dropdowns get the No side', () => {
  const opts = ['Yes, please contact me about Salesforce opportunities', 'No, please do not contact me about Salesforce opportunities'];
  assert.equal(C.chooseOption('Please select one of the following options', opts, me(), ''), opts[1]);
});

test('the answers the document already gave are unchanged', () => {
  const P = me({ _jobLocation: 'Dublin, Ireland' });
  assert.equal(C.yesNoFor('Are you legally authorized to work in the country in which this position is located?', P), 'Yes');
  assert.equal(C.yesNoFor('Will you now or in the future require sponsorship for employment visa status?', P), 'No');
  assert.equal(C.yesNoFor('Have you entered into any restrictive covenant, non-compete or non-disclosure agreement which could restrict you?', P), 'No');
  assert.equal(C.yesNoFor('Are you related to anyone who can influence or sign commercial or government contracts with Mastercard?', P), 'No');
  assert.equal(C.yesNoFor('Are you at least 18 years of age?', P), 'Yes');
  assert.equal(C.chooseOption('Please select your gender', ['Female', 'Male', 'Prefer Not To Self-identify'], P, 'Prefer not to say'), 'Prefer Not To Self-identify');
});

test('Workday answers the documented knockouts and still stops on a criminal record', () => {
  const steps = fs.readFileSync(path.join(__dirname, '..', 'workday-steps.js'), 'utf8');
  const DOC = new RegExp(steps.match(/const DOCUMENTED = \/(.+)\/i;/)[1], 'i');
  for (const q of ['Have you entered into any restrictive covenant or non-compete agreement?', 'Are you related to a current employee?',
    'Have you had interactions with Workday as a government official?', 'I certify that my answers are true and complete.'])
    assert.ok(DOC.test(q), q);
  for (const q of ['Have you ever been convicted of a criminal offence?', 'Have you ever been terminated or dismissed from employment?'])
    assert.ok(!DOC.test(q), q);
});

test('a skill is retried by its shorter names', () => {
  require('../workday-engine.js');
  require('../workday-steps.js');
  const V = globalThis.JGWorkday.skillVariants;
  assert.deepEqual(V('Amazon Web Services (AWS)'), ['Amazon Web Services (AWS)', 'AWS', 'Amazon Web Services']);
  assert.deepEqual(V('Python 3'), ['Python 3', 'Python']);
  assert.deepEqual(V('Kubernetes'), ['Kubernetes']);
});
