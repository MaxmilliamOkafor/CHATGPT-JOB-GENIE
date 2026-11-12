// ONE CLICK: EVERY LOG, AND ONE FILE WITH EVERYTHING, in the real
// extension. Warnings and errors written in the popup, the background and
// on a job page, and an application submitted, all reach the audit page;
// the Audit button opens it; and "Export everything" downloads one file
// with the logs, settings, records and the last documents, and never a
// password, token, API key or file's contents.
//   NODE_PATH=<dir with playwright-core> node tests/e2e/audit-tracks-and-exports-everything.e2e.cjs
const { chromium } = require('playwright-core'); const fs = require('fs'), os = require('os'), path = require('path');
let failed = 0; const check = (n, ok, d) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + d)); };
const EXT = path.resolve(__dirname, '..', '..');
const GH = '<!doctype html><html><head><title>Job Application for Data Analyst at Acme</title></head><body><h1>Data Analyst</h1><form><label for="r">Resume</label><input id="r" type="file"></form></body></html>';

(async () => {
  const dl = fs.mkdtempSync(path.join(os.tmpdir(), 'jg-audit-dl-'));
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-audit-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false, acceptDownloads: true, downloadsPath: dl,
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'],
  });
  await ctx.route('https://job-boards.greenhouse.io/**', (r) => r.fulfill({ contentType: 'text/html', body: GH }));
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const id = sw.url().split('/')[2];
  const pop = await ctx.newPage();
  await pop.goto('chrome-extension://' + id + '/popup.html');
  await pop.waitForTimeout(1200);
  await pop.evaluate(async () => {
    await chrome.storage.local.set({
      jg_ats_account: { email: 'max@example.com', password: 'hunter2-SECRET' },
      ats_session: { access_token: 'eyJhbGciOiJIUzI1NiJ9.SECRETSESSION', user: { id: 'u1' } },
      ats_profile: { first_name: 'Max', email: 'max@example.com', openai_api_key: 'sk-SECRETKEY1234567890' },
      followup_oauth_token: { gmail: 'ya29.SECRETGMAIL' },
      cvDocx: 'UEsDB' + 'A'.repeat(50000),
      ats_lastGeneratedDocuments: { cv: 'Max Okafor\nPROFESSIONAL SUMMARY\nAnalyst.', coverLetter: 'Dear Hiring Team,', recruiterAudit: { fixes: ['numbers: 1 bullet'] } },
    });
    console.warn('[ATS Tailor] Cover DOCX build failed: popup test warning');
  });
  await sw.evaluate(() => console.error('[ATS Tailor] background test error'));
  const page = await ctx.newPage();
  await page.goto('https://job-boards.greenhouse.io/acme/jobs/123');
  await page.waitForTimeout(2500);
  await pop.evaluate(async () => {
    const [t] = await chrome.tabs.query({ url: 'https://job-boards.greenhouse.io/*' });
    await chrome.scripting.executeScript({ target: { tabId: t.id }, func: () => console.warn('[ATS Tailor] page test warning: no upload field') });
    const sub = (await chrome.storage.local.get(['jg_submitted'])).jg_submitted || {};
    sub['https://job-boards.greenhouse.io/acme/jobs/123'] = Date.now();
    await chrome.storage.local.set({ jg_submitted: sub });
  });
  await pop.waitForTimeout(2500);

  check('the popup has the one-click Audit button', await pop.evaluate(() => !!document.getElementById('openAudit')), 'missing');
  // The audit opens inside the popup (popup-sheet.js), not as a tab.
  const tabsBefore = ctx.pages().length;
  await pop.click('#openAudit');
  const frameEl = await pop.waitForSelector('.jg-sheet iframe.jg-sheet-frame', { timeout: 10000 });
  const audit = await frameEl.contentFrame();
  await audit.waitForLoadState();
  check('the audit opens inside the popup, with no new tab', ctx.pages().length === tabsBefore, ctx.pages().length + ' pages, was ' + tabsBefore);
  await audit.waitForFunction(() => document.querySelectorAll('#rows tr.row').length > 0, null, { timeout: 10000 }).catch(() => {});
  const rows = await audit.evaluate(() => Array.from(document.querySelectorAll('#rows tr.row')).map((r) => r.textContent).join('\n'));
  check('a popup warning is on the audit page', /popup test warning/.test(rows), rows.slice(0, 300));
  check('a background error is on it', /background test error/.test(rows), rows.slice(0, 300));
  check('a warning from the job page is on it, with its site', /page test warning/.test(rows) && /greenhouse/.test(rows), rows.slice(0, 300));
  check('a submitted application is on it', /submitted and confirmed by the site/.test(rows), rows.slice(0, 300));
  const probs = await audit.evaluate(() => document.getElementById('problems').textContent);
  check('problems are grouped at the top', /background test error/.test(probs) && /Cover DOCX build failed/.test(probs), probs.slice(0, 300));

  // A download from the frame is an event of the popup page that holds it.
  const dlP = pop.waitForEvent('download');
  await audit.click('#exportAll');
  const d = await dlP;
  const file = path.join(dl, d.suggestedFilename());
  await d.saveAs(file);
  const raw = fs.readFileSync(file, 'utf8');
  const rep = JSON.parse(raw);
  check('"Export everything" downloads one file', /^JobGenie_Audit_v[\d.]+_.+\.json$/.test(d.suggestedFilename()), d.suggestedFilename());
  check('...with the timeline, the grouped problems and the summary', rep.timeline.length >= 4 && rep.problems.length >= 2 && /errors/.test(rep.summary), JSON.stringify(Object.keys(rep)));
  check('...every stored setting and record', rep.storage && 'jg_submitted' in rep.storage && 'ats_profile' in rep.storage && rep.storage.ats_profile.first_name === 'Max', Object.keys(rep.storage || {}).slice(0, 20).join(','));
  check('...the last CV and letter with their checks', /PROFESSIONAL SUMMARY/.test(rep.lastDocuments.cv) && rep.lastDocuments.checks.fixes.length === 1, JSON.stringify(rep.lastDocuments).slice(0, 200));
  check('...and the system details', rep.version && rep.system && rep.system.userAgent && Array.isArray(rep.system.permissions), JSON.stringify(rep.system || {}).slice(0, 200));
  check('no password, token, API key or Gmail token anywhere in it', !/hunter2|SECRETSESSION|SECRETKEY|SECRETGMAIL/.test(raw), (raw.match(/hunter2|SECRETSESSION|SECRETKEY|SECRETGMAIL/) || [])[0]);
  check('no file contents, only their size', !/AAAAAAAAAAAAAAAAAAAA/.test(raw) && /file data, \d+ KB, not included/.test(raw), 'base64 present');

  await ctx.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
