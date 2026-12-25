// A TAILORING RUN, START TO FILES, in the real extension popup against a
// fake website. The request carries your profile with any money figure
// your bullets do not state taken out of the achievements and saved
// letter; the answer becomes a CV and cover letter PDF (PDF only, 14 Dec 2026); and the bar keeps
// moving while the website works, instead of sitting on one message.
//   NODE_PATH=<dir with playwright-core> node tests/e2e/tailoring-reaches-the-files.e2e.cjs
const { chromium } = require('playwright-core'); const fs = require('fs'), os = require('os'), path = require('path');
let failed = 0; const check = (n, ok, d) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + d)); };
const EXT = path.resolve(__dirname, '..', '..');
const SB = 'https://wntpldomgjutwufphnpg.supabase.co';

const profile = {
  user_id: 'u1', first_name: 'Max', last_name: 'Okafor', email: 'max@example.com', phone: '+353 87 426 1508', city: 'Dublin', country: 'Ireland',
  professional_experience: [{ company: 'Citigroup', title: 'Data Analyst', bullets: ['Replaced a 40-tab Excel pack with Power BI dashboards, cutting month-end reporting from nine working days to three.'] }],
  achievements: [{ title: 'Risk', description: 'Rebuilt reporting for a £2.6bn portfolio. Trained 24 analysts.' }],
  cover_letter: 'I led bids totalling £3.2m. I like clear data.',
  skills: ['SQL', 'Power BI'], education: [], certifications: [],
};
const CV = 'Max Okafor\nDublin, Ireland | max@example.com\n\nPROFESSIONAL SUMMARY\nData analyst.\n\nPROFESSIONAL EXPERIENCE\nCitigroup \tAugust 2017 - March 2021\nData Analyst \tLondon, United Kingdom\n•  Replaced a 40-tab Excel pack with Power BI dashboards, cutting month-end reporting from nine working days to three.\n\nTECHNICAL SKILLS\nData: SQL, Power BI\n';
const CL = 'Max Okafor\n\nDear Hiring Team,\n\nI am applying for the Data Analyst role at Acme. At Citigroup, I replaced a 40-tab Excel pack with Power BI dashboards, cutting month-end reporting from nine working days to three.\n\nKind regards,\n\nMax Okafor';

(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-tr-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'],
  });
  let sent = null;
  await ctx.route(SB + '/**', async (r) => {
    const u = r.request().url();
    if (/\/functions\/v1\/tailor-application/.test(u)) {
      sent = JSON.parse(r.request().postData() || '{}');
      await new Promise((res) => setTimeout(res, 4000));   // a website that takes its time
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ tailoredResume: CV, tailoredCoverLetter: CL, matchScore: 80, resumeGenerationStatus: 'ok', coverLetterGenerationStatus: 'ok' }) });
    }
    if (/\/rest\/v1\/profiles/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify([profile]) });
    if (/\/functions\/v1\//.test(u)) return r.fulfill({ contentType: 'application/json', body: '{}' });
    if (/\/rest\/v1\//.test(u)) return r.fulfill({ contentType: 'application/json', body: '[]' });
    return r.fulfill({ contentType: 'application/json', body: '{}' });
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const id = sw.url().split('/')[2];
  const pop = await ctx.newPage();
  const errs = [];
  pop.on('pageerror', (e) => errs.push(e.message));
  await pop.goto('chrome-extension://' + id + '/popup.html');
  await pop.evaluate(async () => chrome.storage.local.set({ ats_session: { access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u1', email: 'max@example.com' } }, followup_enabled: false }));
  await pop.reload();
  await pop.waitForFunction(() => window.atsTailor, null, { timeout: 15000 });
  await pop.waitForTimeout(1500);
  const progress = [];
  const run = pop.evaluate(async () => {
    const app = window.atsTailor;
    app.session = { access_token: 'tok', user: { id: 'u1', email: 'max@example.com' } };
    app.currentJob = { title: 'Data Analyst', company: 'Acme', location: 'Dublin, Ireland', url: 'https://boards.greenhouse.io/acme/jobs/123',
      description: 'We need a data analyst with SQL and Power BI to own month-end reporting and dashboards for finance.' };
    try { await app.tailorDocuments({ force: true }); } catch (e) { return { error: e.message }; }
    const g = app.generatedDocuments || {};
    return { cvPdf: !!g.cvPdf, coverPdf: !!g.coverPdf, word: !!(g.cvDocx || g.coverDocx), cv: g.cv || '' };
  });
  // The page asks for the same job while it is being tailored (Workday,
  // 25 Dec 2026): it waits for that run, and never says it failed.
  await pop.waitForTimeout(700);
  const second = await pop.evaluate(async () => {
    const app = window.atsTailor, said = [];
    let done = false;
    app.triggerExtractApplyWithUI(app.currentJob, true).then(() => { done = true; });
    for (let i = 0; i < 8 && !done; i++) { await new Promise((r) => setTimeout(r, 250)); said.push(document.querySelector('#tailorBtn .btn-text').textContent + ' | ' + document.getElementById('progressText').textContent); }
    return { early: done, said, running: app._tailoringInProgress };
  });
  check('a second request for the same job waits for the first', !second.early && second.running && second.said.every((t) => /^Tailoring…/.test(t) && !/Error/.test(t)), JSON.stringify(second));
  let finished = false;
  run.then(() => { finished = true; }, () => { finished = true; });
  for (let i = 0; i < 400 && !finished; i++) { await pop.waitForTimeout(500); progress.push(await pop.evaluate(() => (document.querySelector('#progressText, .progress-text, [id*="progress"][id*="ext"]') || {}).textContent || '').catch(() => '')); }
  const out = await run;
  check('the run finishes without an error', out && !out.error, JSON.stringify(out && out.error) + ' ' + errs.join(' | '));
  check('the CV and cover letter PDFs are built, and no Word copy', out && out.cvPdf && out.coverPdf && !out.word, JSON.stringify(out));
  check('the request reached the website with your bullets', sent && sent.userProfile && Array.isArray(sent.userProfile.professionalExperience) && sent.userProfile.professionalExperience.length === 1, JSON.stringify(sent && Object.keys(sent)));
  check('...and without the money figures your bullets do not state', sent && !/£/.test(JSON.stringify(sent.userProfile.achievements) + sent.userProfile.coverLetter)
    && /Trained 24 analysts/.test(JSON.stringify(sent.userProfile.achievements)) && /I like clear data/.test(sent.userProfile.coverLetter), JSON.stringify(sent && [sent.userProfile.achievements, sent.userProfile.coverLetter]));
  check('the bar shows the time while the website works', progress.some((t) => /Tailoring your CV and cover letter\.\.\. \d+s/.test(t)), JSON.stringify([...new Set(progress)]));
  check('no "rate limiting" message', !progress.some((t) => /rate limiting/i.test(t)), 'still shown');
  await ctx.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
