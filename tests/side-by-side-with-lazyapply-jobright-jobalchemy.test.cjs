// JOB GENIE SIDE BY SIDE WITH LAZYAPPLY, JOBRIGHT AND JOBALCHEMY (21 Dec 2026).
//
// Max runs all four extensions in one Chrome. Checked here:
// 1. LinkedIn: the page is marked data-jg-linkedin="on" while Job Genie's
//    Easy Apply driver is on, so Jobright's own LinkedIn driver keeps out of
//    the same dialog (two drivers pressing Next/Submit skip steps).
// 2. A LazyApply run applying in this tab ("Automation In Progress" panel):
//    Job Genie's LinkedIn driver neither fills nor presses anything.
// 3. JobAlchemy's boxes on the page (CV preview, PDF modal) are never
//    filled and never closed by Job Genie.
const {test} = require('node:test');
const assert = require('node:assert/strict');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); }
catch (e) { console.log('SKIP side-by-side: jsdom not installed'); process.exit(0); }
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const CORE = fs.readFileSync(path.join(DIR, 'autofill-core.js'), 'utf8');
const LI = fs.readFileSync(path.join(DIR, 'linkedin-autofill.js'), 'utf8');

function page(body, store) {
  const dom = new JSDOM('<!doctype html><body>' + body + '</body>', { url: 'https://www.linkedin.com/jobs/view/1/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.getClientRects = function () { return [{ width: 100, height: 20 }]; };
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  store = Object.assign({ linkedin_autofill_enabled: true, linkedin_autoadvance_enabled: true, linkedin_autosubmit_enabled: false }, store || {});
  const listeners = [];
  w.chrome = { storage: { local: { get: (k, cb) => { const o = {}; for (const x of [].concat(k)) if (x in store) o[x] = store[x]; if (cb) cb(o); return Promise.resolve(o); },
    set: (v, cb) => { Object.assign(store, v); if (cb) cb(); return Promise.resolve(); } }, onChanged: { addListener(f) { listeners.push(f); } } },
    runtime: { id: 'x', onMessage: { addListener() {} }, sendMessage: (m, cb) => cb && cb(null), lastError: null } };
  w.eval(CORE); w.eval(LI);
  w.__fire = (ch) => listeners.forEach((f) => f(ch, 'local'));
  return w;
}
const EASY_APPLY = '<div class="jobs-easy-apply-modal" role="dialog" data-test-modal><h2>Apply to Acme</h2>'
  + '<label for="ph">Mobile phone number</label><input id="ph" type="text">'
  + '<button aria-label="Continue to next step" id="next">Next</button></div>';
const LAZY_PANEL = '<div id="autoFillTemplate"><h3>Automation In Progress</h3><p>Job 3 of 40</p></div>';

test('the LinkedIn page is marked while Job Genie drives Easy Apply, and unmarked when it is switched off', () => {
  const w = page('');
  const on = w.document.documentElement.getAttribute('data-jg-linkedin');
  w.__fire({ linkedin_autofill_enabled: { oldValue: true, newValue: false } });
  const off = w.document.documentElement.getAttribute('data-jg-linkedin');
  w.close();
  assert.equal(on, 'on');
  assert.equal(off, null);
});

test('a LazyApply run in this tab: the auto flow stands aside and presses nothing', async () => {
  const w = page(LAZY_PANEL + EASY_APPLY);
  const clicked = [];
  w.document.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => clicked.push(b.id)));
  const r = await w.__JG_LINKEDIN_AUTO_FLOW__();
  const f = await w.__JG_LINKEDIN_FILL_NOW__();
  const phone = w.document.getElementById('ph').value;
  w.close();
  assert.equal(r.status, 'lazyapply');
  assert.equal(f.why, 'lazyapply-run');
  assert.deepEqual(clicked, []);
  assert.equal(phone, '');
});

test('no LazyApply run in this tab: Job Genie is not stopped', async () => {
  const w = page(EASY_APPLY);
  const here = w.__JG_LINKEDIN_LAZY_HERE__();
  w.close();
  assert.equal(here, false);
});

test("JobAlchemy's box is never closed, even when it says the application was sent", () => {
  const w = page('<div id="jobalchemy-pdf-modal" role="dialog"><h2>Your application was sent to Acme!</h2><button id="ja">Done</button></div>'
    + '<div role="dialog" id="li"><h2>Your application was sent to Acme!</h2><p>Next, find more good jobs</p><button id="li1">Not now</button></div>');
  const clicked = [];
  w.document.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => clicked.push(b.id)));
  w.__JG_LINKEDIN_CLOSE_AFTER_SENT__();
  w.close();
  assert.deepEqual(clicked, ['li1']);
});

test("a box inside JobAlchemy's panel is never filled; the form's own box is", async () => {
  const dom = new JSDOM('<form><label for="a">First name</label><input id="a" type="text">'
    + '<div id="jobalchemy-resume-preview-modal"><label for="b">First name</label><input id="b" type="text"></div></form>', { runScripts: 'outside-only' });
  const w = dom.window;
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
  w.eval(CORE);
  await w.AutofillCore.fillContainer(w.document, { first_name: 'Maxmilliam', last_name: 'Okafor' }, {});
  const a = w.document.getElementById('a').value, b = w.document.getElementById('b').value;
  w.close();
  assert.equal(a, 'Maxmilliam');
  assert.equal(b, '');
});
