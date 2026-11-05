// AFTER TAILORING, THE FORM IS FILLED TOO, in the real extension (Elite
// Technology on Greenhouse, 5 Nov: the CV and cover letter attached and
// First Name, Last Name, Email and Phone stayed empty). The job page is
// opened BEFORE form filling is on, the way it was in that run.
//   OFF: the panel says form filling is off, offers to switch it on, and
//        touches nothing.
//   The button: switches it on and fills the page already open.
//   NODE_PATH=<dir with playwright-core> node tests/e2e/tailoring-fills-the-form.e2e.cjs
const { chromium } = require('playwright-core'); const fs = require('fs'), os = require('os'), path = require('path');
let failed = 0; const check = (n, ok, d) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + d)); };
const EXT = path.resolve(__dirname, '..', '..');
const GH = '<!doctype html><html><head><title>Job Application for Senior Solutions Consultant at Elite Technology</title></head><body>'
  + '<h1>Senior Solutions Consultant</h1><p>Elite is the trusted automation platform for law firm operations.</p>'
  + '<h2>Apply for this job</h2><form id="application-form">'
  + '<label for="first_name">First Name *</label><input id="first_name" name="first_name" required>'
  + '<label for="last_name">Last Name *</label><input id="last_name" name="last_name" required>'
  + '<label for="email">Email *</label><input id="email" name="email" type="email" required>'
  + '<label for="phone">Phone *</label><input id="phone" name="phone" type="tel">'
  + '<label for="resume">Resume/CV *</label><input id="resume" name="resume" type="file">'
  + '<button type="submit">Submit application</button></form></body></html>';

(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-tf-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'],
  });
  await ctx.route('https://job-boards.greenhouse.io/**', (r) => r.fulfill({ contentType: 'text/html', body: GH }));
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const id = sw.url().split('/')[2];
  const ext = await ctx.newPage();
  await ext.goto('chrome-extension://' + id + '/popup.html');
  await ext.waitForTimeout(1500);
  await ext.evaluate(async () => chrome.storage.local.set({ autofill_enabled: false,
    ats_profile: { first_name: 'Max', last_name: 'Okafor', email: 'max@example.com', phone: '+353 87 426 1508', city: 'Dublin', country: 'Ireland', citizenship: 'Irish' } }));
  const job = await ctx.newPage();
  await job.goto('https://job-boards.greenhouse.io/elitetechnology/jobs/5473744008');
  await job.waitForTimeout(2500);
  await ext.bringToFront();

  const off = await ext.evaluate(async () => {
    const [t] = await chrome.tabs.query({ url: 'https://job-boards.greenhouse.io/*' });
    window.atsTailor._jobTabId = t.id;
    const r = await window.atsTailor.fillFormAfterTailor();
    const line = document.getElementById('formFillLine');
    return { state: r.state, text: document.getElementById('formFillText').textContent, shown: !line.classList.contains('hidden'),
      btn: !document.getElementById('formFillOnBtn').classList.contains('hidden') };
  });
  check('OFF: the panel says form filling is off', off.state === 'off' && off.shown && /Form filling is off/.test(off.text), JSON.stringify(off));
  check('...and offers one press to switch it on', off.btn, JSON.stringify(off));
  check('...and nothing on the page is touched', await job.evaluate(() => document.getElementById('first_name').value === ''), 'filled while off');

  await ext.evaluate(() => document.getElementById('formFillOnBtn').click());
  await ext.waitForFunction(() => /Form filled|could not be filled/.test(document.getElementById('formFillText').textContent), null, { timeout: 45000 }).catch(() => {});
  const said = await ext.evaluate(() => document.getElementById('formFillText').textContent);
  const vals = await job.evaluate(() => ['first_name', 'last_name', 'email'].map((i) => document.getElementById(i).value).join(' | '));
  check('the button switches form filling on', await ext.evaluate(async () => (await chrome.storage.local.get(['autofill_enabled'])).autofill_enabled === true), 'still off');
  check('...and fills the page that was already open', /Max/.test(vals) && /max@example\.com/.test(vals), vals + ' / ' + said);
  check('...and says so', /Form filled: \d+ field/.test(said), said);

  await ctx.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
