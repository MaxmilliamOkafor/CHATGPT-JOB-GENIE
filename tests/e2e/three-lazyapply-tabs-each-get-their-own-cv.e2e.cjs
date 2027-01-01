// MAX'S RUN OF 31 DEC 2026: 426 jobs in three LazyApply tabs. All 7 Workday
// applications and 242 on Ashby went out with the general CV. On Workday the
// request for a CV was heard by another tab's hidden Job Genie page, which
// says nothing, and that was taken for "queued"; on Ashby the page script did
// not load. Here two Workday applications and an Ashby one are filled at the
// same time, with another Job Genie page open. Each must get the CV and letter
// made for its own job, and the next job in the same tab never the last one's.
//   NODE_PATH=<dir with playwright-core, react, react-dom> node tests/e2e/three-lazyapply-tabs-each-get-their-own-cv.e2e.cjs
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';   // the job feeds are read by the service worker
const { chromium } = require('playwright-core');
const fs = require('fs'), os = require('os'), path = require('path');
const EXT = process.env.EXT || path.resolve(__dirname, '..', '..');
const umd = (pkg, file) => fs.readFileSync(path.join(path.dirname(require.resolve(pkg + '/package.json')), 'umd', file));
const react = umd('react', 'react.development.js'), reactDom = umd('react-dom', 'react-dom.development.js');
const mock = fs.readFileSync(path.join(__dirname, 'mock-workday.js'));
let failed = 0;
const check = (n, ok, d) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '\n        ' + d)); };
const JD = (role) => ('We need a ' + role + ' with Python, AWS, Kubernetes and SQL. You will design services, review code and mentor engineers. Requirements: 5 years of Python, REST APIs, CI/CD and cloud platforms. ').repeat(6);
const WD = { acme: 'Platform Engineer', globo: 'Security Analyst' };
const wdUrl = (c) => 'https://' + c + '.wd5.myworkdayjobs.com/en-US/External/job/London/' + WD[c].replace(/ /g, '-') + '_R-12345/apply/applyManually';
const ASH = { one: ['f4296e0a-6686-4e5f-97d8-5090a3744963', 'Data Engineer'], two: ['98cb0b19-a0a0-4e92-a4d1-943a7df8a895', 'Risk Specialist'] };
const ashUrl = (k) => 'https://jobs.ashbyhq.com/initech/' + ASH[k][0];
// Ashby as it is (1 Jan 2027): the ad's data on both addresses, the form drawn
// in place, "Autofill from resume" first, which empties the form.
const ashPage = (k) => '<!doctype html><title>' + ASH[k][1] + ' @ Initech</title><script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org/', '@type': 'JobPosting', title: ASH[k][1], description: JD(ASH[k][1]), hiringOrganization: { '@type': 'Organization', name: 'Initech' } })
  + '</script><h1 class="ashby-job-posting-heading">' + ASH[k][1] + '</h1><div id="b"></div><script>window.__auto=0;window.__in="";'
  + 'const form=()=>{history.pushState({}, "", "/initech/' + ASH[k][0] + '/application");document.getElementById("b").innerHTML=\'<div class="ashby-application-form-autofill-input-root"><div>Autofill from resume</div><div>Upload your resume here to autofill key application fields.<input type="file" id="auto"></div></div><div class="f"><label for="n">Name</label><input id="n"></div><div class="ashby-application-form-input-file"><label for="_systemfield_resume">Resume</label><div><button type="button">Upload File</button><span id="shown"></span><input type="file" id="_systemfield_resume" style="display:none"></div></div><button id="go">Submit Application</button>\';'
  + 'auto.onchange=()=>{if(auto.files.length)window.__auto++};_systemfield_resume.onchange=()=>{const f=_systemfield_resume.files[0];if(f){window.__in=f.name;shown.textContent=f.name}}};'
  + 'if(/application$/.test(location.pathname))form();else document.getElementById("b").innerHTML=\'<div class="ashby-job-posting-description">' + JD(ASH[k][1]) + '</div><a id="apply" href="#">Apply for this Job</a>\',apply.onclick=(e)=>{e.preventDefault();form()};</script>';
const profile = { user_id: 'u1', first_name: 'Jane', last_name: 'Doe', email: 'jane@example.com', phone: '+44 7700 900123', city: 'London', country: 'United Kingdom', skills: ['Python', 'AWS'], education: [], certifications: [],
  professional_experience: [{ company: 'Globex', title: 'Software Engineer', start_date: '2021-03', end_date: 'Present', bullets: ['Built Python services on AWS handling 2M requests a day.'] }] };
