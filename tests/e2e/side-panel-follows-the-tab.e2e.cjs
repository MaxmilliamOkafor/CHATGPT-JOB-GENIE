// JOB GENIE STAYS OPEN, in the real extension. The toolbar icon opens
// the side panel (which does not close when you click the page), the
// panel fills its space, and it picks up the job on whichever tab you
// switch to, except during a tailoring run, when that job is kept.
//   NODE_PATH=<dir with playwright-core> node tests/e2e/side-panel-follows-the-tab.e2e.cjs
const { chromium } = require('playwright-core'); const fs = require('fs'), os = require('os'), path = require('path');
let failed = 0; const check = (n, ok, d) => { if (!ok) failed++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok ? '' : '  ' + d)); };
const EXT = path.resolve(__dirname, '..', '..');
const job = (title, co) => '<!doctype html><html><head><title>Job Application for ' + title + ' at ' + co + '</title></head><body>'
  + '<h1 class="app-title">' + title + '</h1><div class="company-name">' + co + '</div><div class="location">Dublin, Ireland</div>'
  + '<div id="content"><p>We are hiring a ' + title + ' to own reporting with SQL and Python. You will work with finance and product teams every day.</p></div>'
  + '<form id="application-form"><label for="resume">Resume/CV</label><input id="resume" type="file"></form></body></html>';

(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'jg-sp-')), {
    executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--disable-extensions-except=' + EXT, '--load-extension=' + EXT, '--no-sandbox'],
  });
  await ctx.route('https://job-boards.greenhouse.io/**', (r) => r.fulfill({ contentType: 'text/html',
    body: /analyst/.test(r.request().url()) ? job('Data Analyst', 'Acme') : job('Platform Engineer', 'Globex') }));
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const id = sw.url().split('/')[2];
  await new Promise((r) => setTimeout(r, 800));
  const behavior = await sw.evaluate(() => chrome.sidePanel.getPanelBehavior()).catch((e) => ({ error: e.message }));
  check('the toolbar icon opens the side panel', behavior && behavior.openPanelOnActionClick === true, JSON.stringify(behavior));
  const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
  check('...which shows the Job Genie screen', manifest.side_panel && /popup\.html\?view=panel/.test(manifest.side_panel.default_path), JSON.stringify(manifest.side_panel));

  const a = await ctx.newPage(); await a.goto('https://job-boards.greenhouse.io/acme/jobs/1-data-analyst');
  const b = await ctx.newPage(); await b.goto('https://job-boards.greenhouse.io/globex/jobs/2-platform-engineer');
  const panel = await ctx.newPage();
  await panel.goto('chrome-extension://' + id + '/popup.html?view=panel');
  await panel.waitForFunction(() => window.atsTailor, null, { timeout: 15000 });
  // Ready once it is listening for tab changes.
  await panel.evaluate(() => { if (!window.atsTailor._followingTabs) window.atsTailor.followTabsInSidePanel(); });
  check('the panel fills its space', await panel.evaluate(() => document.documentElement.classList.contains('jg-panel') && getComputedStyle(document.body).width !== '380px'), 'fixed width');
  await panel.evaluate(() => { window.atsTailor.session = window.atsTailor.session || { access_token: 'x', user: { id: 'u' } }; });
  const titleNow = () => panel.evaluate(() => (window.atsTailor.currentJob && window.atsTailor.currentJob.title) || '');

  await a.bringToFront();
  await panel.waitForFunction(() => /Data Analyst/.test((window.atsTailor.currentJob || {}).title || ''), null, { timeout: 10000 }).catch(() => {});
  check('it picks up the job on the tab in front', /Data Analyst/.test(await titleNow()), await titleNow());
  await b.bringToFront();
  await panel.waitForFunction(() => /Platform Engineer/.test((window.atsTailor.currentJob || {}).title || ''), null, { timeout: 10000 }).catch(() => {});
  check('...and the next job when you switch tabs', /Platform Engineer/.test(await titleNow()), await titleNow());

  // During a run the job stays; it is read again when the run ends.
  await panel.evaluate(() => { window.atsTailor._tailoringInProgress = true; });
  await a.bringToFront();
  await panel.waitForTimeout(2500);
  check('a tailoring run keeps its job when you switch tabs', /Platform Engineer/.test(await titleNow()), await titleNow());
  await panel.evaluate(() => { window.atsTailor._tailoringInProgress = false; if (window.atsTailor._followPending) window.atsTailor._followTab(); });
  await panel.waitForFunction(() => /Data Analyst/.test((window.atsTailor.currentJob || {}).title || ''), null, { timeout: 10000 }).catch(() => {});
  check('...and reads the tab in front once the run ends', /Data Analyst/.test(await titleNow()), await titleNow());

  await ctx.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
