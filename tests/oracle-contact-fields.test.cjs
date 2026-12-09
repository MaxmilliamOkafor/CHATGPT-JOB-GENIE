// Oracle's contact and address block (Dell, 6 Dec 2026): the number went in
// as +353… beside a "+353" code box named "phoneNumber" ("Enter a valid
// number"), lines 3 and 4 repeated the street, County read "Dublin, IE".
let PASS=0,FAIL=0; const t=(n,c,x)=>{c?PASS++:FAIL++;console.log((c?'  PASS  ':'  FAIL  ')+n+(c?'':'  >> '+x));};
const { JSDOM } = require('jsdom'); const fs=require('fs'), path=require('path');
const html = `<div class="phone-row"><div class="cx-select-container"><div class="input-field-container"><div class="input-field-container__left">
<span class="input-field__label">Country/Territory code</span>
<input autocomplete="none" name="phoneNumber" id="country-codes-dropdownphoneNumber" type="text" role="combobox" value="+353"></div></div></div>
<input type="tel" aria-label="Phone Number" autocomplete="tel-national" class="input-row__control phone-row__input"></div>
<label for="a1">Address Line 1</label><input id="a1" name="addressLine1">
<label for="a3">Address Line 3</label><input id="a3" name="addressLine3">
<label for="a4">Address line 4</label><input id="a4" name="addressLine4">
<label for="r1">County</label><input id="r1" name="region1">
<label for="r3">Province</label><input id="r3" name="region3">`;
const dom = new JSDOM(html, { url: 'https://enterpriseplatform.dell.com/hcmUI/CandidateExperience/en/sites/careers/job/297469/apply/section/1', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window; w.CSS = w.CSS || { escape: (s) => s };
Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
w.eval(fs.readFileSync(path.join(__dirname, '..', 'autofill-core.js'), 'utf8'));
const P = { first_name: 'Maxmilliam', last_name: 'Okafor', phone: '+353 87 426 1508', address: '21 Mount Andrew Crescent', city: 'Dublin', state: 'Dublin, IE', zip_code: 'K78 Y940', country: 'Ireland' };
(async () => {
  await w.AutofillCore.fillContainer(w.document, P, {});
  const v = (s) => w.document.querySelector(s).value;
  const tel = v('input[type=tel]');
  t('the number goes in without +353 beside a "+353" code box', /^0?87\s?426\s?1508$/.test(tel.replace(/-/g, ' ')) && !/\+/.test(tel), tel);
  t('the code box keeps +353', v('#country-codes-dropdownphoneNumber') === '+353', v('#country-codes-dropdownphoneNumber'));
  t('line 1 is the street', v('#a1') === '21 Mount Andrew Crescent', v('#a1'));
  t('lines 3 and 4 stay empty', v('#a3') === '' && v('#a4') === '', v('#a3') + ' | ' + v('#a4'));
  t('County is "Dublin", not "Dublin, IE"', v('#r1') === 'Dublin', v('#r1'));
  t('no Province for an Irish address', v('#r3') === '', v('#r3'));
  const E = fs.readFileSync(path.join(__dirname, '..', 'apply-engine.js'), 'utf8');
  t('saved answers never fill address or contact boxes', /if \(\/password\|e-\?mail\|phone\|first name\|last name\|full name\|address\|postcode/.test(E));
  console.log('\n'+PASS+' passed, '+FAIL+' failed'); process.exit(FAIL?1:0);
})();