const CV = 'Jane Doe\nLondon | jane@example.com\n\nPROFESSIONAL SUMMARY\nSoftware Engineer with 5+ years of experience at Globex.\n\nPROFESSIONAL EXPERIENCE\nGlobex \tMarch 2021 - Present\nSoftware Engineer \tLondon\n•  Built Python services on AWS handling 2M requests a day.\n\nTECHNICAL SKILLS\nProgramming: Python, SQL\nCloud: AWS, Kubernetes';
const CL = 'Jane Doe\n\nDear Hiring Team,\n\nI am applying for this role. At Globex, I built Python services on AWS handling 2M requests a day.\n\nKind regards,\n\nJane Doe';

(async () => {
  let calls = 0;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-3t-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'] });
  await ctx.route(/^https?:/, async (route) => {
    const u = new URL(route.request().url()), j = (b) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(b) });
    if (/myworkdayjobs/.test(u.hostname)) {
      const c = u.hostname.split('.')[0];
      if (u.pathname === '/__mock/react.js') return route.fulfill({ body: react, contentType: 'text/javascript' });
      if (u.pathname === '/__mock/react-dom.js') return route.fulfill({ body: reactDom, contentType: 'text/javascript' });
      if (u.pathname === '/__mock/app.js') return route.fulfill({ body: mock.toString('utf8').replace(/Senior Software Engineer/g, WD[c]), contentType: 'text/javascript' });
      if (u.pathname.startsWith('/wday/cxs/')) return j({ jobPostingInfo: { title: WD[c], jobDescription: '<p>' + JD(WD[c]) + '</p>', location: 'London', jobReqId: 'R-12345' }, hiringOrganization: { name: c[0].toUpperCase() + c.slice(1) } });
      if (/\.(ico|png|svg)$/.test(u.pathname)) return route.fulfill({ status: 404, body: '' });
      if (/\/login$/.test(u.pathname)) return route.fulfill({ contentType: 'text/html', body: '<title>Workday</title><div data-automation-id="signInContent">Sign In</div>' });
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head><meta charset="utf-8"><title>' + WD[c] + '</title></head><body><div id="root"></div><script src="/__mock/react.js"></script><script src="/__mock/react-dom.js"></script><script src="/__mock/app.js"></script></body></html>' });
    }
    if (u.hostname === 'jobs.ashbyhq.com') return route.fulfill({ contentType: 'text/html', body: ashPage(u.pathname.includes(ASH.one[0]) ? 'one' : 'two') });
    if (!/supabase\.co/.test(u.hostname)) return route.abort();
    if (/tailor-application/.test(u.pathname)) { calls++; await new Promise((z) => setTimeout(z, 4000)); return j({ tailoredResume: CV, tailoredCoverLetter: CL, matchScore: 80, resumeGenerationStatus: 'ok', coverLetterGenerationStatus: 'ok' }); }
    if (/extract-keywords-ai/.test(u.pathname)) return j({ all: ['Python', 'AWS', 'Kubernetes', 'SQL', 'REST APIs'], highPriority: ['Python', 'AWS'], mediumPriority: ['SQL'], lowPriority: [] });
    return j(/rest\/v1\/profiles/.test(u.pathname) ? [profile] : /rest\/v1\//.test(u.pathname) ? [] : {});
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const id = sw.url().split('/')[2];
  const pop = await ctx.newPage();
  await pop.goto('chrome-extension://' + id + '/popup.html');
  await pop.evaluate((p) => chrome.storage.local.set({ autoTriggerEnabled: true, ats_session: { access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u1', email: p.email } }, ats_profile: p, followup_enabled: false, jg_auto_submit: false }), profile);
  await pop.close();
  // Another Job Genie page, working on something else: it hears every request and says nothing.
  const other = await ctx.newPage();
  await other.goto('chrome-extension://' + id + '/audit.html');
  await other.evaluate(() => { chrome.runtime.onMessage.addListener(() => false); });

  // LazyApply: its mark from the first moment, its general CV at the upload box.
  const lazy = async (page) => page.addInitScript(() => {
    const beat = () => document.documentElement && document.documentElement.setAttribute('data-lazyapply-run', String(Date.now()));
    document.addEventListener('DOMContentLoaded', beat); setInterval(beat, 1000);
    window.__passed = 0;
    document.addEventListener('click', (e) => { if (e.target.closest('[data-automation-id="pageFooterNextButton"]')) window.__passed++; });
    window.__put = (sel) => { const i = document.querySelector(sel); const dt = new DataTransfer(); dt.items.add(new File(['%PDF-1.4'], 'Jane_Doe_CV.pdf', { type: 'application/pdf' })); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })); };
    window.__mark = () => /^working/.test(document.documentElement.getAttribute('data-jobgenie-tailor') || '');
  });
  const seen = (page) => { const logs = []; page.on('console', (m) => { const t = m.text(); if (/ATS Tailor|Job Genie/.test(t)) logs.push(t.slice(0, 160)); }); return logs; };
  const workday = async (c) => {
    const page = await ctx.newPage(), logs = seen(page); await lazy(page);
    // The ad for two seconds, the form, the sign-in page, then the form again.
    await page.goto(wdUrl(c).replace('/apply/applyManually', '')); await page.waitForTimeout(1500);
    await page.goto(wdUrl(c) + '?start=wizard&step=0'); await page.waitForTimeout(2500);
    await page.goto('https://' + c + '.wd5.myworkdayjobs.com/en-US/External/login?redirect=%2Fx'); await page.waitForTimeout(2500);
    await page.goto(wdUrl(c) + '?start=wizard&step=1');
    await page.waitForSelector('[data-automation-id="formField-resumeAttachments"]');
    await page.evaluate(() => window.__put('[data-automation-id="formField-resumeAttachments"] input[type="file"]'));
    await page.waitForTimeout(2500);
    await page.evaluate(() => document.querySelector('[data-automation-id="pageFooterNextButton"]').click());
    const t0 = Date.now(); let files = [];
    while (Date.now() - t0 < 90000) { files = await page.evaluate(() => window.__mock.files.slice()).catch(() => []); if (await page.evaluate(() => window.__passed)) break; await page.waitForTimeout(400); }
    return { files, logs, took: Date.now() - t0 };
  };
  const ashby = async (k, page) => {
    const logs = seen(page);
    await page.goto(ashUrl(k)); await page.waitForTimeout(1800);
    await page.evaluate(() => document.getElementById('apply').click()); await page.waitForTimeout(700);
    await page.evaluate(() => window.__put('#_systemfield_resume'));
    const early = await page.evaluate(() => window.__mark());
    // LazyApply's Submit: ten seconds later, and only once the mark is down.
    await page.waitForTimeout(10000);
    const t0 = Date.now(); while (Date.now() - t0 < 90000 && await page.evaluate(() => window.__mark())) await page.waitForTimeout(400);
    return Object.assign({ logs, early }, await page.evaluate(() => ({ cv: window.__in, auto: window.__auto })));
  };
  const ash = await ctx.newPage(); await lazy(ash);
  const [a, g, d] = await Promise.all([workday('acme'), workday('globo'), ashby('one', ash)]);
  const has = (r, role) => r.files.some((f) => new RegExp(role.replace(/ /g, '_') + '.*CV', 'i').test(f));
  for (const [r, c, o] of [[a, 'acme', 'globo'], [g, 'globo', 'acme']]) {
    check('Workday, ' + WD[c] + ': the CV made for it is on the form when Save and Continue goes', has(r, WD[c]), JSON.stringify(r.files) + '\n        ' + r.logs.slice(-8).join('\n        '));
    check('...LazyApply\'s general CV is off', !r.files.includes('Jane_Doe_CV.pdf'), JSON.stringify(r.files));
    check('...and nothing made for the other tab\'s job', !has(r, WD[o]), JSON.stringify(r.files));
  }
  check('Ashby: LazyApply\'s Submit is told to wait', d.early, d.logs.slice(-6).join(' | '));
  check('Ashby: the CV made for it is in the Resume box', /Data_Engineer.*CV/i.test(d.cv), d.cv + ' | ' + d.logs.slice(-8).join(' | '));
  check('Ashby: nothing goes into "Autofill from resume"', d.auto === 0, String(d.auto));
  // The next job in the same tab, straight after.
  const n = await ashby('two', ash);
  check('the next job in that tab gets its own CV', /Risk_Specialist.*CV/i.test(n.cv), n.cv + ' | ' + n.logs.slice(-8).join(' | '));
  await ash.waitForTimeout(5000);
  check('...and it stays its own', /Risk_Specialist.*CV/i.test(await ash.evaluate(() => window.__in)), await ash.evaluate(() => window.__in));
  check('no job is tailored over and over', calls <= 5, calls + ' for 4 jobs');
  for (const r of [a, g]) check('each file once on Workday', new Set(r.files).size === r.files.length, JSON.stringify(r.files));
  await ctx.close();
  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
