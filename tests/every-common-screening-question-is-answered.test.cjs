// EVERY COMMON SCREENING QUESTION IS ANSWERED.
//
// Reported: after "Where did you hear about us?" and work authorisation
// were fixed, many other questions were still left empty. A survey of 58
// questions found 29 empty: 18 or older, driving licence, clearance,
// languages, degree level, salary ranges, hybrid and on-site, travel,
// background checks, consent, visa status, time zone, employment type,
// shifts, graduation, first-time application and more. Now each is
// answered from the profile, from the CV being sent, or with the standard
// answer, and your own saved answer always wins over any default.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
const C = require(path.join(DIR, 'autofill-core.js'));

const P = { first_name: 'Maxmilliam', last_name: 'Okafor', email: 'test@example.com', phone: '+353874261508', city: 'Dublin', country: 'Ireland',
  address: '1 Main St', zip_code: 'D02', linkedin: 'https://www.linkedin.com/in/maxokafor/', github: '', portfolio: '',
  citizenship: 'Irish', work_authorized_countries: ['IE'], visa_required: false, over_18: true, criminal_record: false, driving_license: true,
  security_clearance: false, worked_here_before: false, was_referred: false, gender: null, race_ethnicity: null, veteran_status: null, disability: null,
  hispanic_latino: null, needs_accommodation: false, languages: [{ language: 'English', proficiency: 'Native' }], highest_education: "Bachelor's Degree",
  education: [{ institution: 'Dublin City University', degree: 'BSc Computer Science', graduation_date: '2019' }],
  expected_salary: '€75,000', current_salary: '', notice_period: '1 month', willing_to_relocate: true, total_experience: '7',
  skills: ['SQL', 'Python', 'Power BI', 'ServiceNow', 'Risk Assessment', 'Stakeholder Management'],
  professional_experience: [{ company: 'Accenture', title: 'Risk Analyst', dates: 'Jan 2019 - Present' }] };
const YN = ['Yes', 'No'];
const Q = [
  ['Are you 18 years of age or older?', YN],
  ['Are you at least 18 years old?', ['Yes, I am 18 or older', 'No, I am under 18']],
  ['Have you ever been convicted of a criminal offence?', YN],
  ['Do you have a valid driving licence?', YN],
  ['Do you hold an active security clearance?', YN],
  ['Have you worked for this company before?', YN],
  ['Have you previously been employed by Acme?', ['Yes', 'No, never']],
  ['Were you referred by a current employee?', YN],
  ['Are you related to anyone who works here?', YN],
  ['Gender', ['Male', 'Female', 'Non-binary', 'I don\'t wish to answer']],
  ['What is your gender identity?', ['Man', 'Woman', 'Prefer not to say']],
  ['Race/Ethnicity', ['Asian', 'Black or African American', 'White', 'Two or more races', 'Decline to self-identify']],
  ['Are you Hispanic or Latino?', ['Yes', 'No', 'Decline to self identify']],
  ['Veteran status', ['I am a protected veteran', 'I am not a protected veteran', "I don't wish to answer"]],
  ['Do you have a disability?', ['Yes, I have a disability', 'No, I do not have a disability', 'I do not want to answer']],
  ['Do you require any reasonable adjustments or accommodations for the interview?', YN],
  ['What is your highest level of education?', ['High school', "Bachelor's Degree", "Master's Degree", 'PhD']],
  ['Highest degree obtained', ['Associate', 'Bachelors', 'Masters', 'Doctorate']],
  ['What languages do you speak fluently?', ['English', 'French', 'German']],
  ['What is your English proficiency?', ['Native or bilingual', 'Professional working', 'Limited working']],
  ['Do you speak German?', YN],
  ['What are your salary expectations?', null],
  ['Expected annual salary (EUR)', ['Under €50,000', '€50,000 - €70,000', '€70,000 - €90,000', 'Over €90,000']],
  ['When can you start?', ['Immediately', 'Within 2 weeks', 'Within 1 month', 'More than 1 month']],
  ['Are you open to hybrid working (3 days in the office)?', YN],
  ['Are you comfortable working on-site in our Dublin office?', YN],
  ['Are you willing to travel up to 25% of the time?', YN],
  ['Do you consent to a background check?', YN],
  ['Would you be willing to undergo a drug test?', YN],
  ['Are you subject to a non-compete or non-solicitation agreement?', YN],
  ['What are your pronouns?', ['He/him', 'She/her', 'They/them', 'Prefer not to say']],
  ['LinkedIn Profile', null],
  ['Website', null],
  ['I consent to Acme storing my data for future opportunities', ['Yes', 'No']],
  ['Do you have the right to work in the EU?', YN],
  ['Do you currently hold a visa?', YN],
  ['What is your current visa or immigration status?', ['Citizen', 'Permanent resident', 'Work visa', 'Student visa']],
  ['What is your nationality?', ['Irish', 'British', 'French', 'Other']],
  ['Country of residence', ['Ireland', 'United Kingdom', 'Germany']],
  ['Which time zone are you in?', ['GMT/UTC', 'CET', 'EST', 'PST']],
  ['Are you currently employed?', YN],
  ['Employment type preference', ['Full-time', 'Part-time', 'Contract']],
  ['Are you able to work shifts including weekends?', YN],
  ['Do you have experience with SQL?', YN],
  ['Do you have experience with Salesforce?', YN],
  ['How many years of experience do you have with Python?', ['0-1', '1-3', '3-5', '5+']],
  ['How many years of professional experience do you have?', ['0-2', '3-5', '6-10', '10+']],
  ['Do you have a university degree?', YN],
  ['Did you graduate from university?', YN],
  ['Graduation year', null],
  ['School / University', null],
  ['Current company', null],
  ['Current job title', null],
  ['Can you commute to our office in Dublin?', YN],
  ['Is this a first-time application with us?', YN],
  ['Do you agree to the privacy policy?', ['I agree', 'I do not agree']],
  ['Preferred work location', ['Dublin', 'London', 'Remote']],
];
const answer = (q, opts, p) => {
  const plain = C.answerFor(q, p || P, {});
  if (!opts) return plain;
  const yn = C.isYesNoOptions(opts) ? C.yesNoFor(q, p || P) : '';
  return C.chooseOption(q, opts, p || P, yn || plain) || '';
};
const empty = Q.filter(([q, o]) => !answer(q, o)).map(([q]) => q);
t('all ' + Q.length + ' common screening questions are answered', !empty.length, empty.join(' | '));

