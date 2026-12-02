// job-boards.greenhouse.io/flowtraders/jobs/8213249 came back with no
// company name. The board's address names the employer, written the way
// the page writes it, and the logo on the image itself is read too.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info || ''); } };
const fs = require('fs'), path = require('path');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { console.log('SKIP: jsdom not installed'); process.exit(0); }
const src = fs.readFileSync(path.join(__dirname, '..', 'content.js'), 'utf8');
const from = src.indexOf("    if (!company) {\n      // Look for company logo alt text");
const to = src.indexOf('    // STRATEGY: Use TIER1_COMPANY_DOMAINS map as definitive fallback');
const block = src.slice(from, to);
t('the block is found', from > 0 && to > from);
const run = (url, html, title) => {
  const dom = new JSDOM('<!doctype html><html><head><title>' + (title || '') + '</title></head><body>' + html + '</body></html>', { url, runScripts: 'outside-only' });
  dom.window.eval('window.__c = (function(){ const hostname = location.hostname; let company = ""; ' + block + ' return company; })();');
  return dom.window.__c;
};
t('Greenhouse board, name written on the page', run('https://job-boards.greenhouse.io/flowtraders/jobs/8213249', '<h1>Junior Trader</h1>\n<p>Flow Traders is a leading trading firm.</p>') === 'Flow Traders');
t('Greenhouse board, logo on the image itself', run('https://job-boards.greenhouse.io/flowtraders/jobs/8213249', '<img class="logo" alt="Flow Traders Logo"><h1>Junior Trader</h1>') === 'Flow Traders');
t('no name on the page: from the address', run('https://job-boards.greenhouse.io/acme-labs/jobs/1', '<h1>Analyst</h1>') === 'Acme Labs');
t('Lever', run('https://jobs.lever.co/plaid/1a2b3c4d', '<h2>Risk Analyst</h2><p>At Plaid we build.</p>') === 'Plaid');
t('Ashby', run('https://jobs.ashbyhq.com/vanta/0f1e', '<h1>GRC Analyst</h1>') === 'Vanta');
t('the embed path is not an employer', run('https://boards.greenhouse.io/embed/job_app?for=acme', '<h1>Analyst</h1>') === '');
t('a company site is not read from its path', run('https://www.acme.com/careers/jobs/1', '<h1>Analyst</h1>') === '');
t('the missing name is a log line, not an error', /console\.log\('\[extractJobInfo\] No company name on this page yet'\)/.test(src) && !/console\.warn\('\[extractJobInfo\] ⚠️ Could not extract company name'\)/.test(src));
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
