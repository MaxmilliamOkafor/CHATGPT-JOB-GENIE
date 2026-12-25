// A RUNNER OUT OF SIGHT STARTS WITHOUT A FRAME (25 Dec 2026, 3.13.103 CI):
// the hidden copy of the popup that tailors an ad you only opened read the
// "tailor this job" note, then waited for requestAnimationFrame. A page in a
// minimised window or behind another tab draws no frames, so it never started,
// sat idle for 30 s and closed, while the banner said "Tailoring for ..." for
// ever. It now starts on the next frame or after 100 ms, whichever is first,
// and only once.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const DIR = process.env.JG_DIR || path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');

function method() {
  const a = src.indexOf('  async checkPendingAutomationTrigger() {');
  assert.ok(a > 0, 'checkPendingAutomationTrigger found');
  const b = src.indexOf('\n  /**', a);
  const body = src.slice(a, b).replace('async checkPendingAutomationTrigger()', 'async function checkPendingAutomationTrigger()');
  return body;
}

function harness({ frames, note }) {
  const store = { pending_extract_apply: note, autoTriggerEnabled: true };
  const chrome = {
    storage: { local: {
      get: (keys, cb) => { const o = {}; (Array.isArray(keys) ? keys : [keys]).forEach((k) => { if (k in store) o[k] = store[k]; }); if (cb) { cb(o); return; } return Promise.resolve(o); },
      remove: (keys) => { (Array.isArray(keys) ? keys : [keys]).forEach((k) => delete store[k]); return Promise.resolve(); },
    } },
  };
  const queued = [];
  const raf = (fn) => { if (frames) queued.push(fn); return 1; };
  const timers = [];
  const st = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  const self = {
    runs: 0,
    currentJob: { url: 'https://jobs.example.com/acme/1' },
    showRunnerAtWork: async () => false,
    alreadyDoneFor: async () => '',
    _keepWorkdayDocsIfMissing: async () => {},
    showAlreadyDone: () => { self.done = true; },
    runAutomatic(fn) { self.runs++; fn(); },
    triggerExtractApplyWithUI() { self.triggered = (self.triggered || 0) + 1; },
  };
  const fn = new Function('chrome', 'window', 'requestAnimationFrame', 'setTimeout', 'console', method() + '\nreturn checkPendingAutomationTrigger;')(chrome, {}, raf, st, { log() {}, warn() {}, error() {} });
  return { self, run: () => fn.call(self), queued, timers, store };
}

const fresh = () => ({ triggeredFromAutomation: true, timestamp: Date.now(), jobInfo: { title: 'Senior Software Engineer', url: 'https://jobs.example.com/acme/1' } });

test('a page that draws no frames still starts the run', async () => {
  const h = harness({ frames: false, note: fresh() });
  await h.run();
  assert.strictEqual(h.self.runs, 0, 'not before the wait');
  const t = h.timers.find((x) => x.ms <= 200);
  assert.ok(t, 'a short timer stands in for the frame');
  t.fn();
  assert.strictEqual(h.self.runs, 1);
  assert.strictEqual(h.self.triggered, 1);
  assert.ok(!('pending_extract_apply' in h.store), 'the note is used up');
});

test('a page that draws frames starts once, not twice', async () => {
  const h = harness({ frames: true, note: fresh() });
  await h.run();
  h.queued.forEach((f) => f());
  h.timers.filter((x) => x.ms <= 200).forEach((x) => x.fn());
  assert.strictEqual(h.self.runs, 1);
  assert.strictEqual(h.self.triggered, 1);
});

test('an old note still starts nothing', async () => {
  const n = fresh(); n.timestamp = Date.now() - 60000;
  const h = harness({ frames: false, note: n });
  await h.run();
  h.timers.forEach((x) => x.fn());
  assert.strictEqual(h.self.runs, 0);
});
