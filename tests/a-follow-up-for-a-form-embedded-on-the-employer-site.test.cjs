// Elastic, 13 Dec 2026: the Greenhouse form sits in a frame on
// jobs.elastic.co, so the follow-up said "No follow-up: the job is not on a
// job site Job Genie supports" and never went. The form is Greenhouse; the
// follow-up goes.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
const method = (name) => { const i = pop.indexOf('  ' + name + '('); if (i < 0) throw new Error('missing ' + name); const j = pop.indexOf('\n  }\n', i); return pop.slice(i, j + 4); };
global.window = {};
let frames = [];
global.chrome = {
  runtime: { getManifest: () => JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8')) },
  scripting: { executeScript: async () => frames },
};
global.ATSPlatforms = require(path.join(DIR, 'ats-platforms.js'));
const App = eval('(class { ' + ['followupNotOurs', 'embeddedJobForm', 'async noteEmbeddedForm', 'supportedJobSite'].map(method).join('\n') + ' })');
const app = new App();
app.generatedDocuments = { cvPdf: 'JVBE', coverPdf: 'JVBE', coverLetter: 'Dear Alessandro,' };
const NOT = /not on a job site Job Genie supports/;

const elastic = 'https://jobs.elastic.co/jobs/engineering/ireland/software-engineer-ii-platform-observability-analytics/8477762?gh_jid=8477762';
const ghFrame = 'https://job-boards.greenhouse.io/embed/job_app?for=elastic&token=8477762';

(async () => {
  // Old code: refused.
  t('the employer page alone is not a job site', !app.supportedJobSite(elastic));
  // gh_jid marks a Greenhouse form on the employer site.
  t('Elastic with gh_jid: follow-up goes', app.followupNotOurs({ url: elastic }) === '', app.followupNotOurs({ url: elastic }));
  t('the list address too (gh_jid twice)', app.followupNotOurs({ url: 'https://jobs.elastic.co/jobs?gh_jid=8477762&gh_jid=8477762' }) === '');
  for (const u of ['https://acme.com/careers?gh_jid=', 'https://acme.com/careers?gh_jid=abc', 'https://acme.com/careers?x_gh_jid=8477762', 'https://acme.com/careers#gh_jid=8477762'])
    t('no real gh_jid: still refused: ' + u, NOT.test(app.followupNotOurs({ url: u })));

  // No gh_jid in the address: the form's frame decides.
  const plain = { url: 'https://careers.acme.com/jobs/data-engineer-1234' };
  t('plain employer page, no form noted: refused', NOT.test(app.followupNotOurs(plain)));
  frames = [{ frameId: 0, result: plain.url }, { frameId: 7, result: 'https://www.googletagmanager.com/ns.html' }, { frameId: 9, result: ghFrame }];
  await app.noteEmbeddedForm(42, plain);
  t('the Greenhouse frame is noted on the job', plain.formUrl === ghFrame, plain.formUrl);
  t('then the follow-up goes', app.followupNotOurs(plain) === '');

  const smart = { url: 'https://careers.acme.com/jobs/5' };
  frames = [{ frameId: 0, result: smart.url }, { frameId: 3, result: 'https://jobs.smartrecruiters.com/Acme/744000166603390' }];
  await app.noteEmbeddedForm(42, smart);
  t('a SmartRecruiters frame counts too', app.followupNotOurs(smart) === '', smart.formUrl);

  const ads = { url: 'https://news.example.com/story' };
  frames = [{ frameId: 0, result: ads.url }, { frameId: 2, result: 'https://ads.example.net/frame' }, { frameId: 4, result: 'about:blank' }];
  await app.noteEmbeddedForm(42, ads);
  t('no job-site frame: nothing noted, still refused', !ads.formUrl && NOT.test(app.followupNotOurs(ads)));

  const top = { url: 'https://www.bbc.co.uk/news' };
  frames = [{ frameId: 0, result: 'https://boards.greenhouse.io/acme/jobs/1234567' }];
  await app.noteEmbeddedForm(42, top);
  t('the top frame never counts as the embedded form', !top.formUrl);

  const lever = { url: 'https://careers.acme.com/x' };
  frames = [{ frameId: 0, result: lever.url }, { frameId: 5, result: 'https://jobs.lever.co/acme/1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d' }];
  await app.noteEmbeddedForm(42, lever);
  t('a Lever frame counts only when Apply for me applied', NOT.test(app.followupNotOurs(lever)));

  const gh = { url: 'https://job-boards.greenhouse.io/alarmcom/jobs/8822832002' };
  let asked = false; const was = chrome.scripting.executeScript; chrome.scripting.executeScript = async () => { asked = true; return []; };
  await app.noteEmbeddedForm(42, gh);
  t('a job already on a job site: frames are not read', !asked && !gh.formUrl);
  chrome.scripting.executeScript = async () => { throw new Error('Cannot access contents of the page'); };
  const locked = { url: 'https://careers.acme.com/y' };
  await app.noteEmbeddedForm(42, locked);
  t('a page it cannot read: no crash, nothing noted', !locked.formUrl);
  chrome.scripting.executeScript = was;

  // Uploaded-CV and missing-document rules still come first.
  app.generatedDocuments = { cvPdf: 'JVBE' };
  t('no tailored letter: still no follow-up', /no tailored cover letter/.test(app.followupNotOurs({ url: elastic })));
  app.generatedDocuments = { cvPdf: 'JVBE', coverPdf: 'JVBE' }; app._followupFiles = [{ filename: 'cv.pdf' }];
  t('uploaded CV: still no follow-up', /did not tailor/.test(app.followupNotOurs({ url: elastic })));
  app._followupFiles = null;

  const hand = pop.slice(pop.indexOf('  async handOffFollowup(opts) {'), pop.indexOf('  async handOffFollowup(opts) {') + 6000);
  t('the hand-off notes the form before the check', /await this\.noteEmbeddedForm\(tab\.id, this\.currentJob\);\s*const notOurs = this\.followupNotOurs\(this\.currentJob\);/.test(hand));
  t('the handed-over job carries it to the runner', /job: this\.currentJob,/.test(hand) && /app\.currentJob = h\.job;/.test(fs.readFileSync(path.join(DIR, 'followup-runner.js'), 'utf8')));
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
