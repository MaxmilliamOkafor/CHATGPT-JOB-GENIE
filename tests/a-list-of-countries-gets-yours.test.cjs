// Fin on Greenhouse, 27 Dec 2026: the required "Current Location" offers
// countries. "Lucan, Dublin" stood typed in it with "No options" below.
const { test } = require('node:test');
const assert = require('node:assert');
const path = require('path');
global.KeyboardEvent = class { constructor(type, init) { this.type = type; Object.assign(this, init); } };
global.MouseEvent = global.KeyboardEvent; global.Event = global.KeyboardEvent;
global.HTMLInputElement = function () {};
Object.defineProperty(global.HTMLInputElement.prototype, 'value', { set(v) { this._v = v; }, get() { return this._v; }, configurable: true });
const core = require(path.join(process.env.JG_DIR || path.resolve(__dirname, '..'), 'autofill-core.js'));
const ME = { city: 'Lucan, Dublin', country: 'Ireland' };
const FIN = ['Australia', 'Brazil', 'England', 'Finland', 'France', 'India', 'Ireland', 'Italy', 'EMEA - Other', 'US - New York', 'US - Other'];
// A Greenhouse react-select: input + options in the document, list filtered by what is typed.
function widget(all, opts = {}) {
  let typedText = '', chip = '', expanded = 'true';
  const style = { display: 'block', visibility: 'visible', opacity: '1' };
  const mk = (text) => ({ textContent: text, ownerDocument: doc, getBoundingClientRect: () => ({ width: 100, height: 20 }), getAttribute: () => null,
    click() { chip = text; expanded = 'false'; el._v = ''; typedText = ''; } });
  const doc = { defaultView: { getComputedStyle: () => style }, getElementById: () => null,
    querySelectorAll() {
      if (expanded !== 'true') return [];
      if (opts.searchOnly && !typedText) return [];
      return all.filter((x) => !typedText || x.toLowerCase().includes(typedText.toLowerCase())).map(mk);
    } };
  const cont = { querySelector: () => (chip ? { textContent: chip } : null), get textContent() { return chip || el.value; } };
  const el = { tagName: 'INPUT', ownerDocument: doc, _v: '', get value() { return this._v || ''; }, set value(v) { this._v = v; }, getAttribute: (k) => (k === 'aria-expanded' ? expanded : null),
    click() { expanded = 'true'; }, focus() {}, blur() { expanded = 'false'; },
    dispatchEvent(e) { if (e && e.type === 'input') typedText = el.value; }, closest: () => cont, getRootNode: () => doc };
  doc.body = {};
  return { el, get chip() { return chip; }, get typed() { return el.value; } };
}
const fill = async (list, o, profile = ME) => { const w = widget(list, o); await core.fillCustomDropdown(w.el, 'Lucan, Dublin', { question: 'Current Location', profile }); return w; };
test('a list of countries gets your country', async () => {
  assert.strictEqual((await fill(FIN)).chip, 'Ireland');
  assert.strictEqual((await fill(['Iceland', 'Ireland (IE)', 'Israel'])).chip, 'Ireland (IE)');
});
test('a list without your country or city is never answered with another', async () => {
  assert.strictEqual((await fill(FIN.filter((x) => x !== 'Ireland'))).chip, '');
  assert.strictEqual((await fill(['Northern Ireland', 'England'])).chip, '');
  assert.strictEqual((await fill(['Lucan Heights, Ontario, Canada', 'Dublin, Ohio, United States'])).chip, '');
});
test('your city in your country still comes first', async () => {
  assert.strictEqual((await fill(['Ireland', 'Lucan, Dublin, Ireland', 'Lucan, Ontario, Canada'])).chip, 'Lucan, Dublin, Ireland');
});
