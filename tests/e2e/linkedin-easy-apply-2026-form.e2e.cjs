// LINKEDIN'S DEC 2026 EASY APPLY FORM, AS SEEN LIVE (ESW, 20 Dec 2026).
// Max: "I need to be able to handle every possible question asked and
// answer / tick ... perfect with no issues" and "use location where I live,
// Dublin Ireland". On the live form Job Genie 3.13.67 typed "Lucan" into
// Location (city) and picked nothing, left a required Yes/No blank (its
// radios have empty labels; "Yes"/"No" sit in a <p>), and did not see the
// CV list (no classes; the file box appears only after "Upload resume").
// The mock copies that markup; see mock-linkedin-sdui.js.
//   NODE_PATH=<dir with playwright-core> node tests/e2e/linkedin-easy-apply-2026-form.e2e.cjs
const { chromium } = require('playwright-core'); const fs = require('fs'), os = require('os'), path = require('path');
let failed = 0; const check = (n, ok, d) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + d)); };
const EXT = path.resolve(__dirname, '..', '..');
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-linkedin-sdui.js'), 'utf8');
const PROFILE = Object.assign(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'linkedin-easy-apply-profile.json'), 'utf8')),
  { cv_file_name: 'Maxmilliam_Okafor_CV.pdf', cv_file_path: 'b0eb1751/1790260734668.pdf', city: 'Dublin', country: 'Ireland' });
// The form asks for ecommerce experience: Yes only when the profile shows it (26 Dec 2026).
const BARE = JSON.parse(JSON.stringify(PROFILE)); PROFILE.summary = ((PROFILE.summary || '') + ' Built ecommerce services for a retail client.').trim();
const PDF = '%PDF-1.4\n% Maxmilliam Okafor profile CV fixture\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n';
const B64 = Buffer.from(PDF).toString('base64');
const html = '<!doctype html><html><head><meta charset="utf-8"><title>Solutions Architect | ESW | LinkedIn</title><script>' + MOCK + '</script></head><body></body></html>';
const URL0 = 'https://www.linkedin.com/jobs/view/4493430067/?x=1';

(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-sdui-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false, viewport: { width: 1280, height: 900 },
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'],
  });
  let pickers = 0; ctx.on('page', (p) => p.on('filechooser', () => { pickers++; }));
  await ctx.route('https://www.linkedin.com/**', (r) => r.request().resourceType() === 'document'
    ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }) : r.fulfill({ status: 204, body: '' }));
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const ext = await ctx.newPage();
  await ext.goto('chrome-extension://' + sw.url().split('/')[2] + '/popup.html');
  await ext.waitForTimeout(1500);
  // ua_profile carries the postal town, as LazyApply's answers do.
  await ext.evaluate(async (a) => chrome.storage.local.set({ ats_profile: a.p, ua_profile: { city: 'Lucan' }, autofill_enabled: false, followup_enabled: false,
    jg_profile_cv: { path: a.p.cv_file_path, name: a.p.cv_file_name, mime: 'application/pdf', base64: a.b64, at: Date.now() },
    linkedin_autofill_enabled: true, linkedin_autoadvance_enabled: true, linkedin_autosubmit_enabled: true }), { p: PROFILE, b64: B64 });
  await ext.waitForTimeout(2500);

  async function run(q) {
    await ext.evaluate(() => chrome.storage.local.set({ jg_linkedin_trace: [] }));
    const pg = await ctx.newPage();
    pg.on('filechooser', () => { pickers++; });
    await pg.goto(URL0 + q); await pg.waitForTimeout(2000);
    await pg.click('#jobs-apply-button-id');
    const t0 = Date.now(); let li;
    for (;;) { await pg.waitForTimeout(500); li = await pg.evaluate(() => JSON.parse(JSON.stringify(window.__LI))); if (li.submitted || Date.now() - t0 > 50000) break; }
    await pg.waitForTimeout(1500);
    li = await pg.evaluate(() => JSON.parse(JSON.stringify(window.__LI)));
    li.trace = await ext.evaluate(async () => ((await chrome.storage.local.get(['jg_linkedin_trace'])).jg_linkedin_trace || []).map((x) => x.event + ' ' + JSON.stringify(x.data || {})));
    await pg.close();
    return li;
  }

  const a = await run('&resumes=docx');
  check('the whole form goes through to Submit', a.submitted, JSON.stringify({ step: a.step, clicks: a.clicks, errors: a.errors }));
  check('LinkedIn refused nothing on the way', a.errors.length === 0, JSON.stringify(a.errors));
  check('Location (city): Dublin, County Dublin, Ireland is picked (not Lucan, not typed text)', a.answers.city === 'Dublin, County Dublin, Ireland', a.answers.city);
  check('phone: national digits beside Ireland (+353)', a.answers.pcc === 'Ireland (+353)' && /^8\d{6,9}$/.test(String(a.answers.phone || '').replace(/\D/g, '')), a.answers.pcc + ' / ' + a.answers.phone);
  check('a Yes/No whose labels are empty is answered (ecommerce)', a.answers.ecom === 'Yes', a.answers.ecom);
  check('authorised to work in Ireland: Yes', a.answers.auth === 'Yes', a.answers.auth);
  check('sponsorship: No', a.answers.sponsor === 'No', a.answers.sponsor);
  check('visa select: does not require sponsorship', /^No, I do not/.test(a.answers.visa || ''), a.answers.visa);
  check('commute select: in Dublin', /^Yes, I’m in Dublin/.test(a.answers.commute || ''), a.answers.commute);
  check('privacy notice acknowledged', a.answers.privacy === 'Acknowledge', a.answers.privacy);
  check('salary and how-heard filled', /60/.test(a.answers.salary || '') && !!a.answers.heard, a.answers.salary + ' / ' + a.answers.heard);
  check('nothing is uploaded: only a CV already saved on LinkedIn is used', a.uploads.length === 0, JSON.stringify(a.uploads));
  check('the saved CV (same name, Word format) is the CV sent', a.answers.resume === 'Maxmilliam-Okafor-CV.docx', a.answers.resume);
  check('no file picker ever opens on screen', pickers === 0, pickers + ' picker(s)');
  check('no cover letter uploaded', !a.coverUploaded, 'a cover letter went in');

  const b = await run('&resumes=mine');
  check('profile PDF already saved on LinkedIn: chosen over the pre-selected Word CV, nothing uploaded', b.submitted && b.answers.resume === 'Maxmilliam_Okafor_CV.pdf' && b.uploads.length === 0, JSON.stringify({ sent: b.answers.resume, up: b.uploads, errors: b.errors }));
  console.log('      resume traces: ' + [a, b].map((x) => x.trace.filter((t) => /resume\./.test(t)).join(' | ')).join('  //  '));

  await ext.evaluate((p) => chrome.storage.local.set({ ats_profile: p }), BARE);
  const c = await run('&resumes=docx');
  check('ecommerce not on the profile: no Yes is claimed, nothing is sent, the question is named for you',
    !c.submitted && !c.answers.ecom && c.trace.some((t) => /needs-you/.test(t) && /ecommerce/.test(t)), JSON.stringify({ sent: c.submitted, ecom: c.answers.ecom, end: c.trace.slice(-2) }));
  await ctx.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
