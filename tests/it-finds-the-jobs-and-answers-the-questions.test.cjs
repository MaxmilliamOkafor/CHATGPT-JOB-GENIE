// IT FINDS THE JOBS, AND IT ANSWERS THE WRITTEN QUESTIONS.
//
// "Open a job posting in this tab first" was a dead end: Apply for me
// only worked on a job you had already found. Now, anywhere else, it runs
// Autopilot: the job boards of the employers you follow are asked what is
// open, the jobs matching your titles and fitting your profile are kept,
// and the best go to Bulk Apply.
//
// And the written questions ("Why Acme?", "Tell us about yourself",
// "Describe a time...") are answered from the job's own tailored CV and
// cover letter, so every sentence is yours and nothing costs an extra AI
// call. Checked end to end in real Chromium; these are the rules.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
const W = require(path.join(DIR, 'written-answers.js'));

const cv = `MAXMILLIAM OKAFOR
Dublin, Ireland

PROFESSIONAL SUMMARY
Risk analyst with five years in third-party risk and GRC, using SQL, Python and Power BI to report to stakeholders.

EXPERIENCE
Accenture | Risk Analyst | Jan 2021 - Present
- Ran 40+ third-party risk assessments a quarter across 12 business units using ServiceNow.
- Built SQL reports that cut audit prep time by 30%.
KPMG | Analyst | 2019 - 2020
- Mapped 120 controls to ISO 27001 and SOC 2 for three banking clients.

EDUCATION
Dublin City University | BSc Computer Science | 2019
`;
const cover = `Dear Hiring Manager,

I am applying for the Senior Risk Analyst role at Acme. Acme's work on third-party risk for payments is the kind of problem I have spent five years on. At Accenture I ran 40+ third-party risk assessments a quarter.

I would welcome the chance to bring the same work to your risk team in Dublin.

Kind regards,
Maxmilliam Okafor
+353 874 261 508`;
const ctx = { cv, cover, title: 'Senior Risk Analyst', company: 'Acme', description: 'third-party risk ISO 27001 ServiceNow' };
const every = (answer, doc) => W.fit(answer, 99999).split(/(?<=\.)\s+/).every((s) => {
  const core = s.replace(/^(At [^,]+, I |I also |I am an? |I )/, '').replace(/\.$/, '').toLowerCase().slice(0, 30);
  return doc.toLowerCase().includes(core);
});

