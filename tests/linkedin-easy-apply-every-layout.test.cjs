// LINKEDIN EASY APPLY: EVERY LAYOUT, EVERY KIND OF QUESTION (20 Dec 2026).
// Each fault found on LinkedIn's own markup, one check each:
//   - the dialog inside #interop-outlet's shadow root (/jobs/search-results/)
//     was never found, so nothing was filled
//   - "Apply to Katapult" was only read as the dialog's title when the
//     employer started with S (missing backslashes)
//   - every Yes/No was read as the question "Yes" (the radio's own class
//     fb-form-element__checkbox matched the question-group selector)
//   - labels are written twice (eye + screen reader) and legends end in a
//     hidden "Required"
//   - "60,000" into a number box, "1 month" into an mm/dd/yyyy box
//   - "Dutch" left on "Select an option" when the honest answer is None
//   - "I don’t wish to answer" (curly apostrophe) not read as a decline
//   - +353 twice: the code was only taken off the number when the
//     profile stored it apart
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { console.log('SKIP linkedin-easy-apply-every-layout: jsdom not installed'); process.exit(0); }
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const CORE = fs.readFileSync(path.join(DIR, 'autofill-core.js'), 'utf8');
const LI = fs.readFileSync(path.join(DIR, 'linkedin-autofill.js'), 'utf8');
const P = { first_name: 'Max', last_name: 'Okafor', email: 'max@example.com', phone: '+353 87 000 0000', city: 'Dublin', country: 'Ireland',
  citizenship: 'EU Citizen', notice_period: '1 month', expected_salary: '60,000', gender: 'Male',
  languages: [{ name: 'English', proficiency: 'Native' }, { name: 'French', proficiency: 'Native' }] };

