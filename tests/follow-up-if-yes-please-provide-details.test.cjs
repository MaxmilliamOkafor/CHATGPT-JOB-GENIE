// "IF YOU ANSWERED YES TO THE ABOVE QUESTION, PLEASE PROVIDE DETAILS."
//
// A follow-up box that depends on the question above it (Max's screenshot,
// 21 Dec 2026). Asked on its own it has no answer, so a required one left
// the step stuck even when the answer above was No and there was nothing to
// explain. Now the answer just given above decides: the condition not met
// -> "N/A"; met -> left for the applicant (details are never invented).
const {test} = require('node:test');
const assert = require('node:assert/strict');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); }
catch (e) { console.log('SKIP follow-up: jsdom not installed'); process.exit(0); }

const MAX = { first_name: 'Maxmilliam', last_name: 'Okafor', country: 'Ireland', city: 'Dublin', authorized_countries: ['IE'],
  visa_required: false, needs_sponsorship: false, citizenship: 'EU Citizen' };

const select = (id, q, opts) => `<div class="field"><label for="${id}">${q} *</label><select id="${id}" required><option value="">Select...</option>${opts.map((o) => `<option>${o}</option>`).join('')}</select></div>`;
const box = (id, q) => `<div class="field"><label for="${id}">${q} *</label><textarea id="${id}" required></textarea></div>`;

async function fill(html, profile) {
  const dom = new JSDOM(`<form>${html}</form>`, { runScripts: 'outside-only' });
  const w = dom.window;
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
  w.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'autofill-core.js'), 'utf8'));
  await w.AutofillCore.fillContainer(w.document, profile, {});
  const out = {}; w.document.querySelectorAll('select,textarea').forEach((el) => { out[el.id] = el.tagName === 'SELECT' ? (el.options[el.selectedIndex] || {}).text : el.value; });
  w.close();
  return out;
}

test('the answer above was No: "If you answered yes ... provide details" gets N/A', async () => {
  const got = await fill(select('q1', 'Will you now or in the future require visa sponsorship to work in Ireland?', ['Yes', 'No'])
    + box('q2', 'If you answered yes to the above question, please provide details.'), MAX);
  assert.equal(got.q1, 'No');
  assert.equal(got.q2, 'N/A');
});

test('"If yes, please explain" and "If so, please specify" after a No get N/A', async () => {
  const got = await fill(select('a', 'Do you require sponsorship?', ['Yes', 'No']) + box('b', 'If yes, please explain')
    + select('c', 'Will you require visa sponsorship now or in the future?', ['Yes', 'No']) + box('d', 'If so, please specify'), MAX);
  assert.deepEqual([got.a, got.b, got.c, got.d], ['No', 'N/A', 'No', 'N/A']);
});

test('"If no, please explain" after a Yes gets N/A', async () => {
  const got = await fill(select('a', 'Are you legally authorised to work in Ireland?', ['Yes', 'No']) + box('b', 'If no, please explain.'), MAX);
  assert.deepEqual([got.a, got.b], ['Yes', 'N/A']);
});

test('the condition is met (answered Yes): the details are left for you, never invented', async () => {
  const got = await fill(select('a', 'Are you legally authorised to work in Ireland?', ['Yes', 'No']) + box('b', 'If yes, please provide details.'), MAX);
  assert.deepEqual([got.a, got.b], ['Yes', '']);
});

test('the question above is still open: the follow-up is left too', async () => {
  const got = await fill(select('a', 'Which of our offices have you visited?', ['London', 'Paris']) + box('b', 'If you answered yes to the above question, please provide details.'), MAX);
  assert.equal(got.b, '');
});

test('an ordinary open question is not touched', async () => {
  const got = await fill(box('b', 'Please provide details of a project you are proud of.'), MAX);
  assert.equal(got.b, '');
});
