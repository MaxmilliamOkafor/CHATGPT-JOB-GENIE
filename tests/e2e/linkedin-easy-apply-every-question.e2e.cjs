// LINKEDIN EASY APPLY, EVERY LAYOUT, EVERY KIND OF QUESTION (20 Dec 2026).
// Max: "perfect Job Genie autofill for every possible Easy Apply job on
// LinkedIn". LinkedIn serves the dialog three ways:
//   classic  .jobs-easy-apply-modal in the page (/jobs/search/, /jobs/view/)
//   shadow   the same modal inside the open shadow root of #interop-outlet
//            (/jobs/search-results/, the page in Max's screenshot): Job
//            Genie saw no dialog there at all
//   native   an open <dialog data-testid="dialog"> with scrambled classes
// The mock (mock-linkedin-easy-apply.js) is LinkedIn's own markup and
// refuses a step exactly as LinkedIn does. In every layout the user presses
// Easy Apply and Job Genie must fill, advance and submit with the right
// answers; with a question the profile cannot answer it must stop before
// submitting and name that question.
//   NODE_PATH=<dir with playwright-core> node tests/e2e/linkedin-easy-apply-every-question.e2e.cjs
const { chromium } = require('playwright-core'); const fs = require('fs'), os = require('os'), path = require('path');
let failed = 0; const check = (n, ok, d) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + d)); };
const EXT = path.resolve(__dirname, '..', '..');
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-linkedin-easy-apply.js'), 'utf8');
const PROFILE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'linkedin-easy-apply-profile.json'), 'utf8'));
const html = '<!doctype html><html><head><meta charset="utf-8"><title>Solutions Architect | Katapult | LinkedIn</title><script>' + MOCK + '</script></head><body></body></html>';
const URLS = {
  classic: 'https://www.linkedin.com/jobs/search/?currentJobId=4502923633&layout=classic',
  shadow: 'https://www.linkedin.com/jobs/search-results/?currentJobId=4502923633&layout=shadow',
  native: 'https://www.linkedin.com/jobs/view/4502923633/?layout=native',
};
const WANT = {
  email: 'max@example.com', phoneCountry: 'Ireland (+353)', phone: '870000000', city: 'Dublin, County Dublin, Ireland',
  authNL: 'Yes', sponsor: 'No', english: 'Native or bilingual', dutch: 'None', hybrid: 'Yes', bachelor: 'Yes',
  relocate: 'Yes', licence: 'Yes', salary: '60000', notice: '1 month', linkedin: 'https://www.linkedin.com/in/maxokafor/',
  privacy: true, gender: 'Male', race: 'I don’t wish to answer',
};

(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-li-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false, viewport: { width: 1280, height: 900 },
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'],
  });
  await ctx.route('https://www.linkedin.com/**', (r) => r.request().resourceType() === 'document'
    ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }) : r.fulfill({ status: 204, body: '' }));
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const ext = await ctx.newPage();
  await ext.goto('chrome-extension://' + sw.url().split('/')[2] + '/popup.html');
  await ext.waitForTimeout(1500);
  await ext.evaluate(async (p) => chrome.storage.local.set({ ats_profile: p, autofill_enabled: false, followup_enabled: false,
    linkedin_autofill_enabled: true, linkedin_autoadvance_enabled: true, linkedin_autosubmit_enabled: true }), PROFILE);
  await ext.waitForTimeout(2500);

  async function run(url, until) {
    await ext.evaluate(() => chrome.storage.local.set({ jg_linkedin_trace: [] }));
    const pg = await ctx.newPage();
    await pg.goto(url); await pg.waitForTimeout(2000);
    await pg.click('#jobs-apply-button-id');               // the user presses Easy Apply
    const t0 = Date.now(); let li;
    for (;;) {
      await pg.waitForTimeout(500);
      li = await pg.evaluate(() => JSON.parse(JSON.stringify(window.__LI)));
      if (li.submitted || Date.now() - t0 > until) break;
    }
    await pg.waitForTimeout(4000);
    li = await pg.evaluate(() => JSON.parse(JSON.stringify(window.__LI)));
    li.secs = Math.round((Date.now() - t0) / 1000);
    li.open = await pg.evaluate(() => { const sr = document.getElementById('interop-outlet').shadowRoot;
      return !!(document.querySelector('dialog[open], #artdeco-modal-outlet [role=dialog]') || (sr && sr.querySelector('[role=dialog]'))); });
    li.trace = await ext.evaluate(async () => ((await chrome.storage.local.get(['jg_linkedin_trace'])).jg_linkedin_trace || []).map((x) => x.event + ' ' + JSON.stringify(x.data || {})));
    await pg.close();
    return li;
  }

  for (const layout of ['classic', 'shadow', 'native']) {
    const li = await run(URLS[layout], 45000);
    check(layout + ': the dialog is filled, advanced and submitted', li.submitted && li.clicks.join('>') === 'Next>Next>Next>Review>Submit application',
      JSON.stringify({ step: li.step, clicks: li.clicks, errors: li.errors }));
    check(layout + ': LinkedIn refused nothing on the way', li.errors.length === 0, JSON.stringify(li.errors));
    const wrong = Object.keys(WANT).filter((k) => li.answers[k] !== WANT[k]).map((k) => k + '=' + JSON.stringify(li.answers[k]));
    check(layout + ': every answer is the right one', !wrong.length, wrong.join(', '));
    check(layout + ': the start date is a real date a month away', /^\d{2}\/\d{2}\/\d{4}$/.test(li.answers.start || ''), li.answers.start);
    check(layout + ': numbers are numbers', /^\d+$/.test(li.answers.pyYears || '') && /^\d+(\.\d+)?$/.test(li.answers.psYears || ''), li.answers.pyYears + ' / ' + li.answers.psYears);
    check(layout + ': an unanswered resume step gets the latest CV', li.answers.resume === 'jobsDocumentCardToggle-r1', li.answers.resume);
    check(layout + ': the "application sent" notice is closed', li.open === false, 'still open');
  }

  // A question nobody but Max can answer: stop before Submit, name it.
  const u = await run(URLS.shadow + '&set=unknown', 20000);
  check('unknown question: nothing is submitted', !u.submitted && u.clicks.indexOf('Submit application') === -1, JSON.stringify(u.clicks));
  check('unknown question: it stops on that step and says which question', u.step === 2
    && u.trace.some((t) => /needs-you/.test(t) && /Katapult customer story/.test(t)), u.trace.filter((t) => /flow.end/.test(t)).join(' | '));
  check('...and says it once, not every second', u.trace.filter((t) => /^modal\.found/.test(t)).length < 6, u.trace.filter((t) => /^modal\.found/.test(t)).length + ' lines');

  await ctx.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
