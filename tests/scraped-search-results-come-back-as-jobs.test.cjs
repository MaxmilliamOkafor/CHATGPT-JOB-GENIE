// Every search URL in one CSV for Ultimate Web Scraper, and the CSV it
// makes from them read back as jobs: Google, Bing and DuckDuckGo result
// links, links inside other links, any column.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const path = require('path');
const DIR = path.join(__dirname, '..');
const A = require(path.join(DIR, 'job-board-api.js'));

const b64 = (s) => Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const scraped = [
  'Title,Link,Snippet',
  '"Risk Analyst - Stripe","https://job-boards.greenhouse.io/stripe/jobs/7012345","Dublin, Ireland. Apply now"',
  '"GRC Analyst at Vanta",https://www.google.com/url?q=https://jobs.ashbyhq.com/vanta/0f1e2d3c-4b5a-6789-abcd-ef0123456789&sa=U,Remote',
  '"Compliance Manager",https://www.bing.com/ck/a?!&&p=abc&u=a1' + b64('https://jobs.lever.co/plaid/1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d') + '&ntb=1,London',
  '"Operational Risk",//duckduckgo.com/l/?uddg=https%3A%2F%2Fjob-boards.eu.greenhouse.io%2Fpersonio%2Fjobs%2F4012345%3Fgh_src%3Dabc&rut=x,Munich',
  '"Same job again","https://job-boards.greenhouse.io/stripe/jobs/7012345?gh_src=google",x',
  '"A search page","https://www.google.com/search?q=risk+analyst",x',
  '"A board, not a job","https://jobs.lever.co/plaid",x',
].join('\n');

const got = A.postingsInText(scraped);
const urls = got.map((j) => j.url);
t('a plain result link is a job', urls.includes('https://job-boards.greenhouse.io/stripe/jobs/7012345'), JSON.stringify(urls));
t('a Google /url?q= link is unwrapped', urls.includes('https://jobs.ashbyhq.com/vanta/0f1e2d3c-4b5a-6789-abcd-ef0123456789'));
t('a Bing ck/a link is decoded', urls.includes('https://jobs.lever.co/plaid/1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d'));
t('a DuckDuckGo uddg link is unwrapped, on the European board', urls.some((u) => /job-boards\.eu\.greenhouse\.io\/personio\/jobs\/4012345$/.test(u)));
t('the same job twice is one job', urls.filter((u) => /stripe\/jobs\/7012345/.test(u)).length === 1);
t('search pages and board home pages are not jobs', !urls.some((u) => /google\.com\/search|lever\.co\/plaid$/.test(u)));
t('four jobs in all', got.length === 4, got.length);
t('each carries its employer', got.find((j) => /vanta/.test(j.url)).company === 'vanta');
t('the European employer is asked on the European address', A.harvestTokens(urls).some((c) => c.token === 'personio' && c.eu === true));
t('a file with no jobs gives none', A.postingsInText('a,b\n1,2').length === 0);

(async () => {
  let chromium;
  try { ({ chromium } = require('playwright-core')); } catch (e) { console.log('SKIP the page: playwright-core not installed'); }
  if (chromium) {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--allow-file-access-from-files'] }).catch(() => null);
    if (!browser) console.log('SKIP the page: no Chromium');
    else {
      const page = await browser.newPage();
      await page.addInitScript(() => {
        const store = {};
        const area = {
          get: (keys, cb) => { const o = {}; for (const k of [].concat(keys || Object.keys(store))) if (k in store) o[k] = JSON.parse(JSON.stringify(store[k])); if (cb) cb(o); return Promise.resolve(o); },
          set: (o, cb) => { Object.assign(store, JSON.parse(JSON.stringify(o))); if (cb) cb(); return Promise.resolve(); },
          remove: (k, cb) => { for (const x of [].concat(k)) delete store[x]; if (cb) cb(); return Promise.resolve(); },
        };
        window.__store = store;
        window.chrome = { storage: { local: area, onChanged: { addListener() {} } }, runtime: { sendMessage: (m, cb) => { (window.__sent = window.__sent || []).push(m); if (cb) cb({}); }, lastError: null, getURL: (p) => p }, tabs: { create() {} } };
      });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto('file://' + path.join(DIR, 'daily-job-search.html'));
      await page.waitForTimeout(600);
      // The search export
      await page.evaluate(() => { const k = document.getElementById('keywords'); if (k && !k.value.trim()) k.value = 'Risk Analyst, GRC Analyst'; document.getElementById('runSearch').click(); });
      await page.waitForTimeout(400);
      const dl = page.waitForEvent('download', { timeout: 5000 }).catch(() => null);
      await page.evaluate(() => document.getElementById('downloadSearchScraperCsv').click());
      const file = await dl;
      let head = '';
      if (file) { const fs = require('fs'); head = fs.readFileSync(await file.path(), 'utf8').split(/\r?\n/)[0]; }
      t('the page exports the searches for the scraper, url first', head === 'url,location,remote,page', head || 'no download');
      // The import
      await page.setInputFiles('#importScrapedFile', { name: 'scraped.csv', mimeType: 'text/csv', buffer: Buffer.from(scraped) });
      await page.waitForTimeout(800);
      const after = await page.evaluate(() => ({
        harvested: (window.__store.dailyJobSearchHarvestedJobs || []).length,
        companies: (window.__store.dailyJobSearchCompanies || []).map((c) => c.token),
        status: (document.getElementById('jobStatus') || {}).textContent || '',
        count: document.getElementById('harvestCount').textContent,
      }));
      t('the page imports the scraped file as four jobs', after.harvested === 4 && after.count === '4', JSON.stringify(after));
      t('and their employers join the daily check', ['stripe', 'vanta', 'plaid', 'personio'].every((k) => after.companies.includes(k)), JSON.stringify(after.companies));
      t('and says what it did', /Imported 4 jobs from scraped\.csv/.test(after.status), after.status);
      // All jobs .csv: every job in the list, nothing marked exported.
      await page.evaluate(() => { document.getElementById('freshOnly').checked = true; });
      const dl2 = page.waitForEvent('download', { timeout: 5000 }).catch(() => null);
      await page.evaluate(() => document.getElementById('downloadAllJobsCsv').click());
      const all = await dl2;
      let lines = [];
      if (all) lines = require('fs').readFileSync(await all.path(), 'utf8').trim().split(/\r?\n/);
      const takenAfter = await page.evaluate(() => Object.keys(window.__store.dailyJobSearchExported || {}).length);
      t('All jobs .csv saves every job in the list', all && /^all-jobs-\d{4}-\d{2}-\d{2}\.csv$/.test(all.suggestedFilename()) && lines.length === 5 && lines.slice(1).every((l) => /https:\/\//.test(l)), all ? all.suggestedFilename() + ' ' + lines.length : 'no download');
      t('and marks nothing exported', takenAfter === 0, takenAfter);
      // Collect every job automatically: the searches go to the background.
      await page.evaluate(() => document.getElementById('collectAll').click());
      await page.waitForTimeout(200);
      const start = await page.evaluate(() => (window.__sent || []).find((m) => m.action === 'JG_COLLECT_START'));
      t('Collect sends every search to the background', start && start.searches.length > 0 && start.searches.every((x) => x.query && x.page), JSON.stringify(start && start.searches.length));
      t('and shows Stop while it runs', await page.evaluate(() => document.getElementById('collectStop').style.display !== 'none'));
      await page.evaluate(() => { window.__store.jg_collect_progress = null; });
      t('no errors on the page', !errors.length, errors.join(' | '));
      await browser.close();
    }
  }
  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
