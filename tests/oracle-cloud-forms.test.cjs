// Oracle Cloud (hdpc.fa.us2.oraclecloud.com, 19 Oct 2026): Address Line 1
// got "United Kingdom", Address Line 2 the street, the Eircode found no
// match ("for Oracle ATS put postcode as SW1W 0RH"), the session pop-up
// "Are You Still With Us?" became the job title, and the six code boxes
// were listed as fields that need you.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const fs = require('fs'), path = require('path');
require('../autofill-core.js');
const C = globalThis.AutofillCore;
const P = C.normaliseProfile({ address: '21 Mount Andrew Crescent', city: 'Dublin', state: 'Dublin', postal_code: 'K78 Y940', country: 'Ireland', email: 'm@x.com' });
t('Address Line 1 is the street', C.answerFor('Address Line 1', P, {}) === '21 Mount Andrew Crescent');
t('Address Line 2 is never the street again', C.answerFor('Address Line 2', P, {}) === '');
t('...a second line saved is used', C.answerFor('Address Line 2', C.normaliseProfile({ address: '1 St', address_line2: 'Flat 4' }), {}) === 'Flat 4');
t('Address Line 1 is never a country', C.answerFor('Address Line 1', C.normaliseProfile({ address: 'United Kingdom', country: 'United Kingdom' }), {}) === '');
t('the postcode elsewhere is yours', C.answerFor('Postal Code', P, {}) === 'K78 Y940');
globalThis.location = { hostname: 'hdpc.fa.us2.oraclecloud.com' };
t('on Oracle Cloud it is your profile postcode (6 Dec: Eircode/postcode on the website)', C.answerFor('Postal Code', C.normaliseProfile({ zip_code: 'K78 Y940', country: 'Ireland' }), {}) === 'K78 Y940');
t('...never a fixed London code', C.answerFor('Postal Code', C.normaliseProfile({ country: 'Ireland' }), {}) === '');
t('...a postcode saved for Oracle only is the fallback', C.answerFor('Postal Code', C.normaliseProfile({ oracle_postal_code: 'D04 A002' }), {}) === 'D04 A002');
delete globalThis.location;
const src = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const m = src('popup.js').match(/const NOT_A_JOB_TITLE = (\/.*\/i);/);
const NOT = eval(m[1]);
t('the session pop-up is not a job title', NOT.test('Are You Still With Us?') && NOT.test('Confirm Your Identity') && !NOT.test('Vice President - Birmingham'));
t('content.js skips pop-up headings for the title', /closest\('\[role="dialog"\], \[role="alertdialog"\], \[aria-modal="true"\], dialog'\)/.test(src('content.js')));
t('code boxes are not "fields that need you"', src('field-guide.js').includes('digit \\d+ of'));
t('a box per digit is a code box', /DIGIT_BOX = /.test(src('apply-engine.js')) && /verify your \(email\|account\|address\|identity\)/.test(src('apply-engine.js')));
t('Verify is pressed after the code', /verifyBtn \|\| authSubmit\('signin'\)/.test(src('apply-engine.js')));
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
