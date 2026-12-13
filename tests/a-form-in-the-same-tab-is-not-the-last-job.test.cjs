// Fenergo, 13 Dec 2026 (live): Fin's Greenhouse posting, then Fenergo's
// Workable form in the SAME tab. The form came back as "Senior Forward
// Deployed Engineer at Fin" through tab lineage, so the CV, the follow-up
// and its recipient would all have been for the wrong job.
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { console.log('SKIP: jsdom not installed'); process.exit(0); }
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path'), Module = require('module');
const DIR = path.join(__dirname, '..');
const dom = new JSDOM('<!doctype html><html><body></body></html>');
global.window = dom.window; global.document = dom.window.document;
let STORE = {};
global.chrome = { storage: { local: {
  get: (keys, cb) => { const out = {}; for (const k of [].concat(keys)) if (k in STORE) out[k] = STORE[k]; if (cb) cb(out); return Promise.resolve(out); },
  set: (o, cb) => { Object.assign(STORE, o); if (cb) cb(); return Promise.resolve(); },
} } };
const file = path.join(DIR, 'jd-context.js');
const m = new Module(file, null); m.filename = file; m.paths = Module._nodeModulePaths(DIR);
m._compile(fs.readFileSync(file, 'utf8'), file);
const JC = global.JDContext || window.JDContext || m.exports;
const D = 'Requirements: experience with customers and engineering. '.repeat(30);
(async () => {
  const FIN = { title: 'Senior Forward Deployed Engineer', company: 'Fin', location: 'Dublin, Ireland', description: D, url: 'https://job-boards.greenhouse.io/intercom/jobs/7556413' };
  await JC.capture(FIN, { url: FIN.url, tabId: 5 });
  const FORM = 'https://apply.workable.com/fenergocareers/j/AD5CAE25B0/apply/';
  const got = await JC.reconcile({ title: 'Technical Solution Consultant', company: 'Fenergo', description: '', url: FORM }, { url: FORM, tabId: 5, isApplicationPage: true });
  t('the Workable form keeps its own job', got.title === 'Technical Solution Consultant', got.title);
  t('...and its own employer', got.company === 'Fenergo', got.company);
  t('...and is not said to come from Fin', !got._restoredFrom, got._restoredFrom);

  // A wrong entry already stored under the form's OWN address (left by
  // the old code) is overruled by the page, and the store is healed.
  STORE = {};
  await JC.capture(Object.assign({}, FIN, { url: FORM }), { url: FORM, tabId: 5 });
  const healed = await JC.reconcile({ title: 'Technical Solution Consultant', company: 'Fenergo', description: D, url: FORM }, { url: FORM, tabId: 5, isApplicationPage: true });
  t('a stale entry under the same address does not rename the job', healed.title === 'Technical Solution Consultant' && healed.company === 'Fenergo', healed.title + ' / ' + healed.company);
  const again = await JC.recall(FORM, { tabId: 5, isApplicationPage: true });
  t('...and the store now holds the right job', again && again.title === 'Technical Solution Consultant', again && again.title);

  // The handoff tab lineage exists for still works: a form page that only
  // says "Apply" (or the same job title) takes the posting from the tab.
  STORE = {};
  const POST = { title: 'Product Manager', company: 'Acme Corp', description: D, url: 'https://careers.acme.test/roles/pm' };
  await JC.capture(POST, { url: POST.url, tabId: 9 });
  const GH = 'https://boards.greenhouse.io/acme/jobs/123/application';
  const h1 = await JC.reconcile({ title: 'Apply', company: 'Greenhouse', description: '', url: GH }, { url: GH, tabId: 9, isApplicationPage: true });
  t('a form titled "Apply" still takes the posting from the tab', h1.title === 'Product Manager' && h1.company === 'Acme Corp', h1.title + ' / ' + h1.company);
  STORE = {};
  await JC.capture(POST, { url: POST.url, tabId: 9 });
  const h2 = await JC.reconcile({ title: 'Senior Product Manager', company: 'Paylocity', description: '', url: GH }, { url: GH, tabId: 9, isApplicationPage: true });
  t('the same job named a little differently still does', h2.company === 'Acme Corp' && (h2.description || '').length > 500, h2.company);
  STORE = {};
  await JC.capture(POST, { url: POST.url, tabId: 9 });
  const h3 = await JC.reconcile({ title: '', company: '', description: '', url: GH }, { url: GH, tabId: 9, isApplicationPage: true });
  t('a form with no title of its own still does', h3.title === 'Product Manager', h3.title);
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
