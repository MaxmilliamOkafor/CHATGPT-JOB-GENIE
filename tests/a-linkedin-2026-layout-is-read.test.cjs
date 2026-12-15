// LINKEDIN 2026 LAYOUT, 15 DEC 2026 (taken from ResumeLens 0.1.2). The
// redesign has hashed class names: the old top-card and description
// classes found nothing, and a LinkedIn job read as "No job here". The
// "About the job" heading and the tab title are what stay stable.
const path = require('path'), fs = require('fs');
const { JSDOM } = require('jsdom');
const AP = require(path.join(__dirname, '..', 'ats-platforms.js'));
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const doc = (body, title) => { const d = new JSDOM('<!doctype html><title>' + title + '</title><body>' + body + '</body>').window.document; return d; };
const JD = 'We are looking for a Senior Data Engineer to build our lakehouse on Spark and Airflow. You will own pipelines end to end.';
console.log('LINKEDIN 2026 LAYOUT IS READ');

const d1 = doc('<div class="a1b2"><section class="x9"><div class="h3k"><h2 class="q7">About the job</h2></div>'
  + '<div class="z1"><span data-testid="expandable-text-box">' + JD + '\n… more</span></div></section>'
  + '<section><h2>About the company</h2><span data-testid="expandable-text-box">Stripe builds payments.</span></section></div>',
  '(3) Senior Data Engineer | Stripe | LinkedIn');
const r1 = AP.linkedinJob(d1);
t('the description comes from under "About the job"', r1.description === JD, JSON.stringify(r1.description));
t('never from "About the company"', !/Stripe builds payments/.test(r1.description), r1.description);
t('the title comes from the tab title, without the "(3)"', r1.title === 'Senior Data Engineer', r1.title);
t('the company comes from the tab title', r1.company === 'Stripe', r1.company);

const d2 = doc('<div id="JobDetails_AboutTheJob_4123456789"><div data-testid="expandable-text-box">About the job\n' + JD + '</div></div>', 'Data Engineer | Data | AI | Acme | LinkedIn');
const r2 = AP.linkedinJob(d2);
t('the AboutTheJob id layout is read, heading stripped', r2.description === JD, JSON.stringify(r2.description));
t('a title holding " | " keeps it', r2.title === 'Data Engineer | Data | AI' && r2.company === 'Acme', r2.title + ' / ' + r2.company);

const d3 = doc('<h1 class="job-details-jobs-unified-top-card__job-title">ML Engineer</h1><div class="job-details-jobs-unified-top-card__company-name"><a>Meta</a></div><div id="job-details">' + JD + '</div>', 'Whatever | LinkedIn');
const r3 = AP.linkedinJob(d3);
t('the old layout still reads as before', r3.title === 'ML Engineer' && r3.company === 'Meta' && r3.description === JD, JSON.stringify(r3));

const d4 = doc('<main><ul><li><a href="/jobs/view/111">Job one</a></li><li><a href="/jobs/view/222">Job two</a></li></ul></main>', 'Data engineer jobs | LinkedIn');
const r4 = AP.linkedinJob(d4);
t('a results list gives no job, never the list as a description', !r4.title && !r4.company && !r4.description, JSON.stringify(r4));

t('the description selectors know the 2026 layout', AP.selectorsFor('linkedin', 'description')[0].indexOf('JobDetails_AboutTheJob_') > -1);

const content = fs.readFileSync(path.join(__dirname, '..', 'content.js'), 'utf8');
t('the page script reads LinkedIn with it before the generic fallbacks', /AP\.linkedinJob\(document\)/.test(content) && /ld\.title \|\| \(li && li\.title\)/.test(content));
const popup = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
t('the popup reads it too', /ATSPlatforms\.linkedinJob\(document\)/.test(popup));
t('the popup reads every LinkedIn frame and keeps the fullest', /allFrames: isLinkedIn/.test(popup) && /files: \['ats-platforms\.js'\]/.test(popup));
t('an advert frame is never taken as the job', /linkedin\\\.com\$\/i\.test\(new URL\(r\.result\.url\)\.hostname\)/.test(popup));

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
