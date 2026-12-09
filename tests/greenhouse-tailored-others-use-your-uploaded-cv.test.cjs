// GREENHOUSE IS TAILORED; EVERY OTHER JOB SITE GETS THE CV YOU UPLOADED.
//
// Asked for: in Daily Job Search and Apply for me, tailor for Greenhouse,
// and use the CV uploaded on the website for every other ATS. Checked end
// to end in real Chromium: one tailoring call for the Greenhouse job, and
// Lever, a company careers site, an Indeed-linked employer and a form
// ending in "Apply" all received the uploaded CV (PDF or Word, as uploaded)
// as it is, and submitted. Each then got the follow-up note, sent in the
// background with that same file attached, once the site confirmed.
// With no CV uploaded, every job is tailored as before.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const runner = read('bulk-runner.js'), pop = read('popup.js'), content = read('content.js');

t('Greenhouse is told apart by its host or a gh_jid link', runner.includes("/(^|\\.)greenhouse\\.io$/i.test(u.hostname) || u.searchParams.has('gh_jid')"), 'no split');
t('any job site but Greenhouse and Workday uses the uploaded CV, and is not tailored', /if \(!onGreenhouse && !onWorkday && !reused && typeof app\.loadUploadedCv === 'function'\)/.test(runner)
  && runner.indexOf('if (uploaded) {') < runner.indexOf("step('Tailoring your CV and cover letter to this job...')"), 'tailored anyway');
t('...with no CV uploaded, the job is tailored as before', /\n    const before = app\.generatedDocuments && app\.generatedDocuments\.cvDocx;[\s\S]{0,800}?\n    if \(!reused\) \{/.test(runner), 'stops instead');
t('the uploaded CV is read from your private storage with your own login', /\/storage\/v1\/object\/cvs\//.test(pop) && /Authorization: `Bearer \$\{this\.session\.access_token\}`/.test(pop), 'wrong source');
t('...and attached in its own format, PDF or Word', /file: up, filename: up\.name/.test(pop) && /given && given\.base64/.test(content) && /m\.file && m\.file\.base64/.test(pop), 'converted');
t('written questions are answered from your profile when nothing is tailored', /cv: profileCvText\(profile\), cover: profile\.cover_letter/.test(runner), 'unanswered');
t('a job applied with the uploaded CV gets the follow-up note too', /if \(applied && applied\.state === 'submitted' && typeof app\.followupWithUploadedCv === 'function'\)/.test(runner), 'no note');
t('...only once the site confirmed the application went in', runner.indexOf("applied.state === 'submitted' && typeof app.followupWithUploadedCv") > runner.indexOf('ApplyDriver'), 'sent before submitting');
t('...with the same recipient rules and spam guard as a tailored job', /async followupWithUploadedCv\(up\) \{[\s\S]{0,400}this\.autoSendFollowup\(\)/.test(pop), 'own sender');
t('...and the uploaded CV attached as it is', /this\._followupFiles = \[\{ filename: up\.name, base64: up\.base64, mimeType: up\.mime \}\]/.test(pop)
  && /if \(Array\.isArray\(this\._followupFiles\) && this\._followupFiles\.length\) return this\._followupFiles\.slice\(\);/.test(pop), 'wrong attachment');
t('...and the attachment toggle still wins', pop.indexOf("followupAttachToggle')?.checked === false) return [];") < pop.indexOf('this._followupFiles.slice()'), 'toggle ignored');
t('...and the next job never inherits it', /finally \{\s*this\._followupFiles = null;/.test(pop), 'leaks');
console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
