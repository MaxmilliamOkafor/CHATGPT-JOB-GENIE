// ELASTIC, GREENHOUSE EMBEDDED IN jobs.elastic.co, 13 DEC 2026. The form
// sits in an iframe (job-boards.greenhouse.io/embed/job_app?for=elastic&
// validityToken=...) and Job Genie tailored against the FORM'S QUESTIONS:
// requirements "DPRK, Express, DNR, LNR, WhatsApp", a letter saying the role
// "centres on ukrainian", and "Ukrainian" appended to the CV's Languages
// line. Now:
//   - form text is recognised and never used as the job description;
//   - the embed URL asks Greenhouse's board API for the posting;
//   - a spoken language is never injected into a CV as a keyword.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const AP = require(path.join(DIR, 'ats-platforms.js'));
const FX = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures-gh-elastic-embed.json'), 'utf8'));

t('the embedded form text is a form', AP.looksLikeApplicationForm(FX.form) === true, 'not recognised');
t('the real Elastic posting is not a form', AP.looksLikeApplicationForm(FX.ad) === false, 'flagged');
t('empty text is not a form', AP.looksLikeApplicationForm('') === false, 'flagged');
t('a short job ad is not a form', AP.looksLikeApplicationForm('About the role. You will build services. Requirements: Go, Python, Kubernetes. Qualifications: 3 years of experience.') === false, 'flagged');

const e1 = AP.apiRequestFor('greenhouse', 'https://job-boards.greenhouse.io/embed/job_app?for=elastic&token=8477762');
t('the embed with token asks the board API', e1 && e1.url === 'https://boards-api.greenhouse.io/v1/boards/elastic/jobs/8477762?content=true', e1 && e1.url);
const e2 = AP.apiRequestFor('greenhouse', 'https://boards.greenhouse.io/embed/job_app?for=elastic&gh_jid=8477762');
t('...and with gh_jid', e2 && /\/boards\/elastic\/jobs\/8477762\?/.test(e2.url), e2 && e2.url);
t('an embed with no job id builds nothing', AP.apiRequestFor('greenhouse', 'https://job-boards.greenhouse.io/embed/job_app?for=elastic&validityToken=abc') === null, 'built');
t('a board token with odd characters builds nothing', AP.apiRequestFor('greenhouse', 'https://job-boards.greenhouse.io/embed/job_app?for=../x&token=8477762') === null, 'built');
const e3 = AP.apiRequestFor('greenhouse', 'https://job-boards.greenhouse.io/ag1/jobs/5481839008');
t('a normal board URL still works', e3 && e3.url === 'https://boards-api.greenhouse.io/v1/boards/ag1/jobs/5481839008?content=true', e3 && e3.url);

const cs = fs.readFileSync(path.join(DIR, 'content.js'), 'utf8');
const ctx = cs.slice(cs.indexOf('async function extractJobInfoWithContext'), cs.indexOf('// ============ CACHE MANAGER INTEGRATION'));
t('the context step drops form text before anything else', /looksLikeApplicationForm\(info\.description\)/.test(ctx) && ctx.indexOf('looksLikeApplicationForm') < ctx.indexOf('jdFromPlatformApi()'), 'missing or late');
const api = cs.slice(cs.indexOf('async function jdFromPlatformApi'), cs.indexOf('async function extractJobInfoWithContext'));
t('the embed borrows gh_jid from the page around it', /document\.referrer/.test(api) && /gh_jid/.test(api), 'missing');

const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
const m = pop.match(/const SPOKEN_LANGUAGE_RE = (\/.*\/i);/);
t('the skills pass has a spoken-language rule', !!m, 'missing');
if (m) {
  const re = eval(m[1]);
  t('"Ukrainian" is a spoken language', re.test('ukrainian'), 'no');
  t('"Go" is not', !re.test('go'), 'yes');
  const loop = pop.slice(pop.indexOf('const SPOKEN_LANGUAGE_RE'), pop.indexOf('HIGH PRIORITY GOES IN FIRST'));
  t('a spoken language is skipped before it is placed', /SPOKEN_LANGUAGE_RE\.test\(key\)\) continue;[\s\S]*fresh\.push/.test(loop), 'order');
}

