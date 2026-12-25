// ANY JOB SITE'S AD WITH NO FORM ON IT, POPUP CLOSED (25 Dec 2026): tailored
// out of sight like a Workday ad, never applied to; when Apply brings the form
// onto the page, the files already made go in and nothing is made twice.
const { chromium } = require('playwright-core'); const fs = require('fs'), os = require('os'), path = require('path');
let failed = 0; const check = (n, ok, d) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + d)); };
const EXT = path.resolve(__dirname, '..', '..');
const URL_ = 'https://jobs.smartrecruiters.com/Acme/743999-senior-software-engineer';
const JD = 'We need a Senior Software Engineer with Python, AWS, Kubernetes and SQL. You will design services, review code and mentor engineers. Requirements: 5 years of Python, REST APIs, CI/CD and cloud platforms. '.repeat(6);
const PAGE = '<!doctype html><title>Senior Software Engineer</title><script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'JobPosting', title: 'Senior Software Engineer', description: JD, hiringOrganization: { name: 'Acme' } })
  + '</script><h2>Senior Software Engineer</h2><a role="button" href="#" onclick="window.__applied=true;return false">Apply</a><div>' + JD + '</div>';
const profile = { user_id: 'u1', first_name: 'Jane', last_name: 'Doe', email: 'jane@example.com', phone: '+44 7700 900123', city: 'London', country: 'United Kingdom', skills: ['Python', 'AWS'], education: [], certifications: [],
  professional_experience: [{ company: 'Globex', title: 'Software Engineer', start_date: '2021-03', end_date: 'Present', bullets: ['Built Python services on AWS handling 2M requests a day.'] }] };
const CV = 'Jane Doe\nLondon | jane@example.com\n\nPROFESSIONAL SUMMARY\nSoftware Engineer with 5+ years of experience at Globex.\n\nPROFESSIONAL EXPERIENCE\nGlobex \tMarch 2021 - Present\nSoftware Engineer \tLondon\n•  Built Python services on AWS handling 2M requests a day.\n\nTECHNICAL SKILLS\nProgramming: Python, SQL\nCloud: AWS, Kubernetes';
const CL = 'Jane Doe\n\nDear Hiring Team,\n\nI am applying for this role. At Globex, I built Python services on AWS handling 2M requests a day.\n\nKind regards,\n\nJane Doe';
(async () => {
  let calls = 0;
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-aac-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'] });
  await ctx.route(/^https?:/, async (r) => {
    const u = r.request().url(), j = (b) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(b) });
    if (u.startsWith(URL_)) return r.fulfill({ contentType: 'text/html', body: PAGE });
    if (!/supabase\.co/.test(u)) return r.abort();
    if (/tailor-application/.test(u)) { calls++; await new Promise((z) => setTimeout(z, 3000)); return j({ tailoredResume: CV, tailoredCoverLetter: CL, matchScore: 80, resumeGenerationStatus: 'ok', coverLetterGenerationStatus: 'ok' }); }
    if (/extract-keywords-ai/.test(u)) return j({ all: ['Python', 'AWS', 'Kubernetes', 'SQL', 'REST APIs'], highPriority: ['Python', 'AWS'], mediumPriority: ['SQL'], lowPriority: [] });
    return j(/rest\/v1\/profiles/.test(u) ? [profile] : /rest\/v1\//.test(u) ? [] : {});
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const pop = await ctx.newPage();
  await pop.goto('chrome-extension://' + sw.url().split('/')[2] + '/popup.html');
  await pop.evaluate((p) => chrome.storage.local.set({ ats_session: { access_token: 'tok', refresh_token: 'r', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u1', email: p.email } }, ats_profile: p, followup_enabled: false }), profile);
  await pop.close();
  const id = sw.url().split('/')[2];
  const runners = () => sw.evaluate(async (u) => (await chrome.tabs.query({ url: u + '*' })).filter((t) => /tailorTab=/.test(t.url || t.pendingUrl || '')).length, 'chrome-extension://' + id + '/popup.html');
  const banner = (pg) => pg.evaluate(() => { const b = document.querySelector('#ats-auto-banner'); const m = b && b.shadowRoot && b.shadowRoot.querySelector('.m'); return m ? m.textContent : ''; });
  const p = await ctx.newPage(); await p.goto(URL_);
  const said = []; let ready = false, btn = '', most = 0;
  for (let i = 0; i < 160 && !ready; i++) {
    await p.waitForTimeout(250);
    const t = await banner(p); if (t && t !== said[said.length - 1]) said.push(t);
    const n = await runners(); most = Math.max(most, n);
    if (n && !btn) {
      // The popup, opened by you while it works (as a page here, so it is
      // told which tab is in front).
      const q = await ctx.newPage();
      const jobTab = await sw.evaluate(async (u) => (await chrome.tabs.query({ url: u + '*' }))[0].id, URL_);
      await q.addInitScript((tab) => { const o = chrome.tabs.query.bind(chrome.tabs); chrome.tabs.query = (i, cb) => { if (i && i.active) { const r = chrome.tabs.get(tab).then((x) => [x]); if (cb) { r.then(cb); return; } return r; } return cb ? o(i, cb) : o(i); }; }, jobTab);
      await q.goto('chrome-extension://' + id + '/popup.html');
      await q.waitForFunction(() => /Tailoring/.test(document.querySelector('#tailorBtn .btn-text').textContent), null, { timeout: 8000 }).catch(() => {});
      await q.waitForTimeout(1500);
      btn = await q.evaluate(() => document.querySelector('#tailorBtn .btn-text').textContent + '|' + document.getElementById('tailorBtn').disabled);
      await q.close();
    }
    ready = /tailored CV and cover letter are ready/.test(t);
  }
  await p.waitForTimeout(7000);
  check('the banner says it is tailoring this job, then that the files are ready', said.some((x) => /^Tailoring for Senior Software Engineer/.test(x)) && ready, JSON.stringify(said));
  check('...and never "Not tailored yet" or that it failed', !said.some((x) => /Not tailored|did not finish|failed/i.test(x)), JSON.stringify(said));
  check('the popup opened meanwhile says "Tailoring…"', btn === 'Tailoring…|true', btn);
  check('one run only', calls === 1 && most === 1, calls + ' calls, ' + most + ' pages');
  check('Apply is not pressed, with apply and submit both on', !(await p.evaluate(() => window.__applied)) && p.url().startsWith(URL_), 'pressed');
  check('the hidden page is closed again', (await runners()) === 0, String(await runners()));
  const kept = await sw.evaluate(async () => { const s = await chrome.storage.local.get(null); return JSON.stringify(Object.keys(s)); });
  check('the files are kept for this job', /ats_lastGeneratedDocuments/.test(kept), kept);
  await p.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<form><label for="r">Resume/CV</label><input type="file" id="r" name="resume"><label for="c">Cover letter</label><input type="file" id="c" name="cover_letter"><button type="submit" onclick="window.__sent=true;return false">Submit</button></form>'); });
  let files = []; for (let i = 0; i < 60 && files.filter(Boolean).length < 2; i++) { await p.waitForTimeout(500); files = await p.evaluate(() => ['r', 'c'].map((x) => { const e = document.getElementById(x); return e && e.files[0] ? e.files[0].name : ''; })); }
  check('the form that Apply brings gets the files already made', /CV\.pdf$/.test(files[0]) && /Cover_Letter\.pdf$/.test(files[1]), JSON.stringify(files));
  check('...and nothing is tailored twice or sent', calls === 1 && !(await p.evaluate(() => window.__sent)), calls + ' calls');
  await ctx.close(); console.log(failed ? failed + ' failed' : 'all passed'); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
