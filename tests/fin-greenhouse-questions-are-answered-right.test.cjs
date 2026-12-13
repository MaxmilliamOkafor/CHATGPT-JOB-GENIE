// FIN ON GREENHOUSE, 13 DEC 2026 (live, Max's visible browser). An Irish
// citizen applying in Dublin got: the sponsorship option for "Are you
// authorised...? (Fin sponsors immigration ... if you require sponsorship.)",
// Current Location empty (Ireland offered), the hybrid question empty, his
// email address typed into "Please email me about future job openings",
// export control follow-ups left to him, and the whole cover letter, greeting
// included, in "What excites you most about this opportunity?".
global.window = global;
const A = require('../autofill-core.js');
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const P = { first_name: 'Maxmilliam', last_name: 'Okafor', email: 'maxokafordev@gmail.com', city: 'Dublin', state: 'Dublin, IE', country: 'Ireland',
  citizenship: 'EU Citizen', work_authorized_countries: ['IE', 'AT', 'BE', 'FR', 'DE', 'NL', 'GB'], visa_required: false, willing_to_relocate: true,
  _jobLocation: 'Dublin, Ireland; London, England', _company: 'Fin' };
const pick = (q, opts) => A.chooseOption(q, opts, P, A.answerFor(q, P, {}));
const AUTH = ['I am authorised to work in the country which this role is located (citizen, permanent resident etc)', 'My current work authorisation requires sponsorship or renewal now or in the future.', 'My authorisation to work in this country is unknown'];
const q1 = 'Are you authorised to work in the country in which this role is located? \n(Fin sponsors immigration for some roles so we encourage you to still apply if you require sponsorship.)';
t('authorised: the "I am authorised" option, never sponsorship', pick(q1, AUTH) === AUTH[0], pick(q1, AUTH));
t('authorised: answered Yes', A.answerFor(q1, P, {}) === 'Yes', A.answerFor(q1, P, {}));
t('current location from a country list: Ireland', pick('Current Location', ['Australia', 'England', 'France', 'Ireland', 'United States']) === 'Ireland');
t('hybrid after a lead-in sentence: Yes', A.answerFor('We work under a hybrid in-office model. Are you willing to work from our office location 3 days per week?', P, {}) === 'Yes');
t('"email me about future job openings" is consent, not an address', A.answerFor('Please email me about future job openings', P, {}) === 'No');
t('export control with a topic prefix: No', A.answerFor('US Export Control laws 2026: Are you a citizen, national or permanent resident of Iran, Cuba, North Korea or Syria?', P, {}) === 'No');
t('additional citizenship follow-up: N/A', pick('US Export Control laws 2026: Do you hold an ADDITIONAL citizenship, nationality, or permanent residency of any other country that is NOT Iran, Cuba, Syria or North Korea?', ['N/A', 'Yes', 'No']) === 'N/A');
t('first-citizenship follow-up: N/A', pick('US Export Control laws 2026: In which country did you obtain citizenship, nationality, or permanent residency first?', ['N/A', 'Iran, Cuba, Syria or North Korea', 'The additional country (NOT Iran, Cuba, Syria or North Korea']) === 'N/A');
const CL = 'Maxmilliam Okafor\nmaxokafordev@gmail.com\n\nDear Fin team,\n\nI am applying for the Senior Forward Deployed Engineer role at Fin because it centres on machine learning. At Meta I build Python backend services.\n\nKind regards,\nMaxmilliam Okafor';
const m = A.answerFor('What excites you most about this opportunity?', P, { coverLetter: CL });
t('motivation: no greeting, no sign-off, no contact lines', m && !/dear|regards|@/i.test(m) && /Fin because/.test(m), m);
t('a sponsorship question is still a sponsorship question', A.answerFor('Will you now or in the future require visa sponsorship to work in Ireland?', P, {}) === 'No');
t('a US authorisation question is still No for this profile', A.answerFor('Are you legally authorized to work in the United States?', P, {}) === 'No');
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