// "In what countries do you have the unrestricted right to work?" got "Yes".
const AC = require(path.join(DIR, 'autofill-core.js'));
const PR = { citizenship: 'EU Citizen', country: 'Ireland', work_authorized: 'Yes' };
const wc = AC.answerFor('In what countries do you have the unrestricted right to work?', PR);
t('"in what countries" is answered with countries', /^Ireland and all EU\/EEA member states/.test(wc), wc);
t('...even when "Yes" was saved for it', /EU\/EEA/.test(AC.answerFor('In what countries do you have the unrestricted right to work?', Object.assign({}, PR, { saved_answers: { 'in what countries do you have the unrestricted right to work': 'Yes' } }))), 'Yes kept');
t('...and nothing when the citizenship is unknown', AC.answerFor('In what countries do you have the unrestricted right to work?', { country: 'Ireland' }) === '', 'answered');
t('a yes/no right-to-work question is still Yes', AC.answerFor('Do you have the right to work in Ireland?', PR) === 'Yes', AC.answerFor('Do you have the right to work in Ireland?', PR));

// Greenhouse escapes its markup AND the attributes inside it
// (&lt;div class=&quot;content-intro&quot;&gt;): the unescape stopped at the
// first &quot;, so the AI was sent "<div class=...>" and found 0 keywords.
{
  const r = AP.fromApiResponse(FX.api, { title: 'title', descriptionHtml: 'content', location: 'location.name', company: 'company_name', jobId: 'requisition_id' });
  t('the Greenhouse API description has no markup left', r.found !== false && r.description.length > 500 && !/<\/?[a-z]|&lt;|&quot;/i.test(r.description), r.description.slice(0, 120));
  t('...and starts with the text', /^Elastic, the Search AI Company/.test(r.description), r.description.slice(0, 60));
}

