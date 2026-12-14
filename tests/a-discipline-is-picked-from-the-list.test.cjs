// Elastic on Greenhouse, 13 Dec 2026: "Discipline" has no Artificial
// Intelligence option, and autofill left "Artificial Intelligence and Machine
// Learning" typed in the box as if it were a choice. The broader subject on
// the list is picked; typed text is never left standing in for one.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : (FAIL++, console.log('FAIL', n, x === undefined ? '' : JSON.stringify(x))); };
global.KeyboardEvent = class { constructor(type, init) { this.type = type; Object.assign(this, init); } };
global.MouseEvent = global.KeyboardEvent;
global.Event = global.KeyboardEvent;
const core = require('../autofill-core.js');
const SUBJECT = 'Artificial Intelligence and Machine Learning';
const GH = ['Accounting', 'Artificial Intelligence and Robotics', 'Biology', 'Business Administration', 'Computer Science', 'Economics', 'Engineering', 'Information Technology', 'Mathematics', 'Physics', 'Other'];

// chooseOption
t('AI and ML -> Computer Science', core.chooseOption('Discipline', GH, {}, SUBJECT) === 'Computer Science', core.chooseOption('Discipline', GH, {}, SUBJECT));
t('never AI and Robotics', core.chooseOption('Discipline', GH.filter((x) => x !== 'Computer Science' && x !== 'Information Technology'), {}, SUBJECT) === 'Other');
t('own subject listed wins', core.chooseOption('Discipline', GH.concat(['Artificial Intelligence and Machine Learning']), {}, SUBJECT) === SUBJECT);
t('plural list form', core.chooseOption('Field of Study', ['Computer and Information Sciences', 'Biology'], {}, SUBJECT) === 'Computer and Information Sciences');
t('Major question too', core.chooseOption('Major', GH, {}, 'Computer Science') === 'Computer Science');
t('unrelated subject -> Other', core.chooseOption('Discipline', GH, {}, 'Marine Biology') === 'Other');
t('no Other and nothing fits -> nothing', core.chooseOption('Discipline', ['Biology', 'Physics'], {}, SUBJECT) === '');
t('degree question untouched', core.chooseOption('Degree', ["Bachelor's Degree", "Master's Degree"], { degree: 'MSc Artificial Intelligence' }, "Master's Degree") === "Master's Degree");
t('fallbacks named', core._fieldFallbacks(SUBJECT)[0] === 'Computer Science');
t('no fallback for law', core._fieldFallbacks('Law').length === 0);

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
(async () => {
  // setValue needs a prototype setter; patch a minimal one
  global.HTMLInputElement = function () {}; Object.defineProperty(global.HTMLInputElement.prototype, 'value', { set(v) { this._v = v; }, get() { return this._v; }, configurable: true });
  const real = core.setValue;
  for (const [name, o] of [['list shown on open', {}], ['search-as-you-type', { searchOnly: true }]]) {
    const w = widget(GH, o);
    const ok = await core.fillCustomDropdown(w.el, SUBJECT, { question: 'Discipline', profile: {} });
    t(name + ': picked', ok === true, ok);
    t(name + ': Computer Science chosen', w.chip === 'Computer Science', w.chip);
    t(name + ': no stray text', !String(w.typed || '').includes('Artificial'), w.typed);
  }
  const w2 = widget(['Biology', 'Physics'], { searchOnly: true });
  const ok2 = await core.fillCustomDropdown(w2.el, SUBJECT, { question: 'Discipline', profile: {} });
  t('nothing fits: not claimed as filled', ok2 === false, ok2);
  t('nothing fits: typed text cleared', !String(w2.typed || '').includes('Artificial'), w2.typed);
  // Location keeps its own typed answer, as before
  const w3 = widget(['Dublin, Ireland'], { searchOnly: true });
  await core.fillCustomDropdown(w3.el, 'Lucan', { question: 'Location (City)', profile: {} });
  t('location free text kept', w3.typed === 'Lucan', w3.typed);
  console.log(`${PASS} passed, ${FAIL} failed`);
  process.exit(FAIL ? 1 : 0);
})();
