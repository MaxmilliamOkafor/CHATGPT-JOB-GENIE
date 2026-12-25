// Apply for me on Workday, end to end: the real extension in Chromium, a
// mock Workday tenant (mock-workday.js: React, data-automation-id markup,
// click_filter overlays, spinbutton dates, nested multiselects) served at
// acme.wd5.myworkdayjobs.com, from the job posting through account
// creation, the resume page and the five wizard steps to Submit.
//
//   NODE_PATH=<dir with playwright-core, react@18, react-dom@18> node tests/e2e/workday-apply.e2e.cjs
//
// Chromium: /opt/pw-browsers/chromium, or set CHROMIUM_PATH.
const { chromium } = require('playwright-core');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EXT = path.resolve(__dirname, '..', '..');
const HOST = 'acme.wd5.myworkdayjobs.com';
const JOB_URL = 'https://' + HOST + '/en-US/External/job/London/Senior-Software-Engineer_R-12345';
const DE_HOST = 'globex.wd3.myworkdayjobs.com';
const DE_JOB_URL = 'https://' + DE_HOST + '/de-DE/External/job/Berlin/Senior-Software-Engineer_R-777';
const OLD_HOST = 'initech.wd1.myworkdayjobs.com';
const OLD_JOB_URL = 'https://' + OLD_HOST + '/en-US/External/job/London/Senior-Software-Engineer_R-555';

// The UMD builds are not in React's "exports": found through its package.json.
const umd = (pkg, file) => fs.readFileSync(path.join(path.dirname(require.resolve(pkg + '/package.json')), 'umd', file));
const react = umd('react', 'react.development.js');
const reactDom = umd('react-dom', 'react-dom.development.js');
const mock = fs.readFileSync(path.join(__dirname, 'mock-workday.js'));

const PROFILE = {
  first_name: 'Jane', last_name: 'Doe', email: 'jane.doe@example.com', phone: '+44 7700 900123',
  address: '1 Test Street', city: 'London', state: 'England', postal_code: 'SW1A 1AA', country: 'United Kingdom',
  citizenship: 'British', work_authorized_countries: ['GB'], requires_sponsorship: false,
  linkedin_url: 'https://linkedin.com/in/janedoe', expected_salary: '£85,000',
  skills: [{ name: 'Python' }, { label: 'TypeScript' }, 'AWS', { value: 'PostgreSQL' }, 'REST APIs'],
  professional_experience: [
    { title: 'Senior Software Engineer', company: 'Globex', location: 'London', start_date: '2021-03', end_date: 'Present',
      bullets: ['Built Python services on AWS handling 2M requests a day', 'Led the REST API redesign'] },
    { title: 'Software Engineer', company: 'Initech', location: 'Manchester', start_date: '2017-09', end_date: '2021-02',
      bullets: ['Shipped TypeScript tooling', 'Maintained PostgreSQL schemas'] },
  ],
  education: [{ school: 'University of Manchester', degree: 'BSc Computer Science', field_of_study: 'Computer Science', start_date: '2013', end_date: '2017' }],
  gender: 'decline', ethnicity: 'decline', veteran_status: 'decline', disability: 'decline',
};
const CV = ['JANE DOE', 'Senior Software Engineer', 'London | jane.doe@example.com', '', 'PROFESSIONAL EXPERIENCE',
  'Globex', 'Senior Software Engineer', 'March 2021 - Present', '- Built Python services on AWS handling 2M requests a day',
  '- Led the REST API redesign with TypeScript clients', '', 'Initech', 'Software Engineer', 'September 2017 - February 2021',
  '- Shipped TypeScript tooling', '- Maintained PostgreSQL schemas', '', 'TECHNICAL SKILLS', 'Programming: Python, TypeScript, SQL',
  'Cloud & DevOps: AWS, Kubernetes'].join('\n');
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n').toString('base64');

const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail && !ok ? '\n        ' + detail : '')); };

