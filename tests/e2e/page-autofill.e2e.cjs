// The AI ATS Page Autofill switch, in the real extension: ON fills a
// Greenhouse-style form and a Workday page (by the Workday engine, left on
// the page for you to check), OFF touches nothing.
//   NODE_PATH=<dir with playwright-core, react@18, react-dom@18> node tests/e2e/page-autofill.e2e.cjs
const { chromium } = require('playwright-core'); const fs = require('fs'), os = require('os'), path = require('path');
let failed = 0; const check = (n, ok, d) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + d)); };
const EXT = path.resolve(__dirname, '..', '..');
const GH = '<!doctype html><html><head><title>Job Application for Risk Analyst at Acme</title></head><body><h1>Risk Analyst</h1><form id="application-form">'
 + '<label for="first_name">First Name *</label><input id="first_name" name="first_name" required>'
 + '<label for="last_name">Last Name *</label><input id="last_name" name="last_name" required>'
 + '<label for="email">Email *</label><input id="email" name="email" type="email" required>'
 + '<label for="phone">Phone</label><input id="phone" name="phone" type="tel">'
 + '<label for="resume">Resume/CV *</label><input id="resume" name="resume" type="file">'
 + '<label for="city">City</label><input id="city" name="city">'
 + '<button type="submit">Submit application</button></form></body></html>';
(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-pa-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'],
  });
  await ctx.route('https://job-boards.greenhouse.io/**', (r) => r.fulfill({ contentType: 'text/html', body: GH }));
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const logs = [];
  sw.on('console', (m) => logs.push('[sw] ' + m.text()));
  const id = sw.url().split('/')[2];
  const ext = await ctx.newPage();
  await ext.goto('chrome-extension://' + id + '/popup.html');
  await ext.waitForTimeout(1500);
  await ext.evaluate(async () => chrome.storage.local.set({ ats_profile: { first_name: 'Max', last_name: 'Okafor', email: 'max@example.com', phone: '+44 7700 900123', city: 'London', country: 'United Kingdom', state: 'England', citizenship: 'British' } }));
  // Toggle ON exactly as the popup does.
  await ext.evaluate(() => { const t = document.getElementById('autofillEnabledToggle'); t.checked = true; t.dispatchEvent(new Event('change')); });
  await ext.waitForTimeout(1500);
  const reg = await ext.evaluate(async () => (await chrome.scripting.getRegisteredContentScripts()).map((s) => s.id));
  check('switching it on registers the page filler', reg.includes('jg-autofill-engine-v1_5_4'), JSON.stringify(reg));
  const p = await ctx.newPage();
  const plog = [];
  p.on('console', (m) => plog.push(m.text()));
  p.on('pageerror', (e) => plog.push('ERROR ' + e.message));
  await p.goto('https://job-boards.greenhouse.io/acme/jobs/123');
  // TAILORING FIRST (11 Dec 2026): the form is filled once Job Genie's
  // tailoring mark is down, never while it is up.
  let filledWhileTailoring = false;
  for (let i = 0; i < 60; i++) {
    await p.waitForTimeout(500);
    const [v, mark] = await p.evaluate(() => [document.getElementById('first_name').value, document.documentElement.getAttribute('data-jobgenie-tailor') || '']);
    if (v) { if (/^working\|/.test(mark)) filledWhileTailoring = true; break; }
  }
  check('ON: nothing is filled while the CV and letter are being tailored', !filledWhileTailoring);
  const vals = await p.evaluate(() => ['first_name', 'last_name', 'email', 'phone', 'city'].map((i) => i + '=' + document.getElementById(i).value).join(' | '));
  check('ON: a Greenhouse form is filled from your profile', /first_name=Max/.test(vals) && /email=max@example\.com/.test(vals), vals);
  // OFF: a fresh page must stay empty.
  await ext.bringToFront();
  await ext.evaluate(() => { const t = document.getElementById('autofillEnabledToggle'); t.checked = false; t.dispatchEvent(new Event('change')); });
  await ext.waitForTimeout(1500);
  const p2 = await ctx.newPage();
  await p2.goto('https://job-boards.greenhouse.io/acme/jobs/124');
  await p2.waitForTimeout(6000);
  const off = await p2.evaluate(() => ['first_name', 'email'].map((i) => i + '=' + document.getElementById(i).value).join(' | '));
  check('OFF: no form is touched', off === 'first_name= | email=', off);
  // Workday wizard page, ON.
  await ext.bringToFront();
  await ext.evaluate(() => { const t = document.getElementById('autofillEnabledToggle'); t.checked = true; t.dispatchEvent(new Event('change')); });
  await ext.waitForTimeout(1500);
  const umd = (pkg, file) => fs.readFileSync(path.join(path.dirname(require.resolve(pkg + '/package.json')), 'umd', file));
  const react = umd('react', 'react.development.js'), rdom = umd('react-dom', 'react-dom.development.js'), mock = fs.readFileSync(EXT + '/tests/e2e/mock-workday.js');
  await ctx.route('https://acme.wd5.myworkdayjobs.com/**', (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === '/__mock/react.js') return route.fulfill({ body: react, contentType: 'text/javascript' });
    if (u.pathname === '/__mock/react-dom.js') return route.fulfill({ body: rdom, contentType: 'text/javascript' });
    if (u.pathname === '/__mock/app.js') return route.fulfill({ body: mock, contentType: 'text/javascript' });
    return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head><title>Apply</title></head><body><div id="root"></div><script src="/__mock/react.js"></script><script src="/__mock/react-dom.js"></script><script src="/__mock/app.js"></script></body></html>' });
  });
  const w = await ctx.newPage();
  w.on('pageerror', (e) => plog.push('WD ERROR ' + e.message));
  await w.goto('https://acme.wd5.myworkdayjobs.com/en-US/External/job/London/Senior-Software-Engineer_R-12345/apply/applyManually?start=wizard');
  await w.waitForTimeout(30000);
  const d = await w.evaluate(() => JSON.parse(JSON.stringify(window.__mock)));
  check('ON: a Workday page is filled by the Workday engine', d.data.first === 'Max' && d.data.country === 'United Kingdom' && d.data.phone === '7700900123' && (d.data.source || []).length === 1 && d.data.prev === 'No', JSON.stringify(d.data));
  check('...and left for you to check (no Save and Continue)', d.step === 0, d.step);
  await ctx.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
