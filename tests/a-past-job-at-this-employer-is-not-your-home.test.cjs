// Citi Workday live test, 25 Dec 2026: after "Have you ever been employed by
// Citi?" (Yes), "What was your work location?" got your home address and
// "What was your work email?" your personal Gmail.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const DIR = process.env.JG_DIR || path.join(__dirname, '..');
const dom = new JSDOM('<body></body>', { runScripts: 'outside-only' });
dom.window.eval(fs.readFileSync(path.join(DIR, 'autofill-core.js'), 'utf8'));
const C = dom.window.AutofillCore;
const base = { first_name: 'Test', last_name: 'Person', email: 'me@example.com', city: 'Lucan', state: 'Dublin', country: 'Ireland',
  professional_experience: [{ company: 'Meta', location: 'Dublin, Ireland' }, { company: 'Citi', location: 'London, United Kingdom' }] };
for (const co of ['Citi', '02623 Citibank Europe plc']) {
  test('work location at ' + co + ' is where you worked there', () => {
    assert.strictEqual(C.answerFor('What was your work location?', Object.assign({}, base, { _company: co }), {}), 'London, United Kingdom');
  });
}
test('your work email there is not your own email', () => {
  assert.strictEqual(C.answerFor('What was your work email?', Object.assign({}, base, { _company: 'Citi' }), {}), '');
});
test('an employer not in your history gets no location', () => {
  assert.strictEqual(C.answerFor('What was your work location?', Object.assign({}, base, { _company: 'Fidelity' }), {}), '');
});
test('your own email and city questions are unchanged', () => {
  assert.strictEqual(C.answerFor('Email address', base, {}), 'me@example.com');
});