// The deployed server drops a posting's text after "Why join us" until a
// heading it knows; Elastic's "What You Will Be Doing" and "What You Bring"
// were not among them, so the AI got the pay paragraph and found nothing.
{
  const vm = require('vm');
  global.window = global;
  require(path.join(DIR, 'keyword-taxonomy.js'));
  const sb = { window: { addEventListener() {}, KeywordTaxonomy: global.KeywordTaxonomy }, KeywordTaxonomy: global.KeywordTaxonomy,
    document: { addEventListener() {} }, console: { log() {}, warn() {}, error() {} } };
  vm.runInNewContext(pop + '\nthis.P = ATSTailor;', sb);
  const SH = sb.P.serverHeadings;
  const out = SH('Why join us\nGreat culture.\nWhat You Will Be Doing\n- Build Go services.\nWhat You Bring\n- Kubernetes.\nBonus Points\n- OpenTelemetry.');
  t('duties heading becomes one the server knows', /\nWhat You'll Do:\n- Build Go services\./.test(out), out);
  t('requirements heading too', /\nRequirements:\n- Kubernetes\./.test(out), out);
  t('...and the nice-to-haves', /\nPreferred Qualifications:\n- OpenTelemetry\./.test(out), out);
  t('"Why join us" is left as it is', /^Why join us\n/.test(out), out);
  t('a sentence that mentions the role is never renamed', SH('The role is based in Dublin and you will do great work.') === 'The role is based in Dublin and you will do great work.', 'renamed');
  t('the keyword and tailoring calls send the renamed text', /serverHeadings\(ATSTailor\.sanitiseJobText\(/.test(pop), 'not wired');
  const desc = AP.fromApiResponse(FX.api, { title: 'title', descriptionHtml: 'content' }).description;
  t('the API text keeps its paragraphs', /\n/.test(desc), 'flattened');
  t('no escaped entity is left (&amp;mdash;)', !/&[a-z#0-9]+;/i.test(desc), (desc.match(/&[a-z#0-9]+;/i) || [])[0]);
}

// What the finished Elastic CV and letter still said (live, 22:42 UTC).
{
  const CP = require(path.join(DIR, 'cv-polish.js'));
  const JR = require(path.join(DIR, 'jd-requirements.js'));
  const cv = fs.readFileSync(path.join(__dirname, 'fixtures-elastic-tailored-cv.txt'), 'utf8');
  const letter = 'Dear Elastic team,\n\nAt Meta, I build services. I also rebuilded the PySpark and Presto pipeline. Builded twice.';
  const r = CP.lastWordFacts(cv, letter, { languages: JSON.stringify([{ language: 'English', proficiency: 'Native' }, { language: 'French' }, { language: 'Spanish' }, { language: 'German' }]), jobTitle: 'Software Engineer II – Platform Observability & Analytics' });
  t('no language the profile lacks (Ukrainian)', !/Ukrainian/.test(r.cv), 'still there');
  t('one languages list, not a second "Languages:" line in Skills', (r.cv.match(/Languages?:/gi) || []).length === 0 && /\nLANGUAGES\nEnglish \(Native\), French \(Native\), Spanish \(Advanced\), German \(Advanced\)/.test(r.cv), r.cv.slice(r.cv.indexOf('SKILLS')));
  t('no soft words in Skills', !/Team Building|Strategic Planning|Technical Leadership|Mentoring,|Incident Review/.test(r.cv.slice(r.cv.indexOf('SKILLS'))), 'kept');
  t('...but the tools stay', /Kubernetes, Terraform, Helm/.test(r.cv) && /Monitoring & Observability/.test(r.cv), 'lost');
  t('"observability" is not said twice', !/, observability,/.test(r.cv), 'twice');
  t('the title line keeps the posting\'s capitals', /\nSoftware Engineer II Platform Observability & Analytics\n/.test(r.cv), r.cv.split('\n')[1]);
  t('no "rebuilded" in the letter', /I also rebuilt the PySpark/.test(r.letter) && /^Built twice/m.test(r.letter.split('\n').pop().replace(/^.*\. /, '')), r.letter);
  t('bullets untouched', r.cv.includes('- Raised automated test coverage with pytest and added build pipeline checks'), 'changed');
  t('a CV with no profile languages keeps its own', /English \(Native\)/.test(CP.lastWordFacts(cv, '', {}).cv), 'dropped');
  const sanc = 'Applicants must not be located in Cuba, Iran, North Korea, Syria, or Russia, including the Ukrainian territories annexed by Russia. You will build services in Go and Python.';
  const nt = JR.namedTools(sanc);
  t('a sanctions clause names no requirement', !nt.some((x) => /Cuba|Iran|Korea|Syria|Ukrain/.test(x)), JSON.stringify(nt));
  t('...and the tools beside it are still read', nt.includes('Go') && nt.includes('Python'), JSON.stringify(nt));
  t('a language the job asks you to speak is still read', JR.namedTools('Fluent German is required.').includes('German'), 'lost');
  t('the popup runs the last word after AI Apply\'s format', pop.indexOf('CvPolish.lastWordFacts(g.cv') > pop.indexOf('AiApplyFormat.letter(g.coverLetter'), 'not wired');
}

// The posting capture ran inside the embed iframe and stored the FORM as
// the posting (jd_context_v1, live run 22:32 UTC after the first fix).
(async () => {
  let STORE = {};
  global.chrome = { storage: { local: {
    get: (keys, cb) => { const o = {}; for (const k of [].concat(keys)) if (k in STORE) o[k] = STORE[k]; cb(o); },
    set: (obj, cb) => { Object.assign(STORE, obj); cb && cb(); },
    remove: (k, cb) => { for (const x of [].concat(k)) delete STORE[x]; cb && cb(); },
  } } };
  global.ATSPlatforms = AP;
  delete require.cache[require.resolve(path.join(DIR, 'jd-context.js'))];
  const JC = require(path.join(DIR, 'jd-context.js'));
  const EMB = 'https://job-boards.greenhouse.io/embed/job_app?for=elastic&validityToken=abc&token=8477762';
  t('the embed URL is an application page', JC.isApplicationPage(null, EMB) === true, 'not recognised');
  t('a posting URL is not', JC.isApplicationPage(null, 'https://jobs.elastic.co/jobs/engineering/ireland/software-engineer-ii/8477762') === false, 'flagged');
  const kept = await JC.capture({ title: 'Software Engineer II', company: 'Elastic', description: FX.form, url: EMB }, { url: EMB });
  t('form text is never stored as the posting', kept && kept.description === '', kept && String(kept.description).slice(0, 60));
  const good = 'https://jobs.elastic.co/jobs/x/8477762';
  const k2 = await JC.capture({ title: 'Software Engineer II', company: 'Elastic', description: FX.ad, url: good }, { url: good });
  t('the real posting is still stored', k2 && k2.description === FX.ad, 'dropped');
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
