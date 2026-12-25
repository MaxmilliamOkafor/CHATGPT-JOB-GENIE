// Workday's account step where it used to stop (25 Dec 2026), in real
// Chromium against the mock tenant: a site noted as known with no account on
// it, another tool's address in the box on a page that never finished
// loading, and an account to confirm by email that then lands on Candidate
// Home. Each has to reach the application. No real site is contacted.
const { chromium } = require('playwright-core');
const fs = require('fs'), os = require('os'), path = require('path');
const EXT = process.env.JG_EXT || path.resolve(__dirname, '..', '..');
const umd = (pkg, file) => fs.readFileSync(path.join(path.dirname(require.resolve(pkg + '/package.json')), 'umd', file));
const react = umd('react', 'react.development.js'), reactDom = umd('react-dom', 'react-dom.development.js');
const mock = fs.readFileSync(path.join(__dirname, 'mock-workday.js'));
let failed = 0;
const check = (n, ok, d) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '\n        ' + d)); };
const hostOf = (s) => s + '.wd1.myworkdayjobs.com';
const jobOf = (s) => 'https://' + hostOf(s) + '/en-US/External/job/London/Senior-Software-Engineer_R-1';
const EMAIL = 'jane.doe@example.com', PW = 'Str0ng!Pass#1';
(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-acct-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'] });
  await ctx.route(/https:\/\/(ghost|stale|mailer|expired|self)\.wd1\.myworkdayjobs\.com\//, (route) => {
    const p = new URL(route.request().url()).pathname;
    const js = { '/__mock/react.js': react, '/__mock/react-dom.js': reactDom, '/__mock/app.js': mock }[p];
    if (js) return route.fulfill({ body: js, contentType: 'text/javascript; charset=utf-8' });
    if (/\/wday\/|\.(ico|png|svg)$/.test(p)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><html><head><meta charset="utf-8"><title>Senior Software Engineer</title></head><body><div id="root"></div>'
      + '<script src="/__mock/react.js"></script><script src="/__mock/react-dom.js"></script><script src="/__mock/app.js"></script></body></html>' });
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const id = sw.url().split('/')[2];
  const go = async (s, known, pw) => {
    const page = await ctx.newPage();
    await page.goto(jobOf(s)); await page.waitForSelector('[data-automation-id="jobPostingDescription"]');
    const ext = await ctx.newPage();
    await ext.goto('chrome-extension://' + id + '/popup.html'); await ext.waitForTimeout(1000);
    if (s === 'self') {
      await page.evaluate((e) => localStorage.setItem('accounts', JSON.stringify({ [e]: 'Another!Pass9' })), EMAIL);
      ext.waitForFunction(() => document.title === 'waiting', null, { timeout: 90000 }).then(async () => {
        await page.fill('[data-automation-id="email"]', EMAIL);
        await page.fill('[data-automation-id="password"]', 'Another!Pass9');
        await page.click('[data-automation-id="click_filter"]');
      }).catch((e) => console.log('hand sign-in: ' + e.message.slice(0, 300)));
    }
    const r = await ext.evaluate(async (a) => {
      await chrome.storage.local.set({ ats_profile: { first_name: 'Jane', last_name: 'Doe', email: a.EMAIL }, jg_ats_account: { email: a.EMAIL, password: a.PW } });
      await chrome.storage.local.set({ jg_ats_accounts: { 'ghost.myworkdayjobs.com': 1, 'expired.myworkdayjobs.com': 1 } });
      window.MailboxCodes = { isOn: async () => !/^self/.test(a.host), find: async ({ purpose }) => (purpose === 'reset' ? (/^expired/.test(a.host) ? { ok: true, link: 'https://' + a.host + '/en-US/External/passwordreset?resetToken=tok-x' } : { ok: false, reason: 'not-yet' }) : { ok: true, link: 'https://' + a.host + '/en-US/External/activate/v1' }) };
      const [tab] = await chrome.tabs.query({ url: 'https://' + a.host + '/*' });
      const t0 = Date.now();
      const out = await window.ApplyDriver.run(tab.id, { submit: false, checkPosting: false, jobUrl: a.url, company: 'Acme', youWaitMs: /^self/.test(a.host) ? 60000 : 5000, onWaiting: () => { document.title = 'waiting'; }, docs: { cv: 'JANE DOE', files: [] } });
      return { state: out.state, reason: out.reason, dids: out.steps.map((x) => x.did || x.state).join(' > '), s: Math.round((Date.now() - t0) / 1000) };
    }, { EMAIL, PW: pw || PW, host: hostOf(s), url: jobOf(s), known });
    const accounts = await page.evaluate(() => localStorage.getItem('accounts') || '');
    await ext.close();
    console.log(s + ': ' + r.state + ' | ' + r.reason + ' | ' + r.dids + ' | ' + r.s + ' s');
    return Object.assign(r, { accounts, page });
  };
  const [g, st, m, x, me] = await Promise.all([go('ghost', true), go('stale'), go('mailer'), go('expired', true), go('self')]);
  check('noted as known but no account there: Create Account is tried and it goes through', g.state === 'already' && /open-create-account > create-account/.test(g.dids), g.state + ' ' + g.reason + ' ' + g.dids);
  check('...with no password reset asked for', !/forgot/.test(g.dids), g.dids);
  check('a sign-in page that never draws is reloaded, not given up on', st.state === 'already', st.state + ' ' + st.reason + ' ' + st.dids);
  check('another tool\'s address is replaced by yours', st.accounts === JSON.stringify({ [EMAIL]: PW }), st.accounts);
  check('an account confirmed by email, then Candidate Home: back to the application', m.state === 'already', m.state + ' ' + m.reason + ' ' + m.dids);
  check('the site asks for a new password: its emailed link is followed and the saved one set', x.state === 'already' && /reset-password/.test(x.dids) && x.accounts.includes(PW), x.state + ' ' + x.reason + ' ' + x.dids);
  check('your password there is another one and Gmail is off: it waits, you sign in by hand, it carries on', me.state === 'already', me.state + ' ' + me.reason + ' ' + me.dids);
  await g.page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await g.page.close();
  const w = await go('ghost', false, 'alllowercase');
  check('a password Workday never takes is said before it is sent', w.state === 'needs-you' && /capital letter, a number, a symbol/.test(w.reason) && w.accounts === '', w.state + ' ' + w.reason);
  await ctx.close();
  console.log(failed ? '\n' + failed + ' failed' : '\nall passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('RUN FAILED', e); process.exit(1); });
