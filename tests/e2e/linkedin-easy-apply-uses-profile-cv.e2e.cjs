// LINKEDIN EASY APPLY GETS THE CV ON YOUR PROFILE, AS IT IS (20 Dec 2026).
// Max: "easy apply jobs shouldn't be tailored, just attach my current CV on
// my profile without creating new ones". LinkedIn pre-selects the resume
// used last -- here a CV tailored for another job (Datadog). Job Genie must
// choose the profile CV's own card, find it behind "Show more resumes", or
// upload that exact file when LinkedIn does not have it; never upload a
// cover letter and never tailor anything.
//   NODE_PATH=<dir with playwright-core> node tests/e2e/linkedin-easy-apply-uses-profile-cv.e2e.cjs
const { chromium } = require('playwright-core'); const fs = require('fs'), os = require('os'), path = require('path');
let failed = 0; const check = (n, ok, d) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + d)); };
const EXT = path.resolve(__dirname, '..', '..');
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-linkedin-easy-apply.js'), 'utf8');
const PROFILE = Object.assign(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'linkedin-easy-apply-profile.json'), 'utf8')),
  { cv_file_name: 'Maxmilliam_Okafor_CV.pdf', cv_file_path: 'b0eb1751/1790260734668.pdf' });
// The file on the profile (what the website stored), byte for byte.
const PDF = '%PDF-1.4\n% Maxmilliam Okafor profile CV fixture\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n';
const B64 = Buffer.from(PDF).toString('base64');
const html = '<!doctype html><html><head><meta charset="utf-8"><title>Solutions Architect | Katapult | LinkedIn</title><script>' + MOCK + '</script></head><body></body></html>';
const URL0 = 'https://www.linkedin.com/jobs/search-results/?currentJobId=4502923633&layout=shadow';

(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-licv-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false, viewport: { width: 1280, height: 900 },
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'],
  });
  await ctx.route('https://www.linkedin.com/**', (r) => r.request().resourceType() === 'document'
    ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }) : r.fulfill({ status: 204, body: '' }));
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const ext = await ctx.newPage();
  await ext.goto('chrome-extension://' + sw.url().split('/')[2] + '/popup.html');
  await ext.waitForTimeout(1500);
  await ext.evaluate(async (a) => chrome.storage.local.set({ ats_profile: a.p, autofill_enabled: false, followup_enabled: false,
    jg_profile_cv: { path: a.p.cv_file_path, name: a.p.cv_file_name, mime: 'application/pdf', base64: a.b64, at: Date.now() },
    linkedin_autofill_enabled: true, linkedin_autoadvance_enabled: true, linkedin_autosubmit_enabled: true }), { p: PROFILE, b64: B64 });
  await ext.waitForTimeout(2500);
  const before = await ext.evaluate(async () => (await chrome.storage.local.get(['cvPDF', 'jg_last_tailored_for'])));

  async function run(resumes) {
    await ext.evaluate(() => chrome.storage.local.set({ jg_linkedin_trace: [] }));
    const pg = await ctx.newPage();
    await pg.goto(URL0 + '&resumes=' + resumes); await pg.waitForTimeout(2000);
    await pg.click('#jobs-apply-button-id');
    const t0 = Date.now(); let li;
    for (;;) { await pg.waitForTimeout(500); li = await pg.evaluate(() => JSON.parse(JSON.stringify(window.__LI))); if (li.submitted || Date.now() - t0 > 45000) break; }
    await pg.waitForTimeout(4000);
    li = await pg.evaluate(() => JSON.parse(JSON.stringify(window.__LI)));
    li.trace = await ext.evaluate(async () => ((await chrome.storage.local.get(['jg_linkedin_trace'])).jg_linkedin_trace || []).map((x) => x.event + ' ' + JSON.stringify(x.data || {})));
    await pg.close();
    return li;
  }

  const a = await run('other');
  check('a tailored CV pre-selected: submitted', a.submitted && a.errors.length === 0, JSON.stringify({ clicks: a.clicks, errors: a.errors }));
  check('a tailored CV pre-selected: the profile CV is the one sent', a.answers.resume === 'jobsDocumentCardToggle-r1', a.answers.resume);
  check('...and nothing was uploaded', a.uploads.length === 0, JSON.stringify(a.uploads));

  const b = await run('hidden');
  check('profile CV behind "Show more resumes": it is found and sent', b.submitted && b.answers.resume === 'jobsDocumentCardToggle-r1', JSON.stringify({ resume: b.answers.resume, errors: b.errors }));

  const c = await run('missing');
  check('LinkedIn lacks the profile CV: submitted', c.submitted && c.errors.length === 0, JSON.stringify({ clicks: c.clicks, errors: c.errors }));
  check('...the profile file is uploaded once, under its own name', c.uploads.length === 1 && c.uploads[0].name === 'Maxmilliam_Okafor_CV.pdf' && c.uploads[0].type === 'application/pdf', JSON.stringify(c.uploads));
  check('...byte for byte (no new PDF made)', c.uploads[0] && c.uploads[0].size === PDF.length && c.uploads[0].head === '%PDF-', JSON.stringify(c.uploads[0]));
  check('...and it is the CV sent', c.answers.resume === 'jobsDocumentCardToggle-up1', c.answers.resume);

  check('no cover letter is ever uploaded', !a.coverUploaded && !b.coverUploaded && !c.coverUploaded, 'a cover letter went in');
  const after = await ext.evaluate(async () => (await chrome.storage.local.get(['cvPDF', 'jg_last_tailored_for'])));
  check('nothing was tailored', JSON.stringify(before) === JSON.stringify(after), JSON.stringify(Object.keys(after)));
  const outs = [a, b, c].map((x) => x.trace.filter((t) => /resume\.step/.test(t) && !/no-resume-step/.test(t)).join(' | '));
  console.log('      traces: ' + outs.join('  //  '));
  check('the trace says which CV went in', outs.every((o) => /profile-cv/.test(o)), outs.join('  //  '));

  await ctx.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
