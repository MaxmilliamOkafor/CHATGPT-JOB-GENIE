// FORMS MEASURED LIVE ON 22 DEC 2026 (3.13.74): Personio, Recruitee,
// Paylocity and Pinpoint, filled by the real filler with a made-up person.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'autofill-core.js'), 'utf8');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) {}
const P = {
  first_name: 'Alex', last_name: 'Testperson', email: 'alex@example.com', phone: '+353 87 000 0000',
  city: 'Dublin', state: 'Dublin, IE', country: 'Ireland', authorized_countries: ['Ireland'], skills: ['Python'],
  professional_experience: [{ title: 'Data Analyst', company: 'Example Ltd' }],
};
function page(html, url) {
  const dom = new JSDOM('<!doctype html><body>' + html, { url: url || 'https://example.com/apply', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.Element.prototype.getBoundingClientRect = () => ({ width: 200, height: 30, top: 0, left: 0, right: 200, bottom: 30 });
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  w.eval(SRC);
  return w;
}
const skip = !JSDOM;

test('"worked with us" is about the employer, never a skill', { skip }, () => {
  const C = page('').AutofillCore;
  assert.equal(C.yesNoFor('Have you worked with us before?', P), '');
  assert.equal(C.yesNoFor('Have you worked with us before?', { ...P, _company: 'Acme' }), 'No');
  assert.equal(C.yesNoFor('Have you worked with us before?', { ...P, _company: 'Example Ltd' }), 'Yes');
  assert.equal(C.yesNoFor('Have you applied for a job with us before?', P), 'No');
});

test('sponsorship where you live now is not read as where the job is', { skip }, () => {
  const C = page('').AutofillCore;
  const p = { ...P, _jobLocation: 'London, United Kingdom' };
  assert.equal(C.yesNoFor("Do you require visa sponsorship to work in the country you're currently based?", p), 'No');
  assert.equal(C.yesNoFor('Do you require visa sponsorship to work in this country?', p), 'Yes');
});

test('"(City, country)" gets the city and the country', { skip }, () => {
  const C = page('').AutofillCore;
  assert.equal(C.answerFor('Where are you currently located? (City, country)', P, {}), 'Dublin, Ireland');
});

test('Personio: First and Last under one Name heading', { skip }, async () => {
  const w = page('<label for="a">First</label><input id="a" name="first_name"><label for="b">Last</label><input id="b" name="last_name">');
  await w.AutofillCore.fillContainer(w.document, P, {});
  assert.equal(w.document.getElementById('a').value, 'Alex');
  assert.equal(w.document.getElementById('b').value, 'Testperson');
});

test('Recruitee: a box holding only the job country code gets the whole number; a typed number stays', { skip }, async () => {
  const w = page('<div><button aria-label="Select country calling code: Philippines" aria-haspopup="listbox"></button><label for="t">Phone number</label><input type="tel" id="t" value="+63"></div>'
    + '<div><label for="u">Mobile</label><input type="tel" id="u" value="+63 917 000 0000"></div>');
  await w.AutofillCore.fillContainer(w.document, P, {});
  assert.equal(w.document.getElementById('t').value, '+353 87 000 0000');
  assert.equal(w.document.getElementById('u').value, '+63 917 000 0000');
});

test('Paylocity: opening a list never picks an answer', { skip }, async () => {
  const w = page('<div id="q" data-for="x" aria-label="May we text you?" role="combobox" aria-haspopup="true" class="rw-dropdownlist rw-widget"><div class="rw-input">--</div></div>');
  const q = w.document.getElementById('q');
  q.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') q.querySelector('.rw-input').textContent = 'Yes'; });
  await w.AutofillCore.fillContainer(w.document, P, {});
  assert.equal(q.textContent.trim(), '--');
});

test('Paylocity: the country goes from its preset United States to yours, and a choice of yours stays', { skip }, async () => {
  const html = (shown) => '<div id="public-site-address-country-select-wrapper"><div class="pcty-input-select-input-container"><div class="input-select-input-single-value">' + shown + '</div>'
    + '<input id="public-site-address-country"></div></div><div id="public-site-address-country-dropdown-list-container"><div role="listitem">Ireland</div><div role="listitem">Northern Ireland</div></div>';
  for (const [shown, want] of [['United States', 'Ireland'], ['France', 'France']]) {
    const w = page(html(shown), 'https://recruiting.paylocity.com/Recruiting/Jobs/Apply/1');
    const v = w.document.querySelector('.input-select-input-single-value');
    w.document.querySelectorAll('[role=listitem]').forEach((r) => r.addEventListener('click', () => { v.textContent = r.textContent; }));
    await w.AutofillCore.fillContainer(w.document, P, {});
    assert.equal(v.textContent, want);
  }
});

test('Pinpoint: the required data-processing box is ticked on Apply for me only', { skip }, async () => {
  const html = '<input type="checkbox" id="c" required><label for="c">(Required) Allow us to process your personal information. *</label>'
    + '<input type="checkbox" id="m"><label for="m">Allow us to process your details for marketing</label>';
  const a = page(html); await a.AutofillCore.fillContainer(a.document, P, { allowConsent: true });
  assert.equal(a.document.getElementById('c').checked, true);
  assert.equal(a.document.getElementById('m').checked, false);
  const b = page(html); await b.AutofillCore.fillContainer(b.document, P, {});
  assert.equal(b.document.getElementById('c').checked, false);
});
