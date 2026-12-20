// A GREENHOUSE FORM EMBEDDED IN AN EMPLOYER'S CAREERS PAGE IS FILLED
// (Jump Trading, 20 Dec 2026). The tab was www.jumptrading.com/hr/job?
// gh_jid=8236517; the form inside it was job-boards.greenhouse.io/embed/
// job_app?for=jumptrading&validityToken=...&token=8236517. Job Genie
// tailored from the form, then took letters of the one-time validityToken
// for the job number, decided the tab showed another job ("Not attached:
// these files were tailored for Lead Data Analyst. Tailor this job first")
// and never filled the form. Here the same page is rebuilt offline: the
// form must be filled, the files are judged to be for this job, another
// job's careers page is still refused, and Submit is never pressed.
//   NODE_PATH=<dir with playwright-core> node tests/e2e/an-embedded-greenhouse-form-is-filled.e2e.cjs
const { chromium } = require('playwright-core'); const fs = require('fs'), os = require('os'), path = require('path');
let failed = 0; const check = (n, ok, d) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + d)); };
const EXT = path.resolve(__dirname, '..', '..');
const TOKEN = 'L_D5-EHyARYX1K_boclChwFOTjRnnIBj0CBkMsgUCMjynz4oICpX4Db27OfnIO_1mrk9LEUguXhlU4A-XxfnBceTC603HwP3D7D7YH163BYgh0LaaHtxlfEV9ePHLOTfQmeD0svL-huX1WvqLWEwmUpe_X-GiRjw1rAOYPuN-_39iN4yp7UIdrvk-hNRevDXsRlt7azgG34bBHbIUiEgfV_NPUuyOHMKeFVVNGkQU2ERPaUcNbLhNrsjAL39Puayd9On1JwajoY4L8BvQBX-fw33QfSQH-WQEhItIrDSPqMPstGuOZOFxpkjDNJf8XI2W9WPbNfSea0wx1jgiJdlPQ%3D%3D';
const EMBED = 'https://job-boards.greenhouse.io/embed/job_app?for=jumptrading&validityToken=' + TOKEN + '&token=8236517';
const PAGE = 'https://www.jumptrading.com/hr/job?gh_jid=8236517';
const OTHER = 'https://www.jumptrading.com/hr/job?gh_jid=8236599';
const TOP = (src) => '<!doctype html><html><head><title>Jump Trading - Careers</title></head><body><h1>Lead Data Analyst</h1>'
  + '<p>Jump Trading Group is committed to world class research.</p><div id="grnhse_app"><iframe id="grnhse_iframe" width="100%" height="1400" src="' + src + '"></iframe></div></body></html>';
const FORM = '<!doctype html><html><head><title>Job Application for Lead Data Analyst at Jump Trading</title></head><body>'
  + '<h1>Lead Data Analyst</h1><form id="application-form">'
  + '<label for="first_name">First Name *</label><input id="first_name" name="first_name" required>'
  + '<label for="last_name">Last Name *</label><input id="last_name" name="last_name" required>'
  + '<label for="email">Email *</label><input id="email" name="email" type="email" required>'
  + '<label for="phone">Phone *</label><input id="phone" name="phone" type="tel">'
  + '<label for="resume">Resume/CV *</label><input id="resume" name="resume" type="file">'
  + '<button type="submit">Submit application</button></form>'
  + '<script>document.getElementById("application-form").addEventListener("submit", (e) => { e.preventDefault(); window.__submitted = true; });</script></body></html>';

