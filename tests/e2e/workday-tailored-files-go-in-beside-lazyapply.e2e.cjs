// 14 DEC 2026, FERROVIAL RISK MANAGER (Workday, LazyApply run, job 28 of 476):
// My Experience held LazyApply's own stored "Maxmilliam_Okafor_CV.pdf" twice
// and no cover letter. Job Genie stood aside on Workday while LazyApply was
// filling, so the tailored CV and the letter never went in. Now the tailored
// files replace what LazyApply put there, Save and Continue waits until they
// are in, and the click then goes through. Without LazyApply nothing changes.
//   NODE_PATH=<dir with playwright-core, react, react-dom> node tests/e2e/workday-tailored-files-go-in-beside-lazyapply.e2e.cjs
const { chromium } = require('playwright-core');
const fs = require('fs'), os = require('os'), path = require('path');
const EXT = path.resolve(__dirname, '..', '..');
const HOST = 'acme.wd5.myworkdayjobs.com';
const APPLY = 'https://' + HOST + '/en-US/External/job/London/Senior-Software-Engineer_R-12345/apply/applyManually?start=wizard&step=1';
const KEY = 'acme|senior-software-engineer_r-12345';
const umd = (pkg, file) => fs.readFileSync(path.join(path.dirname(require.resolve(pkg + '/package.json')), 'umd', file));
const react = umd('react', 'react.development.js'), reactDom = umd('react-dom', 'react-dom.development.js');
const mock = fs.readFileSync(path.join(__dirname, 'mock-workday.js'));
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n').toString('base64');
let failed = 0;
const check = (n, ok, d) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '\n        ' + d)); };

