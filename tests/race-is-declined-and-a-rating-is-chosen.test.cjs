// RACE AND ETHNICITY ARE DECLINED; A RATING FINDS ITS OPTION (18 Dec 2026, 3.13.53).
//
// Max's rule (15 Dec 2026): gender is "Male"; race, ethnicity and the other
// EEO questions take the form's decline option. GoCardless and Smartsheet
// were answered "Black/African/Caribbean" from the profile's race field.
// Smartsheet's "how would you rate your overall familiarity with artificial
// intelligence (AI) concepts and tools?" was left on "1 - Not familiar at
// all": "concepts and tools" was looked for on the CV, and a number never
// matched an option written "4 - Very familiar".
global.window = global;
const fs = require('fs'); const path = require('path');
const R = process.env.JG_ROOT || path.join(__dirname, '..');
const core = require(path.join(R, 'autofill-core.js'));
let pass = 0, fail = 0;
const t = (name, ok) => { if (ok) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name); } };
const MAX = { gender: 'Male', race_ethnicity: 'Black or African American', hispanic_latino: false,
  skills: ['Python', 'SQL', 'Machine Learning', 'NLP', 'PyTorch', 'TensorFlow'],
  base_cv: 'Delivered ranking model improvements in Python and PyTorch. Designed and delivered AI and natural language processing systems.' };
const pick = (opts, q, p) => (core.soleMatch(opts.map((x) => ({ textContent: x })), core.answerFor(q, p || MAX)) || {}).textContent;
const RACE = ['American Indian or Alaska Native', 'Asian', 'Black or African American', 'White', 'Two or more races', 'Decline To Self Identify'];
t('race: declined, whatever the profile holds', pick(RACE, 'Please identify your race') === 'Decline To Self Identify');
t('ethnicity (UK wording): declined', pick(['Asian', 'Black/African/Caribbean', 'Mixed', 'White', 'I prefer not to say'], 'What is your ethnicity?') === 'I prefer not to say');
t('Hispanic or Latino: declined', pick(['Yes', 'No', 'Decline to self-identify'], 'Are you Hispanic/Latino?') === 'Decline to self-identify');
t('gender stays his', pick(['Male', 'Female', 'Decline to self-identify'], 'Gender') === 'Male');
const wd = fs.readFileSync(path.join(R, 'workday-handlers.js'), 'utf8');
t('Workday: no race is claimed by default', !/Two or more races/.test(wd));
const AIQ = 'In our pursuit of AI-driven advancements, how would you rate your overall familiarity with artificial intelligence (AI) concepts and tools?';
const AIO = ['1 - Not familiar at all', '2 - Slightly familiar (e.g., have read about AI but no hands-on experience)', '3 - Moderately familiar (e.g., used AI tools like ChatGPT, Gemini, Copilot, Midjourney, etc.)', '4 - Very familiar (e.g., regularly incorporate AI tools personally and/or professionally into your work)', '5 - Expert level (e.g., build or train AI models, work with ML frameworks, led organization wide AI enablement efforts)'];
t('AI familiarity: he builds and trains models with ML frameworks, so the top band', /^5 - Expert level/.test(pick(AIO, AIQ) || ''));
t('AI familiarity: a profile with no AI work is not given a rating', core.answerFor(AIQ, { skills: ['Excel'] }) === '');
t('a number finds "4 - Very familiar"', (core.soleMatch(AIO.map((x) => ({ textContent: x })), '4') || {}).textContent === AIO[3]);
t('...and never one of two that both start with it', core.soleMatch([{ textContent: '1 - 2 years' }, { textContent: '1 - 3 years' }], '1') === null);
t('a 1-10 rating is unchanged', core.answerFor('On a scale of 1-10, how would you rate your proficiency in Unix?', { skills: ['Unix', 'Linux'] }) === '8');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
