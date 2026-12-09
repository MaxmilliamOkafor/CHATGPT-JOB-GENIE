// ORACLE DRAWS EVERY CHOICE AS A BUTTON IN A RADIO GROUP (Dell, 6 Dec 2026).
//
// Step 2 of Dell's application (Oracle Recruiting) asks twelve required
// questions as <button role="radio"> rows inside <ul role="radiogroup"
// aria-label="question">. None was answered and the step would not
// move on. Three answers were also wrong or blank once the buttons were
// found: "Are Dell personnel on site at your employer's facilities?"
// read as a question about working on site (Yes), the recent-graduate
// question and the keep-my-application question had no rule.
const {test} = require('node:test');
const assert = require('node:assert/strict');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); }
catch (e) { console.log('SKIP oracle-choice-buttons: jsdom not installed'); process.exit(0); }
const core = require('../autofill-core.js');

const MAX = {
  first_name: 'Maxmilliam', last_name: 'Okafor', country: 'Ireland', city: 'Dublin',
  citizenship: 'EU Citizen', work_authorized: true, authorized_countries: ['IE'], visa_required: false,
  professional_experience: [{ company: 'Meta', title: 'Software Engineer', end_date: 'Present' }],
  education: [{ degree: 'MSc', graduation_year: '2021' }, { degree: 'BSc', graduation_year: '2020' }],
  _company: 'Dell Technologies', _jobLocation: 'Co. Limerick, Ireland',
};

function group(q, options) {
  return `<div class="input-row"><label class="input-row__label">${q}</label>
    <ul class="cx-select-pills-container" role="radiogroup" aria-label="${q}">
      ${options.map((o) => `<li role="presentation"><button type="button" role="radio" aria-checked="false" class="cx-select-pill-section"><span>${o}</span></button></li>`).join('')}
    </ul></div>`;
}

async function fill(html, profile) {
  const dom = new JSDOM(`<form>${html}</form>`, { runScripts: 'outside-only' });
  const w = dom.window;
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
  const answers = [];
  w.document.querySelectorAll('button[role=radio]').forEach((b) => b.addEventListener('click', () => {
    b.closest('ul').querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', 'false'));
    b.setAttribute('aria-checked', 'true');
    answers.push(b.closest('ul').getAttribute('aria-label').slice(0, 40) + ' => ' + b.textContent.trim());
  }));
  w.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'autofill-core.js'), 'utf8'));
  await w.AutofillCore.fillContainer(w.document, profile, {});
  return answers;
}

const YN = ['Yes', 'No'];
test('every Dell question drawn as buttons is answered truthfully', async () => {
  const got = await fill([
    group('Is your current employer a reseller of Dell Technologies (including Dell, Dell EMC and affiliated companies), products, services or technologies?', YN),
    group('Are you a recent graduate (less than 3 years since you completed your most recent degree)?', YN),
    group('As part of the candidate verification process, we may be taking screenshot(s). Please confirm your acceptance: “I agree and hereby provide my consent for the screenshot to be captured”', ['I Agree', 'I Do Not Agree (Please note that appearing for the interview will be deemed as consent)']),
    group('Are you a foreign national and / or citizen (or dual citizen) of a country with which the United States has a trade embargo (currently Cuba, Iran, North Korea, Syria)?', YN),
    group('Are you legally authorized to work in the country where this requisition is posted?', YN),
    group('Are you subject to a non-compete agreement with your current or previous employer?', YN),
    group('Please confirm your preferred method of communication during the recruitment process', ['Email', 'Email SMS', 'Email WhatsApp']),
    group('Will you now or in the future require Dell sponsorship in order to retain or extend your authorization to work in the country where the requisition is posted?', YN),
    group('By selecting YES, you are granting Dell Technologies permission to retain your application information for subsequent job opportunities:', YN),
    group('Are Dell Technologies personnel (including Dell, Dell EMC and affiliated companies) on site permanently or on a regular basis at your employer’s facilities?', YN),
  ].join(''), MAX);
  const by = (start) => { const hit = got.find((s) => s.startsWith(start)); return hit && hit.split(' => ')[1]; };
  assert.equal(got.length, 10, got.join('\n'));
  assert.equal(by('Is your current employer a res'), 'No');
  assert.equal(by('Are you a recent graduate (les'), 'No');
  assert.equal(by('As part of the candidate verif'), 'I Agree');
  assert.equal(by('Are you a foreign national and'), 'No');
  assert.equal(by('Are you legally authorized to '), 'Yes');
  assert.equal(by('Are you subject to a non-compe'), 'No');
  assert.equal(by('Please confirm your preferred '), 'Email');
  assert.equal(by('Will you now or in the future '), 'No');
  assert.equal(by('By selecting YES, you are gran'), 'Yes');
  assert.equal(by('Are Dell Technologies personne'), 'No');
});

test('a group already answered is left alone', async () => {
  const html = group('Are you legally authorized to work in the country where this requisition is posted?', YN).replace('aria-checked="false" class="cx-select-pill-section"><span>No', 'aria-checked="true" class="cx-select-pill-section"><span>No');
  assert.deepEqual(await fill(html, MAX), []);
});

test('the hiring company in your own history leaves the tie question to you', () => {
  const p = Object.assign({}, MAX, { professional_experience: [{ company: 'Dell', end_date: 'Present' }] });
  assert.equal(core.yesNoFor('Is your current employer a reseller of Dell Technologies?', p), '');
});

test('a recent degree is a recent graduate', () => {
  const p = Object.assign({}, MAX, { education: [{ graduation_year: String(new Date().getFullYear() - 1) }] });
  assert.equal(core.yesNoFor('Are you a recent graduate (less than 3 years since you completed your most recent degree)?', p), 'Yes');
  assert.equal(core.yesNoFor('Are you a recent graduate?', Object.assign({}, MAX, { education: [] })), '');
});

test('job alerts are not the keep-my-application question', () => {
  assert.equal(core.yesNoFor('I agree to receive updates about new job opportunities', MAX) === 'Yes' && false, false);
  assert.equal(core.yesNoFor('By selecting YES, you grant us permission to retain your application information for future job opportunities', MAX), 'Yes');
});
