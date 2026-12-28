// TWO CITIZENSHIPS, 28 DEC 2026. "EU Citizen" was all the profile could say,
// so "Are you a US citizen?" was answered No and "Do you hold dual
// citizenship?" No for someone who holds two. The profile may now list each
// country (learned_preferences.citizenships). On Fin's export-control
// follow-ups the form itself asks for N/A after a No.
global.window = global;
const A = require('../autofill-core.js');
let PASS = 0, FAIL = 0;
const eq = (n, got, want) => { const c = got === want; c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + JSON.stringify(got))); };
const base = { first_name: 'A', last_name: 'B', country: 'Ireland', citizenship: 'EU Citizen', work_authorized_countries: ['IE', 'FR', 'GB', 'US'], visa_required: false };
const two = Object.assign({}, base, { learned_preferences: { citizenships: ['Ireland', 'United States'] } });
const YN = ['Yes', 'No'];
const yn = (q, P) => A.chooseOption(q, YN, P, A.answerFor(q, P, {}));
for (const q of ['Are you a US citizen?', 'Are you a U.S. Citizen?', 'Are you a U.S. citizen or permanent resident?', 'Are you a citizen of the United States?', 'Do you hold U.S. citizenship?',
  'Are you an Irish citizen?', 'Are you an EU citizen?', 'Do you hold dual citizenship?', 'Are you a citizen of more than one country?', 'Do you hold an additional nationality?']) eq(q + ' Yes', yn(q, two), 'Yes');
for (const q of ['Are you a British citizen?', 'Are you a German citizen?', 'Are you a citizen of France?', 'Are you a citizen, national or permanent resident of Iran, Cuba, North Korea or Syria?']) eq(q + ' No', yn(q, two), 'No');
eq('one EU citizenship on file: dual is still No', yn('Do you hold dual citizenship?', base), 'No');
const ADD = 'US Export Control laws 2026: Do you hold an ADDITIONAL citizenship, nationality, or permanent residency of any other country that is NOT Iran, Cuba, Syria or North Korea?';
const FIRST = 'US Export Control laws 2026: In which country did you obtain citizenship, nationality, or permanent residency first?';
eq('Fin: additional citizenship is N/A, as its note asks', A.chooseOption(ADD, ['N/A', 'Yes', 'No'], two, A.answerFor(ADD, two, {})), 'N/A');
eq('the same question with only Yes and No: Yes', yn(ADD, two), 'Yes');
eq('Fin: which came first is N/A', A.chooseOption(FIRST, ['N/A', 'Iran, Cuba, Syria or North Korea', 'The additional country (NOT Iran, Cuba, Syria or North Korea'], two, A.answerFor(FIRST, two, {})), 'N/A');
eq('which came first, as a box: left to you', A.answerFor('In which country did you obtain citizenship first?', two, {}), '');
eq('a list of nationalities: Irish', A.chooseOption('Nationality', ['American', 'British', 'Irish'], two, A.answerFor('Nationality', two, {})), 'Irish');
eq('second citizenship: United States', A.answerFor('Second citizenship', two, {}), 'United States');
eq('visa status names both', A.answerFor('What is your current visa status?', two, {}), 'EU and US citizen: free to work in the EU, the UK and the US. No visa sponsorship needed there.');
eq('visa status, one citizenship: unchanged', A.answerFor('What is your current visa status?', base, {}), 'EU citizen: free to work in the EU and the UK. No visa sponsorship needed there.');
const ST = ['No answer', 'U.S. Citizen/Permanent Resident', 'I have an ongoing application for a permit', 'Irish citizen'], status = (_jobLocation) => { const P = Object.assign({}, two, { _jobLocation }), q = 'What is your work authorization status?'; return A.chooseOption(q, ST, P, A.answerFor(q, P, {})); };
for (const at of ['Dublin, Ireland', 'London, United Kingdom', 'Berlin, Germany']) eq('status list, ' + at + ': Irish citizen', status(at), 'Irish citizen');
eq('status list, a US job: US citizen', status('New York, United States'), ST[1]);
// A third one, the same day. "UK citizen" was No with the United Kingdom listed: UK and GB were two countries.
const three = Object.assign({}, base, { learned_preferences: { citizenships: ['Ireland', 'United States', 'United Kingdom'] } });
for (const q of ['Are you a British citizen?', 'Are you a UK citizen?', 'Are you a U.K. citizen?', 'Are you a UK national?', 'Are you a British national?', 'Are you a citizen of the United Kingdom?', 'Do you hold a British passport?', 'Are you a UK or Irish citizen?', 'Are you a US citizen?', 'Are you an Irish citizen?',
  'Do you hold more than one citizenship?', 'If you answered "No" to the above, do you hold an ADDITIONAL citizenship or permanent residency in a country that is NOT Iran, Cuba, North Korea or Syria?']) eq('three: ' + q.slice(0, 70) + ' Yes', yn(q, three), 'Yes');
for (const q of ['Are you a German citizen?', 'Are you a French national?', 'Are you a citizen, national or permanent resident of Iran, Cuba, North Korea or Syria?']) eq('three: ' + q + ' No', yn(q, three), 'No');
eq('two: a UK citizen is still No', yn('Are you a UK citizen?', two), 'No');
eq('one on file: more than one is No', yn('Do you hold more than one citizenship?', base), 'No');
eq('three: nationality stays Irish', A.answerFor('Nationality', three, {}), 'Ireland');
eq('three: visa status', A.answerFor('What is your current visa status?', three, {}), 'EU, UK and US citizen: free to work in the EU, the UK and the US. No visa sponsorship needed there.');
for (const [at, want] of [['Dublin, Ireland', 'Irish citizen'], ['Berlin, Germany', 'Irish citizen'], ['London, United Kingdom', 'British citizen'], ['New York, United States', 'U.S. Citizen']]) { const P = Object.assign({}, three, { _jobLocation: at }), q = 'What is your work authorization status?'; eq('three: status list, ' + at, A.chooseOption(q, ['No answer', 'U.S. Citizen', 'British citizen', 'Irish citizen'], P, A.answerFor(q, P, {})), want); }
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
