// A WORKDAY START DATE FOLLOWS THE NOTICE PERIOD.
//
// Reported 16 Dec 2026: on Workday's Application Questions page the old
// fallback answered every start-date question "Within 2 weeks" (or picked
// "Immediately") and saved it for every later form, though the notice
// period in the profile is one month. It now asks the shared answer engine,
// which reads the notice period, and leaves the question empty when the
// profile gives none instead of guessing.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const DIR = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
function load(withCore) {
  const store = {};
  const win = { location: { href: 'https://acme.wd3.myworkdayjobs.com/en-US/careers/job/Dublin/x/apply' }, addEventListener() {} };
  const ctx = { window: win, console: { log() {}, warn() {}, error() {} }, setTimeout, clearTimeout,
    document: { body: { textContent: '' }, querySelectorAll: () => [], querySelector: () => null, addEventListener() {} },
    chrome: { storage: { local: { get(k, cb) { cb({}); }, set(o, cb) { Object.assign(store, o); cb && cb(); } } }, runtime: { sendMessage() {}, onMessage: { addListener() {} } } } };
  win.window = win; ctx.self = win; ctx.globalThis = ctx;
  vm.createContext(ctx);
  if (withCore) { vm.runInContext(read('autofill-core.js'), ctx); if (!win.AutofillCore && ctx.AutofillCore) win.AutofillCore = ctx.AutofillCore; }
  vm.runInContext(read('workday-handlers.js'), ctx);
  return win.AIAutofill;
}
const A = load(true);
t('handlers loaded', !!(A && A.patternMatch), 'no AIAutofill');
const P = { notice_period: '1 month' };
const O = ['Immediately', 'Within 2 weeks', 'Within 1 month', 'More than 1 month'];
for (const q of ['When can you start?', 'What is your desired start date?', 'What is your earliest availability date?']) {
  const got = A.patternMatch(q, O, P);
  t(q + ' -> Within 1 month', got === 'Within 1 month', JSON.stringify(got));
}
const free = A.patternMatch('When can you start?', [], P);
t('free text says one month', /1 month|one month/i.test(String(free)), JSON.stringify(free));
const none = A.patternMatch('When can you start?', O, {});
t('no notice period in the profile: no guess', none !== 'Within 2 weeks' && none !== 'Immediately', JSON.stringify(none));
const bare = load(false).patternMatch('When can you start?', O, P);
t('without the answer engine: left empty, never "2 weeks"', bare == null, JSON.stringify(bare));
t('"When can you interview?" is not a start date', A.patternMatch('When can you interview?', O, P) !== 'Within 1 month', 'treated as a start date');
// An answer the old default saved is dropped on load; the user's own is kept.
(async () => {
  const vm2 = require('vm'); const store = { saved_responses: { 'when can you start': { answer: 'Within 2 weeks' }, 'what is your desired start date': { answer: 'Within 3 months' }, 'are you willing to relocate': { answer: 'Yes' } } };
  const win = { location: { href: 'https://x' }, addEventListener() {} }; win.window = win;
  const ctx = { window: win, console: { log() {} }, setTimeout, document: { body: { textContent: '' }, querySelectorAll: () => [], querySelector: () => null, addEventListener() {} },
    chrome: { storage: { local: { get(k, cb) { cb(JSON.parse(JSON.stringify(store))); }, set(o, cb) { Object.assign(store, o); cb && cb(); } } }, runtime: { sendMessage() {}, onMessage: { addListener() {} } } } };
  vm2.createContext(ctx); vm2.runInContext(read('workday-handlers.js'), ctx);
  await win.SavedResponses.load();
  const keys = Object.keys(store.saved_responses);
  t('saved "Within 2 weeks" dropped, own answers kept', !keys.includes('when can you start') && keys.includes('what is your desired start date') && keys.includes('are you willing to relocate'), JSON.stringify(keys));
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
