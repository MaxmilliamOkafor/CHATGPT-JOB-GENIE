// A CONFIRMATION PAGE IS NEVER THE JOB.
//
// Reported: a CV went out headed "Thank you for applying." with a summary
// "...applying this experience to the Thank you for applying. role", and a
// letter "Re: Application for Thank you for applying." The page shown after
// submitting had been read as the job. Checked in Chromium: on that page
// nothing is detected, Tailor refuses with the reason, and the tailoring
// service is never called; a job page headed "Apply for this job" still
// takes its real title from the tab title.
//
// The same letter said "cloud-fluentapplications": the tailoring service
// rewrites "native speaker" as "fluent" with a pattern that also caught
// "cloud-native applications". Repaired here until the service is fixed.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
const lib = src.slice(src.indexOf('const NOT_A_JOB_TITLE'), src.indexOf("if (typeof window !== 'undefined') { window.JGIsNotAJobTitle"));
// eslint-disable-next-line no-eval
eval(lib.replace(/const (NOT_A_JOB_TITLE|CONFIRMATION_HEADING) =/g, 'var $1 ='));

for (const h of ['Thank you for applying.', 'Thanks for applying!', 'Application submitted', 'Your application has been submitted',
  'We have received your application', 'You have successfully applied', 'Job Application', 'Apply', 'Sign in', 'Page not found',
  'This job is no longer available', 'Careers', '']) {
  t('not a job title: "' + h + '"', isNotAJobTitle(h), 'accepted');
}
for (const real of ['Risk Analyst', 'Application Support Engineer', 'Careers Advisor', 'Error Monitoring Engineer',
  'Thanksgiving Event Coordinator', 'Sign Language Interpreter', 'Job Coach', 'Senior Software Engineer', 'Customer Success Manager']) {
  t('a real title stays: "' + real + '"', !isNotAJobTitle(real), 'refused');
}
t('a confirmation heading means no job, even if the tab still names one', isConfirmationHeading('Thank you for applying.') && !isConfirmationHeading('Apply for this job')
  && /!isConfirmationHeading\(reconciled\.title\) && !isNotAJobTitle\(alt\)/.test(src), 'rescued');
t('detection drops the page', /if \(reconciled && isNotAJobTitle\(reconciled\.title\)\)[\s\S]{0,900}this\.currentJob = null;[\s\S]{0,200}return false;/.test(src), 'kept');
t('tailoring refuses, before any paid call', /async tailorDocuments\(options = \{\}\) \{[\s\S]{0,700}if \(isNotAJobTitle\(this\.currentJob\.title\)\)[\s\S]{0,300}throw new Error\('Not a job posting/.test(src), 'tailors');
t('the follow-up refuses too', /if \(!this\.currentJob \|\| isNotAJobTitle\(this\.currentJob\.title\)\) \{\s*await outcome\('not-a-job'/.test(src), 'sends');

t('"cloud-fluentapplications" is repaired', repairNativeRewrite('architecting cloud-fluentapplications') === 'architecting cloud-native applications', repairNativeRewrite('architecting cloud-fluentapplications'));
t('"React fluentapps" is repaired', repairNativeRewrite('built React fluentapps') === 'built React Native apps', repairNativeRewrite('built React fluentapps'));
t('real words are left alone', ['speaks English fluently', 'fluentd and Fluent Bit', 'English (fluent)', 'fluency in Python'].every((x) => repairNativeRewrite(x) === x), 'changed');
t('...and the repair runs on every tailored document', /const sanitise = \(text\) => \{\s*if \(!text \|\| typeof text !== 'string'\) return text;\s*text = repairNativeRewrite\(text\);/.test(src), 'not applied');
console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
