// WORKDAY IS AUTOFILL ONLY (16 Nov).
//
// No CV or cover letter is tailored for a Workday job, by the page, the
// popup or Bulk Apply. The form is still filled, with the CV uploaded on
// the website attached as it is.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const K = require(path.join(DIR, 'job-key.js'));

for (const u of ['https://acme.wd1.myworkdayjobs.com/en-US/careers/job/Dublin/Analyst_R123',
  'https://wd3.myworkdaysite.com/recruiting/acme/careers/job/x', 'https://acme.workday.com/x']) t('Workday: ' + u, K.isWorkday(u) === true, 'false');
for (const u of ['https://boards.greenhouse.io/acme/jobs/1234567', 'https://jobs.lever.co/acme/x',
  'https://myworkdayjobs.com.evil.io/x', 'https://notworkday.com/x', '', 'nonsense']) t('not Workday: ' + u, K.isWorkday(u) === false, 'true');

const C = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
const wi = C.indexOf('WORKDAY: AUTOFILL ONLY, NO TAILORING');
const start = wi < 0 ? '' : C.slice(wi, C.indexOf('// ============ TIER 1-2', wi));
t('the page\'s Workday path sends no tailoring trigger', start.length > 0 && !/TRIGGER_EXTRACT_APPLY|triggerPopupExtractApply\(\)|workdayUltraSnapshot/.test(start), start.slice(0, 300));
const auto = C.slice(C.indexOf('  async function autoTailorDocuments('), C.indexOf('  async function autoTailorDocuments(') + 400);
t('the page never tailors on Workday, even on request', /if \(isWorkdayHost\(\)\)[\s\S]*?return;/.test(auto), auto);
const trig = C.slice(C.indexOf('  async function triggerPopupExtractApply('), C.indexOf('  async function triggerPopupExtractApply(') + 300);
t('the popup trigger is not sent from Workday', /if \(isWorkdayHost\(\)\) return;/.test(trig), trig);
t('the page uses the shared rule', /window\.JobKey\.isWorkday\(window\.location\.href\)/.test(C), 'missing');

const P = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
const td = P.slice(P.indexOf('  async tailorDocuments(options = {}) {'), P.indexOf('  async tailorDocuments(options = {}) {') + 1500);
t('the popup refuses to tailor a Workday job', /if \(this\._onWorkday\(\)\) return;/.test(td), 'missing');
t('...using the shared rule', /_onWorkday\(\) \{[\s\S]{0,300}JobKey\.isWorkday\(this\.currentJob\.url\)/.test(P), 'missing');
t('a tailoring trigger from Workday is ignored', /workday-autofill-only/.test(P), 'missing');

const B = fs.readFileSync(path.join(DIR, 'bulk-runner.js'), 'utf8');
t('Bulk Apply knows a Workday job', /const onWorkday = [^;]*JobKey\.isWorkday/.test(B), 'missing');
t('...never reuses tailored files for it', /params\.get\('reuse'\) === '1' && !onWorkday/.test(B), 'missing');
t('...fills it with the uploaded CV, or none, never tailoring', /if \(uploaded \|\| onWorkday\) \{/.test(B), 'missing');
const wdBranch = B.slice(B.indexOf('if (uploaded || onWorkday) {'), B.indexOf('const before = app.generatedDocuments'));
t('...and that branch ends before tailoring', /return;\s*\}\s*$/.test(wdBranch.trimEnd()) && !/tailorDocuments/.test(wdBranch), wdBranch.slice(-200));
t('...uploads the uploaded CV file to the Workday engine', /files: uploaded && uploaded\.base64 \? \[\{ kind: 'cv'/.test(wdBranch), 'missing');

const W = fs.readFileSync(path.join(DIR, 'workday-steps.js'), 'utf8');
t('Workday no longer says "tailor first"', !/tailor first/i.test(W), 'still there');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