function page(body, url, withLinkedIn) {
  const dom = new JSDOM('<!doctype html><body>' + body + '</body>', { url: url || 'https://www.linkedin.com/jobs/view/1/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.HTMLElement.prototype.getClientRects = function () { return [{ width: 100, height: 20 }]; };
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  const store = { ats_profile: P, linkedin_autofill_enabled: false };
  w.chrome = { storage: { local: { get: (k, cb) => { const o = {}; for (const x of [].concat(k)) if (x in store) o[x] = store[x]; if (cb) cb(o); return Promise.resolve(o); },
    set: (v, cb) => { Object.assign(store, v); if (cb) cb(); return Promise.resolve(); } }, onChanged: { addListener() {} } },
    runtime: { id: 'x', onMessage: { addListener() {} }, sendMessage: (m, cb) => cb && cb(null), lastError: null } };
  w.eval(CORE);
  if (withLinkedIn) w.eval(LI);
  return w;
}
const twice = (t) => '<span aria-hidden="true">' + t + '</span><span class="visually-hidden">' + t + '</span>';

(async () => {
  // Labels and questions, read once.
  {
    const w = page('<div data-test-form-element><label for="d">' + twice('Earliest start date') + '</label><input id="d" placeholder="mm/dd/yyyy" name="artdeco-date" required></div>'
      + '<fieldset data-test-form-builder-radio-button-form-component="true"><legend><span class="fb-dash-form-element__label-title--is-required" aria-hidden="true">' + twice('Are you legally authorized to work in the Netherlands?') + '</span><span class="visually-hidden">Required</span></legend>'
      + '<div data-test-text-selectable-option="0"><input name="q1" type="radio" id="q1-0" value="Yes" required class="fb-form-element__checkbox"><label for="q1-0">Yes</label></div>'
      + '<div data-test-text-selectable-option="1"><input name="q1" type="radio" id="q1-1" value="No" required class="fb-form-element__checkbox"><label for="q1-1">No</label></div></fieldset>');
    const C = w.AutofillCore, d = w.document;
    t('a label written twice is read once', C.labelFor(d.getElementById('d')) === 'Earliest start date', C.labelFor(d.getElementById('d')));
    const q = C.questionFor(d.getElementById('q1-0'));
    t('a LinkedIn Yes/No is asked by its legend, not by "Yes"', q === 'Are you legally authorized to work in the Netherlands?', q);
    const r = await C.fillContainer(d.body, P, {});
    t('...and answered', d.getElementById('q1-0').checked, 'filled ' + r.filled);
    t('a typed date box gets the start date as mm/dd/yyyy', /^\d{2}\/\d{2}\/\d{4}$/.test(d.getElementById('d').value), d.getElementById('d').value);
    const [mm, dd, yy] = d.getElementById('d').value.split('/').map(Number);
    const days = (new Date(yy, mm - 1, dd) - Date.now()) / 86400000;
    t('...one notice period (a month) away', days > 25 && days < 35, days);
  }
  // Numbers, languages, declines, phone.
  {
    const w = page('<label for="pcc">' + twice('Phone country code') + '</label><select id="pcc" required><option>Select an option</option><option>Ireland (+353)</option><option>United Kingdom (+44)</option></select>'
      + '<label for="ph">' + twice('Mobile phone number') + '</label><input id="ph" required>'
      + '<label for="sal-numeric">' + twice('What is your desired annual base salary in EUR?') + '</label><input id="x-sal-numeric" required>'
      + '<label for="nl">' + twice('What is your level of proficiency in Dutch?') + '</label><select id="nl" required><option>Select an option</option><option>None</option><option>Conversational</option><option>Professional</option><option>Native or bilingual</option></select>'
      + '<label for="race">' + twice('Race') + '</label><select id="race" required><option>Select an option</option><option>Asian</option><option>White</option><option>I don’t wish to answer</option></select>');
    const C = w.AutofillCore, d = w.document;
    d.querySelector('label[for="sal-numeric"]').setAttribute('for', 'x-sal-numeric');
    await C.fillContainer(d.body, P, {});
    t('the number goes without +353 beside its own country-code box', d.getElementById('ph').value === '870000000', d.getElementById('ph').value);
    t('a number box gets 60000, not 60,000', d.getElementById('x-sal-numeric').value === '60000', d.getElementById('x-sal-numeric').value);
    t('a language you do not speak is answered None', d.getElementById('nl').value === 'None', d.getElementById('nl').value);
    t('"I don’t wish to answer" (curly apostrophe) is a decline', C._isDecline('I don’t wish to answer') && d.getElementById('race').value === 'I don’t wish to answer', d.getElementById('race').value);
  }
  // The dialog inside #interop-outlet's shadow root.
  {
    const w = page('<main><button class="jobs-apply-button" aria-label="Easy Apply to Solutions Architect at Katapult">Easy Apply</button></main><div id="interop-outlet" data-testid="interop-shadowdom"></div>',
      'https://www.linkedin.com/jobs/search-results/?currentJobId=4502923633', false);
    const sr = w.document.getElementById('interop-outlet').attachShadow({ mode: 'open' });
    sr.innerHTML = '<div data-test-modal role="dialog" class="artdeco-modal jobs-easy-apply-modal" aria-labelledby="jobs-apply-header"><h2 id="jobs-apply-header">Apply to Katapult</h2>'
      + '<form><h3>Contact info</h3><label for="f1">First name</label><input id="f1" required><footer><button aria-label="Continue to next step" data-easy-apply-next-button>Next</button></footer></form></div>';
    w.eval(LI);
    const dg = w.__JG_LINKEDIN_DIAGNOSE__();
    t('the dialog inside #interop-outlet\'s shadow root is found', dg.modalFound === true, JSON.stringify(dg.dialogsRejected));
  }
  // "Apply to Katapult": a page with nothing to fill and a bare "Next".
  {
    const w = page('<dialog open data-testid="dialog" aria-labelledby="h" class="dr0kff"><h2 id="h">Apply to Katapult</h2><div><p>2/4 pages</p><h3>Resume</h3></div><div><button class="x1">Next</button></div></dialog>', null, true);
    t('"Apply to Katapult" is the dialog, whatever letter the employer starts with', w.__JG_LINKEDIN_DIAGNOSE__().modalFound === true, 'not found');
  }
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
