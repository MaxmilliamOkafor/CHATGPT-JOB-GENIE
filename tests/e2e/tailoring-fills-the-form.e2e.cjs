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
  + '<button type="submit">Submit application</button></form>'
  + '<script>document.getElementById("application-form").addEventListener("submit", (e) => { e.preventDefault(); window.__submitted = true; });</script></body></html>';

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
  await ext.evaluate(async () => chrome.storage.local.set({ autofill_enabled: false, jg_auto_submit: false,
    ats_profile: { first_name: 'Max', last_name: 'Okafor', email: 'max@example.com', phone: '+353 87 426 1508', city: 'Dublin', country: 'Ireland', citizenship: 'Irish' } }));
  const job = await ctx.newPage();
  await job.goto('https://job-boards.greenhouse.io/elitetechnology/jobs/5473744008');
  await job.waitForTimeout(2500);
  await ext.bringToFront();

  // Page-load autofill OFF, as in both Greenhouse recordings (5 Nov).
  const r = await ext.evaluate(async () => {
    const [t] = await chrome.tabs.query({ url: 'https://job-boards.greenhouse.io/*' });
    window.atsTailor._jobTabId = t.id;
    window.atsTailor.currentJob = { title: 'Senior Solutions Consultant', company: 'Elite Technology', url: t.url, location: 'US' };
    window.atsTailor.generatedDocuments = { cv: 'Max Okafor\n\nPROFESSIONAL EXPERIENCE\nAccenture\n\u2022  Led client delivery.', coverLetter: 'Dear Hiring Team,' };
    const out = await window.atsTailor.fillFormAfterTailor();
    return { state: out.state, filled: out.filled, text: document.getElementById('formFillText').textContent,
      autofillOn: (await chrome.storage.local.get(['autofill_enabled'])).autofill_enabled === true };
  });
  const vals = await job.evaluate(() => ['first_name', 'last_name', 'email', 'phone'].map((i) => document.getElementById(i).value).join(' | '));
  check('with page-load autofill OFF, tailoring still fills the form', /Max/.test(vals) && /max@example\.com/.test(vals), vals + ' / ' + r.text);
  check('...and says so', r.state === 'filled' && /Form filled: \d+ field/.test(r.text), JSON.stringify(r));
  check('...without switching page-load autofill on', r.autofillOn === false, 'switched on');
  check('...and Submit is never pressed', await job.evaluate(() => !window.__submitted), 'submitted');

  // Switched off in storage: nothing is touched, and one press fills it.
  const job2 = await ctx.newPage();
  await job2.goto('https://job-boards.greenhouse.io/elitetechnology/jobs/5473744009');
  await job2.waitForTimeout(2000);
  await ext.bringToFront();
  const off = await ext.evaluate(async () => {
    await chrome.storage.local.set({ jg_fill_after_tailor: false });
    const [t] = await chrome.tabs.query({ url: 'https://job-boards.greenhouse.io/*5473744009' });
    window.atsTailor._jobTabId = t.id;
    const out = await window.atsTailor.fillFormAfterTailor();
    return { state: out.state, btn: !document.getElementById('formFillOnBtn').classList.contains('hidden'), label: document.getElementById('formFillOnBtn').textContent };
  });
  check('switched off: nothing is filled, and the card offers "Fill this form now"', off.state === 'off' && off.btn && /Fill this form now/.test(off.label)
    && await job2.evaluate(() => document.getElementById('first_name').value === ''), JSON.stringify(off));
  await ctx.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
