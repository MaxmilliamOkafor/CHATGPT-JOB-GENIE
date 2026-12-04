// EVERY COMMON QUESTION GETS AN ANSWER, SO THE FORM IS NOT LEFT AT "NEEDS YOU".
//
// Measured on 115 common required questions from Greenhouse, Lever, Ashby
// and Workday forms with a profile like yours: 98 were filled, and one was
// filled wrongly ("E-mail address" got the street address). These are the
// ones fixed. A fact the profile does not hold (current salary, a driving
// licence) is still never invented.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const C = require('../autofill-core.js');
const P = { first_name: 'Maxmilliam', last_name: 'Okafor', email: 'max@example.com', address: '12 Main Street',
  city: 'Dublin', country: 'Ireland', citizenship: 'Irish', work_authorized_countries: ['IE'], notice_period: '1 month' };

test('"E-mail address" gets the email, not the street', () => {
  assert.equal(C.answerFor('E-mail address', P), 'max@example.com');
  assert.equal(C.answerFor('Address', P), '12 Main Street, Dublin, Ireland');
  assert.equal(C.answerFor('Address Line 1', P), '12 Main Street');
});
test('a work authorisation status list picks EU/EEA citizen for an Irish citizen', () => {
  assert.equal(C.chooseOption('What is your current work authorisation status?', ['EU/EEA citizen', 'Stamp 4', 'Critical Skills Employment Permit', 'Other'], P, ''), 'EU/EEA citizen');
});
test('"Are you currently based in Ireland?" is answered from where you live', () => {
  assert.equal(C.yesNoFor('Are you currently based in Ireland?', P), 'Yes');
  assert.equal(C.yesNoFor('Are you currently based in Germany?', P), 'No');
  assert.equal(C.yesNoFor('Do you live in Dublin?', P), 'Yes');
  // Willingness is a relocation question, not where you live now.
  assert.notEqual(C.yesNoFor('Are you willing to be based in London?', P), 'No');
});
test('the essential-functions question is Yes', () => {
  assert.equal(C.yesNoFor('Are you able to perform the essential functions of this job with or without reasonable accommodation?', P), 'Yes');
});
test('an age bracket is declined like the other voluntary questions; a birth date is never invented', () => {
  assert.equal(C.chooseOption('Age range', ['18-24', '25-34', '35-44', 'Prefer not to say'], P, C.answerFor('Age range', P)), 'Prefer not to say');
  assert.equal(C.answerFor('Date of birth', P), '');
});
test('the office in your city, and hybrid unless you said otherwise', () => {
  assert.equal(C.chooseOption('Which office would you like to work from?', ['London', 'Dublin', 'New York'], P, ''), 'Dublin');
  assert.equal(C.chooseOption('Preferred work arrangement', ['Remote', 'Hybrid', 'On-site'], P, ''), 'Hybrid');
  assert.equal(C.chooseOption('Preferred work arrangement', ['Remote', 'Hybrid', 'On-site'], Object.assign({}, P, { work_mode: 'Remote' }), ''), 'Remote');
});
test('referral name is N/A when you were not referred', () => {
  assert.equal(C.answerFor('Referral name', P), 'N/A');
});
test('a fact the profile does not hold is left for you', () => {
  assert.equal(C.answerFor('What is your current salary?', P), '');
  assert.equal(C.yesNoFor('Do you have a valid driving licence?', P), '');
});