(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-emb-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'],
  });
  // Nothing leaves the machine: the two pages are served here, the rest refused.
  await ctx.route('**/*', (r) => {
    const u = r.request().url();
    if (/^chrome-extension:/.test(u)) return r.continue();
    if (u.startsWith('https://job-boards.greenhouse.io/embed/job_app')) return r.fulfill({ contentType: 'text/html', body: FORM });
    if (u.startsWith('https://www.jumptrading.com/hr/job')) return r.fulfill({ contentType: 'text/html', body: TOP(/8236599/.test(u) ? EMBED.replace('8236517', '8236599') : EMBED) });
    return r.abort();
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const id = sw.url().split('/')[2];
  const ext = await ctx.newPage();
  await ext.goto('chrome-extension://' + id + '/popup.html');
  await ext.waitForTimeout(1500);
  await ext.evaluate(async (EMBED) => chrome.storage.local.set({ autofill_enabled: false, autoTriggerEnabled: false, jg_auto_submit: false,
    followup_enabled: false,
    jg_last_tailored_for: { url: EMBED, title: 'Lead Data Analyst', at: Date.now() },
    ats_profile: { first_name: 'Max', last_name: 'Okafor', email: 'max@example.com', phone: '+353 87 426 1508', city: 'Dublin', country: 'Ireland', citizenship: 'Irish' } }), EMBED);
  const job = await ctx.newPage();
  await job.goto(PAGE);
  await job.waitForTimeout(2500);
  await ext.bringToFront();

  const judged = await ext.evaluate(async ([PAGE, OTHER]) => ({
    same: await window.atsTailor._docsForAnotherJob(PAGE),
    other: await window.atsTailor._docsForAnotherJob(OTHER),
  }), [PAGE, OTHER]);
  check('the careers page around the embedded form is the same job', judged.same === '', JSON.stringify(judged));
  check('another job number on that careers page is still another job', judged.other === 'Lead Data Analyst', JSON.stringify(judged));

  const r = await ext.evaluate(async (EMBED) => {
    const [t] = await chrome.tabs.query({ url: 'https://www.jumptrading.com/*' });
    window.atsTailor._jobTabId = t.id;
    window.atsTailor.currentJob = { title: 'Lead Data Analyst', company: 'Jump Trading', url: EMBED, location: 'London' };
    window.atsTailor.generatedDocuments = { cv: 'Max Okafor\n\nPROFESSIONAL EXPERIENCE\nMeta\n•  Built data pipelines.', coverLetter: 'Dear Hiring Team,' };
    const out = await window.atsTailor.fillFormAfterTailor();
    return { state: out.state, filled: out.filled, job: out.job, text: document.getElementById('formFillText').textContent };
  }, EMBED);
  const frame = job.frames().find((f) => f.url().startsWith('https://job-boards.greenhouse.io/embed/'));
  const vals = frame ? await frame.evaluate(() => ['first_name', 'last_name', 'email', 'phone'].map((i) => document.getElementById(i).value).join(' | ')) : 'no frame';
  check('the embedded form is filled', /Max/.test(vals) && /Okafor/.test(vals) && /max@example\.com/.test(vals), vals + ' / ' + JSON.stringify(r));
  check('...and the popup says so, not "tailored for another job"', r.state === 'filled' && !/another|Tailor this job first/i.test(r.text), JSON.stringify(r));
  check('...and Submit is never pressed', frame ? await frame.evaluate(() => !window.__submitted) : false, 'submitted');

  // The same files on another job's careers page: refused, nothing filled.
  const job2 = await ctx.newPage();
  await job2.goto(OTHER);
  await job2.waitForTimeout(2000);
  await ext.bringToFront();
  const r2 = await ext.evaluate(async () => {
    const [t] = await chrome.tabs.query({ url: 'https://www.jumptrading.com/hr/job?gh_jid=8236599' });
    window.atsTailor._jobTabId = t.id;
    const out = await window.atsTailor.fillFormAfterTailor();
    return { state: out.state };
  });
  const f2 = job2.frames().find((f) => f.url().startsWith('https://job-boards.greenhouse.io/embed/'));
  const v2 = f2 ? await f2.evaluate(() => document.getElementById('first_name').value) : 'no frame';
  check('another job\'s embedded form gets nothing', r2.state === 'other-job' && v2 === '', JSON.stringify(r2) + ' / ' + v2);
  await ctx.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
