// AFTER A LINKEDIN EASY APPLY SUBMIT, TWO THINGS STOPPED THE RUN (21 Dec 2026).
//
// 1. LinkedIn's own prompts after "Your application was sent" -- "Turn your
//    resume into a profile" and "Next, find more good jobs" -- stayed open
//    over the job. Only their Done / Not now is pressed, never "Update
//    profile" or "Answer questions", and never a button of any other box.
// 2. "Are you able to lead end-to-end solution architecture across the
//    Microsoft Power Platform?" (Auxilion) was left blank and stopped the
//    flow. A question about doing the work itself is answered Yes, like the
//    default for years of X.
const {test} = require('node:test');
const assert = require('node:assert/strict');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); }
catch (e) { console.log('SKIP linkedin-after-sent: jsdom not installed'); process.exit(0); }
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const CORE = fs.readFileSync(path.join(DIR, 'autofill-core.js'), 'utf8');
const LI = fs.readFileSync(path.join(DIR, 'linkedin-autofill.js'), 'utf8');

function page(body) {
  const dom = new JSDOM('<!doctype html><body>' + body + '</body>', { url: 'https://www.linkedin.com/jobs/view/1/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.getClientRects = function () { return [{ width: 100, height: 20 }]; };
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  const store = { linkedin_autofill_enabled: false };
  w.chrome = { storage: { local: { get: (k, cb) => { const o = {}; for (const x of [].concat(k)) if (x in store) o[x] = store[x]; if (cb) cb(o); return Promise.resolve(o); },
    set: (v, cb) => { Object.assign(store, v); if (cb) cb(); return Promise.resolve(); } }, onChanged: { addListener() {} } },
    runtime: { id: 'x', onMessage: { addListener() {} }, sendMessage: (m, cb) => cb && cb(null), lastError: null } };
  w.eval(CORE); w.eval(LI);
  return w;
}

test('LinkedIn prompts after a sent application are closed with Not now / Done only', () => {
  const w = page(
    '<div role="dialog" id="a"><h2>Your application was sent to Auxilion!</h2><p>Next, find more good jobs</p><button id="a1">Not now</button><button id="a2">Answer questions</button></div>'
    + '<div role="dialog" id="b"><h2>Turn your resume into a profile</h2><button id="b1">Not now</button><button id="b2">Update profile</button></div>'
    + '<div role="dialog" id="c"><h2>Save this search?</h2><button id="c1">Not now</button></div>');
  const clicked = [];
  w.document.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => clicked.push(b.id)));
  if (typeof w.__JG_LINKEDIN_CLOSE_AFTER_SENT__ !== 'function') { w.close(); assert.fail('no close hook'); }
  w.__JG_LINKEDIN_CLOSE_AFTER_SENT__();
  w.close();
  assert.deepEqual(clicked.sort(), ['a1', 'b1']);
});

test('"Are you able to lead ... architecture" is answered Yes', () => {
  const w = page('');
  const C = w.AutofillCore;
  const P = { first_name: 'Max', last_name: 'Okafor', country: 'Ireland', city: 'Dublin' };
  const a = C.yesNoFor('Are you able to Lead end-to-end solution architecture across the Microsoft Power Platform (incl. Power Apps (Canvas & Model-Driven), Power Automate, Power BI, Dataverse and Power Pages)', P, ['Yes', 'No']);
  if (a !== 'Yes') w.close();
  assert.equal(a, 'Yes');
  const b = C.yesNoFor('Can you design scalable cloud architectures?', P, ['Yes', 'No']);
  w.close();
  assert.equal(b, 'Yes');
});
