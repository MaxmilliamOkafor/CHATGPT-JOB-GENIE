// A job ad opened with the popup closed and no other tool filling: nothing
// tailors it, so "Tailoring…" must not stand there for ever (Salesforce, 24 Dec
// 2026), and no card asks for anything on the page (Max, 29 Dec 2026).
const { chromium } = require('playwright-core'); const fs = require('fs'), os = require('os'), path = require('path');
const EXT = path.resolve(__dirname, '..', '..');
const URL_ = 'https://acme.wd5.myworkdayjobs.com/en-US/External/job/London/Senior-Software-Engineer_R-12345';
const JD = 'We need a Senior Software Engineer with Python, AWS, Kubernetes and SQL. You will design services, review code and mentor engineers. Requirements: 5 years of Python, REST APIs, CI/CD and cloud platforms. '.repeat(6);
const PAGE = '<!doctype html><title>Senior Software Engineer</title><script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'JobPosting', title: 'Senior Software Engineer', description: JD, hiringOrganization: { name: 'Acme' } })
  + '</script><h2 data-automation-id="jobPostingHeader">Senior Software Engineer</h2><a data-automation-id="adventureButton" href="#">Apply</a><div data-automation-id="jobPostingDescription">' + JD + '</div>';
(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-ban-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'] });
  await ctx.route(/^https?:/, (r) => r.request().url().startsWith(URL_) ? r.fulfill({ contentType: 'text/html', body: PAGE }) : r.abort());
  if (!ctx.serviceWorkers()[0]) await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const p = await ctx.newPage(); await p.goto(URL_);
  const banner = () => p.evaluate(() => { const b = document.querySelector('#ats-auto-banner'); return b && b.shadowRoot ? b.shadowRoot.textContent : ''; });
  let t = 'x', shown = []; for (let i = 0; i < 60; i++) { await p.waitForTimeout(500); t = await banner(); if (t) shown.push(t.slice(-120)); if (!t && i > 40) break; }
  const ok = !t && !shown.some((x) => /needs? your|attention|Click the Job Genie icon/i.test(x));
  console.log((ok ? 'PASS  ' : 'FAIL  ') + 'nothing tailoring: no card is left on the page, and none asks for anything' + (ok ? '' : ': ' + t.slice(-160) + JSON.stringify(shown.slice(-2))));
  await ctx.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
