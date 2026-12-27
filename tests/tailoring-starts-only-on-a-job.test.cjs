// Tailoring starts by itself only on a page that is one job, never on the
// rest of a website the script runs on (oracle.com, workday.com, adp.com,
// gusto.com, personio.com ...). Auto-trigger itself stays on.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { console.log('SKIP: jsdom not installed'); process.exit(0); }
const src = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
const grab = (name) => { const i = src.indexOf('  function ' + name + '('); const j = src.indexOf('\n  }\n', i); return src.slice(i, j + 4); };
const AC_SRC = fs.readFileSync(path.join(DIR, 'application-confirmed.js'), 'utf8');
const code = [grab('isWorkdayHost'), grab('isWorkdayJobPage'), grab('isWorkdayCreateAccountPage'), grab('isWorkdayMyExperiencePage'), grab('othersBox'), grab('hasUploadFields'),
  src.slice(src.indexOf('  const JOB_ADDRESS = '), src.indexOf('  function looksLikeJobPage()')), grab('looksLikeJobPage')].join('\n') + '\nwindow.__job = looksLikeJobPage();';

function check(url, body) {
  const dom = new JSDOM('<!doctype html><html><body>' + (body || '<h1>Title</h1><p>Some text</p>') + '</body></html>', { url, runScripts: 'outside-only' });
  dom.window.eval(AC_SRC);
  dom.window.eval(code);
  return dom.window.__job;
}
const LD = '<script type="application/ld+json">{"@context":"https://schema.org","@type":"JobPosting","title":"Risk Analyst"}</script><h1>Risk Analyst</h1>';
const FORM = '<h1>Apply</h1><label>Resume/CV</label><input type="file">';

const notJobs = [
  'https://docs.oracle.com/en/database/oracle/oracle-database/19/index.html',
  'https://www.oracle.com/cloud/',
  'https://www.workday.com/en-us/products/human-capital-management/overview.html',
  'https://my.adp.com/#/pay',
  'https://www.gusto.com/product/payroll',
  'https://www.personio.com/hr-lexicon/',
  'https://www.icims.com/products/',
  'https://www.bamboohr.com/pricing',
  'https://stripe.com/jobs/search',
  'https://acme.wd5.myworkdayjobs.com/en-US/External',
  'https://www.workable.com/pricing',
  'https://docs.oracle.com/cd/E11882_01/appdev.112/e10646/application.htm',
  'https://www.oracle.com/application-development/',
];
for (const u of notJobs) t('not a job: ' + u, check(u) === false);

const jobs = [
  'https://job-boards.greenhouse.io/alarmcom/jobs/8822832002',
  'https://acme.wd5.myworkdayjobs.com/en-US/External/job/Dublin/Risk-Analyst_R12345',
  'https://careers-acme.icims.com/jobs/12345/risk-analyst/job',
  'https://stripe.com/jobs/listing/risk-analyst/5678901',
  'https://acme.bamboohr.com/careers/123',
  'https://apply.workable.com/acme/j/ABC123DEF/',
  'https://acme.teamtailor.com/jobs/1234567-risk-analyst',
  'https://acme.jobs.personio.de/job/1234567',
  'https://acme.recruitee.com/o/risk-analyst',
  'https://career5.successfactors.eu/career?company=acme&career_job_req_id=12345',
  'https://acme.taleo.net/careersection/2/jobdetail.ftl?job=12345',
  'https://eeho.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX/job/12345',
  'https://workforcenow.adp.com/mascsr/default/mdf/recruitment/recruitment.html?cid=abc&jobId=123456',
  'https://acme.bamboohr.com/careers/123/apply',
  'https://boards.greenhouse.io/embed/job_app?for=acme&token=4012345&gh_jid=4012345',
];
for (const u of jobs) t('a job: ' + u, check(u) === true);
t('any page that says it is a JobPosting', check('https://jobs.smartrecruiters.com/Acme/743999912345678-risk-analyst', LD) === true);
// SmartRecruiters' real ads carry microdata, not JSON-LD (Experian, 25 Dec 2026).
const MD = '<div itemscope itemtype="http://schema.org/JobPosting"><h1>Risk Analyst</h1></div>';
t('a SmartRecruiters ad marked up in the page', check('https://jobs.smartrecruiters.com/Experian/744000161113082', MD) === true);
t('a results list with every job marked up is not one job', check('https://careers.smartrecruiters.com/Experian', MD + MD) === false);
t('any page with the application form and a CV upload', check('https://www.oracle.com/some/form', FORM) === true);
t('Workday\'s own job page markers', check('https://acme.myworkdayjobs.com/External', '<div data-automation-id="jobPostingHeader">Risk Analyst</div>') === true);
t('a file upload with nothing about a CV is not one', check('https://my.adp.com/documents', '<h1>Documents</h1><input type="file">') === false);

t('the thank-you page after Submit is not tailored', check('https://job-boards.greenhouse.io/acme/jobs/8822832002/confirmation') === false
  && check('https://job-boards.greenhouse.io/acme/jobs/8822832002', '<h1>Thank you for applying to Acme!</h1>') === false);
t('the next job\'s own page still is', check('https://job-boards.greenhouse.io/acme/jobs/8822839999', '<h1>GRC Analyst</h1><p>Thank you for your interest in Acme.</p>') === true);
t('the start waits for a job page', /if \(!looksLikeJobPage\(\)\) \{[\s\S]{0,700}startOnJobPage\(\)/.test(src) && /async function triggerPopupExtractApply\(how\) \{\s*const nextStep = [^\n]*\n\s*if \(!\(await autoRunAllowed\(\)\)\) return;[^\n]*\n\s*if \(!looksLikeJobPage\(\)\) return;/.test(src));
t('auto-trigger stays on by default', /return data\.autoTriggerEnabled !== false;/.test(fs.readFileSync(path.join(DIR, 'background.js'), 'utf8'))
  && /toggle\.checked = result\.autoTriggerEnabled !== false;/.test(fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8')));

console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
