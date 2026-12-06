// THE CV AND LETTER ATTACH WHEN THE UPLOAD FIELD APPEARS, in the real
// extension. A careers page shows the job description first; the form,
// with its CV field, opens after "Apply". The cover letter field is on
// the next page. Neither existed when tailoring finished, and both must
// end up holding the tailored files. A page on another site in the same
// tab is never touched.
//   NODE_PATH=<dir with playwright-core> node tests/e2e/attach-when-the-field-appears.e2e.cjs
const { chromium } = require('playwright-core'); const fs = require('fs'), os = require('os'), path = require('path');
let failed = 0; const check = (n, ok, d) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + d)); };
const EXT = path.resolve(__dirname, '..', '..');

const JD = '<!doctype html><html><body><h1>Data Analyst</h1><p>About the role...</p><button id="apply">Apply</button><div id="form"></div>'
  + '<script>document.getElementById("apply").onclick = () => { document.getElementById("form").innerHTML ='
  + ' \'<label for="resume">Resume/CV *</label><input id="resume" type="file"><a href="/apply/step-2">Next</a>\'; };</script></body></html>';
const STEP2 = '<!doctype html><html><body><h2>Step 2</h2><div id="slot"></div><script>setTimeout(() => {'
  + ' document.getElementById("slot").innerHTML = \'<label for="cl">Cover letter</label><input id="cl" type="file">\'; }, 2500);</script></body></html>';
const OTHER = '<!doctype html><html><body><label for="f">Resume</label><input id="f" type="file"></body></html>';

(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-aw-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'],
  });
  await ctx.route('https://careers.acme-analytics.com/**', (r) => r.fulfill({ contentType: 'text/html', body: /step-2/.test(r.request().url()) ? STEP2 : JD }));
  await ctx.route('https://unrelated-site.org/**', (r) => r.fulfill({ contentType: 'text/html', body: OTHER }));
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const id = sw.url().split('/')[2];
  const ext = await ctx.newPage();
  await ext.goto('chrome-extension://' + id + '/popup.html');
  await ext.waitForTimeout(1000);

  const job = await ctx.newPage();
  await job.goto('https://careers.acme-analytics.com/jobs/data-analyst');
  await job.waitForTimeout(500);

  // Tailoring finished while the job description was on screen: nothing to attach to yet.
  const armed = await ext.evaluate(async () => {
    const [t] = await chrome.tabs.query({ url: 'https://careers.acme-analytics.com/*' });
    const cv = DocxGenerator.fromCvText('Max Okafor\nDublin | max@example.com\n\nPROFESSIONAL SUMMARY\nAnalyst.\n', { name: 'Max_Okafor_Data_Analyst_CV' });
    const cl = DocxGenerator.fromCoverLetterText('Max Okafor\n\nDear Hiring Team,\n\nI am applying.\n\nKind regards,\n\nMax Okafor', { name: 'Max_Okafor_Data_Analyst_Cover_Letter' });
    return chrome.runtime.sendMessage({ action: 'JG_PENDING_ATTACH', tabId: t.id, url: t.url,
      docs: { cv: { b64: cv.base64, name: cv.filename }, cover: { b64: cl.base64, name: cl.filename } } });
  });
  check('the documents wait for their fields', armed && armed.armed, JSON.stringify(armed));

  await job.waitForTimeout(2000);
  check('nothing is attached while there is no field', await job.evaluate(() => !document.querySelector('input[type=file]')), 'a field appeared early');
  await job.click('#apply');
  await job.waitForFunction(() => { const i = document.getElementById('resume'); return i && i.files && i.files.length; }, null, { timeout: 8000 }).catch(() => {});
  const cvName = await job.evaluate(() => { const i = document.getElementById('resume'); return i && i.files[0] ? i.files[0].name : ''; });
  check('the CV attaches the moment the form opens', cvName === 'Max_Okafor_Data_Analyst_CV_CV.docx', cvName || 'empty');

  // The next page of the form, where the cover letter field loads late.
  // Straight away: the note that the CV is in must survive the page leaving.
  await job.click('a[href="/apply/step-2"]');
  await job.waitForFunction(() => { const i = document.getElementById('cl'); return i && i.files && i.files.length; }, null, { timeout: 12000 }).catch(() => {});
  const clName = await job.evaluate(() => { const i = document.getElementById('cl'); return i && i.files[0] ? i.files[0].name : ''; });
  check('the cover letter attaches on the next page when its field loads', clName === 'Max_Okafor_Data_Analyst_Cover_Letter_Cover_Letter.docx', clName || 'empty');

  await job.waitForTimeout(1500);
  const left = await ext.evaluate(async () => (await chrome.storage.local.get(['jg_pending_attach'])).jg_pending_attach || {});
  check('once both are attached nothing is left waiting', !Object.keys(left).length, JSON.stringify(Object.values(left).map((e) => ({ done: e.done, docs: Object.keys(e.docs) }))));

  // Another site in the same tab is never touched.
  await ext.evaluate(async () => {
    const [t] = await chrome.tabs.query({ url: 'https://careers.acme-analytics.com/*' });
    const cv = DocxGenerator.fromCvText('Max Okafor\n\nPROFESSIONAL SUMMARY\nAnalyst.\n', { name: 'Max_CV' });
    return chrome.runtime.sendMessage({ action: 'JG_PENDING_ATTACH', tabId: t.id, url: t.url, docs: { cv: { b64: cv.base64, name: cv.filename } } });
  });
  await job.goto('https://unrelated-site.org/form');
  await job.waitForTimeout(3500);
  const stray = await job.evaluate(() => { const i = document.getElementById('f'); return i && i.files && i.files.length ? i.files[0].name : ''; });
  check('a page on an unrelated site is never given your CV', !stray, stray);

  await ctx.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
