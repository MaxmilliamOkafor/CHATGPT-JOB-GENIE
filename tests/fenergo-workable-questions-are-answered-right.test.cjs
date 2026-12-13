// FENERGO ON WORKABLE, 13 DEC 2026 (live, Max's visible browser). An Irish
// citizen applying in Dublin got two CV bullets about ranking models in
// "What is your eligibility to work in Ireland/England?", and the required
// "Headline" was left empty, which blocks Submit.
global.window = global;
const A = require('../autofill-core.js');
const W = require('../written-answers.js');
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const P = { first_name: 'Maxmilliam', last_name: 'Okafor', city: 'Dublin', country: 'Ireland', citizenship: 'EU Citizen',
  work_authorized_countries: ['IE', 'AT', 'BE', 'FR', 'DE', 'NL'], visa_required: false,
  current_title: 'Software Engineer', current_company: 'Meta',
  _jobLocation: 'Dublin, County Dublin, Ireland; London, England, United Kingdom', _company: 'Fenergo' };
const a = (q) => A.answerFor(q, P, {});
const e = a('What is your eligibility to work in Ireland/England?');
t('eligibility in Ireland/England: a sentence, both countries', /full right to work in Ireland and England/.test(e) && /do not need visa sponsorship/.test(e), e);
t('...with the asterisk Workable puts on required labels', a('*What is your eligibility to work in Ireland/England?') === e, a('*What is your eligibility to work in Ireland/England?'));
t('the UK gets its article', /in the UK and/.test(a('What is your eligibility to work in the UK?')), a('What is your eligibility to work in the UK?'));
t('a country Max needs a visa for says so', a('What is your eligibility to work in the United States?') === 'I would need visa sponsorship to work in the United States.', a('What is your eligibility to work in the United States?'));
t('"please describe your right to work" is a sentence, not "Yes"', /^I have the full right to work in Ireland/.test(a('Please describe your right to work in Ireland')), a('Please describe your right to work in Ireland'));
t('the Yes/No question beside it stays Yes', a('Are you eligible to work in Ireland/England?') === 'Yes', a('Are you eligible to work in Ireland/England?'));
t('sponsorship stays No', a('Will you now or in the future require sponsorship?') === 'No');
t('Headline: current title at current employer', a('Headline') === 'Software Engineer at Meta' && a('*Headline') === 'Software Engineer at Meta', a('Headline'));
t('a profile headline wins', A.answerFor('Headline', Object.assign({}, P, { headline: 'Backend engineer, ads delivery' }), {}) === 'Backend engineer, ads delivery');
const CV = 'SUMMARY\nSoftware engineer.\n\nEXPERIENCE\nSoftware Engineer | Meta\n01/2023 - Present\n• Delivered ranking model improvements in Python and PyTorch.\n';
for (const q of ['What is your eligibility to work in Ireland/England?', 'Do you require visa sponsorship?', 'Salary Expectation', 'Headline', 'Notice period'])
  t('the CV is never pasted into "' + q + '"', W.compose(q, { cv: CV, cover: 'Dear team,\n\nI build things.\n\nKind regards' }, { required: true }) === '', W.compose(q, { cv: CV }, { required: true }));
t('a real written question still gets the CV', /ranking model/i.test(W.compose('Describe a project you are proud of', { cv: CV }, { required: true })));
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
