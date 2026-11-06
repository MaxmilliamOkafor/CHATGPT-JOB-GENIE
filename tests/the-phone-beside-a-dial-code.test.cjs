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

test('with no picker the whole number is written, as before', async () => {
  const doc = await fill(PLAIN, ME);
  assert.equal(doc.getElementById('phone').value, '+353 087 426 1508');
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
