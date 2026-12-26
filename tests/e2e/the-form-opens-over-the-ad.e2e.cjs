// THE FORM OPENS OVER THE AD (Huawei on Teamtailor, 25 Dec 2026, live): the ad
// mentions a CV, so the page tailors on its own; Apply then draws the form on
// the same page, with no new address. Both boxes stayed empty. The files now go
// in when the form appears, the letter as text when there is only a text box,
// and nothing is pressed.
const { chromium } = require('playwright-core'); const fs = require('fs'), os = require('os'), path = require('path');
let failed = 0; const check = (n, ok, d) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + d)); };
const EXT = path.resolve(__dirname, '..', '..');
const URL_ = 'https://acme.teamtailor.com/jobs/8181244-senior-software-engineer';
const JD = 'We need a Senior Software Engineer with Python, AWS, Kubernetes and SQL. You will design services, review code and mentor engineers. Requirements: 5 years of Python, REST APIs, CI/CD and cloud platforms. '.repeat(6);
const PAGE = '<!doctype html><title>Senior Software Engineer</title><script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'JobPosting', title: 'Senior Software Engineer', description: JD, hiringOrganization: { name: 'Acme' } })
  + '</script><nav><span>Upload your CV</span></nav><h2>Senior Software Engineer</h2><a role="button" href="#" onclick="window.__applied=true;return false">Apply</a><div>' + JD + '</div>';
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
  const banner = (pg) => pg.evaluate(() => { const b = document.querySelector('#ats-auto-banner'); const m = b && b.shadowRoot && b.shadowRoot.querySelector('.m'); return m ? m.textContent : ''; });
  const p = await ctx.newPage(); await p.goto(URL_);
  let ready = false, last = '';
  for (let i = 0; i < 200 && !ready; i++) { await p.waitForTimeout(250); last = await banner(p) || last; ready = /tailored CV and cover letter are ready/.test(last); }
  check('the ad is tailored and says to press Apply', ready, last);
  await p.waitForTimeout(4000);
  check('nothing is flagged while there is no form', !/not attached/i.test(await banner(p)), await banner(p));
  await p.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<aside><form><label for="r">CV</label><input type="file" id="r" name="candidate[resume]"><label for="c">Cover letter</label><textarea id="c" name="candidate[job_applications_attributes][0][cover_letter]"></textarea><button type="submit" onclick="window.__sent=true;return false">Submit application</button></form></aside>'); });
  let got = ['', ''];
  for (let i = 0; i < 40 && !(got[0] && got[1]); i++) { await p.waitForTimeout(500); got = await p.evaluate(() => [((document.getElementById('r').files || [])[0] || {}).name || '', document.getElementById('c').value]); }
  check('the CV goes into the form that Apply opened', /CV\.pdf$/.test(got[0]), JSON.stringify(got[0]));
  check('the letter goes into its text box, from the greeting', /^Dear /.test(got[1]), JSON.stringify(got[1].slice(0, 60)));
  await p.waitForTimeout(2500);
  check('the banner says so', /attached/.test(await banner(p)) && !/not attached/i.test(await banner(p)), await banner(p));
  check('made once, nothing sent', calls === 1 && !(await p.evaluate(() => window.__sent)), calls + ' calls');
  await ctx.close(); console.log(failed ? failed + ' failed' : 'all passed'); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