(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-wdla-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'],
  });
  await ctx.route('https://' + HOST + '/**', (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === '/__mock/react.js') return route.fulfill({ body: react, contentType: 'text/javascript' });
    if (u.pathname === '/__mock/react-dom.js') return route.fulfill({ body: reactDom, contentType: 'text/javascript' });
    if (u.pathname === '/__mock/app.js') return route.fulfill({ body: mock, contentType: 'text/javascript' });
    if (u.pathname.startsWith('/wday/')) return route.fulfill({ status: 404, body: '' });
    if (/\.(ico|png|svg)$/.test(u.pathname)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head><meta charset="utf-8"><title>Senior Software Engineer</title></head><body><div id="root"></div><script src="/__mock/react.js"></script><script src="/__mock/react-dom.js"></script><script src="/__mock/app.js"></script></body></html>' });
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const id = sw.url().split('/')[2];
  const ext = await ctx.newPage();
  await ext.goto('chrome-extension://' + id + '/popup.html');
  await ext.waitForTimeout(800);
  await ext.evaluate(async ({ KEY, PDF }) => {
    await chrome.storage.local.set({ autoTriggerEnabled: true, jg_wd_docs: { [KEY]: {
      cv: 'JANE DOE\nSenior Software Engineer', coverLetter: 'Dear Acme team,', company: 'Acme', location: 'London', at: Date.now(),
      files: [
        { kind: 'cv', name: 'Jane_Doe_Senior_Software_Engineer_CV.pdf', base64: PDF, mime: 'application/pdf' },
        { kind: 'cover', name: 'Jane_Doe_Senior_Software_Engineer_Cover_Letter.pdf', base64: PDF, mime: 'application/pdf' },
      ] } } });
  }, { KEY, PDF });

  // LazyApply's run, and its own stored CV uploaded twice (as on Ferrovial's form).
  const lazy = async (page) => {
    await page.evaluate(() => {
      const beat = () => document.documentElement.setAttribute('data-lazyapply-run', String(Date.now()));
      beat(); window.__beat = setInterval(beat, 3000);
      window.__passed = 0;
      document.addEventListener('click', (e) => { if (e.target.closest('[data-automation-id="pageFooterNextButton"]')) window.__passed++; });
    });
    for (let n = 0; n < 2; n++) {
      await page.evaluate(() => {
        const i = document.querySelector('[data-automation-id="formField-resumeAttachments"] input[type="file"]');
        const dt = new DataTransfer(); dt.items.add(new File(['%PDF-1.4'], 'Maxmilliam_Okafor_CV.pdf', { type: 'application/pdf' }));
        i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await page.waitForTimeout(150);
    }
  };
  const names = (page) => page.evaluate(() => window.__mock.files.slice());

  // 1. LazyApply presses Save and Continue straight away.
  const page = await ctx.newPage();
  if (process.env.DBG) page.on('console', (m) => { const t = m.text(); if (/ATS Tailor|Job Genie|Workday/.test(t)) console.log('  log:', t.slice(0, 200)); });
  await page.goto(APPLY);
  await page.waitForSelector('[data-automation-id="formField-resumeAttachments"]');
  await page.evaluate(() => { window.__mock_step0 = window.__mock.step; });
  await lazy(page);
  check('LazyApply\'s CV is on the form twice to begin with', (await names(page)).filter((n) => n === 'Maxmilliam_Okafor_CV.pdf').length === 2, JSON.stringify(await names(page)));
  await page.evaluate(() => document.querySelector('[data-automation-id="pageFooterNextButton"]').click());
  await page.waitForTimeout(200);
  check('Save and Continue waits while the tailored files are not in', (await page.evaluate(() => window.__passed)) === 0,
    'passed=' + await page.evaluate(() => window.__passed));
  let got = [];
  for (let t = 0; t < 40; t++) { got = await names(page); if (got.includes('Jane_Doe_Senior_Software_Engineer_Cover_Letter.pdf') && !got.includes('Maxmilliam_Okafor_CV.pdf')) break; await page.waitForTimeout(500); }
  check('the tailored CV goes in', got.includes('Jane_Doe_Senior_Software_Engineer_CV.pdf'), JSON.stringify(got));
  check('the tailored cover letter goes in', got.includes('Jane_Doe_Senior_Software_Engineer_Cover_Letter.pdf'), JSON.stringify(got));
  check('LazyApply\'s stored CV is taken off', !got.includes('Maxmilliam_Okafor_CV.pdf'), JSON.stringify(got));
  check('each file once', new Set(got).size === got.length && got.length === 2, JSON.stringify(got));
  let passed = 0;
  for (let t = 0; t < 20; t++) { passed = await page.evaluate(() => window.__passed); if (passed) break; await page.waitForTimeout(300); }
  check('...then the held Save and Continue goes through, once', passed === 1, 'passed=' + passed);

  // 2. No LazyApply: Job Genie leaves the form to you, as before.
  const page2 = await ctx.newPage();
  await page2.goto(APPLY);
  await page2.waitForSelector('[data-automation-id="formField-resumeAttachments"]');
  await page2.evaluate(() => {
    const i = document.querySelector('[data-automation-id="formField-resumeAttachments"] input[type="file"]');
    const dt = new DataTransfer(); dt.items.add(new File(['%PDF-1.4'], 'My_Own_CV.pdf', { type: 'application/pdf' }));
    i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true }));
    window.__passed = 0;
    document.addEventListener('click', (e) => { if (e.target.closest('[data-automation-id="pageFooterNextButton"]')) window.__passed++; });
  });
  await page2.waitForTimeout(5000);
  check('without LazyApply your own file is left alone', JSON.stringify(await names(page2)) === '["My_Own_CV.pdf"]', JSON.stringify(await names(page2)));
  await page2.evaluate(() => document.querySelector('[data-automation-id="pageFooterNextButton"]').click());
  await page2.waitForTimeout(300);
  check('...and Save and Continue is never held', (await page2.evaluate(() => window.__passed)) === 1, 'passed=' + await page2.evaluate(() => window.__passed));

  // 3. LazyApply pressed Apply before Job Genie began on the ad: nothing kept
  // for this job, so it is tailored from the application.
  await ext.evaluate(async () => { await chrome.storage.local.remove(['jg_wd_docs']); });
  const page3 = await ctx.newPage();
  const logs3 = []; page3.on('console', (m) => logs3.push(m.text()));
  await page3.goto(APPLY);
  await page3.waitForSelector('[data-automation-id="formField-resumeAttachments"]');
  await lazy(page3);
  for (let t = 0; t < 30 && !logs3.some((l) => /TRIGGER_EXTRACT_APPLY sent/.test(l)); t++) await page3.waitForTimeout(500);
  check('nothing tailored for this job yet: it is tailored from the application', logs3.some((l) => /nothing tailored for this job yet/.test(l)) && logs3.some((l) => /TRIGGER_EXTRACT_APPLY sent/.test(l)), logs3.filter((l) => /ATS Tailor/.test(l)).slice(-6).join(' | '));

  // 4. UPS My Information (14 Dec 2026): no upload field on this step, only
  // hidden file inputs other extensions keep on the page. Save and Continue
  // must not be held there (it was, until LazyApply left the job).
  await ext.evaluate(async ({ KEY, PDF }) => { await chrome.storage.local.set({ jg_wd_docs: { [KEY]: { cv: 'JANE DOE', coverLetter: 'Dear Acme team,', company: 'Acme', at: Date.now(),
    files: [{ kind: 'cv', name: 'Jane_Doe_Senior_Software_Engineer_CV.pdf', base64: PDF, mime: 'application/pdf' }] } } }); }, { KEY, PDF });
  const page4 = await ctx.newPage();
  await page4.goto(APPLY.replace('step=1', 'step=0'));
  await page4.waitForSelector('[data-automation-id="pageFooterNextButton"]');
  await page4.evaluate(() => {
    for (let n = 0; n < 4; n++) { const i = document.createElement('input'); i.type = 'file'; i.style.display = 'none'; document.body.appendChild(i); }
    const beat = () => document.documentElement.setAttribute('data-lazyapply-run', String(Date.now()));
    beat(); window.__beat = setInterval(beat, 3000);
    window.__passed = 0;
    document.addEventListener('click', (e) => { if (e.target.closest('[data-automation-id="pageFooterNextButton"]')) window.__passed++; });
  });
  await page4.waitForTimeout(4000);
  await page4.evaluate(() => document.querySelector('[data-automation-id="pageFooterNextButton"]').click());
  await page4.waitForTimeout(400);
  check('My Information with hidden file inputs from other extensions: Save and Continue is not held', (await page4.evaluate(() => window.__passed)) === 1, 'passed=' + await page4.evaluate(() => window.__passed));

  // 5. NTT (15 Dec 2026): LazyApply's "Automation In Progress" panel is on
  // screen and the drop zone is a plain "Attachments" box with no resume
  // label. The tailored files were dropped silently by the page coordinator.
  await ext.evaluate(async ({ KEY, PDF }) => { await chrome.storage.local.set({ jg_wd_docs: { [KEY]: { cv: 'JANE DOE', coverLetter: 'Dear Acme team,', company: 'Acme', location: 'London', at: Date.now(),
    files: [{ kind: 'cv', name: 'Jane_Doe_Senior_Software_Engineer_CV.pdf', base64: PDF, mime: 'application/pdf' },
            { kind: 'cover', name: 'Jane_Doe_Senior_Software_Engineer_Cover_Letter.pdf', base64: PDF, mime: 'application/pdf' }] } } }); }, { KEY, PDF });
  const page5 = await ctx.newPage();
  await page5.goto(APPLY + '&plainup=1');
  await page5.waitForSelector('[data-automation-id="formField-attachments"]');
  await page5.evaluate(() => {
    const p = document.createElement('div'); p.id = 'autoFillTemplate';
    p.textContent = 'Automation In Progress'; p.style.cssText = 'position:fixed;right:0;bottom:0;width:200px;height:40px;background:#eee';
    document.body.appendChild(p);
    const beat = () => document.documentElement.setAttribute('data-lazyapply-run', String(Date.now()));
    beat(); window.__beat = setInterval(beat, 3000);
    window.__passed = 0;
    document.addEventListener('click', (e) => { if (e.target.closest('[data-automation-id="pageFooterNextButton"]')) window.__passed++; });
    const i = document.querySelector('[data-automation-id="formField-attachments"] input[type="file"]');
    const dt = new DataTransfer(); dt.items.add(new File(['%PDF-1.4'], 'Maxmilliam_Okafor_CV.pdf', { type: 'application/pdf' }));
    i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page5.evaluate(() => document.querySelector('[data-automation-id="pageFooterNextButton"]').click());
  let got5 = [];
  for (let t = 0; t < 40; t++) { got5 = await names(page5); if (got5.includes('Jane_Doe_Senior_Software_Engineer_Cover_Letter.pdf') && !got5.includes('Maxmilliam_Okafor_CV.pdf')) break; await page5.waitForTimeout(500); }
  check('LazyApply panel + plain Attachments box: the tailored CV goes in', got5.includes('Jane_Doe_Senior_Software_Engineer_CV.pdf'), JSON.stringify(got5));
  check('LazyApply panel + plain Attachments box: the cover letter goes in', got5.includes('Jane_Doe_Senior_Software_Engineer_Cover_Letter.pdf'), JSON.stringify(got5));
  check('LazyApply panel + plain Attachments box: LazyApply\'s stored CV is taken off', !got5.includes('Maxmilliam_Okafor_CV.pdf'), JSON.stringify(got5));
  check('LazyApply panel + plain Attachments box: each file once', new Set(got5).size === got5.length && got5.length === 2, JSON.stringify(got5));

  await ctx.close();
  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
