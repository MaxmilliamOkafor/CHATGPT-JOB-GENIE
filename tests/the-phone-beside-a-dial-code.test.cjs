// "+3530874261508" BESIDE A "+353" PICKER (Greenhouse, 5 Nov).
//
// The form had its own Country box showing the Irish flag and +353, and
// the phone box got the whole profile number: the code twice and the
// trunk 0 that is never dialled after it. The picker's label was
// "Country", so the "country code" label check never saw it. Any picker
// beside the phone box that shows "+<code>" now counts, and the phone box
// gets the number after the code.
const {test} = require('node:test');
const assert = require('node:assert/strict');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); }
catch (e) { console.log('SKIP phone-beside-a-dial-code: jsdom not installed'); process.exit(0); }
const core = require('../autofill-core.js');

async function fill(html, profile) {
  const dom = new JSDOM(`<form>${html}</form>`, { runScripts: 'outside-only' });
  const w = dom.window;
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
  w.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'autofill-core.js'), 'utf8'));
  await w.AutofillCore.fillContainer(w.document, profile, {});
  return w.document;
}

// Greenhouse's newer form: a react-select country box beside a tel input.
const GREENHOUSE = `<div class="phone-input">
  <div class="phone-input__country"><label for="country">Country<span>*</span></label>
    <div class="select__control"><div class="select__value-container"><div class="select__single-value"><span class="flag">IE</span> +353</div>
      <input role="combobox" aria-haspopup="true" id="country" value=""></div><div class="select__indicator">v</div></div></div>
  <div class="phone-input__phone"><label for="phone">Phone<span>*</span></label><input id="phone" type="tel"></div>
</div>`;
const PLAIN = `<div><label for="phone">Phone<span>*</span></label><input id="phone" type="tel"></div>`;
const ME = { first_name: 'Maxmilliam', last_name: 'Okafor', phone: '+353 087 426 1508' };

test('beside a +353 picker the phone box gets the number after the code', async () => {
  const doc = await fill(GREENHOUSE, ME);
  assert.equal(doc.getElementById('phone').value, '874261508');
});

test('with no picker the whole number is written, without the trunk 0 (3 Dec)', async () => {
  const doc = await fill(PLAIN, ME);
  assert.equal(doc.getElementById('phone').value, '+353 87 426 1508');
});

test('the trunk 0 after a country code is dropped; Italy keeps it; national numbers untouched', () => {
  assert.equal(core._dropTrunkZero('+3530874261508'), '+353874261508');
  assert.equal(core._dropTrunkZero('+353 08 742 61508'), '+353 8 742 61508');
  assert.equal(core._dropTrunkZero('+44 (0)7700 900123'), '+44 7700 900123');
  assert.equal(core._dropTrunkZero('+39 06 1234 5678'), '+39 06 1234 5678');
  assert.equal(core._dropTrunkZero('0874261508'), '0874261508');
  assert.equal(core._dropTrunkZero('+1 202 555 0100'), '+1 202 555 0100');
});

test('the national number, for any country', () => {
  assert.equal(core._nationalPhone('+353 087 426 1508', '+353', { afterCode: true }), '874261508');
  assert.equal(core._nationalPhone('+3530874261508', '+353', { afterCode: true }), '874261508');
  assert.equal(core._nationalPhone('+44 7700 900123', '+44', { afterCode: true }), '7700900123');
  assert.equal(core._nationalPhone('00353 87 426 1508', '+353', { afterCode: true }), '874261508');
  assert.equal(core._nationalPhone('087 426 1508', '+353', { afterCode: true }), '874261508');
  // Italy dials its 0 after the code.
  assert.equal(core._nationalPhone('+39 06 1234 5678', '+39', { afterCode: true }), '0612345678');
  // A number from another country than the picker shows is left whole.
  assert.equal(core._nationalPhone('+44 7700 900123', '+353', { afterCode: true }), '+44 7700 900123');
  // The old behaviour without a picker is unchanged.
  assert.equal(core._nationalPhone('+12025550100', '+1'), '2025550100');
});

test('a phone box that already holds the code twice is put right', async () => {
  const doc = await fill(GREENHOUSE.replace('<input id="phone" type="tel">', '<input id="phone" type="tel" value="+3530874261508">'), ME);
  assert.equal(doc.getElementById('phone').value, '874261508');
});

test('a number you typed yourself without the code is left alone', async () => {
  const doc = await fill(GREENHOUSE.replace('<input id="phone" type="tel">', '<input id="phone" type="tel" value="087 111 2222">'), ME);
  assert.equal(doc.getElementById('phone').value, '087 111 2222');
});

// ANOTHER TOOL'S LEFTOVERS (Align Communications, 6 Nov).
test('a stock letter line or a CV header left by another tool is replaced; your own text is not', async () => {
  const box = (id, label, val) => `<div><label for="${id}">${label}</label><input id="${id}" type="text" value="${val.replace(/"/g, '&quot;')}"></div>`;
  const html = GREENHOUSE.replace('<input id="phone" type="tel">', '<input id="phone" type="tel" value="087 426 1508">')
    + box('addr', 'Mailing address:', 'I am writing to apply to Align46. 21 Mount Andrew Crescent')
    + box('heard', 'How did you hear about this position?', 'I am writing to apply to Align46. Senior Software Engineer')
    + box('why', 'Why are you considering a career change at Align?', 'MAXMILLIAM OKAFOR, MSC(+353) 87-426-1508 | Maxokafordev@gmail.com')
    + box('mine', 'Preferred First Name', 'Max');
  const doc = await fill(html, Object.assign({}, ME, { address: '21 Mount Andrew Crescent, Dublin', how_heard: 'LinkedIn', preferred_name: 'Maxmilliam',
    cover_letter: 'At Accenture I moved four delivery teams to daily releases, and I want to do that kind of platform work at a managed services company.' }));
  assert.equal(doc.getElementById('phone').value, '874261508');
  assert.equal(doc.getElementById('addr').value, '21 Mount Andrew Crescent, Dublin');
  assert.equal(doc.getElementById('heard').value, 'LinkedIn');
  assert.ok(!/MAXMILLIAM OKAFOR, MSC/.test(doc.getElementById('why').value), doc.getElementById('why').value);
  assert.equal(doc.getElementById('mine').value, 'Max');
});

// Greenhouse, Tigera (live, 3 Dec): the picker is intl-tel-input inside
// the phone group, and its closed list of every country sits in the same
// wrapper as the selected flag. Its text began "Afghanistan+93", which
// was read as this number's code, so "+353 08 742 61508" went in whole.
const ITI = `<div class="phone-input__phone"><div class="input-wrapper"><label for="phone">Phone<span>*</span></label>
  <div class="iti"><div class="iti__country-container">
    <button type="button" class="iti__selected-country" aria-label="Change country, selected Ireland (+353)" title="Ireland"><div class="iti__flag iti__ie"></div></button>
    <div class="iti__dropdown-content iti__hide" role="dialog"><input type="search" class="iti__search-input">
      <ul class="iti__country-list" role="listbox"><li class="iti__country" role="option"><span>Afghanistan</span><span class="iti__dial-code">+93</span></li>
      <li class="iti__country" role="option"><span>Ireland</span><span class="iti__dial-code">+353</span></li></ul></div></div>
  <input id="phone" type="tel" class="iti__tel-input"></div></div></div>`;

test('the closed country list beside the phone is not read as its code (Greenhouse iti)', async () => {
  const doc = await fill(ITI, { first_name: 'Maxmilliam', phone: '+353 08 742 61508' });
  assert.equal(doc.getElementById('phone').value, '874261508');
});
