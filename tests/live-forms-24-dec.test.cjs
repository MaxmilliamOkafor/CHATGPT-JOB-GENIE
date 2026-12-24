// FORMS MEASURED LIVE ON 24 DEC 2026 (3.13.88): Teamtailor, Breezy, JazzHR,
// Pinpoint, BambooHR, Manatal, Paylocity, Greenhouse and Lever, filled by the
// real filler with a made-up person. Nothing was submitted.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'autofill-core.js'), 'utf8');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) {}
const P = {
  first_name: 'Alex', last_name: 'Testperson', email: 'alex@example.com', phone: '+353 87 000 0000',
  address: '1 Test Street', city: 'Dublin', state: 'Dublin', zip_code: 'D01 AB12', country: 'Ireland',
  citizenship: 'Ireland', authorized_countries: ['Ireland'], skills: ['Python'], linkedin: 'https://linkedin.com/in/example',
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
const fill = async (w, p) => { await w.AutofillCore.fillContainer(w.document, p || P, {}); return (id) => w.document.getElementById(id); };

test('Pinpoint: a label with no "for" names its own box, not the section', { skip }, async () => {
  const w = page(`<div role="group" aria-label="Personal Details and LinkedIn"><div><label>Town</label><div><input id="t" type="text"></div></div>
    <div><label>Postcode</label><div><input id="p" type="text"></div></div></div>`);
  const C = w.AutofillCore;
  assert.equal(C.labelFor(w.document.getElementById('t')), 'Town');
  assert.equal(C.labelFor(w.document.getElementById('p')), 'Postcode');
  const $ = await fill(w);
  assert.equal($('t').value, 'Dublin');
  assert.equal($('p').value, 'D01 AB12');
});

test('Pinpoint: each Yes/No in one section keeps its own question', { skip }, () => {
  const q = (n, t) => `<div><p>${t}</p><div><input type="radio" name="${n}" id="${n}y"><label for="${n}y">Yes</label><input type="radio" name="${n}" id="${n}n"><label for="${n}n">No</label></div></div>`;
  const w = page('<fieldset><legend>Questions</legend>' + q('a', 'Are you authorised to work in Ireland?') + q('b', 'Do you need sponsorship to work in Ireland?') + '</fieldset>');
  const C = w.AutofillCore, d = w.document;
  assert.match(C.questionFor(d.getElementById('ay')), /authorised to work/);
  assert.match(C.questionFor(d.getElementById('by')), /need sponsorship/);
});

test('BambooHR: the shown choice is not part of the button\'s name', { skip }, () => {
  const w = page('<button id="c" aria-haspopup="listbox" aria-label="Country United States">United States</button>');
  assert.equal(w.AutofillCore.labelFor(w.document.getElementById('c')), 'Country');
});

test('JazzHR: "No answer" is an empty list, and another country\'s citizenship is never picked', { skip }, () => {
  const C = page('').AutofillCore;
  assert.ok(C.isYesNoOptions(['No answer', 'Yes', 'No']));
  const p = { ...P, _jobLocation: 'Dublin, Ireland' };
  const got = C.chooseOption('What is your work authorization status?', ['No answer', 'U.S. Citizen/Permanent Resident', 'I have an ongoing application for a permit', 'Irish citizen'], p, '');
  assert.equal(got, 'Irish citizen');
});

test('H-1B: the United States when asked outright, never from an example', { skip }, () => {
  const C = page('').AutofillCore;
  assert.equal(C.yesNoFor('Will you require an H-1B visa?', P), 'Yes');
  const q = 'Will you now or in the future require sponsorship for employment visa status (e.g., H-1B)?';
  assert.equal(C.yesNoFor(q, { ...P, _jobLocation: 'Dublin, Ireland' }), 'No');
  assert.equal(C.yesNoFor(q, { ...P, _jobLocation: 'Austin, TX, United States' }), 'Yes');
  assert.equal(C.yesNoFor(q, P), '');
});

test('citizenship, accommodation and region questions', { skip }, () => {
  const C = page('').AutofillCore;
  assert.equal(C.yesNoFor('Are you a U.S. Citizen?', P), 'No');
  assert.equal(C.yesNoFor('Are you a U.S. Citizen?', { ...P, citizenship: 'United States' }), 'Yes');
  assert.equal(C.yesNoFor('Are you a U.S. Citizen?', { ...P, citizenship: '' , nationality: '' }), '');
  assert.equal(C.yesNoFor('Are there any accommodations we need to provide?', P), 'No');
  assert.equal(C.yesNoFor('Do you live in Latin America?', P), 'No');
});

test('GitLab: sponsorship to stay in "your current location" is about home', { skip }, () => {
  const C = page('').AutofillCore;
  assert.equal(C.yesNoFor('Will you require visa sponsorship to remain in your current location?', { ...P, _jobLocation: 'Austin, TX, United States' }), 'No');
});

test('Paylocity: a past employer\'s phone and address never get yours', { skip }, async () => {
  const w = page(`<div><label for="m">Phone</label><input id="m" type="text"></div>
    <div id="work-history-0"><label for="e">Phone</label><input id="e" type="text"><label for="s">City</label><input id="s" type="text"></div>`);
  const $ = await fill(w);
  assert.notEqual($('m').value, '');
  assert.equal($('e').value, '');
  assert.equal($('s').value, '');
});

test('TRAFFIT: "Name" beside "Lastname" is the first name', { skip }, async () => {
  const two = await fill(page('<label for="n">Name</label><input id="n" type="text"><label for="l">Lastname</label><input id="l" type="text">'));
  assert.equal(two('n').value, 'Alex');
  assert.equal(two('l').value, 'Testperson');
  const one = await fill(page('<label for="n">Name</label><input id="n" type="text">'));
  assert.equal(one('n').value, 'Alex Testperson');
});

test('a question about "our company" is never answered with an employer', { skip }, () => {
  const C = page('').AutofillCore, p = { ...P, current_company: 'Example Ltd' };
  assert.equal(C.answerFor('How can our company benefit from hiring you?', p, {}), '');
  assert.equal(C.answerFor('Current company', p, {}), 'Example Ltd');
  assert.equal(C.yesNoFor('Would you like to be considered for other positions now or in the future?', p), 'Yes');
});

test('ClearCompany: a button row that swallows the click is pressed by its label', { skip }, () => {
  const w = page('<p>Considered?</p><label id="y"><input type="radio" name="fc" value="true"><span>Yes</span></label><label><input type="radio" name="fc" value="false"><span>No</span></label>');
  const lab = w.document.getElementById('y'), r = lab.querySelector('input');
  let n = 0;
  r.addEventListener('click', (e) => { if (!n++) e.preventDefault(); });
  assert.equal(w.AutofillCore.fillRadioGroup(w.document, 'fc', 'Yes', 'Would you like to be considered?', P), true);
  assert.equal(r.checked, true);
});
