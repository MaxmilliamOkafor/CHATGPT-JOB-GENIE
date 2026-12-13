// A WORKDAY AD IS NOT AN UPLOAD FORM.
//
// McKesson, Senior Data Platform Engineer (JR0156682), 13 Dec 2026: on the
// job ad, before Apply, Job Genie tailored the CV and letter and then tried
// to attach them to the ad page. The banner said "Your CV is not attached
// (Upload did not confirm the new file). Add it from Job Genie." Workday
// takes the files at My Experience, where the engine uploads the ones kept
// for this job. On the ad the banner now says they are ready.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'content.js'), 'utf8');

const fn = (name) => {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) return '';
  let d = 0, j = src.indexOf('{', i);
  for (let k = j; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); }
  return '';
};
const code = ['isWorkdayHost', 'inWorkdayApplication', 'workdayAdPage'].map(fn);
t('the three checks exist in content.js', code.every(Boolean), code.map((c) => !!c));
const make = (href) => {
  const u = new URL(href);
  const window = { location: { href, hostname: u.hostname, pathname: u.pathname } };
  return new Function('window', code.join('\n') + '\nreturn workdayAdPage();')(window);
};
const AD = 'https://mckesson.wd3.myworkdayjobs.com/External_Careers/job/Cork/Senior-Data-Platform-Engineer_JR0156682';
t('the McKesson ad is an ad page', make(AD) === true, make(AD));
t('the application (/apply) is not', make(AD + '/apply') === false);
t('Apply manually is not', make(AD + '/apply/applyManually') === false);
t('Autofill with resume is not', make(AD + '/apply/autofillWithResume') === false);
t('a Greenhouse form is not a Workday ad', make('https://job-boards.greenhouse.io/fin/jobs/7556413') === false);
t('a Workable form is not a Workday ad', make('https://apply.workable.com/j/AD5CAE25B0') === false);

// In loadFilesAndStart the ad check comes before any attach.
const body = fn('loadFilesAndStart');
const a = body.indexOf('workdayAdPage()'), b = body.indexOf('lazySafe_attachPreparedDocuments()');
t('the ad is checked before the attach', a > 0 && b > a, [a, b]);
t('the ad banner says the files are ready, not "not attached"', /ready\. Press Apply: they go in at the My Experience step/.test(body.slice(a, b)));
t('the ad banner is a success, not an error', /'success'\);\s*return;/.test(body.slice(a, b)));

console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
