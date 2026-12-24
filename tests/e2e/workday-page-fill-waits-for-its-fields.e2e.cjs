// Also Salesforce's My Experience: "Work History", BA/BS/MA/MS, a skills limit.
// "Fill application forms automatically" on a Workday page (Salesforce, 24 Dec
// 2026): the step bar is drawn before the fields, so the page was looked at
// once, marked done with 0 filled, and stayed blank. Also: a page opened
// before your profile is in this browser is filled when it arrives.
//   NODE_PATH=<dir with playwright-core, react@18, react-dom@18> node tests/e2e/workday-page-fill-waits-for-its-fields.e2e.cjs
const fs = require('fs'), os = require('os'), path = require('path');
const { chromium } = require('playwright-core');
const EXT = path.resolve(__dirname, '..', '..');
const HOST = 'acme.wd5.myworkdayjobs.com';
const umd = (p, f) => fs.readFileSync(path.join(path.dirname(require.resolve(p + '/package.json')), 'umd', f));
const FILES = { 'react.js': umd('react', 'react.development.js'), 'react-dom.js': umd('react-dom', 'react-dom.development.js'), 'app.js': fs.readFileSync(path.join(__dirname, 'mock-workday.js')) };
const PROFILE = { first_name: 'Jane', last_name: 'Doe', email: 'jane.doe@example.com', phone: '+44 7700 900123', address: '1 Test Street', city: 'London', state: 'England', postal_code: 'SW1A 1AA', country: 'United Kingdom',
  skills: ['Python', 'TypeScript', 'AWS', 'PostgreSQL', 'Kubernetes', 'Java'],
  professional_experience: [
    { title: 'Senior Software Engineer', company: 'Globex', start_date: '2021-03', end_date: 'Present', bullets: ['Built Python services'] },
    { title: 'Software Engineer', company: 'Initech', start_date: '2017-09', end_date: '2021-02', bullets: ['Shipped TypeScript tooling'] }],
  education: [{ school: 'Imperial College', degree: 'MSc Physics', field_of_study: 'Physics', end_date: '2017' }, { school: 'University of Manchester', degree: 'BSc Computer Science', field_of_study: 'Computer Science', end_date: '2016' }] };
const LATE = '<style id="late">[data-automation-id^="formField"]{display:none!important}</style><script>setTimeout(()=>document.getElementById("late").remove(),5000)</script>';
const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok ? '' : '\n        ' + JSON.stringify(detail))); };

async function scenario(late, profileLate, experience) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-wdf-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'],
  });
  try {
    await ctx.route(/^https?:/, (r) => {
      const u = new URL(r.request().url());
      if (u.hostname !== HOST) return r.abort();
      const f = FILES[u.pathname.split('/').pop()];
      if (f) return r.fulfill({ body: f, contentType: 'text/javascript; charset=utf-8' });
      return r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>Senior Software Engineer</title><body>' + (late ? LATE : '') + '<div id="root"></div>' + Object.keys(FILES).map((n) => '<script src="/__mock/' + n + '"></script>').join('') });
    });
    const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
    const ext = await ctx.newPage();
    await ext.goto('chrome-extension://' + sw.url().split('/')[2] + '/popup.html');
    await ext.waitForTimeout(1200);
    await ext.evaluate((o) => chrome.storage.local.set(o), Object.assign({ autofill_enabled: true, jg_auto_submit: false, autoTriggerEnabled: false }, profileLate ? {} : { ats_profile: PROFILE }));
    const page = await ctx.newPage();
    await page.goto('https://' + HOST + '/en-US/External/job/London/Senior-Software-Engineer_R-12345/apply/applyManually?start=wizard&step=' + (experience ? '1&sf=1' : '0'));
    if (experience) {
      let last = '', same = 0;
      for (let i = 0; i < 50 && same < 6; i++) { await page.waitForTimeout(1000); const now = await page.evaluate(() => JSON.stringify(window.__mock.data)); same = now === last && i > 12 ? same + 1 : 0; last = now; }
      return Object.assign({ step: await page.evaluate(() => window.__mock.step) }, JSON.parse(last));
    }
    const filled = () => { const d = window.__mock && window.__mock.data; return !!(d && d.first === 'Jane' && d.last === 'Doe' && d.city === 'London' && d.phone); };
    if (profileLate) {
      await page.waitForFunction(() => window.__mock && window.__mock.data.prev === 'No', null, { timeout: 25000 });
      await page.waitForTimeout(2000);
      await ext.evaluate((p) => chrome.storage.local.set({ ats_profile: p }), PROFILE);
    }
    await page.waitForFunction(filled, null, { timeout: 25000 }).catch(() => {});
    const m = await page.evaluate(() => ({ data: window.__mock.data, step: window.__mock.step }));
    return { ok: await page.evaluate(filled), step: m.step, first: m.data.first, last: m.data.last, city: m.data.city, phone: m.data.phone };
  } finally { await ctx.close(); }
}

(async () => {
  const [late, prof, exp] = await Promise.all([scenario(true, false), scenario(false, true), scenario(false, false, true)]);
  check('fields drawn 5 s after the step bar are filled', late.ok, late);
  check('a profile that arrives later fills the page', prof.ok, prof);
  check('the page is left for you: Save and Continue is not pressed', late.step === 0 && prof.step === 0, { late, prof });
  check('"Work History" gets your jobs', exp.work.map((w) => w.company).join() === 'Globex,Initech', exp.work);
  check('an MSc is MS and a BSc is BS, never MA or BA', exp.edu.map((e) => e.degree).join() === 'MS,BS', exp.edu);
  check('no more skills than the page allows', (exp.skills || []).length === 3 && /Python/.test(exp.skills[0]), exp.skills);
  check('My Experience is left for you too', exp.step === 1, exp.step);
  const bad = results.filter((x) => !x).length;
  console.log(bad ? bad + ' failed' : 'All ' + results.length + ' passed');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
