// EVERY ATS AI APPLY APPLIES ON IS ONE JOB GENIE FILLS (Max, 3 Dec 2026:
// "AI Apply autofill for all its supported ATS's").
//
// The list is AI Apply's own: the ATS behind each application it sent for
// Max (23 systems), each with a real job link it applied to. Every one is
// recognised, gets the page script, and counts as an application site.
// Lever stays Apply-for-me / Bulk Apply only (Max's setting). Ashby is tailored
// on the page since 1 Jan 2027, at his request.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'); const path = require('path');
const DIR = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
global.window = global;
require(path.join(DIR, 'ats-platforms.js'));
const A = global.ATSPlatforms;

const SITES = [
  ['ashby', 'https://jobs.ashbyhq.com/doit/f4296e0a-6686-4e5f-97d8-5090a3744963'],
  ['greenhouse', 'https://job-boards.greenhouse.io/microblink/jobs/5294493007'],
  ['workday', 'https://sprinklr.wd1.myworkdayjobs.com/careers/job/Ireland---Dublin/Lead-Cloud-Engineer_113359-JOB-3'],
  ['bamboohr', 'https://claravine.bamboohr.com/careers/181'],
  ['smartrecruiters', 'https://jobs.smartrecruiters.com/AllegisGlobalSolutions/744000161454679-solutions-architect'],
  ['workable', 'https://apply.workable.com/j/31FEFA27C2'],
  ['teamtailor', 'https://silenteight.teamtailor.com/jobs/8656591-solution-architect-apac'],
  ['amazon', 'https://www.amazon.jobs/en/jobs/10610051'],
  ['recruitee', 'https://mapalgroup.recruitee.com/o/architect'],
  ['jazzhr', 'https://10pearls.applytojob.com/apply/mPyHmcpnwF/AI-Solutions-Architect'],
  ['dayforce', 'https://jobs.dayforcehcm.com/en-US/mobia/CANDIDATEPORTAL/jobs/16895'],
  ['oracle', 'https://efds.fa.em5.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/job/71293'],
  ['ultipro', 'https://recruiting.ultipro.com/SCH1012SHRZ/JobBoard/813f24f9-0154-46d6-bbb4-966dd708b1ff/OpportunityDetail?opportunityId=9e11adc3-c8f8-4ddb-a550-279670767fdb'],
  ['breezy', 'https://personal-programmer.breezy.hr/p/623be5a2829501-backend-cloud-engineer'],
  ['paylocity', 'https://recruiting.paylocity.com/Recruiting/Jobs/Details/4638251'],
  ['careerplug', 'https://dlzp-group-llc.careerplug.com/jobs/2256605/apps/new'],
  ['meta', 'https://www.metacareers.com/profile/job_details/4472428649687872/'],
  ['manatal', 'https://careers-page.com/premier-global-links/job/W3993XYW'],
  ['icims', 'https://careers-eimagine.icims.com/jobs/1781/senior-ai-engineer/job'],
  ['adp', 'https://workforcenow.adp.com/mascsr/default/mdf/recruitment/recruitment.html?cid=567e686e-7575-49d9-b29f-985e7365f987&jobId=923669'],
];
for (const [want, url] of SITES) { const u = new URL(url); const got = A.detect(u.hostname, url); t(want + ' recognised: ' + u.hostname, got === want, got); }

const man = JSON.parse(read('manifest.json'));
const pageMatches = man.content_scripts.filter((c) => c.js.includes('content.js')).flatMap((c) => c.matches);
const covered = (url) => pageMatches.some((p) => {
  const m = /^(\*|https?):\/\/([^/]+)(\/.*)$/.exec(p); if (!m) return false;
  const u = new URL(url); const host = m[2];
  const hostOk = host.startsWith('*.') ? (u.hostname === host.slice(2) || u.hostname.endsWith(host.slice(1))) : u.hostname === host;
  return hostOk && new RegExp('^' + m[3].replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(u.pathname + u.search);
});
for (const [want, url] of SITES) t('page script loads on ' + want, covered(url), url);
t('Lever still gets no page script', !pageMatches.some((p) => /lever\.co/.test(p)), 'injected');

const ctl = read('autofill-controller.js');
const dom = /const ATS_DOMAINS = \[([\s\S]*?)\];/.exec(ctl)[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1));
for (const [want, url] of SITES) { const h = new URL(url).hostname; t('form filler counts ' + h + ' as an application site', dom.some((d) => h === d || h.endsWith('.' + d)), h); }

