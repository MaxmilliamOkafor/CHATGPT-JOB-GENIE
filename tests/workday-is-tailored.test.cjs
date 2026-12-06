// WORKDAY IS TAILORED, AND THE FILES GO IN AT MY EXPERIENCE (6 Dec 2026).
//
// Max: "perfectly tailor each Workday job, reading the JD, extracting all
// relevant keywords, fully tailoring, then attach the tailored CV and
// cover letter on the documents page further ahead". As AI Apply does on
// Workday: one job, read, tailored, applied with those very files.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const K = require(path.join(DIR, 'job-key.js'));
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');

// Still a Workday site, by the shared rule.
for (const u of ['https://acme.wd1.myworkdayjobs.com/en-US/careers/job/Dublin/Analyst_R123',
  'https://wd3.myworkdaysite.com/recruiting/acme/careers/job/x', 'https://acme.workday.com/x']) t('Workday: ' + u, K.isWorkday(u) === true, 'false');
for (const u of ['https://boards.greenhouse.io/acme/jobs/1234567', 'https://myworkdayjobs.com.evil.io/x', '', 'nonsense']) t('not Workday: ' + u, K.isWorkday(u) === false, 'true');

// One job on the ad, the form, the sign-in and the "details" address.
const AD = 'https://genesys.wd1.myworkdayjobs.com/en-US/Genesys/job/Galway-Flexible/Senior-Software-Engineer_JR113263-2';
const key = K.workdayJobKey(AD);
t('the ad has a job key', key === 'genesys|senior-software-engineer_jr113263-2', key);
for (const u of [AD + '/apply/applyManually', AD + '/apply/autofillWithResume', AD + '/login', AD + '/apply/createAccount',
  'https://genesys.wd1.myworkdayjobs.com/Genesys/details/Senior-Software-Engineer_JR113263-2']) t('same job: ' + u.slice(-50), K.workdayJobKey(u) === key, K.workdayJobKey(u));
t('another job is another key', K.workdayJobKey('https://genesys.wd1.myworkdayjobs.com/Genesys/job/Galway/Other_JR1') !== key, 'same');
t('another employer is another key', K.workdayJobKey(AD.replace('genesys.wd1', 'acme.wd1')) !== key, 'same');
t('not Workday: no key', K.workdayJobKey('https://boards.greenhouse.io/acme/jobs/123') === '', 'key');

