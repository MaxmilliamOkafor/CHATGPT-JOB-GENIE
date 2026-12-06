// Oracle's postcode is a lookup list (Dell, 6 Dec 2026): typed text that is
// not one of its entries leaves "The Postal Code field is required".
let PASS=0,FAIL=0; const t=(n,c,x)=>{c?PASS++:FAIL++;console.log((c?'  PASS  ':'  FAIL  ')+n+(c?'':'  >> '+x));};
const { JSDOM } = require('jsdom'); const fs=require('fs'), path=require('path');
const CODES = ['D04 A002', 'D04 A003', 'D04 XY12', 'D01 A002'];
function page(list) {
  const dom = new JSDOM(`<label for="pc">Postal Code *</label><input name="postalCode" id="pc" role="combobox" aria-controls="pc-listbox" aria-describedby="pc-err" aria-invalid="true"><div id="pc-listbox"></div><div id="pc-err">The Postal Code field is required.</div>`,
    { url: 'https://enterpriseplatform.dell.com/hcmUI/CandidateExperience/en/sites/careers/job/297469/apply/section/1', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window; w.CSS = w.CSS || { escape: (s) => s };
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  w.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 });
  const box = w.document.getElementById('pc'), lb = w.document.getElementById('pc-listbox');
  box.addEventListener('input', () => {
    const q = box.value.replace(/\s+/g, '').toUpperCase();
    lb.innerHTML = q ? list.filter((c) => c.replace(/\s+/g, '').startsWith(q)).map((c) => `<div role="row"><div role="gridcell">${c}</div></div>`).join('') : '';
    lb.querySelectorAll('[role=gridcell]').forEach((r) => r.addEventListener('click', () => { box.value = r.textContent; box.setAttribute('aria-invalid', 'false'); w.document.getElementById('pc-err').textContent = ''; lb.innerHTML = ''; }));
  });
  w.eval(fs.readFileSync(path.join(__dirname, '..', 'autofill-core.js'), 'utf8'));
  w.eval(fs.readFileSync(path.join(__dirname, '..', 'apply-engine.js'), 'utf8'));
  return { w, box };
}
(async () => {
  { const { w, box } = page(CODES); await w.JGApplyEngine._oraclePostcode({ zip_code: 'D04 XY12' });
    t('your own Eircode when the list has it', box.value === 'D04 XY12' && box.getAttribute('aria-invalid') === 'false', box.value); }
  { const { w, box } = page(CODES.filter((c) => c !== 'D04 XY12')); await w.JGApplyEngine._oraclePostcode({ zip_code: 'D04 XY12' });
    t('else the first code of your own routing area', box.value === 'D04 A002', box.value);
    t('...and it says so', /D04 A002/.test(w.JGApplyEngine._postcodeNote()), w.JGApplyEngine._postcodeNote()); }
  { const { w, box } = page(['SW1W 0RH', 'K78 Y940', 'D04 A002']); await w.JGApplyEngine._oraclePostcode({ zip_code: 'K78 Y940' });
    t('your website postcode is picked, never the old fixed London code', box.value === 'K78 Y940', box.value); }
  { const { w, box } = page(['SW1W 0RH', 'K78 A001']); await w.JGApplyEngine._oraclePostcode({ zip_code: 'K78 Y940' });
    t('not listed: your own routing area, still never SW1W 0RH', box.value === 'K78 A001', box.value); }
  { const { w, box } = page(['T12 A001']); await w.JGApplyEngine._oraclePostcode({ zip_code: 'D04 XY12' });
    t('nothing fitting: left empty, never a stranger\'s code', box.value === '', box.value); }
  console.log('\n'+PASS+' passed, '+FAIL+' failed'); process.exit(FAIL?1:0);
})();
