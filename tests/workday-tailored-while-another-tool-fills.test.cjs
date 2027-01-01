// 15 Dec 2026, Genesys Senior Software Engineer - Python (LazyApply run):
// My Experience got the stored base CV. Job Genie asked for tailoring from
// the application, but tailoring lives in the popup and nobody opened it;
// the note expired after 30 s. Now the background opens a hidden copy of
// the popup (tailor-runner.js) for a tab another tool is filling.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const root = path.join(__dirname, '..');
let pass = 0, fail = 0;
function check(name, fn) { return Promise.resolve().then(fn).then(() => { pass++; console.log('ok', name); }, (e) => { fail++; console.log('FAIL', name, e && e.message); }); }

const bg = fs.readFileSync(path.join(root, 'background.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'popup.html'), 'utf8');
const popup = fs.readFileSync(path.join(root, 'popup.js'), 'utf8');
const runnerSrc = fs.readFileSync(path.join(root, 'tailor-runner.js'), 'utf8');

function runner(search, opts = {}) {
  const sent = [], removed = [], timers = [];
  const doc = { title: '', btn: { disabled: !!opts.busy, classList: { contains: () => false } } };
  const chrome = {
    runtime: { lastError: null, sendMessage(m, cb) { sent.push(m); if (typeof cb === 'function') cb(); return Promise.resolve(); } },
    tabs: {
      query: () => Promise.resolve([{ id: 999, active: true }]),
      create: (p) => Promise.resolve(Object.assign({ id: 5 }, p)),
      get: (id) => Promise.resolve({ id, url: 'https://genesys.wd1.myworkdayjobs.com/x' }),
      getCurrent: (cb) => cb({ id: 77 }),
      remove: (id) => { removed.push(id); return Promise.resolve(); },
      sendMessage: () => Promise.resolve(),
    },
  };
  const win = { close() {} };
  const ctx = { chrome, location: { search }, URLSearchParams, document: { set title(v) { doc.title = v; }, getElementById: () => doc.btn }, window: win,
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; }, console };
  ctx.window = win;
  vm.createContext(ctx);
  vm.runInContext(runnerSrc.replace(/window\./g, 'window.'), Object.assign(ctx, { window: Object.assign(win, {}) }));
  return { ctx, win, chrome, sent, removed, timers, doc };
}

(async () => {
  await check('popup.html loads the runner before popup.js', () => {
    const a = html.indexOf('tailor-runner.js'), b = html.indexOf('src="popup.js"');
    assert(a > 0 && b > a);
  });
  await check('a trigger with the popup closed opens the runner for that tab', () => {
    assert(/Popup not open, stored pending trigger[\s\S]{0,1600}openTailorRunner\(sender\.tab\.id, !!message\.adPage, note\)/.test(bg));
  });
  await check('the runner opens only while another tool fills the tab or for a Workday ad in front, once per tab, never on a Bulk Apply tab', () => {
    const fn = bg.slice(bg.indexOf('async function openTailorRunner'), bg.indexOf('// Main auto-trigger handler'));
    assert(/JGLazy\.running\(\)/.test(fn) && /if \(!tool\) return false/.test(fn));
    assert(/const ad = !tool && await workdayAdInFront\(tabId, adPage\);/.test(fn) && /'&ad=1'/.test(fn));
    assert(/isBulkTab\(tabId\)/.test(fn) && /tailorRunners\.get\(tabId\)/.test(fn) && /isAutoTriggerEnabled\(\)/.test(fn));
    assert(/\?tailorTab=/.test(fn) && /QuietTab\.open/.test(fn));
  });
  await check('the runner ignores triggers from other tabs but still reads its own note', () => {
    assert(/JG_BULK_RUNNER \|\| window\.JG_FOLLOWUP_RUNNER \|\| window\.JG_TAILOR_RUNNER\) return false;/.test(popup));
    const pend = popup.slice(popup.indexOf('async checkPendingAutomationTrigger'), popup.indexOf('async checkPendingAutomationTrigger') + 300);
    assert(!/JG_TAILOR_RUNNER/.test(pend));
  });
  await check("the runner answers 'active tab' with the job's tab", async () => {
    const r = runner('?tailorTab=42');
    assert.strictEqual(r.win.JG_TAILOR_RUNNER.tabId, 42);
    const [t] = await r.chrome.tabs.query({ active: true, lastFocusedWindow: true });
    assert.strictEqual(t.id, 42);
  });
  await check('the runner closes itself once tailoring is complete', async () => {
    const r = runner('?tailorTab=42', { busy: true });
    r.chrome.runtime.sendMessage({ action: 'EXTRACT_APPLY_COMPLETE' });
    const t = r.timers.find((x) => x.ms === 4000); assert(t); t.f();
    assert.deepStrictEqual(r.removed, [77]);
    assert(r.sent.some((m) => m.action === 'JG_TAILOR_RUNNER_DONE' && m.tabId === 42));
  });
  await check('a runner with nothing to do does not linger', () => {
    const r = runner('?tailorTab=42', { busy: false });
    let t = r.timers.find((x) => x.ms === 20000); t.f();
    t = r.timers.filter((x) => x.ms === 10000).pop(); t.f();
    const c = r.timers.filter((x) => x.ms === 0).pop(); assert(c, 'closes'); c.f();
    assert.deepStrictEqual(r.removed, [77]);
  });
  await check('a runner for an ad you only opened never applies', () => {
    assert.strictEqual(runner('?tailorTab=42&ad=1').win.JG_TAILOR_RUNNER.ad, true);
    assert.strictEqual(runner('?tailorTab=42').win.JG_TAILOR_RUNNER.ad, false);
    const fill = popup.slice(popup.indexOf('async fillFormAfterTailor()'));
    assert(fill.indexOf('JG_TAILOR_RUNNER.ad ||') > 0 && fill.indexOf('JG_TAILOR_RUNNER.ad ||') < fill.indexOf('ApplyDriver.run(tab.id'));
  });
  await check('a plain popup is not a runner', () => {
    const r = runner('');
    assert(!r.win.JG_TAILOR_RUNNER && r.removed.length === 0 && r.timers.length === 0);
  });
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
})();
