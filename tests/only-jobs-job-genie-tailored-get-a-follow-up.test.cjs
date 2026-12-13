// A "Thank you for applying" leads to a follow-up only for a job Job Genie
// tailored (CV and cover letter generated for it) on a site it supports.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
const method = (name) => { const i = pop.indexOf('  ' + name + '('); const j = pop.indexOf('\n  }\n', i); return pop.slice(i, j + 4); };
global.window = {};
global.chrome = { runtime: { getManifest: () => JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8')) } };
global.ATSPlatforms = require(path.join(DIR, 'ats-platforms.js'));
const App = eval('(class { ' + method('followupNotOurs') + '\n' + method('embeddedJobForm') + '\n' + method('supportedJobSite') + ' })');
const app = new App();
const docs = { cvDocx: 'UEsD', coverDocx: 'UEsD', coverLetter: 'Dear Hiring Team,' };
const gh = { url: 'https://job-boards.greenhouse.io/alarmcom/jobs/8822832002', title: 'Risk Analyst' };

app.generatedDocuments = docs;
t('a job it tailored on Greenhouse: yes', app.followupNotOurs(gh) === '');
global.window = global.window || {};
const leverAshby = ['https://jobs.lever.co/acme/1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d', 'https://jobs.ashbyhq.com/acme/0f1e2d3c-4b5a-6789-abcd-ef0123456789', 'https://ats.rippling.com/acme/jobs/0f1e2d3c'];
for (const u of leverAshby) t('not tailored on the page there: ' + u, /not on a job site/.test(app.followupNotOurs({ url: u })));
app._appliedByRunner = true;
for (const u of leverAshby) t('but applied to by Bulk Apply or Apply for me: ' + u, app.followupNotOurs({ url: u }) === '');
app._appliedByRunner = false;
for (const u of ['https://acme.wd5.myworkdayjobs.com/en-US/External/job/Dublin/Risk_R12345', 'https://careers-acme.icims.com/jobs/12345/risk/job', 'https://stripe.com/jobs/listing/risk/5678901'])
  t('supported: ' + u, app.followupNotOurs({ url: u }) === '');
for (const u of ['https://www.bbc.co.uk/news', 'https://www.amazon.com/dp/B00X', 'https://evil-lever.co.example.com/jobs/1'])
  t('not a supported job site: ' + u, /not on a job site Job Genie supports/.test(app.followupNotOurs({ url: u })));
app.generatedDocuments = { cvDocx: 'UEsD' };
t('no cover letter generated: no', /no tailored cover letter/.test(app.followupNotOurs(gh)));
app.generatedDocuments = { coverDocx: 'UEsD' };
t('no CV generated: no', /no tailored CV/.test(app.followupNotOurs(gh)));
app.generatedDocuments = docs; app._followupFiles = [{ filename: 'cv.pdf', base64: 'x' }];
t('applied with your uploaded CV, not tailored: no', /did not tailor/.test(app.followupNotOurs(gh)));

const auto = /^  async autoSendFollowup\(\) \{[\s\S]*?\n  \}/m.exec(pop)[0];
t('the send checks it first', /const notOurs = this\.followupNotOurs\(this\.currentJob\);\s*if \(notOurs\)/.test(auto));
const hand = pop.slice(pop.indexOf('  async handOffFollowup(opts) {'), pop.indexOf('  async handOffFollowup(opts) {') + 2500);
t('nothing is watched for a job it did not tailor', /const notOurs = this\.followupNotOurs\(this\.currentJob\);\s*if \(notOurs\) \{[\s\S]{0,300}return true;/.test(hand));
t('a tailoring run never sends at once when the handover cannot start', /if \(window\.JG_HOLD_FOLLOWUP\) this\._followupHeld = true;\s*else await this\.handOffFollowup\(\);/.test(pop)
  && !/else if \(!\(await this\.handOffFollowup\(\)\)\) await this\.autoSendFollowup\(\);/.test(pop));
// The manual buttons still find a contact now Apollo waits for the send.
const send = method('async followupSend');
const compose = method('async followupCompose');
t('Send follow-up with nobody in To asks Apollo', /if \(!test && !this\.followupToTaken\(\)\) \{[\s\S]{0,200}await this\.followupApolloNow\(ctx\)/.test(pop.slice(pop.indexOf('  async followupSend({ test }) {'))));
t('Open in Gmail with nobody in To asks Apollo', /if \(!auto && !this\.followupToTaken\(\)\) \{[\s\S]{0,200}await this\.followupApolloNow\(ctx\)/.test(pop.slice(pop.indexOf('  async followupCompose({ auto = false } = {}) {'))));
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
