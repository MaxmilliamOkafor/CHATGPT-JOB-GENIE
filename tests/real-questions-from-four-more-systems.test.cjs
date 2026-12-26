// 1,690 QUESTIONS FROM LIVE RECRUITEE, WORKABLE, LEVER AND ASHBY FORMS
// (24 Dec 2026). Each of these was answered wrongly, or stopped the fill.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
global.window = global;
const R = process.env.JG_ROOT || path.join(__dirname, '..');
const W = require(path.join(R, 'written-answers.js'));
require(path.join(R, 'autofill-core.js'));
const C = global.AutofillCore;
const P = { first_name: 'Test', last_name: 'Person', phone: '+353850000000', city: 'Dublin', country: 'Ireland', address: '1 Main St', zip_code: 'D01', citizenship: 'Irish', work_authorized_countries: ['Ireland', 'EU'],
  willing_to_relocate: 'Yes', expected_salary: '100000', notice_period: '1 month', current_title: 'Senior Data Engineer', current_company: 'Meta', skills: ['Python', 'SQL'],
  professional_experience: [{ company: 'Meta', title: 'Senior Data Engineer', dates: '2018 - Present' }] };
const at = (loc, more) => Object.assign({}, P, { _jobLocation: loc }, more);
const pick = (q, o, p) => { const a = C.isYesNoOptions(o) ? C.yesNoFor(q, p) : C.answerFor(q, p); return (a && C.soleMatch(o, a, (x) => x)) || C.chooseOption(q, o, p, a || ''); };
test('"at least 1 year" does not loop until the page dies', () => {
  for (const q of ['Do you have at least 1 year of experience training clients?', 'Do you have at least 1 year of experience in sales?']) for (const f of ['yesNoFor', 'answerFor']) {
    // Yes when the CV shows it, left for you when it does not (26 Dec 2026).
    assert.equal(C[f](q, P), '');
    assert.equal(C[f](q, Object.assign({}, P, { summary: 'Met sales targets while training clients' })), 'Yes', q);
  }
});
test('a salary question for "the role" gets the salary, not the job title', () => {
  for (const q of ['What is your expected yearly salary for the role?', 'What are your compensation expectations for this role?']) assert.match(C.answerFor(q, P), /^\d/, q);
  assert.equal(C.answerFor('Current role', P), 'Senior Data Engineer');
});
test('accommodation in the hiring process is not work in person', () => {
  const q = 'Will you require a reasonable accommodation to complete the hiring process which may include in-person style interviews?';
  assert.equal(C.yesNoFor(q, P), 'No');
  assert.equal(C.yesNoFor(q, at('', { needs_accommodation: 'Yes' })), 'Yes');
  assert.equal(C.yesNoFor('Can you perform the essential functions with or without reasonable accommodation?', P), 'Yes');
});
test('where you live is never claimed', () => {
  assert.equal(C.yesNoFor('This position is based in NYC. Are you located in the tri-state area and able to commute into the NYC office 2x a week?', at('New York, NY')), 'No');
  assert.equal(C.yesNoFor('Are you a resident of California?', P), 'No');
  const sierra = ["Yes, I am based in one of Sierra's office locations.", "While I am not currently based in one of Sierra's office locations, I am open to relocation.", 'No, I am not able to work from a Sierra office.'];
  assert.equal(pick('Are you able to work from a Sierra office listed for this role?', sierra, at('San Francisco, CA')), sierra[1]);
  assert.equal(pick('Are you able to work from a Sierra office listed for this role?', sierra, at('Dublin, Ireland')), sierra[0]);
  const nium = ['Yes', 'No, but I am within commutable distance', 'No, but I am considering relocation', 'No, and I would prefer not to relocate'];
  assert.equal(pick('Do you live in the city where this role is based?', nium, at('Mumbai')), nium[2]);
  assert.equal(pick('Do you live in the city where this role is based?', nium, at('Dublin')), 'Yes');
  assert.notEqual(pick('Do you live in the city where this role is based?', nium, at('Mumbai', { willing_to_relocate: 'No' })), nium[2]);
});
test('a job page that names only the city still has a country', () => {
  const q = 'Are you authorized to work in the country where the job is located?';
  for (const loc of ['San Francisco', 'Cambridge, MA', 'Dublin, OH', 'Mumbai']) assert.equal(C.yesNoFor(q, at(loc)), 'No', loc);
  for (const loc of ['Berlin, DE', 'Utrecht', 'Dublin']) assert.equal(C.yesNoFor(q, at(loc)), 'Yes', loc);
});
test('30 days notice is not "available today"', () => {
  assert.equal(pick('Notice Period Required to Join', ['Immediate', '7-15 Days', '30 Days', '45 Days', '60 Days'], P), '30 Days');
  const d = C._startDate('Start date', '', { notice_period: '30 days' });
  assert.ok(new Date(d).getTime() - Date.now() > 27 * 86400000, d);
  assert.ok(new Date(C._startDate('Start date', '', { notice_period: '0 days' })).getTime() - Date.now() < 86400000);
});
test('the right part of you in the right box', () => {
  assert.equal(C.answerFor('Contact number', P), P.phone);
  assert.equal(C.answerFor('Legal First and Last Name', P), 'Test Person');
  assert.equal(C.answerFor('Current Address (Postal Code)', P), 'D01');
  assert.equal(C.answerFor('Current Address (City)', P), 'Dublin');
  assert.equal(C.answerFor('What is the earliest date you can join us?', P), '1 month');
  assert.equal(C.yesNoFor('Are you an EU citizen?', P), 'Yes');
  assert.equal(pick('What is your level of English', ['Fluent', 'Intermediate', 'Basic'], P), 'Fluent');
  assert.equal(pick('Which visa situation fits you best?', ['NL: I am a EU/EEA/Swiss citizen', 'NL: I require visa sponsorship'], at('Amsterdam')), 'NL: I am a EU/EEA/Swiss citizen');
});
test('a Yes/No or a Dutch question gets no English CV sentence', () => {
  const cv = 'EXPERIENCE\nMeta | Engineer | 2023 - Present\n- Automated reporting in Python, cutting run time by 40%.\n';
  const w = (q) => W.compose(q, { cv, cover: '' }, { required: true });
  for (const q of ["Do you have a valid driver's license?", 'Do you speak the Dutch language on a C2 level?', 'Waarom wil je graag bij ons werken?', 'Exercise Submission (Shared URL)']) assert.equal(w(q), '', q);
  for (const q of ['Do you have experience with Python?', 'Have you built data pipelines?', 'What are you proud of?']) assert.notEqual(w(q), '', q);
});
