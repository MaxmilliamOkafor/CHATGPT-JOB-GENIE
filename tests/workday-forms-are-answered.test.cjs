// WORKDAY'S OWN CONTROLS ARE ANSWERED, NOT LEFT AT "NEEDS YOU".
//
// Checked in Chromium against Workday-style controls: 13 of 17 were
// filled. "Phone Device Type" read as the phone number; "Not Declared"
// was not seen as the decline option; a start date split into month, day
// and year boxes got "1 month" typed into the month; the disability page's
// "check one of the boxes" and its signature date stayed empty.
const { test } = require('node:test');
const assert = require('node:assert/strict');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { console.log('SKIP workday-forms: jsdom not installed'); process.exit(0); }
const fs = require('node:fs'), path = require('node:path');
const C = require('../autofill-core.js');

test('"Phone Device Type" is the device, not the number', () => {
  assert.equal(C.answerFor('Phone Device Type', { phone: '+353 87 123 4567' }), 'Mobile');
});
test('"Not Declared" and "Undeclared" are decline options', () => {
  assert.equal(C._isDecline('Not Declared'), true);
  assert.equal(C._isDecline('Undeclared'), true);
  assert.equal(C._isDecline('Female'), false);
});

async function page(html) {
  const dom = new JSDOM('<!doctype html><html><body><form>' + html + '</form></body></html>', { runScripts: 'outside-only' });
  const w = dom.window;
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
  w.HTMLElement.prototype.getClientRects = function () { return [{ width: 100, height: 20 }]; };
  w.eval(fs.readFileSync(path.join(__dirname, '..', 'autofill-core.js'), 'utf8'));
  await w.AutofillCore.fillContainer(w.document, { first_name: 'Max', last_name: 'Okafor', notice_period: '1 month', country: 'Ireland' }, { allowConsent: true });
  return w.document;
}

test('a date split into month, day and year boxes is filled as one date', async () => {
  const d = await page(`<div><label for="dm">When are you available to start?*</label><div data-automation-id="dateInputWrapper">
    <input id="dm" data-automation-id="dateSectionMonth-input" aria-label="Month" placeholder="MM"><input id="dd" data-automation-id="dateSectionDay-input" aria-label="Day" placeholder="DD">
    <input id="dy" data-automation-id="dateSectionYear-input" aria-label="Year" placeholder="YYYY"></div></div>`);
  const got = ['dm', 'dd', 'dy'].map((id) => d.getElementById(id).value);
  assert.ok(/^\d{2}$/.test(got[0]) && /^\d{2}$/.test(got[1]) && /^\d{4}$/.test(got[2]), got.join('/'));
  const when = new Date(Number(got[2]), Number(got[0]) - 1, Number(got[1]));
  const days = Math.round((when - new Date()) / 86400000);
  assert.ok(days >= 28 && days <= 31, 'about a month away: ' + days);
});
test('an employment-history date is left alone', async () => {
  const d = await page(`<div><label for="fm">From*</label><div><input id="fm" aria-label="Month" placeholder="MM"><input id="fy" aria-label="Year" placeholder="YYYY"></div></div>`);
  assert.equal(d.getElementById('fm').value + d.getElementById('fy').value, '');
});
test('"check one of the boxes" on the disability page ticks the decline option, and the signature date is today', async () => {
  const d = await page(`<fieldset><legend>Please check one of the boxes below*</legend>
    <div><input type="checkbox" id="c1"><label for="c1">Yes, I have a disability (or previously had a disability)</label></div>
    <div><input type="checkbox" id="c2"><label for="c2">No, I do not have a disability and have not had one in the past</label></div>
    <div><input type="checkbox" id="c3"><label for="c3">I do not want to answer</label></div></fieldset>
    <div><label for="sd">Date*</label><input id="sd" type="date"></div>`);
  assert.deepEqual(['c1', 'c2', 'c3'].map((id) => d.getElementById(id).checked), [false, false, true]);
  const t = new Date();
  assert.equal(d.getElementById('sd').value, t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'));
});
test('an ordinary checkbox list (skills, locations) is never ticked', async () => {
  const d = await page(`<fieldset><legend>Which offices could you work from?</legend>
    <div><input type="checkbox" id="o1"><label for="o1">Dublin</label></div><div><input type="checkbox" id="o2"><label for="o2">Prefer not to say</label></div></fieldset>`);
  assert.deepEqual(['o1', 'o2'].map((id) => d.getElementById(id).checked), [false, false]);
});
