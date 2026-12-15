// eBay, 15 Dec 2026 (live, LazyApply run): LazyApply applies to every job in
// ONE tab. Salesforce's "Software Engineer, AI Agent Platform" came first;
// on eBay's form, whose own heading is only "Sign In", Job Genie took the
// tab's last job and tailored for Salesforce. That CV and cover letter went
// onto eBay's form. A Workday address names its own posting: the tab's last
// job is never borrowed for a different one.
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
const D = 'Build agent platform services in Java and Python with LLM tooling. '.repeat(30);
(async () => {
  const SF = 'https://salesforce.wd12.myworkdayjobs.com/en-US/External_Career_Site/job/Ireland---Dublin/Software-Engineer---AI-Agent-Platform_JR368957/apply/applyManually';
  await JC.capture({ title: 'Software Engineer, AI Agent Platform', company: '441 SFDC Ireland Limited', description: D, url: SF }, { url: SF, tabId: 7 });
  const EB = 'https://ebay.wd5.myworkdayjobs.com/en-US/apply/job/Dublin/Capacity-Planning-Engineer_R0077026/apply/applyManually';
  const got = await JC.reconcile({ title: 'Sign In', company: 'Ebay', description: '', url: EB }, { url: EB, tabId: 7, isApplicationPage: true });
  t('eBay\'s form does not become Salesforce\'s job', !/AI Agent Platform/.test(got.title || ''), got.title);
  t('...nor take Salesforce as the employer', !/SFDC|Salesforce/i.test(got.company || ''), got.company);
  t('...nor Salesforce\'s description', got.description !== D, (got.description || '').slice(0, 60));

  // The eBay ad seen first in the same tab: its form still gets it.
  STORE = {};
  await JC.capture({ title: 'Software Engineer, AI Agent Platform', company: '441 SFDC Ireland Limited', description: D, url: SF }, { url: SF, tabId: 7 });
  const AD = 'https://ebay.wd5.myworkdayjobs.com/en-US/apply/job/Dublin/Capacity-Planning-Engineer_R0077026';
  const ED = 'Plan capacity for eBay data centres, forecasting and modelling. '.repeat(30);
  await JC.capture({ title: 'Capacity Planning Engineer', company: 'eBay', description: ED, url: AD }, { url: AD, tabId: 7 });
  const got2 = await JC.reconcile({ title: 'Sign In', company: 'Ebay', description: '', url: EB }, { url: EB, tabId: 7, isApplicationPage: true });
  t('after eBay\'s own ad, the form is eBay\'s job', got2.title === 'Capacity Planning Engineer' && got2.description === ED, got2.title);

  // The handoff tab lineage exists for still works (careers site -> Workday form).
  STORE = {};
  const POST = 'https://careers.acme.test/roles/data-engineer';
  await JC.capture({ title: 'Data Engineer', company: 'Acme', description: D, url: POST }, { url: POST, tabId: 3 });
  const WD = 'https://acme.wd3.myworkdayjobs.com/en-US/External/job/Dublin/Data-Engineer_R-1/apply/applyManually';
  const got3 = await JC.reconcile({ title: 'Apply', company: 'Acme', description: '', url: WD }, { url: WD, tabId: 3, isApplicationPage: true });
  t('a careers-site posting still carries to its Workday form', got3.title === 'Data Engineer', got3.title);

  console.log(`\n${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
