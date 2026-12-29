// Max, 28 Dec 2026: "auto-filling the location as Lucan, Ireland instead of Dublin, Ireland".
// LazyApply's shared answers carry the postal town. A location question gets the city;
// a postal address keeps the town.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
const ROOT = process.env.JG_DIR || path.join(__dirname, '..');
const ME = { first_name: 'Sam', last_name: 'Lee', address: '1 Test Street', city: 'Lucan', state: 'Dublin', country: 'Ireland', zip_code: 'K78 X000', citizenship: 'Irish' };
function page(html, url) {
  const w = new JSDOM('<body>' + html + '</body>', { url: url || 'https://job-boards.greenhouse.io/acme/jobs/1', runScripts: 'outside-only', pretendToBeVisual: true }).window;
  w.HTMLElement.prototype.getClientRects = function () { return [1]; };
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 200, height: 30, top: 10, left: 10, right: 210, bottom: 40 });
  w.HTMLElement.prototype.scrollIntoView = () => {};
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentElement; } });
  w.CSS = w.CSS || { escape: (s) => String(s).replace(/["\\]/g, '\\$&') };
  for (const f of ['ats-platforms.js', 'autofill-core.js']) w.eval(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  return w;
}
const box = (id, l) => `<div><label for="${id}">${l}</label><input type="text" id="${id}"></div>`;

test('location questions name the city and the country', () => {
  const w = page(''), a = (q, p = ME) => w.AutofillCore.answerFor(q, p, {});
  for (const q of ['Location', 'Current location', 'Where are you currently based?', 'Location (City, Country)', 'Where do you plan on working from (for payroll tax purposes)?']) assert.equal(a(q), 'Dublin, Ireland', q);
  assert.equal(a('Location (City)'), 'Dublin');
  assert.equal(a('City'), 'Dublin');
  assert.equal(a('Location', { ...ME, state: '' }), 'Dublin, Ireland', 'no county saved');
  assert.equal(a('Location', { ...ME, city: 'Dublin' }), 'Dublin, Ireland');
  assert.equal(a('Location', { ...ME, city: 'Athlone', state: 'Westmeath' }), 'Athlone, Westmeath', 'no city of that name');
  assert.equal(a('Location', { ...ME, city: 'Austin', state: 'Texas', country: 'United States' }), 'Austin, Texas');
  w.close();
});
test('a postal address keeps the town', async () => {
  const w = page('<form>' + box('a', 'Street address') + box('c', 'City') + box('z', 'Postal Code') + '</form>');
  await w.AutofillCore.fillContainer(w.document, ME, {});
  assert.equal(w.document.getElementById('c').value, 'Lucan');
  assert.match(w.AutofillCore.answerFor('Address (Optional)', ME, {}), /Lucan/);
  w.close();
  const wd = page('', 'https://acme.wd3.myworkdayjobs.com/en-US/x/job/y/apply');
  assert.equal(wd.AutofillCore.answerFor('City', ME, {}), 'Lucan');
  wd.close();
});
test('yes/no questions know both names', () => {
  const w = page(''), y = (q, p = ME) => w.AutofillCore.yesNoFor(q, p);
  assert.equal(y('Do you live in Dublin?'), 'Yes');
  assert.equal(y('Are you currently based in Lucan?'), 'Yes');
  assert.equal(y('Are you located in or willing to relocate to Dublin?', { ...ME, willing_to_relocate: false }), 'Yes');
  assert.equal(y('Do you currently live in Germany?'), 'No');
  w.close();
});
for (const [name, first] of [['Lucan listed first', ['Lucan, Ontario, Canada', 'Lucan, Ireland', 'Dublin, Ohio, United States', 'Dublin, Ireland']], ['Dublin, Ohio first', ['Dublin, Ohio, United States', 'Dublin, California, United States', 'Dublin, Ireland', 'Lucan, Ireland']]]) test('Greenhouse list: ' + name, async () => {
  const w = page(`<form><div class="select__container"><label for="candidate-location" id="cl">Location (City)*</label><div class="select-shell"><div class="select__control"><div class="select__value-container"><div id="sv"></div><input id="candidate-location" class="select__input" type="text" role="combobox" aria-required="true" aria-autocomplete="list" aria-labelledby="cl" aria-controls="lb"></div></div></div></div></form>`);
  const d = w.document, i = d.getElementById('candidate-location'), typed = [];
  i.addEventListener('input', () => { const old = d.getElementById('lb'); if (old) old.remove(); if (!i.value) return; typed.push(i.value);
    const lb = d.createElement('div'); lb.id = 'lb'; lb.setAttribute('role', 'listbox');
    for (const t of first.filter((x) => x.toLowerCase().startsWith(i.value.split(',')[0].trim().toLowerCase()))) { const o = d.createElement('div'); o.setAttribute('role', 'option'); o.className = 'select__option'; o.textContent = t; const go = () => { d.getElementById('sv').className = 'select__single-value'; d.getElementById('sv').textContent = t; i.value = ''; lb.remove(); }; o.addEventListener('click', go); lb.appendChild(o); }
    d.body.appendChild(lb); });
  await w.AutofillCore.fillContainer(d, ME, {});
  assert.equal(d.getElementById('sv').textContent, 'Dublin, Ireland', 'typed: ' + typed.join('|'));
  w.close();
});
test('"Are you a former Motive Employee?" is read with the name in the middle', () => {
  const w = page(''), y = (q, more) => w.AutofillCore.yesNoFor(q, { ...ME, _company: 'Motive', professional_experience: [{ company: 'Meta Platforms Inc' }, { company: 'Accenture plc' }], ...more });
  assert.equal(y('Are you a former Motive Employee?'), 'No');
  assert.equal(y('Are you a current or former Accenture employee?', { _company: 'Accenture' }), 'Yes');
  assert.equal(y('Are you a former Accenture team member?'), 'Yes');
  assert.equal(y('Are you a former Motive Employee?', { professional_experience: [] }), '', 'no history: yours to say');
  w.close();
});
test('"If you selected Other, please specify" is left alone', () => {
  const w = page('');
  assert.equal(w.AutofillCore.answerFor('If you selected "Employee Referral" or "Other", could you please specify?', ME, {}), '');
  w.close();
});
