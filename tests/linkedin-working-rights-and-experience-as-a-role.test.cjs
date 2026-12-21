// TWO LINKEDIN EASY APPLY QUESTIONS WERE LEFT BLANK (21 Dec 2026).
//
// Spanish Point asked "Do you hold working rights within Ireland or the
// EU?": it named neither "right to work" nor "authorised", so it was never
// read as a work-permission question. PFH Technology asked "Do you have
// direct experience as EUC Architect/Pre Sales Solution Design?": nothing
// read "experience as <role>". The first is answered from the countries
// you can work in; the second is Yes only when one of the roles named is in
// your own history, and stays blank when it is not.
const {test} = require('node:test');
const assert = require('node:assert/strict');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); }
catch (e) { console.log('SKIP linkedin-working-rights: jsdom not installed'); process.exit(0); }

const MAX = {
  first_name: 'Maxmilliam', last_name: 'Okafor', country: 'Ireland', city: 'Dublin', authorized_countries: ['IE'],
  citizenship: 'EU Citizen', visa_required: false,
  professional_experience: [
    { title: 'Software Engineer', company: 'Meta Platforms, Inc.', bullets: ['Author the design documents for cross team changes.'] },
    { title: 'Solutions Architect', company: 'Accenture plc', bullets: ['Acted as technical lead on five pre-sales bids, authoring the architecture sections.'] },
    { title: 'Data Analyst', company: 'Citigroup (Citi)', bullets: ['Built Power BI dashboards.'] },
  ],
};

function radio(q, i) {
  return `<fieldset data-q="${i}"><legend>${q}<span>*</span></legend>
    <input type="radio" id="y${i}" name="r${i}" value="Yes"><label for="y${i}">Yes</label>
    <input type="radio" id="n${i}" name="r${i}" value="No"><label for="n${i}">No</label></fieldset>`;
}

async function fill(qs, profile) {
  const dom = new JSDOM(`<form>${qs.map(radio).join('')}</form>`, { runScripts: 'outside-only' });
  const w = dom.window;
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'autofill-core.js'), 'utf8');
  w.eval(src);
  await w.AutofillCore.fillContainer(w.document, profile, {});
  return qs.map((q, i) => {
    const c = w.document.querySelector(`fieldset[data-q="${i}"] input:checked`);
    return q + ' => ' + (c ? c.value : '');
  });
}

test('"working rights within Ireland or the EU" is answered Yes for an EU citizen in Ireland', async () => {
  const q = 'Do you hold working rights within Ireland or the EU?';
  assert.deepEqual(await fill([q], MAX), [q + ' => Yes']);
});

test('"experience as" a role in your history is Yes', async () => {
  const qs = ['Do you have direct experience as EUC Architect/Pre Sales Solution Design?',
    'Do you have experience as a Solutions Architect?'];
  assert.deepEqual(await fill(qs, MAX), qs.map((q) => q + ' => Yes'));
});

test('"experience as" a role you never held is left for you', async () => {
  const q = 'Do you have experience as a Registered Nurse?';
  assert.deepEqual(await fill([q], MAX), [q + ' => ']);
});
