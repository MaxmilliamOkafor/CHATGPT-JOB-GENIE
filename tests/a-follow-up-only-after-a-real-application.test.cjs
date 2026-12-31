// A FOLLOW-UP ONLY AFTER A REAL APPLICATION.
//
// 30 Dec 2026: Heathrow, Canopius and (twice, about a JPMorgan role) the Bank
// of England were told "I have just applied" for applications that were never
// sent. A tab that closed with the CV attached counted as submitted, the
// recipient was read off whatever page the tab showed by then, and two windows
// could send the same note in the same second. The real runner and the real
// popup methods are run here.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + JSON.stringify(x))); };
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(DIR, 'followup-runner.js'), 'utf8'), popup = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
const JOB = 'https://egug.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1/job/5681';

// The runner, its clock 200 times faster. `pages` is what the tab shows, one entry per read; null = closed.
async function runner(pages, extra) {
  const store = { jg_followup_handoff: { h1: Object.assign({ job: { title: 'Architect', company: 'Heathrow', url: JOB }, tab: 7, at: Date.now(), attached: true, waitForSubmit: true }, extra) } };
  let n = -1, sent = 0, over; const done = new Promise((r) => { over = r; });
  const now = () => pages[Math.min(Math.max(n, 0), pages.length - 1)];
  const cp = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
  const ev = { addListener() {}, removeListener() {} };
  let skew = 0; const real = Date.now;
  class D extends Date { constructor(...a) { a.length ? super(...a) : super(real() + skew); } static now() { return real() + skew; } }
  const chrome = {
    storage: { local: { get: async (k) => Object.fromEntries([].concat(k).filter((x) => x in store).map((x) => [x, cp(store[x])])), set: async (o) => { Object.assign(store, cp(o)); } } },
    runtime: { onMessage: ev }, scripting: { executeScript: async (o) => (o.args && o.args.length === 2 ? [{ result: Object.assign({ heads: [], headStrong: false, bodyStrong: false, advert: false, goesOn: false, fields: 0, fileHeld: false, errors: false, words: 50 }, (now() || {}).read) }] : [{ result: true }]) },
    tabs: { query: async () => [], get: async (id) => { if (id === 7) { if (n < pages.length - 1) n++; const p = now(); if (!p) throw new Error('No tab'); return { id, url: p.url || JOB + '/apply/section/1', status: 'complete' }; } return { id }; }, getCurrent: async () => { over(); return null; }, remove: async () => {}, onCreated: ev, onUpdated: ev },
  };
  const c = { chrome, Date: D, URL, URLSearchParams, RegExp, Set, Map, Object, Promise, console: { log() {}, warn() {} }, location: { search: '?followupTab=7&handoff=h1' }, document: { readyState: 'complete', getElementById: () => null, addEventListener() {} },
    setTimeout: (f, ms) => (ms > 20 * 60000 ? 0 : setTimeout(() => { skew += ms; f(); }, Math.max(0, ms / 200))), clearTimeout, close() {} };
  c.window = c; c.atsTailor = { ready: Promise.resolve(), followupDetectContact: async () => null, autoSendFollowup: async () => { sent++; } };
  vm.createContext(c); vm.runInContext(src, c);
  await Promise.race([done, new Promise((r) => setTimeout(r, 60000))]);
  return { sent, state: (store.followup_last_outcome || {}).state, msg: (store.followup_last_outcome || {}).message || '', missed: Object.keys(store.jg_followup_missed || {}).length };
}
const form = { read: { fields: 12, fileHeld: true, goesOn: true, advert: false } };

// The popup's own methods, cut out of the class.
const cut = (from, to) => popup.slice(popup.indexOf(from), popup.indexOf(to, popup.indexOf(from)));
const holder = (env) => new Function('chrome', 'navigator', 'document', 'FollowupEmail', 'JDContactExtractor', 'console', 'class ATSTailor {\n' + cut('  static postingOf(u) {', '  async followupHarvestPageSources() {') + cut('  async followupSend({ test }) {', '  // Called after tailoring: read the posting for a PUBLISHED contact email') + cut('  async followupDetectContact() {', '      this.jdContact = detected;') + '} catch (e) { this.err = e; } }\n}\nreturn ATSTailor;')(env.chrome, env.navigator, env.document, env.FollowupEmail, env.Extractor, { log() {}, warn() {} });