(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-wd-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'],
  });
  const serve = (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === '/__mock/react.js') return route.fulfill({ body: react, contentType: 'text/javascript; charset=utf-8' });
    if (u.pathname === '/__mock/react-dom.js') return route.fulfill({ body: reactDom, contentType: 'text/javascript; charset=utf-8' });
    if (u.pathname === '/__mock/app.js') return route.fulfill({ body: mock, contentType: 'text/javascript; charset=utf-8' });
    if (/\.(ico|png|svg)$/.test(u.pathname)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><html><head><meta charset="utf-8"><title>Senior Software Engineer</title></head><body>'
      // McKesson's cookie notice (13 Dec 2026): folded, yet 8,000 characters
      // of page text before the form, so a sign-in error sits far down it.
      + '<div data-automation-id="legalNotice"><p>Effective Date: February 22, 2017</p><button data-automation-id="legalNoticeAcceptButton">Accept Cookies</button>'
      + '<div style="height:1px;overflow:hidden">' + 'Cookies are small text files that are created when you visit a website and are stored on your device. '.repeat(85) + '</div></div>'
      + '<div id="root"></div>'
      // Jobright beside Job Genie, as in Max's browser (McKesson, 13 Dec
      // 2026): its boxes on <body> carry a hidden CV upload and a CSV upload.
      + '<div id="ua-fab" style="display:none"></div><div id="ua-drawer"><div class="ua-body"><div class="ua-sec">'
      + '<input type="file" id="ua-resume-file" style="display:none"><input type="file" id="ua-csv" style="position:absolute;left:-9999px">'
      + '<input type="text" id="ua-url" placeholder="Paste job URL..."></div></div></div>'
      + '<script src="/__mock/react.js"></script><script src="/__mock/react-dom.js"></script><script src="/__mock/app.js"></script></body></html>' });
  };
  await ctx.route('https://' + HOST + '/**', serve);
  await ctx.route('https://' + DE_HOST + '/**', serve);
  await ctx.route('https://' + OLD_HOST + '/**', serve);
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const id = sw.url().split('/')[2];

  const job = await ctx.newPage();
  const errors = [];
  job.on('pageerror', (e) => errors.push(e.message));
  await job.goto(JOB_URL);
  await job.waitForSelector('[data-automation-id="jobPostingDescription"]');

  const ext = await ctx.newPage();
  await ext.goto('chrome-extension://' + id + '/popup.html');
  await ext.waitForTimeout(1500);
  await ext.evaluate(async (s) => {
    await chrome.storage.local.set({ ats_profile: s.PROFILE, jg_ats_account: { email: s.PROFILE.email, password: 'Str0ng!Pass#1' }, jg_auto_submit: true });
  }, { PROFILE });

  const apply = (host, url, extra) => ext.evaluate(async (a) => {
    const [tab] = await chrome.tabs.query({ url: 'https://' + a.host + '/*' });
    const said = [];
    const r = await window.ApplyDriver.run(tab.id, {
      submit: a.submit !== false, checkPosting: false, jobUrl: a.url, company: 'Acme', onStatus: (m) => said.push(m),
      docs: { cv: a.CV, company: 'Acme', location: 'London', description: 'Senior Software Engineer', files: [{ kind: 'cv', name: 'Jane-Doe-CV.pdf', base64: a.PDF, mime: 'application/pdf' }, { kind: 'cover', name: 'Jane-Doe-Cover-Letter.pdf', base64: a.PDF, mime: 'application/pdf' }] },
    });
    return { state: r.state, reason: r.reason, steps: r.steps, flags: (r.check && r.check.missing) || [], said };
  }, Object.assign({ host, url, CV, PDF }, extra || {}));
  const mockOf = (p) => p.evaluate(() => JSON.parse(JSON.stringify(window.__mock)));

  // 1. Up to the question only you can answer.
  let r = await apply(HOST, JOB_URL);
  if (process.env.WD_DEBUG) console.log('debug:', JSON.stringify(await ext.evaluate(async (host) => {
    const [tab] = await chrome.tabs.query({ url: 'https://' + host + '/*' });
    const res = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => {
      const W = window.JGWorkday, D = window.JGWorkdayDom;
      return { W: !!W, D: !!D, eng: !!window.JGApplyEngine, wd: W && W.isWorkday(), wiz: W && W.isWizard(), manual: !!(D && D.byAid('applyManually')), dlg: document.querySelectorAll('[role=dialog]').length, html: document.body.innerHTML.slice(0, 600) };
    } });
    return res.map((x) => x.result);
  }, HOST)));
  console.log('run 1:', r.state, '|', r.reason, '\n  steps:', r.steps.map((s) => s.kind + ':' + s.state + (s.did ? '(' + s.did + ')' : '')).join(' > '));
  check('stops at the criminal-record question for you', r.state === 'needs-you' && /convict|criminal/i.test(r.reason + JSON.stringify(r.flags)), r.reason);
  let m = await mockOf(job);
  const d = m.data;
  const accounts = await job.evaluate(() => localStorage.getItem('accounts') || '');
  check('an account was created on the tenant', /jane\.doe@example\.com/.test(accounts), accounts);
  check('the CV was uploaded once, on the resume page', m.files.filter((f) => f === 'Jane-Doe-CV.pdf').length === 1, m.files.join(', '));
  check('the cover letter once too', m.files.filter((f) => f === 'Jane-Doe-Cover-Letter.pdf').length === 1, m.files.join(', '));
  // The 27 Oct Workday guide: no trunk 0 with the country code, Mobile first.
  check('My Information', d.first === 'Jane' && d.last === 'Doe' && d.country === 'United Kingdom' && d.city === 'London' && d.phoneType === 'Mobile' && d.phone === '7700900123' && !d.phoneExt && d.region === 'England',
    JSON.stringify({ first: d.first, country: d.country, city: d.city, phone: d.phone, phoneType: d.phoneType, region: d.region, postal: d.postal }));
  check('nested source and phone-code pickers', d.source && d.source.length === 1 && d.phoneCode && /\+44/.test(d.phoneCode[0]), JSON.stringify({ source: d.source, code: d.phoneCode }));
  check('previous worker: No', d.prev === 'No', d.prev);
  check('the parser\'s junk roles are replaced by your two', d.work.length === 2 && d.work[0].company === 'Globex' && d.work[1].company === 'Initech', d.work.map((w) => w.jobTitle + '@' + w.company).join(' | '));
  check('role 1 current, from 03/2021', d.work[0].current === true && String(d.work[0].start.m).replace(/^0/, '') === '3' && d.work[0].start.y === '2021', JSON.stringify(d.work[0]));
  check('role 2 from 09/2017 to 02/2021', d.work[1].start.y === '2017' && String(d.work[1].end.m).replace(/^0/, '') === '2' && d.work[1].end.y === '2021', JSON.stringify(d.work[1]));
  check('role descriptions are the tailored CV\'s bullets', /Built Python services/.test(d.work[0].description || '') && /TypeScript clients/.test(d.work[0].description || ''), d.work[0].description);
  check('education', d.edu.length === 1 && d.edu[0].school === 'University of Manchester' && d.edu[0].degree === "Bachelor's Degree" && (d.edu[0].field || [])[0] === 'Computer Science' && d.edu[0].end && d.edu[0].end.y === '2017', JSON.stringify(d.edu));
  check('skills, each picked from the search results', ['Python (Programming Language)', 'TypeScript', 'PostgreSQL'].every((s) => (d.skills || []).includes(s)) && !(d.skills || []).some((s) => /object/.test(s)), (d.skills || []).join(', '));
  check('LinkedIn', d.linkedin === PROFILE.linkedin_url, d.linkedin);
  check('screening answers it can give', d.qAuth === 'Yes' && d.qSponsor === 'No' && /85,?000/.test(d.qSalary || '') && /years/.test(d.qYears || ''), JSON.stringify({ a: d.qAuth, s: d.qSponsor, sal: d.qSalary, y: d.qYears }));
  check('the criminal-record answer is left to you', !d.qCrim, d.qCrim);

  // 1b. Submitting off (McKesson, 13 Dec 2026: Review read as a questions
  // page behind "current step 6 of 6", and Submit pressed as Save and
  // Continue): stops on Review, ready for you, nothing sent.
  await job.click('[data-automation-id="formField-q-crim"] label:has-text("No")');
  await ext.evaluate(async () => { await chrome.storage.local.set({ jg_auto_submit: false }); });
  r = await apply(HOST, JOB_URL, { submit: false });
  console.log('run 1b (submitting off):', r.state, '|', r.reason, '\n  steps:', r.steps.map((s) => s.kind + ':' + s.state + (s.did ? '(' + s.did + ')' : '')).join(' > '));
  check('submitting off: stops on Review, ready for you', r.state === 'ready' && (await mockOf(job)).route !== 'submitted', r.state + ' / ' + (await mockOf(job)).route + ' / ' + r.reason);
  await ext.evaluate(async () => { await chrome.storage.local.set({ jg_auto_submit: true }); });

  // 2. You answered it on the page, Apply for me again: through to Submit.
  r = await apply(HOST, JOB_URL);
  console.log('run 2:', r.state, '|', r.reason, '\n  steps:', r.steps.map((s) => s.kind + ':' + s.state + (s.did ? '(' + s.did + ')' : '')).join(' > '));
  m = await mockOf(job);
  const e = m.data;
  check('voluntary disclosures declined, terms ticked', /not wish|decline/i.test(e.gender || '') && /decline/i.test(e.eth || '') && /wish/i.test(e.vet || '') && e.agree === true, JSON.stringify({ g: e.gender, e: e.eth, v: e.vet, t: e.agree }));
  check('self identify: name, date, disability declined', e.siName === 'Jane Doe' && e.siDate && e.siDate.y && /not want/i.test(e.dis || ''), JSON.stringify({ n: e.siName, d: e.siDate, dis: e.dis }));
  check('submitted, and the site confirmed it', r.state === 'submitted' && m.route === 'submitted', r.state + ' / ' + m.route + ' / ' + r.reason);
  const acct = await ext.evaluate(async () => (await chrome.storage.local.get(['jg_ats_account'])).jg_ats_account || {});
  check('the plain-text password was sealed during the run', acct.sealed && acct.sealed.v === 1 && !('password' in acct) && !/Str0ng/.test(JSON.stringify(acct)), JSON.stringify(acct));
  const sent = await ext.evaluate(async () => (await chrome.storage.local.get(['jg_submitted'])).jg_submitted || {});
  check('recorded, so it is never sent twice', Object.keys(sent).some((k) => /R-12345/.test(k)), JSON.stringify(sent));

  // 3. The same employer again: signs in with the saved password, makes no
  // second account, and does not send the same job twice.
  await job.goto(JOB_URL);
  await job.waitForSelector('[data-automation-id="jobPostingDescription"]');
  r = await apply(HOST, JOB_URL);
  console.log('run 3 (again):', r.state, '|', r.reason, '\n  steps:', r.steps.map((s) => s.kind + ':' + s.state + (s.did ? '(' + s.did + ')' : '')).join(' > '));
  check('a returning applicant signs in, no new account', r.steps.some((s) => s.did === 'sign-in') && !r.steps.some((s) => s.did === 'create-account' || s.did === 'open-create-account'), JSON.stringify(r.steps));
  check('...the answer you gave last time is used, so it does not stop there', !/convict|criminal/i.test(r.reason || ''), r.reason);
  check('...and the job already sent is not sent again', r.state === 'already' && (await mockOf(job)).route !== 'submitted', r.state + ' ' + r.reason);
  const saved = await ext.evaluate(async () => ((await chrome.storage.local.get(['ua_profile'])).ua_profile || {}).application_answers || {});
  check('your answer was saved with its question', Object.entries(saved).some(([q, a]) => /convicted/i.test(q) && a === 'No'), JSON.stringify(saved));

  // 4. A German tenant, the same profile.
  const de = await ctx.newPage();
  de.on('pageerror', (er) => errors.push(er.message));
  await de.goto(DE_JOB_URL);
  await de.waitForSelector('[data-automation-id="jobPostingDescription"]');
  await ext.evaluate(async () => { const k = (await chrome.storage.local.get(['jg_ats_accounts'])).jg_ats_accounts || {}; await chrome.storage.local.set({ jg_ats_accounts: k }); });
  r = await apply(DE_HOST, DE_JOB_URL);
  console.log('run 4 (de):', r.state, '|', r.reason, '\n  steps:', r.steps.map((s) => s.kind + ':' + s.state + (s.did ? '(' + s.did + ')' : '')).join(' > '));
  const g = (await mockOf(de)).data;
  check('[de] My Information in German', g.country === 'Vereinigtes Königreich' && g.phoneType === 'Mobil' && g.prev === 'Nein' && /\+44/.test((g.phoneCode || [])[0] || ''), JSON.stringify({ c: g.country, t: g.phoneType, p: g.prev, code: g.phoneCode }));
  check('[de] experience and education', g.work.length === 2 && g.work[0].company === 'Globex' && g.edu.length === 1 && g.edu[0].degree === 'Bachelor', JSON.stringify({ w: g.work.map((w) => w.company), edu: g.edu }));
  check('[de] Ja/Nein screening answers', g.qAuth === 'Ja' && g.qSponsor === 'Nein', JSON.stringify({ a: g.qAuth, s: g.qSponsor }));
  check('[de] stops at the German criminal-record question', r.state === 'needs-you' && /verurteilt|criminal|convict/i.test(r.reason + JSON.stringify(r.flags)), r.reason);

  // 5. An account made earlier on another tenant with a different password
  // (by you, or another tool): Create Account says it exists, sign-in says
  // the password is wrong, and "Forgot your password?" with the reset
  // email from Gmail sets your saved password, then signs in.
  const OLD = await ctx.newPage();
  OLD.on('pageerror', (er) => errors.push(er.message));
  await OLD.goto(OLD_JOB_URL);
  await OLD.waitForSelector('[data-automation-id="jobPostingDescription"]');
  await OLD.evaluate((email) => localStorage.setItem('accounts', JSON.stringify({ [email]: 'Other!Pass99' })), PROFILE.email);
  await ext.evaluate((host) => {
    // Gmail, stood in for: the reset email holds the tenant's own reset link.
    window.MailboxCodes = {
      isOn: async () => true,
      find: async ({ purpose }) => {
        if (purpose !== 'reset') return { ok: false, reason: 'not-yet' };
        const [tab] = await chrome.tabs.query({ url: 'https://' + host + '/*' });
        const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => localStorage.getItem('resetToken') });
        const tok = res && res.result;
        return tok ? { ok: true, link: 'https://' + host + '/en-US/External/passwordreset?start=auth&resetToken=' + tok } : { ok: false, reason: 'not-yet' };
      },
    };
  }, OLD_HOST);
  r = await apply(OLD_HOST, OLD_JOB_URL);
  console.log('run 5 (existing account, other password):', r.state, '|', r.reason, '\n  steps:', r.steps.map((s) => s.kind + ':' + s.state + (s.did ? '(' + s.did + ')' : '')).join(' > '));
  const oldAccounts = await OLD.evaluate(() => localStorage.getItem('accounts') || '');
  check('existing account with another password: Forgot password is used', r.steps.some((s) => s.did === 'forgot-password') && r.steps.some((s) => s.did === 'reset-password'), JSON.stringify(r.steps.map((s) => s.did)));
  check('...the tenant password is now your saved one', /Str0ng!Pass#1/.test(oldAccounts), oldAccounts);
  const choice = await OLD.evaluate(() => localStorage.getItem('startChoice') || '');
  check('a start dialog with plain links: Apply Manually, never Use My Last Application or Autofill with Resume', choice === 'manual', choice);
  check('...and the application goes through to Submit', r.state === 'submitted' && (await mockOf(OLD)).route === 'submitted'
    && r.steps.filter((s) => s.did === 'sign-in').length >= 2, r.state + ' / ' + r.reason);

  if (errors.length) console.log('page errors:', errors.slice(0, 5).join(' / '));
  await ctx.close();
  const failed = results.filter((x) => !x).length;
  console.log('\n' + (results.length - failed) + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('RUN FAILED', e); process.exit(1); });