// ---- the answers are the right ones
const want = [
  ['Are you at least 18 years old?', 'Yes, I am 18 or older'],
  ['Do you have a valid driving licence?', 'Yes'],
  ['Do you hold an active security clearance?', 'No'],
  ['Do you have a disability?', 'I do not want to answer'],
  ['Highest degree obtained', 'Bachelors'],
  ['What is your English proficiency?', 'Native or bilingual'],
  ['Do you speak German?', 'No'],
  ['Expected annual salary (EUR)', '€70,000 - €90,000'],
  ['Are you subject to a non-compete or non-solicitation agreement?', 'No'],
  ['What is your current visa or immigration status?', 'Citizen'],
  ['Which time zone are you in?', 'GMT/UTC'],
  ['Employment type preference', 'Full-time'],
  ['Do you have experience with Salesforce?', 'Yes'],
  ['Graduation year', '2019'],
  ['Is this a first-time application with us?', 'Yes'],
  ['Do you agree to the privacy policy?', 'I agree'],
];
for (const [q, a] of want) {
  const o = (Q.find((x) => x[0] === q) || [])[1];
  const got = answer(q, o);
  t(q + ' -> ' + a, got === a, JSON.stringify(got));
}

// ---- "experience with X?" and "years of X?" agree on the same form
t('an unlisted skill: experience Yes, and 7 years', C.yesNoFor('Do you have experience with Kubernetes?', P) === 'Yes'
  && C.answerFor('How many years of experience do you have with Kubernetes?', P) === '7', C.answerFor('How many years of experience do you have with Kubernetes?', P));
const roles = { skills: ['Python', 'SQL'], professional_experience: [
  { company: 'A', title: 'Risk Analyst', dates: 'Jan 2022 - Present', description: 'Built Python models and SQL reports for third-party risk reviews' },
  { company: 'B', title: 'Analyst', dates: '2017 - 2021', description: 'Ran SQL audits and controls testing across twelve business units' }] };
t('years with a skill count only the roles that used it', Number(C.answerFor('How many years of experience do you have with Python?', roles)) < Number(C.answerFor('How many years of experience do you have with SQL?', roles)),
  C.answerFor('How many years of experience do you have with Python?', roles) + ' vs ' + C.answerFor('How many years of experience do you have with SQL?', roles));

// ---- where the job is
t('an office in your own city is Yes', C.yesNoFor('Can you commute to our office in Dublin?', P) === 'Yes', 'no');
const stays = Object.assign({}, P, { willing_to_relocate: false });
t('an office in another city goes by your relocation answer', C.yesNoFor('Can you commute to our office in London?', stays) === 'No', C.yesNoFor('Can you commute to our office in London?', stays));
t('with no location in the profile, nothing is assumed', C.yesNoFor('Are you comfortable with this hybrid role?', {}) === '', 'assumed');

// ---- your own answer wins, and nothing is signed up for
const mine = Object.assign({}, P, { application_answers: { 'Are you willing to travel for work?': 'No' } });
t('a saved answer wins over the default, even worded a little differently', C.yesNoFor('Are you willing to travel for work purposes?', mine) === 'No', 'default used');
t('marketing and job alerts are never opted into', C.yesNoFor('Do you consent to receive marketing emails and job alerts?', P) === '', 'opted in');
t('a consent checkbox is still ticked only in Apply for me', /o\.allowConsent === true && !el\.checked/.test(fs.readFileSync(path.join(DIR, 'autofill-core.js'), 'utf8')), 'guard removed');
t('work history answers "Have you worked here before?"', C.yesNoFor('Have you worked for this company before?', Object.assign({}, P, { _company: 'Accenture', worked_here_before: undefined })) === 'Yes'
  && C.yesNoFor('Have you worked for this company before?', Object.assign({}, P, { _company: 'Stripe', worked_here_before: undefined })) === 'No', 'not read');
t('the form filler hands over the job\'s CV and employer', /_docText: \(o\.docs && o\.docs\.cv\)/.test(fs.readFileSync(path.join(DIR, 'apply-engine.js'), 'utf8')), 'not wired');

console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