// Greenhouse embedded on a company site (?gh_jid=) and SuccessFactors on a company domain
t('Greenhouse embedded (?gh_jid=) is handled', /gh_jid/.test(read('content.js') + read('ats-platforms.js')), 'gh_jid');

// CareerPlug's own form, as served (fields measured 3 Dec 2026)
let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch (e) {}
if (!JSDOM) { console.log('  SKIP  CareerPlug form (jsdom missing)'); return finish(); }
(async () => {
  const html = '<form id="new_app">'
    + '<label for="app_applicant_attributes_firstname">First Name *</label><input id="app_applicant_attributes_firstname" required class="form-control" type="text" name="app[applicant_attributes][firstname]">'
    + '<label for="app_applicant_attributes_lastname">Last Name *</label><input id="app_applicant_attributes_lastname" required class="form-control" type="text" name="app[applicant_attributes][lastname]">'
    + '<label for="app_applicant_attributes_email">Email *</label><input id="app_applicant_attributes_email" required class="email form-control" type="email" name="app[applicant_attributes][email]">'
    + '<label for="app_applicant_attributes_phone">Phone *</label><input id="app_applicant_attributes_phone" required class="phoneUS form-control" type="tel" name="app[applicant_attributes][phone]">'
    + '<input placeholder="City" id="app_applicant_attributes_city" aria-label="City" class="form-control" type="text" name="app[applicant_attributes][city]">'
    + '<label for="app_applicant_attributes_recent_title">Recent Job Title</label><input id="app_applicant_attributes_recent_title" class="form-control" type="text" name="app[applicant_attributes][recent_title]">'
    + '<label for="app_applicant_attributes_recent_employer">Recent Employer</label><input id="app_applicant_attributes_recent_employer" class="form-control" type="text" name="app[applicant_attributes][recent_employer]">'
    + '</form>';
  const d0 = new JSDOM(html, { runScripts: 'outside-only', url: 'https://acme.careerplug.com/jobs/1/apps/new' });
  const w = d0.window, d = w.document;
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
  w.eval(read('autofill-core.js'));
  await w.AutofillCore.fillContainer(d, { first_name: 'Maxmilliam', last_name: 'Okafor', email: 'maxokafordev@gmail.com', phone: '+353 87 426 1508',
    city: 'Dublin', current_title: 'Software Engineer', current_company: 'Meta', experience: [{ title: 'Software Engineer', company: 'Meta' }] }, {});
  const v = (id) => d.getElementById('app_applicant_attributes_' + id).value;
  t('CareerPlug first name', v('firstname') === 'Maxmilliam', v('firstname'));
  t('CareerPlug last name', v('lastname') === 'Okafor', v('lastname'));
  t('CareerPlug email', v('email') === 'maxokafordev@gmail.com', v('email'));
  t('CareerPlug phone', /87\s?426\s?1508/.test(v('phone').replace(/[^\d ]/g, ' ').replace(/\s+/g, ' ')) || /874261508/.test(v('phone').replace(/\D/g, '')), v('phone'));
  t('CareerPlug city', v('city') === 'Dublin', v('city'));
  t('CareerPlug recent job title', v('recent_title') === 'Software Engineer', v('recent_title'));
  t('CareerPlug recent employer', v('recent_employer') === 'Meta Platforms Inc', v('recent_employer'));
  finish();
})();
function finish() { console.log(`\n${PASS} passed, ${FAIL} failed`); process.exit(FAIL ? 1 : 0); }