// ---- each kind of question gets the right source
const why = W.compose('Why do you want to work at Acme?', ctx, { max: 500, required: true });
t('"Why Acme?" is answered from the cover letter', /Acme's work on third-party risk/.test(why) && !/Dear|Kind regards|\+353/.test(why), why);
const about = W.compose('Tell us about yourself', ctx, { max: 500, required: true });
t('"Tell us about yourself" opens with the CV summary in the first person', /^I am a risk analyst with five years/.test(about), about);
const improve = W.compose('Describe a time you improved a process', ctx, { max: 500, required: true });
t('"Describe a time you improved a process" picks the bullet that did', /^At Accenture, I built SQL reports that cut audit prep time by 30%/.test(improve), improve);
t('...and a second bullet from the same employer reads "I also"', /I also /.test(improve), improve);
const iso = W.compose('Tell us about your experience with ISO 27001', ctx, { max: 500, required: true });
t('an experience question picks the bullet naming it', /^At KPMG, I mapped 120 controls to ISO 27001/.test(iso), iso);
const box = W.compose('Cover letter', ctx, { max: 5000 });
t('a cover letter box gets the whole letter, paragraphs kept', box.startsWith('Dear Hiring Manager,\n\n') && box.includes('Kind regards'), JSON.stringify(box.slice(0, 60)));
t('an optional "anything else" is left empty', W.compose('Anything else you would like to add?', ctx, { max: 500 }) === '', 'filled');

// ---- nothing is invented
t('every sentence comes from the CV or the cover letter', [why, about, improve, iso].every((a) => every(a, cv + '\n' + cover)), [why, about, improve, iso].join(' || '));
t('no em dashes', ![why, about, improve, iso, box].some((a) => /—/.test(a)), 'em dash');

// ---- the box's character limit
const short = W.compose('Why do you want to work at Acme?', ctx, { max: 120, required: true });
t('an answer fits the box, cut at a sentence', short.length <= 120 && /\.$/.test(short), short.length + ': ' + short);

// ---- wired into the form filler
const engine = read('apply-engine.js');
t('the form filler writes the answer when a document is there', /W\.compose\(label, o\.docs/.test(engine), 'not wired');
t('Job Genie\'s own answers are never saved as yours', /if \(!e\.isTrusted\) return;/.test(engine), 'auto answers learned');
const runner = read('bulk-runner.js');
t('the runner hands the job\'s own documents to the filler', /docs: \{\s*cv: g\.cv/.test(runner), 'no documents');
t('the driver injects the answer writer', /'written-answers\.js'/.test(read('apply-driver.js')), 'not injected');
t('a posting already submitted is not even tailored again', runner.indexOf("jg_submitted") > 0 && runner.indexOf("jg_submitted") < runner.indexOf('app.tailorDocuments'), 'tailors first');

// ---- Autopilot
const S = require(path.join(DIR, 'starter-companies.js'));
t('there is a starter list of employers on the four boards', S.length >= 140 && S.every((c) => ['greenhouse', 'lever', 'ashby'].includes(c.board) && /^[A-Za-z0-9_.-]+$/.test(c.token)), S.length + ' companies');
t('...with Irish and EU employers', S.filter((c) => c.region === 'IE/EU').length >= 60 && S.some((c) => c.token === 'tines') && S.some((c) => c.token === 'wayflyer'), 'no IE/EU employers');
t('...credited to career-ops under its MIT licence', /career-ops/.test(read('starter-companies.js')) && /MIT License/.test(read('starter-companies.js')), 'no credit');
const ap = read('autopilot.js');
t('Autopilot never re-applies: submitted, applied, queued and exported jobs are dropped',
  /!applied\[key\] && !inQueue\.has\(key\) && !A\.wasExported\(taken, j\.url\)/.test(ap) && /jg_submitted/.test(ap), 'no dedupe');
t('Autopilot keeps only jobs fitting your profile, best first', /x\.fit >= c\.minFit/.test(ap) && /sort\(\(a, b\) => [^\n]*b\.fit - a\.fit/.test(ap), 'no fit filter');
t('...and only where you would grade A or B: a job missing a must-have is not sent', /x\.grade !== 'C' && x\.grade !== 'D'/.test(ap) && /weak\.push\(x\)/.test(ap) && /missingMost/.test(ap), 'no grade gate');
t('Autopilot applies to at most 10 a run, with nothing to set', /perRun: 10/.test(ap) && /pick\.length >= \(o\.limit \|\| c\.perRun\)/.test(ap), 'no cap');
t('there is no scheduler: it runs when you press it', !/chrome\.alarms/.test(ap) && !/jgAutopilot|Every day at/.test(read('apply-for-me-ui.js')), 'scheduler still there');
t('Autopilot loads your profile itself instead of asking you to open the popup',
  /async function loadProfile\(given, session\)/.test(ap) && /rest\/v1\/profiles\?user_id=eq\./.test(ap) && !/Open the Job Genie popup once/.test(ap), 'profile not loaded');
t('the Irish and EU employers are added even when you already follow some', /K\.starter/.test(ap) && /companies\.concat\(add\)/.test(ap), 'only on an empty list');
t('Autopilot uses only the four boards\' free feeds', !/api\.hunter|contactout|apollo/i.test(ap) && /F\.fetchCompanies/.test(ap), 'paid source');
global.window = global;
require(path.join(DIR, 'keyword-taxonomy.js'));
require(path.join(DIR, 'jd-requirements.js'));
const M = require(path.join(DIR, 'job-match.js'));
const D = require(path.join(DIR, 'daily-job-search-engine.js'));
global.JobMatch = M; global.DailyJobSearch = D;
t('Autopilot searches your saved titles, or your profile\'s when none are saved', (() => {
  // searchForm is inside the worker module; its rule is checked through the source and the profile helper.
  return /M\.profileTitles\(profile \|\| \{\}, 12\)/.test(ap) && M.profileTitles({ professional_experience: [{ title: 'Risk Analyst (Contract)' }] })[0] === 'Risk Analyst';
})(), 'no fallback');
// ---- you can see it working
t('Apply for me off a job page opens Bulk Apply, where the run stays on screen',
  /chrome\.tabs\.create\(\{ url: chrome\.runtime\.getURL\('bulk-apply\.html'\), active: true \}\)/.test(read('apply-for-me-ui.js')), 'nothing to watch');
t('each step of the search is written for the page to show', /function progress\(message, extra\)/.test(ap) && /Checking ' \+ companies\.length \+ ' employers/.test(ap), 'no progress');
t('the jobs found are listed with their fit', /id="matchesList"/.test(read('bulk-apply.html')) && /% fit/.test(read('bulk-apply.js')), 'no matches list');
t('the job being applied to shows its current step', /jg_bulk_step/.test(read('bulk-runner.js')) && /liveStep\.text/.test(read('bulk-apply.js')), 'no live step');
t('looking for employers opens no window or tab', !/windows\.create|tabs\.create/.test(ap), 'a window opens');
t('Stripe and Squarespace are on the list', S.some((c) => c.token === 'stripe') && S.some((c) => c.token === 'squarespace'), 'missing');
const pop = read('popup.js');
t('OpenAI is the default AI model', /this\.aiProvider = 'openai'; \/\/ 'openai' or 'kimi' - OpenAI is the default/.test(pop)
  && /ai_default_openai_v1/.test(pop) && /id="btnOpenAI" data-provider="openai"/.test(read('popup.html'))
  && read('popup.html').indexOf('btnOpenAI') < read('popup.html').indexOf('btnKimi'), 'Kimi still default');

const bg = read('background.js');
t('the worker loads Autopilot and its fit scorer', /importScripts\('keyword-taxonomy\.js', 'jd-requirements\.js', 'job-match\.js', 'starter-companies\.js', 'named-employers\.js', 'my-search-list\.js', 'autopilot\.js'\)/.test(bg) && /JG_AUTOPILOT_RUN/.test(bg), 'not loaded');
const ui = read('apply-for-me-ui.js');
t('Apply for me off a job posting finds jobs instead of stopping', /!app\.currentJob\) \{ await findAndApply\(status\); return; \}/.test(ui) && !/Open a job posting in this tab first/.test(ui), 'dead end');
t('Bulk Apply has Find jobs for me', /id="findJobs"/.test(read('bulk-apply.html')) && /JG_AUTOPILOT_RUN/.test(read('bulk-apply.js')), 'no button');

console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
