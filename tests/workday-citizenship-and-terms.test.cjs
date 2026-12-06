// WORKDAY CITIZENSHIP STATUS AND THE TERMS BOX (McKesson, 6 Dec 2026).
//
// "Citizenship Status" lists one option per country ("Citizen (Ireland)",
// "EU Citizen (Lithuania)"). A profile that only says "EU Citizen" left it
// blank. And the terms box, after going back through the pages, dropped
// the first click: one click checked after 80 ms left it unticked.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');

global.window = global;
require(path.join(DIR, 'workday-steps.js'));
const WS = global.JGWorkday;
const OPTS = ['Citizen (Austria)', 'EU Citizen (Austria)', 'Citizen (Ireland)', 'EU Citizen (Ireland)', 'Non EU Citizen (Ireland)', 'Permanent Resident (Ireland)', 'EU Citizen (Lithuania)', 'Citizen (United Kingdom)'];
const L = 'Citizenship Status';
t('an EU citizen living in Ireland is "Citizen (Ireland)"', WS.citizenshipStatusOption(L, OPTS, { citizenship: 'EU Citizen', country: 'Ireland' }) === 'Citizen (Ireland)', WS.citizenshipStatusOption(L, OPTS, { citizenship: 'EU Citizen', country: 'Ireland' }));
t('...also when the country is written "Dublin, IE"', WS.citizenshipStatusOption(L, OPTS, { citizenship: 'EU Citizen', country: 'Dublin, IE' }) === 'Citizen (Ireland)', 'x');
t('a stated nationality wins over the address', WS.citizenshipStatusOption(L, OPTS, { nationality: 'British', country: 'Ireland' }) === 'Citizen (United Kingdom)', 'x');
t('"Irish" is Ireland', WS.citizenshipCountry({ citizenship: 'Irish' }) === 'Ireland', WS.citizenshipCountry({ citizenship: 'Irish' }));
t('an EU citizen living outside the EU gets nothing (never guessed)', WS.citizenshipStatusOption(L, OPTS, { citizenship: 'EU Citizen', country: 'United States' }) === '', 'x');
t('no citizenship stated: nothing', WS.citizenshipStatusOption(L, OPTS, { country: 'Ireland' }) === '', 'x');
t('a list Workday loads as you type: the option to type', WS.citizenshipStatusOption(L, [], { citizenship: 'EU Citizen', country: 'Ireland' }) === 'Citizen (Ireland)', 'x');
t('never "Non EU Citizen"', WS.citizenshipStatusOption(L, ['Non EU Citizen (Ireland)', 'Citizen (Austria)'], { citizenship: 'EU Citizen', country: 'Ireland' }) === '', 'x');
t('a plain yes/no citizenship question is left to the usual answers', WS.citizenshipStatusOption('Are you an EU citizen?', ['Yes', 'No'], { citizenship: 'EU Citizen', country: 'Ireland' }) === '', 'x');
t('another question is never touched', WS.citizenshipStatusOption('Country', OPTS, { citizenship: 'EU Citizen', country: 'Ireland' }) === '', 'x');
t('the questions step tries it before the general match', /pick = citizenshipStatusOption\(en, english, P\)/.test(read('workday-steps.js')), 'missing');

let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) {}
if (!JSDOM) { console.log('  SKIP  terms box (jsdom not installed)'); finish(); }
else {
  (async () => {
    const dom = new JSDOM('<!doctype html><body><div data-automation-id="formField-acceptTermsAndAgreements"><input type="checkbox" id="termsAndConditions--acceptTermsAndAgreements" name="acceptTermsAndAgreements"><label for="termsAndConditions--acceptTermsAndAgreements">I accept</label></div></body>', { runScripts: 'outside-only', pretendToBeVisual: true });
    const w = dom.window;
    w.Element.prototype.getBoundingClientRect = function () { return { width: 20, height: 20, top: 0, left: 0, right: 20, bottom: 20 }; };
    w.document.elementFromPoint = () => w.document.getElementById('termsAndConditions--acceptTermsAndAgreements');
    w.Element.prototype.scrollIntoView = function () {};
    w.eval(read('workday-engine.js'));
    const D = w.JGWorkdayDom;
    const box = w.document.getElementById('termsAndConditions--acceptTermsAndAgreements');
    // Workday thinks it is already ticked: the first click is swallowed.
    let swallow = 1;
    box.addEventListener('click', (e) => { if (swallow > 0) { swallow--; e.preventDefault(); } });
    const c = w.document.querySelector('[data-automation-id="formField-acceptTermsAndAgreements"]');
    const ok = await D.setCheckbox(c, true);
    t('a terms box that drops the first click is still ticked', ok && box.checked, 'ok=' + ok + ' checked=' + box.checked);
    // A box that unticks itself straight after is not reported as ticked.
    const dom2 = new JSDOM('<!doctype html><body><div id="f"><input type="checkbox" id="b"></div></body>', { runScripts: 'outside-only', pretendToBeVisual: true });
    const w2 = dom2.window;
    w2.Element.prototype.getBoundingClientRect = function () { return { width: 20, height: 20, top: 0, left: 0, right: 20, bottom: 20 }; };
    w2.document.elementFromPoint = () => w2.document.getElementById('b');
    w2.Element.prototype.scrollIntoView = function () {};
    w2.eval(read('workday-engine.js'));
    const b2 = w2.document.getElementById('b');
    b2.addEventListener('click', () => setTimeout(() => { b2.checked = false; }, 150));
    t('a tick that does not hold is never counted', (await w2.JGWorkdayDom.setCheckbox(w2.document.getElementById('f'), true)) === false, 'counted');
    t('the terms box is read again once the page settles', /ok = await d\.setCheckbox\(d\.containerOf\(d\.field\('agreement'\) \|\| terms\), true\)/.test(read('workday-steps.js')), 'missing');
    finish();
  })();
}
function finish() { console.log(`\n${PASS} passed, ${FAIL} failed`); process.exit(FAIL ? 1 : 0); }