(async () => {
  console.log('\n  1. ONLY A CONFIRMATION SENDS');
  let r = await runner([form, form, null]);
  t('CV attached, then the tab closed: nothing is sent', r.sent === 0 && r.state === 'not-submitted', r);
  t('...kept, so you can still send it yourself', r.missed === 1 && /send the email now/.test(r.msg) && /tab was closed/.test(r.msg), r);
  r = await runner([form, form, { url: JOB + '/apply/section/1', read: { fields: 2 } }]);
  t('CV attached and 30 minutes gone by: nothing is sent', r.sent === 0 && r.state === 'not-submitted', r);
  r = await runner([form, form, { read: { fields: 0, goesOn: true } }]);
  t('a Review page with no box but a Submit button is not "sent"', r.sent === 0, r);
  r = await runner([form, form, { url: JOB + '/apply/thank-you', read: { headStrong: true, heads: ['Thank you for applying'] } }]);
  t('the site\'s own thank-you page sends the note, once', r.sent === 1, r);
  r = await runner([form, form, { read: { fields: 0 } }]);
  t('a form that empties with nothing left to press still counts', r.sent === 1, r);

  console.log('\n  2. NEVER ANOTHER EMPLOYER');
  const mails = []; let tabUrl = ''; const log = {};
  const FE = { buildTokens: () => ({}), renderBlock: (x) => x, findUnfilledTokens: () => [], checkSendPolicy: async ({ jobKey }) => { const had = !!log[jobKey]; await new Promise((s) => setTimeout(s, 15)); return had ? { skip: true, reasons: ['Already followed up on this exact posting'], warnings: [] } : { warnings: [] }; }, send: async (m) => { await new Promise((s) => setTimeout(s, 25)); mails.push(m.to); return {}; }, markSent: async (k) => { log[k] = 1; } };
  let queue = Promise.resolve(); const navigator = { locks: { request: (n, f) => { const p = queue.then(f, f); queue = p.catch(() => {}); return p; } } };
  const A = holder({ chrome: { tabs: { query: async () => [{ url: tabUrl }] }, alarms: { create() {} } }, navigator, document: { getElementById: () => null }, FollowupEmail: FE, Extractor: { extract: () => ({ email: 'askhr@bankofengland.co.uk' }) } });
  const JPM = 'https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/job/210814307';
  const other = (a, b) => A.anotherPosting(a, b);
  t('JPMorgan\'s job, the Bank of England\'s page: another job', other(JPM, 'https://ianhme.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX/job/912/apply/email'));
  t('...its own form is the same job', !other(JPM, JPM + '/apply/section/2'));
  t('another job at the same employer is another job', other(JPM, JPM.replace('210814307', '210798366')));
  t('Workday: a "-1" on the same number is the same job', !other('https://ge.wd5.myworkdayjobs.com/x/job/Dublin/Data-Engineer_R5054131', 'https://ge.wd5.myworkdayjobs.com/en-US/x/job/Dublin/Data-Engineer_R5054131-1/apply/applyManually'));
  t('Ashby, Greenhouse, SmartRecruiters: the employer in the address counts', other('https://jobs.ashbyhq.com/doit/a', 'https://jobs.ashbyhq.com/act/a') && other('https://job-boards.greenhouse.io/x/jobs/1', 'https://job-boards.greenhouse.io/y/jobs/1') && !other('https://jobs.smartrecruiters.com/NEXTON/7440', 'https://jobs.smartrecruiters.com/oneclick-ui/company/NEXTON/publication/abc'));
  t('an employer\'s own site is never turned away', !other('https://careers.acme.com/job/1', 'https://acme.wd1.myworkdayjobs.com/x/job/y_R1') && !other(JPM, 'https://careers.jpmorgan.com/thanks'));
  const app = () => Object.assign(new A(), { currentJob: { url: JPM, title: 'Lead Architect' }, followupHarvestPageSources: async () => ({}), followupContext: async () => ({ email: 'hr@jpmchase.com', company: 'JPMorgan', title: 'Lead Architect' }), followupToTaken: () => true, followupAttachments: () => [], auditSend() {}, audit() {}, showToast() {} });
  tabUrl = 'https://ianhme.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX/job/912';
  let x = app(); await x.followupDetectContact(); t('the address on another employer\'s page is not taken', !x.jdContact && !x.err, [x.jdContact, String(x.err)]);
  x = app(); x.jdContact = { email: 'someone@lastjob.com' }; await x.followupDetectContact(); t('in the popup nothing is kept: it may be the job before\'s', !x.jdContact && !x.err, x.jdContact);
  global.window = { JG_FOLLOWUP_RUNNER: {} };
  x = app(); x.jdContact = { email: 'recruiter@jpmchase.com' }; await x.followupDetectContact(); t('...and the one found on the job\'s own page is kept', x.jdContact && x.jdContact.email === 'recruiter@jpmchase.com', x.jdContact);

  console.log('\n  3. NEVER TWICE');
  const two = await Promise.all([app().followupSend({ test: false }), app().followupSend({ test: false })]);
  t('two windows sending the same note at once: one email', mails.length === 1 && two.map((y) => y.state).sort().join() === 'sent,skipped', [mails, two]);
  t('every way of sending takes the same turn', /locks\.request\('jg-outbox-send', fn\)/.test(popup) && /'jg-outbox-' \+ name/.test(fs.readFileSync(path.join(DIR, 'followup-outbox.js'), 'utf8')) && /locked\('send'/.test(fs.readFileSync(path.join(DIR, 'followup-outbox.js'), 'utf8')));
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed'); process.exit(FAIL ? 1 : 0);
})();
