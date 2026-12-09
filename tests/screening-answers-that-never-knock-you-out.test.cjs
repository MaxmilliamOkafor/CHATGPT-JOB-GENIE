// SCREENING ANSWERS THAT NEVER KNOCK YOU OUT WRONGLY (25 Nov).
//
// Run against a Dublin profile on a Terzo form, three answers were wrong:
//   - "This role is hybrid. Are you able to work from our office?" got
//     the job title, because "role" read as a title field;
//   - "Have you ever been employed by Meta?" answered No for someone who
//     worked at Meta: it was checked against the company applied to;
//   - "Do you live within commuting distance of the office?" answered Yes
//     on a New York posting.
// And "work in the office 3 days a week" went unanswered on a Dublin job.
'use strict';
const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
global.self = global;
require(path.join(DIR, 'autofill-core.js'));
const A = global.AutofillCore;

let pass = 0, fail = 0;
const t = (name, ok, got) => { if (ok) pass++; else { fail++; console.log('  FAIL  ' + name + '\n        got: ' + got); } };

const base = { city: 'Dublin', country: 'Ireland', citizenship: 'Irish', work_authorized_countries: ['IE'],
  professional_experience: [{ company: 'Meta', title: 'Software Engineer', start_date: 'January 2023', end_date: 'Present' },
    { company: 'Accenture', title: 'Solutions Architect', start_date: 'April 2021', end_date: 'July 2022' }] };
const at = (loc) => A.normaliseProfile(Object.assign({ _jobLocation: loc, _company: 'Terzo' }, base));
const dub = at('Dublin, Ireland'), ny = at('New York, NY');

const hybrid = 'This role is hybrid. Are you able to work from our office?';
t('a question with "role" in it is not a title field', A.answerFor(hybrid, dub) !== 'Software Engineer', A.answerFor(hybrid, dub));
t('...it is answered as the office question it is (Dublin job: Yes)', A.yesNoFor(hybrid, dub) === 'Yes', A.yesNoFor(hybrid, dub));
t('"What is your current job title?" still gets the title', A.answerFor('What is your current job title?', Object.assign({ current_title: 'Software Engineer' }, dub)) === 'Software Engineer', A.answerFor('What is your current job title?', dub));

t('a company the question names is checked against your history (Meta: Yes)', A.yesNoFor('Have you ever been employed by Meta?', dub) === 'Yes' && A.answerFor('Have you ever been employed by Meta?', dub) === 'Yes', A.yesNoFor('Have you ever been employed by Meta?', dub));
t('"this company" is still the one applied to (Terzo: No)', A.yesNoFor('Have you previously worked for this company?', dub) === 'No', A.yesNoFor('Have you previously worked for this company?', dub));
t('a company you never worked for is No', A.yesNoFor('Have you ever worked for Google?', dub) === 'No', A.yesNoFor('Have you ever worked for Google?', dub));

const commute = 'Do you currently live within commuting distance of the office?';
t('commuting distance on a job in your city: Yes', A.yesNoFor(commute, dub) === 'Yes', A.yesNoFor(commute, dub));
t('commuting distance on a job in another country: never a false Yes', A.yesNoFor(commute, ny) !== 'Yes' && A.answerFor(commute, ny) !== 'Yes', A.yesNoFor(commute, ny));
t('...your relocation answer decides it there', A.yesNoFor(commute, Object.assign({}, ny, { willing_to_relocate: 'Yes' })) === 'Yes', A.yesNoFor(commute, Object.assign({}, ny, { willing_to_relocate: 'Yes' })));
t('a remote job is not "somewhere else"', A.yesNoFor(commute, at('Remote')) === 'Yes', A.yesNoFor(commute, at('Remote')));

const days = 'Are you willing to work in the office 3 days a week?';
t('"in the office 3 days a week" on a job in your city: Yes', A.yesNoFor(days, dub) === 'Yes', A.yesNoFor(days, dub));
t('...and not a false Yes for a job abroad', A.yesNoFor(days, ny) !== 'Yes', A.yesNoFor(days, ny));

// Unchanged, and the ones that matter most:
t('sponsorship on a Dublin job: No', A.yesNoFor('Will you now or in the future require sponsorship?', dub) === 'No', A.yesNoFor('Will you now or in the future require sponsorship?', dub));
t('sponsorship on a New York job: Yes, never a false No', A.yesNoFor('Will you now or in the future require sponsorship?', ny) === 'Yes', A.yesNoFor('Will you now or in the future require sponsorship?', ny));
t('authorised in the United States: No, unless your profile says so', A.answerFor('Are you legally authorized to work in the United States?', dub) === 'No', A.answerFor('Are you legally authorized to work in the United States?', dub));

// ── Screening answers you set once (Settings) ──
const est = 'Are you able to work in the EST time zone?';
t('a time zone that is not yours is never guessed', A.yesNoFor(est, dub) === '', A.yesNoFor(est, dub));
t('...your setting answers it', A.yesNoFor(est, Object.assign({}, dub, { other_timezones: 'Yes' })) === 'Yes' && A.yesNoFor('Can you overlap with US Pacific working hours?', Object.assign({}, dub, { other_timezones: 'No' })) === 'No', 'unset');
t('your own time zone is Yes', A.yesNoFor('Are you comfortable working GMT hours?', dub) === 'Yes', A.yesNoFor('Are you comfortable working GMT hours?', dub));
const set = A.normaliseProfile(Object.assign({ expected_salary: '95000', notice_period: '1 month', willing_to_relocate: 'No', drivers_license: 'Yes' }, base, { _jobLocation: 'New York, NY' }));
// A US job with no posted range answers 130,000 USD, so a "higher than our
// range" knockout never rejects you (8 Dec 2026); elsewhere your setting.
t('a US job with no posted range answers 130,000 USD', A.answerFor('What are your salary expectations?', set) === '130000', A.answerFor('What are your salary expectations?', set));
const setIE = A.normaliseProfile(Object.assign({}, set, { _jobLocation: 'Dublin, Ireland' }));
t('expected salary comes from your setting', /95,?000/.test(A.answerFor('What are your salary expectations?', setIE)), A.answerFor('What are your salary expectations?', setIE));
t('notice period comes from your setting', A.answerFor('What is your notice period?', set) === '1 month', A.answerFor('What is your notice period?', set));
t('relocation comes from your setting', A.yesNoFor('Are you willing to relocate?', set) === 'No', A.yesNoFor('Are you willing to relocate?', set));
t('driver\'s licence comes from your setting', A.yesNoFor('Do you have a valid driver\'s license?', set) === 'Yes', A.yesNoFor('Do you have a valid driver\'s license?', set));
const fs = require('fs');
const html = fs.readFileSync(path.join(DIR, 'popup.html'), 'utf8'), pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
t('Settings has the five screening answers', ['expected_salary', 'notice_period', 'willing_to_relocate', 'drivers_license', 'other_timezones'].every((k) => html.indexOf('data-key="' + k + '"') !== -1), 'missing');
t('each starts on "Ask me", so nothing is assumed', (html.match(/<option value="">Ask me on each form<\/option>/g) || []).length === 4, 'no ask option');
t('they are saved into ua_profile, merged, never replacing it', /ua_profile: prof/.test(pop) && /Object\.assign\(\{\}, \(r && r\.ua_profile\) \|\| \{\}\)/.test(pop), 'not merged');
t('the form reads ua_profile on top of the website profile', /r\.ua_profile/.test(fs.readFileSync(path.join(DIR, 'autofill-core.js'), 'utf8')), 'not read');

console.log(pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
