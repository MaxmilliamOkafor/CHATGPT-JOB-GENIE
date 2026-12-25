// A WORKDAY AD OPENED WITH THE POPUP OPEN (25 Dec 2026, found recording a
// real one): the page asks for the job twice, 28 ms apart.
//  - the banner says "Tailoring for …" and never "did not finish";
//  - the button says "Tailoring…" until the files exist;
//  - with "Apply straight after tailoring" off, Apply is not pressed.
const { chromium } = require('playwright-core'); const fs = require('fs'), os = require('os'), path = require('path');
let failed = 0; const check = (n, ok, d) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + d)); };
const EXT = path.resolve(__dirname, '..', '..');
const URL_ = 'https://acme.wd5.myworkdayjobs.com/en-US/External/job/London/Senior-Software-Engineer_R-12345';
const JD = 'We need a Senior Software Engineer with Python, AWS, Kubernetes and SQL. You will design services, review code and mentor engineers. Requirements: 5 years of Python, REST APIs, CI/CD and cloud platforms. '.repeat(6);
const PAGE = '<!doctype html><title>Senior Software Engineer</title><script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'JobPosting', title: 'Senior Software Engineer', description: JD, hiringOrganization: { name: 'Acme' } })
  + '</script><h2 data-automation-id="jobPostingHeader">Senior Software Engineer</h2><a data-automation-id="adventureButton" role="button" href="#" onclick="window.__applied=true;return false">Apply</a><div data-automation-id="jobPostingDescription">' + JD + '</div>';
const profile = { user_id: 'u1', first_name: 'Jane', last_name: 'Doe', email: 'jane@example.com', phone: '+44 7700 900123', city: 'London', country: 'United Kingdom', skills: ['Python', 'AWS'], education: [], certifications: [],
  professional_experience: [{ company: 'Globex', title: 'Software Engineer', start_date: '2021-03', end_date: 'Present', bullets: ['Built Python services on AWS handling 2M requests a day.'] }] };
const CV = 'Jane Doe\nLondon | jane@example.com\n\nPROFESSIONAL SUMMARY\nSoftware Engineer with 5+ years of experience at Globex.\n\nPROFESSIONAL EXPERIENCE\nGlobex \tMarch 2021 - Present\nSoftware Engineer \tLondon\n•  Built Python services on AWS handling 2M requests a day.\n\nTECHNICAL SKILLS\nProgramming: Python, SQL\nCloud: AWS, Kubernetes';
const CL = 'Jane Doe\n\nDear Hiring Team,\n\nI am applying for this role. At Globex, I built Python services on AWS handling 2M requests a day.\n\nKind regards,\n\nJane Doe';
(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-wad-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'] });
  await ctx.route(/^https?:/, async (r) => {
    const u = r.request().url(), j = (b) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(b) });
    if (u.startsWith(URL_)) return r.fulfill({ contentType: 'text/html', body: PAGE });
    if (!/supabase\.co/.test(u)) return r.abort();
    if (/tailor-application/.test(u)) { await new Promise((z) => setTimeout(z, 3000)); return j({ tailoredResume: CV, tailoredCoverLetter: CL, matchScore: 80, resumeGenerationStatus: 'ok', coverLetterGenerationStatus: 'ok' }); }
    if (/extract-keywords-ai/.test(u)) return j({ all: ['Python', 'AWS', 'Kubernetes', 'SQL', 'REST APIs'], highPriority: ['Python', 'AWS'], mediumPriority: ['SQL'], lowPriority: [] });
    return j(/rest\/v1\/profiles/.test(u) ? [profile] : /rest\/v1\//.test(u) ? [] : {});
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const pop = await ctx.newPage();
  await pop.goto('chrome-extension://' + sw.url().split('/')[2] + '/popup.html');
  await pop.evaluate((p) => chrome.storage.local.set({ ats_session: { access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u1', email: p.email } }, ats_profile: p, followup_enabled: false, jg_auto_submit: false, jg_apply_after_tailor: false }), profile);
  await pop.reload(); await pop.waitForFunction(() => window.atsTailor); await pop.waitForTimeout(1200);
  const p = await ctx.newPage(); await p.goto(URL_);
  const said = [], btn = [];
  let ready = false;
  for (let i = 0; i < 160 && !ready; i++) {
    await p.waitForTimeout(250);
    const t = await p.evaluate(() => { const b = document.querySelector('#ats-auto-banner'); const m = b && b.shadowRoot && b.shadowRoot.querySelector('.m'); return m ? m.textContent : ''; });
    if (t && t !== said[said.length - 1]) said.push(t);
    const s = await pop.evaluate(() => ({ t: document.querySelector('#tailorBtn .btn-text').textContent, run: !!window.atsTailor._tailoringInProgress }));
    if (s.run) btn.push(s.t);
    ready = said.some((x) => /tailored CV and cover letter are ready/.test(x)) && !s.run;
  }
  await p.waitForTimeout(3000);
  check('the banner says it is tailoring this job, then that the files are ready', said.some((x) => /^Tailoring for Senior Software Engineer/.test(x)) && ready, JSON.stringify(said));
  check('...and never that it failed', !said.some((x) => /did not finish|failed/i.test(x)), JSON.stringify(said));
  check('the button says "Tailoring…" the whole time', btn.length > 5 && btn.filter((x) => x !== 'Tailoring…').length <= 1, JSON.stringify([...new Set(btn)]));
  check('Apply is not pressed when "Apply straight after tailoring" is off', !(await p.evaluate(() => window.__applied)), 'pressed');
  await ctx.close(); console.log(failed ? failed + ' failed' : 'all passed'); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
