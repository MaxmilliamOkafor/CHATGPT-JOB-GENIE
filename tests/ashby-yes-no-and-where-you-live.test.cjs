// ASHBY'S YES/NO QUESTIONS WERE NEVER ANSWERED.
//
// Ashby asks a Yes/No question with two buttons over a hidden checkbox.
// The filler skipped buttons, so every such question stayed blank and the
// job came back as "Needs you". On Vercel's form the two blank ones were
// "Are you currently based in any of these countries?" (the countries in
// the description under it) and "Do you live in one of the following
// states?". Both are answered from where the applicant lives, and a
// question with no visible list is left for the applicant.
const {test} = require('node:test');
const assert = require('node:assert/strict');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); }
catch (e) { console.log('SKIP ashby-yes-no: jsdom not installed'); process.exit(0); }

const IRELAND = { first_name: 'Maxmilliam', last_name: 'Okafor', country: 'Ireland', city: 'Dublin', authorized_countries: ['IE'] };

function field(q, description) {
  return `<div class="_fieldEntry_x ashby-application-form-field-entry">
    <label class="_heading_x ashby-application-form-question-title">${q}<span>*</span></label>
    ${description ? `<div class="_description_x"><p>${description}</p></div>` : ''}
    <div class="_yesno_x"><button type="button" class="_option_x">Yes</button><button type="button" class="_option_x">No</button></div>
    <input type="checkbox" hidden>
  </div>`;
}

async function fill(html, profile) {
  const dom = new JSDOM(`<form>${html}</form>`, { runScripts: 'outside-only' });
  const w = dom.window;
  // Everything is on screen: jsdom lays nothing out.
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
  const answers = [];
  w.document.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    b.className += ' _active_x';
    answers.push(b.closest('.ashby-application-form-field-entry').querySelector('label').textContent.replace('*', '') + ' => ' + b.textContent);
  }));
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'autofill-core.js'), 'utf8');
  w.eval(src);
  await w.AutofillCore.fillContainer(w.document, profile, {});
  return answers;
}

test('the Yes/No buttons are answered, and the country list is read from the description', async () => {
  const got = await fill(
    field('Are you currently based in any of these countries?', 'United States, Canada, United Kingdom, Germany, France')
    + field('Do you live in one of the following states?', 'Alabama, Alaska, Arizona, California')
    + field('Are you legally authorised to work in Ireland?'),
    IRELAND);
  assert.deepEqual(got, [
    'Are you currently based in any of these countries? => No',
    'Do you live in one of the following states? => No',
    'Are you legally authorised to work in Ireland? => Yes',
  ]);
});

test('your own country in the list is a Yes', async () => {
  const got = await fill(field('Are you currently based in any of these countries?', 'Ireland, United Kingdom, Netherlands'), IRELAND);
  assert.deepEqual(got, ['Are you currently based in any of these countries? => Yes']);
});

test('a country question with no list to read is left for you', async () => {
  const got = await fill(field('Are you currently based in any of these countries?'), IRELAND);
  assert.deepEqual(got, []);
});

test('an answer already chosen is never changed', async () => {
  const html = field('Are you legally authorised to work in Ireland?').replace('class="_option_x">No', 'class="_option_x _active_x">No');
  const got = await fill(html, IRELAND);
  assert.deepEqual(got, []);
});
