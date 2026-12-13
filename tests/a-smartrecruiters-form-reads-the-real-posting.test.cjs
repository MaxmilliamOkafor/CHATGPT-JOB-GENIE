// PRIMARK, SMARTRECRUITERS, 13 DEC 2026. On the one-click Easy Apply form
// (jobs.smartrecruiters.com/oneclick-ui/company/Primark/publication/<uuid>)
// Job Genie read the FORM as the job description ("Easy Apply Choose an
// option to autocomplete your application... Indeed Personal"), found no
// company, and tailored against one keyword: the summary came out as a
// stray Solim Health bullet. Then the questions page (/screening) counted
// as a new job and tailoring started again. Now:
//   - the posting is read from SmartRecruiters' public postings API, for
//     the form's uuid and for the ad's numeric id;
//   - the background fetch allows that API and nothing else new;
//   - the form, its questions page and its success page are one job.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const AP = require(path.join(DIR, 'ats-platforms.js'));
const K = require(path.join(DIR, 'job-key.js'));

const FORM = 'https://jobs.smartrecruiters.com/oneclick-ui/company/Primark/publication/e99a2b7b-8592-41e3-9107-f4274e74ef17?dcr_ci=Primark';
const QUESTIONS = 'https://jobs.smartrecruiters.com/oneclick-ui/company/Primark/publication/e99a2b7b-8592-41e3-9107-f4274e74ef17/screening?dcr_ci=Primark';
const DONE = 'https://jobs.smartrecruiters.com/oneclick-ui/company/Primark/publication/e99a2b7b-8592-41e3-9107-f4274e74ef17/success?dcr_ci=Primark';
const AD = 'https://jobs.smartrecruiters.com/Primark/744000166603390-solution-architect';
const API_UUID = 'https://api.smartrecruiters.com/v1/companies/Primark/postings/e99a2b7b-8592-41e3-9107-f4274e74ef17';
const API_ID = 'https://api.smartrecruiters.com/v1/companies/Primark/postings/744000166603390';

t('the one-click form is SmartRecruiters', AP.detect('jobs.smartrecruiters.com', FORM) === 'smartrecruiters', AP.detect('jobs.smartrecruiters.com', FORM));
const rf = AP.apiRequestFor('smartrecruiters', FORM);
t('the form asks the postings API for its own uuid', rf && rf.url === API_UUID, rf && rf.url);
const rq = AP.apiRequestFor('smartrecruiters', QUESTIONS);
t('...and so does its questions page', rq && rq.url === API_UUID, rq && rq.url);
const ra = AP.apiRequestFor('smartrecruiters', AD);
t('the ad asks for its posting id', ra && ra.url === API_ID, ra && ra.url);
t('a company page is not a posting', AP.apiRequestFor('smartrecruiters', 'https://jobs.smartrecruiters.com/Primark') === null, 'built a request');
t('another host is never asked', AP.apiRequestFor('smartrecruiters', 'https://evil.example/Primark/744000166603390-x') === null, 'built a request');

const bg = fs.readFileSync(path.join(DIR, 'background.js'), 'utf8');
const block = bg.slice(bg.indexOf("message.action === 'JD_API_FETCH'"), bg.indexOf("if (!ALLOWED.some("));
const res = [...block.matchAll(/^\s*(\/\^https:.*\/[gimsuy]*),\s*$/gm)].map((m) => eval(m[1]));
t('the background fetch allows the postings API', res.some((re) => re.test(API_UUID)) && res.some((re) => re.test(API_ID)), res.length + ' rules');
t('...and not some other address on that host', !res.some((re) => re.test('https://api.smartrecruiters.com/v1/users/me')), 'allowed');

const json = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures-sr-primark.json'), 'utf8'));
const got = AP.fromApiResponse(json, rf.map);
t('the posting is found', got.found === true, JSON.stringify(got).slice(0, 200));
t('company is Primark, not empty', got.company === 'Primark', got.company);
t('title and location come from the posting', got.title === 'Solution Architect' && got.location === 'Dublin', got.title + ' | ' + got.location);
t('the job id is the posting id the recruiter searches by', got.jobId === '744000166603390', got.jobId);
t('the description is the advert, requirements included', /TOGAF/.test(got.description) && /Azure/.test(got.description) && got.description.length > 2000, got.description.length);
t('...and none of the form', !/Choose an option to autocomplete/i.test(got.description), 'form text leaked');

t('the form and its questions page are one job', K.of(FORM) === K.of(QUESTIONS), K.of(FORM) + ' vs ' + K.of(QUESTIONS));
t('...and its success page too', K.of(FORM) === K.of(DONE), K.of(DONE));
t('another posting is another job', K.of(FORM) !== K.of(FORM.replace('e99a2b7b', 'aaaaaaaa')), 'same key');
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
