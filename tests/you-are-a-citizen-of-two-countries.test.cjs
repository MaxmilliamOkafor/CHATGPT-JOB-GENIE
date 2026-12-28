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
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
