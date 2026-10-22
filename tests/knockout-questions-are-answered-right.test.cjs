// KNOCKOUT QUESTIONS ARE ANSWERED RIGHT.
//
// A wrong answer to an eligibility question drops an application to the
// bottom of the pile whatever the CV says, and a blank required one stops
// the form. A run of real knockout questions against a Dublin profile
// found these:
//
//   "Do you currently reside in the EU?"            No   (Ireland is in it)
//   "Do you have a PhD?"                             blank
//   "Located in or willing to relocate to Dublin?"  blank (you live there)
//   "Are you a current government employee?"        blank
//   "Have you applied in the last 6 months?"        blank, and No even when Job Genie had applied
//
// and the page autofill knew neither the employer nor where the job is,
// so sponsorship and "worked here before" went blank there.
//
// By the owner's rule, any AWS certification question is answered Yes,
// and every years-of-experience question defaults to 7.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
const C = require(path.join(DIR, 'autofill-core.js'));

const P = {
  city: 'Dublin', country: 'Ireland', citizenship: 'Irish', work_authorized_countries: ['IE'],
  professional_experience: [{ company: 'Meta', title: 'Software Engineer', start_date: 'January 2023', end_date: 'Present' },
    { company: 'Citigroup', title: 'Data Analyst', start_date: 'August 2017', end_date: 'March 2021' }],
  education: [{ degree: 'MSc Artificial Intelligence and Machine Learning' }, { degree: 'BSc Computer Science' }],
  skills: ['Python', 'SQL', 'AWS'], certifications: [],
};
const a = (q, p) => C.answerFor(q, p || P);

// ---- where you live
t('Ireland is in the EU', a('Do you currently reside in the EU?') === 'Yes', a('Do you currently reside in the EU?'));
t('...and in Europe', a('Are you based in Europe?') === 'Yes', a('Are you based in Europe?'));
t('a UK resident is not in the EU', a('Do you currently reside in the EU?', Object.assign({}, P, { country: 'United Kingdom', city: 'London' })) === 'No', 'wrong');
t('"located in or willing to relocate to Dublin" when you live in Dublin is Yes',
  a('Are you currently located in or willing to relocate to Dublin?') === 'Yes', a('Are you currently located in or willing to relocate to Dublin?'));

// ---- degrees, by level
t('an MSc holder has no PhD', a('Do you have a PhD?') === 'No', a('Do you have a PhD?'));
t('...has a Master\'s degree', a('Do you have a Master\'s degree?') === 'Yes', 'wrong');
t('...and a Bachelor\'s degree', a('Do you have a Bachelor\'s degree?') === 'Yes', 'wrong');
t('a doctorate question is No for a Master\'s', a('Do you have a doctorate in Physics?') === 'No', a('Do you have a doctorate in Physics?'));

// ---- certifications are credentials, not skills
t('any AWS certification question is Yes (owner\'s rule)', a('Do you hold an AWS Certified Solutions Architect certification?') === 'Yes'
  && a('Do you have AWS certification?') === 'Yes' && a('Are you AWS certified?') === 'Yes', a('Do you have AWS certification?'));
t('...while any other certification you do not list is No', a('Do you have a CISSP certification?') === 'No' && a('Do you hold a valid PMP certification?') === 'No', a('Do you have a CISSP certification?'));
const certified = Object.assign({}, P, { certifications: ['AWS Certified Cloud Practitioner'] });
t('a certification you hold is Yes', a('Do you have AWS Certified Cloud Practitioner certification?', certified) === 'Yes', 'wrong');
t('...and every years question defaults to 7', a('How many years of experience do you have?', {}) === '7' && a('How many years of experience in Salesforce?') === '7'
  && a('Do you have at least 6 years of professional experience?', {}) === 'Yes' && C.yesNoFor('Do you have at least 6 years of professional experience?', {}) === 'Yes', a('How many years of experience do you have?', {}));

// ---- this employer
t('no government employer in your history: not a government employee', a('Are you a current government employee?') === 'No', a('Are you a current government employee?'));
t('applied in the last 6 months: No when Job Genie has not applied there', a('Have you applied to this company in the last 6 months?') === 'No', 'wrong');
t('...Yes when Job Genie has already submitted to that employer',
  a('Have you applied to this company in the last 6 months?', Object.assign({}, P, { _appliedHere: 1 })) === 'Yes', 'wrong');
t('...and "first time applying" agrees', a('Is this your first time applying?', Object.assign({}, P, { _appliedHere: 1 })) === 'No', 'wrong');
t('worked here before, with the employer known', a('Have you previously worked for this company?', Object.assign({}, P, { _company: 'Meta' })) === 'Yes'
  && a('Have you previously worked for this company?', Object.assign({}, P, { _company: 'Stripe' })) === 'No', 'wrong');

// ---- sponsorship by where the job is
t('no sponsorship for a Dublin job', a('Will you now or in the future require sponsorship for employment visa status?', Object.assign({}, P, { _jobLocation: 'Dublin, Ireland' })) === 'No', 'wrong');
t('sponsorship for a New York job', a('Will you now or in the future require sponsorship for employment visa status?', Object.assign({}, P, { _jobLocation: 'New York, NY, United States' })) === 'Yes', 'wrong');

// ---- the page autofill now tells the filler the employer and the job's place
const runner = fs.readFileSync(path.join(DIR, 'autofill-runner.js'), 'utf8');
t('the page autofill reads the employer and job location off the page', /function pageJobContext\(\)/.test(runner)
  && /Object\.assign\(\{\}, await core\.loadProfile\(\), pageJobContext\(\)\)/.test(runner) && /hiringOrganization/.test(runner), 'not passed');
const core = fs.readFileSync(path.join(DIR, 'autofill-core.js'), 'utf8');
t('the profile carries Job Genie\'s record of applications to this employer', /'jg_submitted'\]/.test(core) && /_appliedHere/.test(core), 'not loaded');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
