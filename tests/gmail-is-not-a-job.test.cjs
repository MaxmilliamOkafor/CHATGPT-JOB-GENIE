// GMAIL READ AS A JOB, AND TAILORING STARTED (6 Nov). The inbox was taken
// as a posting titled "GmailSearchtabHelpTrainingSend feedback to Google...":
// a site off the job-board list only had to say "apply" or "skills" once.
// Mail, calendars, documents, chat and search are never job pages; a title
// of run-together words is not a job title; and a page off the list needs
// three different signs of a posting.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path'), vm = require('vm');
const sb = { window: { addEventListener() {} }, document: { addEventListener() {}, getElementById: () => null }, console: { log() {}, warn() {}, error() {} } };
const src = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
vm.runInNewContext(src + '\nthis.P = ATSTailor;', sb);
const A = sb.P;
for (const h of ['mail.google.com', 'calendar.google.com', 'docs.google.com', 'outlook.office.com', 'mail.yahoo.com', 'app.slack.com', 'www.google.com', 'chatgpt.com'])
  t(h + ' is never a job page', A.neverAJobHost(h));
for (const h of ['job-boards.greenhouse.io', 'careers.google.com', 'about.gitlab.com', 'jobs.netflix.com', 'careers.tiktok.com', 'slack.com', 'www.linkedin.com', 'github.com'])
  t(h + ' can be', !A.neverAJobHost(h));
t('the check runs before the page is read', src.indexOf('if (ATSTailor.neverAJobHost(url.hostname))') !== -1 && src.indexOf('if (ATSTailor.neverAJobHost(url.hostname))') < src.indexOf('func: extractJobInfoFromPageInjected'));
t('"GmailSearchtabHelpTraining..." is not a job title', !A.titleReadsAsJob('GmailSearchtabHelpTrainingSend feedback to GoogleTry GeminiUpgradeUpgrade for premium features'));
for (const title of ['Senior Corporate Security Engineer', 'Manager, Solutions Architecture | East Coast | Remote', 'DevOps Engineer, GitHub Actions', 'Salesforce Developer (ServiceNow)'])
  t('"' + title + '" is', A.titleReadsAsJob(title));
const jd = 'About the role. You will build backend services. Requirements: 5+ years experience with Python. Salary and benefits. Remote. Apply now. ';
t('a posting reads as one', A.looksLikePosting({ title: 'Backend Engineer', description: jd.repeat(2) }));
t('an inbox of application emails does not', !A.looksLikePosting({ title: 'Inbox', description: 'Application submitted - Mission Engineer. Dear Hiring Manager, I applied for the Mission Engineer role. Interview availability. skills apply '.repeat(3) }));
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
if (FAIL) process.exit(1);
