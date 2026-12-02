// A JOB SWITCH MID-TAILORING NEVER ATTACHES THE OLD JOB'S FILES, in the
// real extension (13 Nov). A Greenhouse page starts tailoring for one job
// (Data Analyst), then moves to another job (Platform Engineer) without a
// page load while the first CV is still being made. The first job's files
// must never reach the form, and the second job must be tailored and
// attached on its own, quickly. Nothing holds the submit button: another
// autofill tool can carry on while this happens.
//   NODE_PATH=<dir with playwright-core> node tests/e2e/job-switch-mid-tailoring.e2e.cjs
const { chromium } = require('playwright-core'); const fs = require('fs'), os = require('os'), path = require('path');
let failed = 0; const check = (n, ok, d) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + d)); };
const EXT = path.resolve(__dirname, '..', '..');
const SB = 'https://wntpldomgjutwufphnpg.supabase.co';

const page = (title) => '<!doctype html><html><head><title>Job Application for ' + title + ' at Acme</title></head><body>'
  + '<h1 id="t">' + title + '</h1><p>Acme is hiring a ' + title + ' in Dublin. Upload your resume and cover letter.</p>'
  + '<form id="application-form"><label for="resume">Resume/CV</label><input id="resume" name="resume" type="file">'
  + '<label for="cover_letter">Cover Letter</label><input id="cover_letter" name="cover_letter" type="file">'
  + '<button type="submit">Submit application</button></form></body></html>';
const profile = { user_id: 'u1', first_name: 'Max', last_name: 'Okafor', email: 'max@example.com', phone: '+353 87 000 0000', city: 'Dublin', country: 'Ireland',
  professional_experience: [{ company: 'Citigroup', title: 'Data Analyst', bullets: ['Built Power BI dashboards.'] }], skills: ['SQL'], education: [], certifications: [] };
const docs = (title) => ({
  tailoredResume: 'Max Okafor\n' + title + '\nDublin, Ireland | max@example.com\n\nPROFESSIONAL EXPERIENCE\nCitigroup \tAugust 2017 - March 2021\nData Analyst \tLondon, United Kingdom\n•  Built Power BI dashboards for finance.\n\nTECHNICAL SKILLS\nData: SQL\n',
  tailoredCoverLetter: 'Max Okafor\n\nDear Hiring Team,\n\nI am applying for the ' + title + ' role at Acme. At Citigroup, I built Power BI dashboards for finance.\n\nKind regards,\n\nMax Okafor',
  matchScore: 80, resumeGenerationStatus: 'ok', coverLetterGenerationStatus: 'ok',
});

(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-switch-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'],
  });
  const asked = [];
  await ctx.route(SB + '/**', async (r) => {
    const u = r.request().url();
    if (/\/functions\/v1\/tailor-application/.test(u)) {
      const body = JSON.parse(r.request().postData() || '{}');
      asked.push({ title: body.jobTitle, at: Date.now() });
      // The first job's CV is slow, so the switch lands mid-tailoring.
      await new Promise((res) => setTimeout(res, /Data Analyst/.test(body.jobTitle || '') ? 7000 : 1500));
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify(docs(body.jobTitle || 'Role')) });
    }
    if (/\/rest\/v1\/profiles/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify([profile]) });
    if (/\/rest\/v1\//.test(u)) return r.fulfill({ contentType: 'application/json', body: '[]' });
    return r.fulfill({ contentType: 'application/json', body: '{}' });
  });
  await ctx.route('https://job-boards.greenhouse.io/acme/jobs/1111111*', (r) => r.fulfill({ contentType: 'text/html', body: page('Data Analyst') }));
  await ctx.route('https://job-boards.greenhouse.io/acme/jobs/2222222*', (r) => r.fulfill({ contentType: 'text/html', body: page('Platform Engineer') }));

  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const id = sw.url().split('/')[2];
  const ext = await ctx.newPage();
  await ext.goto('chrome-extension://' + id + '/popup.html');
  await ext.evaluate(async () => chrome.storage.local.set({
    ats_session: { access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u1', email: 'max@example.com' } },
    autofill_enabled: true, followup_enabled: false,
  }));

  const job = await ctx.newPage();
  await job.goto('https://job-boards.greenhouse.io/acme/jobs/1111111');
  // Every file name that ever lands on the form, as the page sees it.
  await job.evaluate(() => {
    window.__seen = [];
    setInterval(() => {
      for (const i of document.querySelectorAll('input[type=file]')) for (const f of i.files || []) if (!window.__seen.includes(f.name)) window.__seen.push(f.name);
    }, 50);
  });

  // Wait for the first job's tailoring to start, then switch jobs the way
  // a single-page board does: a new address and a new form, no page load.
  for (let i = 0; i < 60 && !asked.some((a) => /Data Analyst/.test(a.title || '')); i++) await job.waitForTimeout(250);
  check('tailoring starts for the first job', asked.some((a) => /Data Analyst/.test(a.title || '')), JSON.stringify(asked));
  const switchedAt = Date.now();
  await job.evaluate(() => {
    history.pushState({}, '', '/acme/jobs/2222222');
    document.title = 'Job Application for Platform Engineer at Acme';
    document.getElementById('t').textContent = 'Platform Engineer';
    document.querySelector('p').textContent = 'Acme is hiring a Platform Engineer in Dublin. Upload your resume and cover letter.';
    const form = document.getElementById('application-form');
    form.innerHTML = '<label for="resume">Resume/CV</label><input id="resume" name="resume" type="file">'
      + '<label for="cover_letter">Cover Letter</label><input id="cover_letter" name="cover_letter" type="file">'
      + '<button type="submit">Submit application</button>';
  });

  // Long enough for the first job's slow CV to come back and be dropped,
  // and for the second job's to be made and attached.
  for (let i = 0; i < 80; i++) {
    const seen = await job.evaluate(() => window.__seen.slice());
    if (seen.some((n) => /Platform_Engineer/i.test(n)) && Date.now() - switchedAt > 9000) break;
    await job.waitForTimeout(250);
  }
  const seen = await job.evaluate(() => window.__seen.slice());
  const second = asked.find((a) => /Platform Engineer/.test(a.title || ''));
  check('the new job is tailored straight away', !!second && second.at - switchedAt < 5000, JSON.stringify(asked.map((a) => [a.title, a.at - switchedAt])));
  check('the new job\'s CV is attached', seen.some((n) => /Platform_Engineer.*CV/i.test(n)), JSON.stringify(seen));
  check('the first job\'s files never reach the form', !seen.some((n) => /Data_Analyst/i.test(n)), JSON.stringify(seen));
  // Nothing holds the button: a submit click goes through at once.
  const submitted = await job.evaluate(() => new Promise((res) => {
    const f = document.getElementById('application-form');
    f.addEventListener('submit', (e) => { e.preventDefault(); res(true); }, { once: true });
    document.querySelector('button[type=submit]').click();
    setTimeout(() => res(false), 1000);
  }));
  check('the submit button is never held', submitted, 'submit did not fire');

  await ctx.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
