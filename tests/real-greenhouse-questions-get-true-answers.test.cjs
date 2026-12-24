// 2,180 QUESTIONS FROM 125 LIVE GREENHOUSE FORMS (23 Dec 2026). Most answers
// were right; these were not. A question with no answer on file stays empty.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
global.window = global;
const R = process.env.JG_ROOT || path.join(__dirname, '..');
const W = require(path.join(R, 'written-answers.js'));
require(path.join(R, 'autofill-core.js'));
const C = global.AutofillCore;
const P = { first_name: 'Test', city: 'Dublin', country: 'Ireland', address: '1 Main St', zip_code: 'D01', citizenship: 'Irish', work_authorized_countries: ['Ireland', 'EU'],
  github: 'https://github.com/test', current_company: 'Meta', skills: ['Python', 'SQL'], education: [{ degree: "Master's", school: 'Imperial', field: 'AI' }],
  professional_experience: [{ company: 'Meta', title: 'Engineer', dates: '2023 - Present' }] };
const at = (loc, more) => Object.assign({}, P, { _jobLocation: loc }, more);
test('a law degree is claimed only by someone who has one', () => {
  const q = 'Do you have a Juris Doctor (JD) degree?';
  assert.equal(C.yesNoFor(q, P), 'No');
  assert.equal(C.yesNoFor(q, at('', { education: [{ degree: 'LLB', field: 'Law', school: 'UCD' }] })), 'Yes');
  assert.equal(C.yesNoFor("Do you have a Master's degree?", P), 'Yes');
});
test('still employed there: from your latest role', () => {
  const q = 'Are you currently still employed with this company?';
  assert.equal(C.yesNoFor(q, P), 'Yes');
  assert.equal(C.yesNoFor(q, at('', { professional_experience: [{ company: 'Meta', title: 'E', end_date: '2024-05' }] })), 'No');
});
test('sponsorship asked without the word', () => {
  const q = 'Will you, now or in the future, require the support of HubSpot to maintain that authorization?';
  assert.equal(C.yesNoFor(q, at('Remote - USA')), 'Yes');
  assert.equal(C.yesNoFor(q, at('Dublin, Ireland')), 'No');
});
test('Yes/No sentences that mean the opposite are read whole', () => {
  const q = 'Are you currently authorized to work for any employer in the country outlined for this role?';
  const o = ['No, I can work for any employer in the offer location without sponsorship', 'Yes, I require sponsorship for work authorization in the offer location'];
  for (const [loc, want] of [['Remote - Mexico', o[1]], ['Dublin, Ireland', o[0]]]) {
    const p = at(loc);
    assert.equal(C.chooseOption(q, o, p, C.answerFor(q, p)), want, loc);
    assert.equal(C.soleMatch(o, C.answerFor(q, p), (x) => x), null);
  }
});
test('facts are facts, never a CV sentence or the street', () => {
  assert.equal(C.answerFor('Please describe an automation project you led, including the problem addressed', P), '');
  assert.equal(C.answerFor('Street address', P), '1 Main St');
  assert.equal(C.answerFor('From where do you intend to work?', P), 'Dublin, Ireland');
  assert.equal(C.answerFor('What is your most proficient programming language?', P), 'Python');
  assert.equal(C.answerFor('If located in the US, in what city and state do you reside?', P), 'N/A');
  assert.equal(C.answerFor("If you answered 'Yes - Consultant or Vendor', please provide the name of the employer", P), '');
  assert.equal(C.yesNoFor('Are you willing to relocate to Dublin, Ireland?', P), 'Yes');
  assert.equal(C.chooseOption('Where do you currently live?', ['Arizona', 'Dublin, Ireland', 'New York'], P, C.answerFor('Where do you currently live?', P)), 'Dublin, Ireland');
  const cv = 'EXPERIENCE\nMeta | Engineer | 2023 - Present\n- Automated reporting in Python, cutting run time by 40%.\n';
  const w = (q) => W.compose(q, { cv, cover: '' }, { required: true });
  for (const q of ['What is your expected graduation date?', 'Please provide the zip code of your primary residence.', 'When are you available to begin?', 'If yes, please elaborate below.', 'What is your core research focus?']) assert.equal(w(q), '', q);
  assert.match(w('Please describe an automation project you led, including the problem addressed'), /Automated|automated/);
});