// The job's files are kept against it, and found from the form's pages.
(async () => {
  const mem = {};
  globalThis.chrome = { storage: { local: { get: async (ks) => { const o = {}; for (const k of ks) if (k in mem) o[k] = JSON.parse(JSON.stringify(mem[k])); return o; }, set: async (o) => Object.assign(mem, o) } } };
  const files = [{ kind: 'cv', name: 'Maxmilliam_Okafor_CV.pdf', base64: 'JVBERg==' }, { kind: 'cover', name: 'Maxmilliam_Okafor_Cover_Letter.pdf', base64: 'JVBERg==' }];
  t('saved for the ad', await K.saveWorkdayDocs(AD, { cv: 'CV TEXT', files }) === true, 'not saved');
  const got = await K.workdayDocsFor(AD + '/apply/applyManually');
  t('found from the form', !!got && got.files.length === 2 && got.cv === 'CV TEXT', JSON.stringify(got));
  t('not found for another job', (await K.workdayDocsFor('https://genesys.wd1.myworkdayjobs.com/Genesys/job/Galway/Other_JR1/apply')) === null, 'found');
  for (let i = 0; i < 7; i++) await K.saveWorkdayDocs('https://acme.wd1.myworkdayjobs.com/c/job/D/J_' + i, { cv: 'x', files });
  t('only the last five jobs are kept', Object.keys(mem.jg_wd_docs).length === 5, Object.keys(mem.jg_wd_docs).length);
  mem.jg_wd_docs['acme|j_6'].at = Date.now() - 25 * 3600 * 1000;
  t('a day old is gone', (await K.workdayDocsFor('https://acme.wd1.myworkdayjobs.com/c/job/D/J_6')) === null, 'found');

  // The ad is read on every page of the form (the feed answered 406 for
  // the form's address, Genesys 6 Dec 2026).
  global.window = global; global.document = { querySelectorAll: () => [] };
  require(path.join(DIR, 'ats-platforms.js'));
  const AP = global.ATSPlatforms;
  const api = (u) => (AP.apiRequestFor('workday', u) || {}).url || '';
  const want = 'https://genesys.wd1.myworkdayjobs.com/wday/cxs/genesys/Genesys/job/Galway-Flexible/Senior-Software-Engineer_JR113263-2';
  t('ad -> feed', api(AD) === want, api(AD));
  t('form -> the same feed', api(AD + '/apply/applyManually') === want, api(AD + '/apply/applyManually'));
  t('sign-in -> the same feed', api(AD + '/login') === want, api(AD + '/login'));
  t('details -> the job feed', /\/wday\/cxs\/genesys\/Genesys\/job\/Senior-Software-Engineer_JR113263-2$/.test(api('https://genesys.wd1.myworkdayjobs.com/Genesys/details/Senior-Software-Engineer_JR113263-2')), 'no');
  const AP2 = read('ats-platforms.js');
  t('the legal entity code is dropped from the employer', /\\d\{2,\}\\s\+\[\^-–\]\{0,40\}/.test(AP2), 'missing');

  // Tailoring is allowed on Workday again, everywhere it was refused.
  const C = read('content.js'), P = read('popup.js'), B = read('bulk-runner.js'), S = read('workday-steps.js'), E = read('workday-engine.js'), BG = read('background.js');
  t('no "autofill only" left on the page', !/autofill only/i.test(C), 'still there');
  t('the page tailors the ad, not each step of the form', /if \(!opts\.manual && inWorkdayApplication\(\)\)/.test(C) && /if \(inWorkdayApplication\(\)\) return;/.test(C), 'missing');
  t('the page keeps this job\'s files for My Experience', /await keepWorkdayDocs\(currentJobUrl, cvTextOut, coverTextOut/.test(C), 'missing');
  t('the popup no longer refuses Workday', !/_onWorkday|workday-autofill-only/.test(P), 'still there');
  t('the popup keeps this job\'s files after tailoring', /await this\._keepWorkdayDocs\(\);/.test(P) && /saveWorkdayDocs\(url/.test(P), 'missing');
  t('Apply for me from the popup carries the files', /files: \[\['cv', this\._pdfOf\('cv'\)\], \['cover', this\._pdfOf\('cover'\)\]\]/.test(P), 'missing');
  t('Bulk Apply tailors Workday like Greenhouse', /!onGreenhouse && !onWorkday && !reused/.test(B) && !/Workday is autofill only/.test(B), 'missing');
  t('the Workday engine falls back to this job\'s files', /o = await withJobDocs\(o\);/.test(S) && /workdayDocsFor\(location\.href\)/.test(S), 'missing');
  t('...on the CV page of "Autofill with Resume" too', /if \(onResumePage\(\)\) \{\s*o = await withJobDocs\(o\);/.test(S), 'missing');
  t('the job key travels with the Workday engine', /'job-key\.js', 'workday-engine\.js', 'workday-steps\.js'/.test(BG), 'missing');
  t('CV and letter told apart by the whole name (they share 12 letters)', !S.includes("''" + ').slice(0, 12).toLowerCase()') && !E.includes("''" + ').slice(0, 12).toLowerCase()'), 'still 12');

  t('a dash left from a split heading never starts the employer ("Dear - Genesys team")', (P.match(/\\u2013\\u2014\|:\\u00b7\\u2022\]\+\|\[/g) || []).length >= 2, 'missing');
  t('a lone dash in the legal entity is no word of the brand', (P.match(/\.filter\(\(w\) => \/\[A-Za-z0-9\]\/\.test\(w\)\)/g) || []).length >= 2, 'missing');
  t('filling after tailoring submits unless switched off', /jg_auto_submit !== false;\s*r = await ApplyDriver\.run\(tab\.id, \{\s*submit: autoSubmit,/.test(P), 'still submit:false');
  t('a dash in the Workday address is an underscore in the feed', api('https://vhr-epri.wd1.myworkdayjobs.com/epricareers/job/EEU/App_REQ-4192-1') === 'https://vhr-epri.wd1.myworkdayjobs.com/wday/cxs/vhr_epri/epricareers/job/EEU/App_REQ-4192-1', api('https://vhr-epri.wd1.myworkdayjobs.com/epricareers/job/EEU/App_REQ-4192-1'));
  const AE = read('apply-engine.js');
  t('"Apply for Future Consideration" is never this job\'s Apply', /future consideration\|talent \(community\|pool\|network\)/.test(AE) && /!NOT_THIS_JOB\.test\(t \+/.test(AE), 'missing');
  const ENG = require(path.join(DIR, 'aiapply-engine.js'));
  const kw = ENG.keywords('Key Responsibilities and Requirements:\n-Performs advanced analysis.\n-Making presentations at conferences.\n-Presents technical work to EPRI members.\nAgentic AI agents for transmission.', { title: 'Application Engineer - Agentic AI for Transmission', company: 'EPRI Europe DAC' });
  t('"Application Engineer" gives Application Engineering, not "Application"', kw.includes('Application Engineering') && !kw.includes('Application'), JSON.stringify(kw));
  t('the employer\'s short name is no keyword', !kw.includes('EPRI'), JSON.stringify(kw));
  t('a job title is never what the letter says the job centres on', /ROLEN\.test\(String\(k\)\.trim\(\)\)/.test(read('aiapply-format.js')), 'missing');
  t('Workday: the legal entity holding the account\'s name is cut to the brand', /THE BRAND ON WORKDAY \(McKesson/.test(P) && /replace\(\/\^vhr-\/, ''\)/.test(P), 'missing');
  t('a page with password boxes is the account step, never a form question', /if \(passwordFields\(\)\.length && !\(W && W\.isWizard && W\.isWizard\(\)\)\) return authStep\(o\);/.test(read('apply-engine.js')), 'missing');
  {
    global.window = global; require(path.join(DIR, 'aiapply-engine.js'));
    const F = require(path.join(DIR, 'aiapply-format.js'));
    const L = F.letter('', { cv: read('tests/fixtures/mckesson-cv.txt'), jobTitle: 'Sr. Java Software Engineer', company: 'McKesson', jobDescription: read('tests/fixtures/mckesson-jd.txt'), needs: ['Java', 'API', 'CI/CD'] }).text;
    t('Java role: the letter proves backend services and CI/CD', /backend services/.test(L) && /GitHub Actions/.test(L), L.slice(0, 600));
    t('...never an ISO audit or on-call duty', !/ISO 27001|on-call/.test(L), L.slice(0, 600));
    t('...and writes Java with its capital', /centres on Java, API and CI\/CD/.test(L), L.slice(0, 300));    // PTC Senior Software Engineer, Dublin (6 Dec 2026): Citi's IFRS 9
    // review was the second proof ("testing it across loan data"), and the
    // opener said the job centres on "software engineering".
    const PL = F.letter('', { cv: read('tests/fixtures/ptc-cv.txt'), jobTitle: 'Senior Software Engineer', company: 'PTC', jobDescription: read('tests/fixtures/ptc-jd.txt'), needs: ['Software Engineering', 'Infrastructure as Code', 'Backend', 'CI/CD'] }).text;
    t('PTC: no credit-risk analysis in a software engineering letter', !/IFRS|loan|risk committee/.test(PL), PL.slice(0, 900));
    t('PTC: the opener never says the job centres on "software engineering"', !/centres on software engineering/i.test(PL) && /centres on infrastructure as code/.test(PL), PL.slice(0, 300));
    t('PTC: the Terraform work proves infrastructure as code', /Terraform modules/.test(PL), PL.slice(0, 900));
    const PS = global.AiApplyEngine.tailor(read('tests/fixtures/ptc-cv.txt'), read('tests/fixtures/ptc-jd.txt'), { title: 'Senior Software Engineer', company: 'PTC', profile: JSON.parse(read('tests/fixtures-profile-experience.json')) }).text;
    t('PTC: the summary never says "experience in software engineering"', !/experience in software engineering/i.test(PS) && /experience in infrastructure as code/.test(PS), PS.slice(0, 400));
  }
  {
    const E = global.AiApplyEngine;
    const flat = read('tests/fixtures/mckesson-jd.txt').replace(/\s+/g, ' ');
    const kw = E.keywords(flat, { title: 'Sr. Java Software Engineer', company: 'McKesson' });
    t('an ad with every line break lost still gives its real keywords', ['CI/CD', 'Microservices', 'Java', 'Code Review'].every((k) => kw.includes(k)), JSON.stringify(kw));
    t('...and never half the title ("Java Software")', !kw.includes('Java Software'), JSON.stringify(kw));
  }
  {
    const E = global.AiApplyEngine;
    const cv = read('tests/fixtures/mckesson-cv.txt');
    const r = E.tailor(cv, read('tests/fixtures/mckesson-jd.txt').replace(/\s+/g, ' '), { title: 'Sr. Java Software Engineer', company: 'McKesson', profileText: cv });
    const sum = (r.text.split('SUMMARY')[1] || '').split('\n').filter(Boolean)[0] || '';
    t('the summary keeps one tense ("raising ... and adding")', /raising [^.]* and adding /.test(sum), sum);
    t('...and never leads a Java job with the product roadmap', !/product roadmap/.test(sum), sum);
  }
  {
    const WE = read('workday-engine.js'), WS = read('workday-steps.js');
    t('a pick counts only once Workday shows it selected, never a ticked radio', /A ticked radio is not a choice until Workday shows it as selected/.test(WE) && !/if \(ticked \|\| added\(\)\)/.test(WE), 'missing');
    t('the open list\'s rows are never read as selected', /WHAT IS SELECTED, NOT WHAT IS OFFERED/.test(WE) && /selectedItemList"\] \[data-automation-id="selectedItem"\]/.test(WE), 'missing');
    t('a wrong pill is taken off with Delete, as Workday asks', /key\('Delete', 46\)/.test(WE) && /async function unpick/.test(WE), 'missing');
    t('the option is found again on the page right before the click', /bestMatch\(fresh2, chosenLabel \|\| wanted, 0\.85\)/.test(WE), 'missing');
    t('the school must be yours: other forms tried, a wrong one removed', /"Imperial College\s*\/\/ London" is "Imperial College"/.test(WS) && /d\.unpick\(c, mine\)/.test(WS), 'missing');
    t('address lines 2 and 3 never repeat line 1', /ADDRESS LINES 2 AND 3/.test(WS), 'missing');
  }
  {
    const AC = read('autofill-core.js');
    t('"an agreement that might restrict your ability to work for us" is the non-compete question (answered No)', /agreement\[\^\?\]\{0,120\}restrict/.test(AC), 'missing');
    t('the job\'s place reaches the Workday questions even when the run brings its own files', /if \(has\) return Object\.assign\(\{\}, o, \{ docs: Object\.assign\(\{\}, own, \{ company: own\.company \|\| saved\.company/.test(read('workday-steps.js')), 'missing');
  }
  {
    global.document = global.document || { querySelectorAll: () => [], querySelector: () => null };
    const AC2 = require(path.join(DIR, 'autofill-core.js'));
    const q = 'Are you legally authorized to work in the country where this position is based?';
    const P = (loc) => ({ citizenship: 'EU Citizen', country: 'Ireland', _jobLocation: loc });
    t('a job in "Cork" is in Ireland: authorised, Yes', AC2.yesNoFor(q, P('Cork')) === 'Yes', AC2.yesNoFor(q, P('Cork')));
    t('"Galway, IE" is in Ireland: Yes', AC2.yesNoFor(q, P('Galway, IE')) === 'Yes', AC2.yesNoFor(q, P('Galway, IE')));
    t('a job in Austin, TX is not answered Yes for an EU citizen', AC2.yesNoFor(q, P('Austin, TX')) !== 'Yes', AC2.yesNoFor(q, P('Austin, TX')));
  }
  {
    const WE2 = read('workday-engine.js');
    t('"EU Citizen" never picks "EU Citizen (Lithuania)": a country you never named is not close', /A COUNTRY YOU NEVER NAMED/.test(WE2) && /citizen\|national\|passport\|resident/.test(WE2), 'missing');
  }
  {
    global.document = global.document || { querySelectorAll: () => [], querySelector: () => null };
    require(path.join(DIR, 'workday-engine.js'));
    const sim = global.JGWorkdayDom.similarity;
    t('"EU Citizen" is far from "Non EU Citizen (Lithuania)"', sim('EU Citizen', 'Non EU Citizen (Lithuania)') < 0.6, sim('EU Citizen', 'Non EU Citizen (Lithuania)'));
    t('"EU Citizen" is far from "EU Citizen (Lithuania)"', sim('EU Citizen', 'EU Citizen (Lithuania)') < 0.6, sim('EU Citizen', 'EU Citizen (Lithuania)'));
    t('"No" still picks "No, I don\'t have an agreement"', sim('No', "No, I don't have an agreement") >= 0.6, sim('No', "No, I don't have an agreement"));
    t('"Ireland" still picks "Ireland (+353)"', sim('Ireland', 'Ireland (+353)') >= 0.85, sim('Ireland', 'Ireland (+353)'));
  }
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
