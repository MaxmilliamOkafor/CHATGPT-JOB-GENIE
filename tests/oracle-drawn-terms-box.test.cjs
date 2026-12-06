// Oracle Cloud (JPMorgan Chase, 6 Dec 2026): "I agree with the terms and
// conditions" is a hidden input with a drawn box in its label. The filler
// skipped hidden boxes, Next was refused and the site raised its hCaptcha.
let PASS=0,FAIL=0; const t=(n,c,x)=>{c?PASS++:FAIL++;console.log((c?'  PASS  ':'  FAIL  ')+n+(c?'':'  >> '+x));};
const { JSDOM } = require('jsdom');
const html = `<legal-disclaimer><label class="input-row legal-disclaimer-container" for="legal-disclaimer-checkbox">
 <input type="checkbox" class="input-row__hidden-control" id="legal-disclaimer-checkbox" required>
 <span class="apply-flow-input-checkbox" id="legal-disclaimer-checkbox-label">
  <span class="apply-flow-input-checkbox__button"></span>
  <span class="apply-flow-input-checkbox__label">I agree with the <a id="legal-disclaimer-link" href="#">terms and conditions</a></span>
 </span></label></legal-disclaimer>
 <label><input type="checkbox" id="mk"> Send me job alerts and marketing offers</label>`;
function load(drawn) {
  const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.CSS = w.CSS || { escape: (s) => s };
  // Visible: everything but the hidden input (jsdom has no layout).
  w.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'autofill-core.js'), 'utf8'));
  w.AutofillCore.isVisible = (el) => !(el.classList && el.classList.contains('input-row__hidden-control')) && (drawn || !/checkbox__button/.test(el.className || ''));
  const box = w.document.getElementById('legal-disclaimer-checkbox');
  let linkOpened = 0;
  w.document.getElementById('legal-disclaimer-link').addEventListener('click', (e) => { linkOpened++; e.preventDefault(); e.stopPropagation(); });
  // Knockout's click binding on the drawn box: toggles the model, prevents the label's own toggle.
  w.document.querySelector('.apply-flow-input-checkbox__button').addEventListener('click', (e) => { box.checked = !box.checked; e.preventDefault(); });
  w.eval(require('fs').readFileSync(require('path').join(__dirname, '..', 'apply-engine.js'), 'utf8'));
  return { w, box, links: () => linkOpened };
}
{ const { w, box, links } = load(true);
  w.JGApplyEngine._tickConsents();
  t('the drawn box ticks the hidden terms input', box.checked === true, box.checked);
  t('the terms link is not opened', links() === 0, links());
  t('a marketing box is left alone', w.document.getElementById('mk').checked === false);
  w.JGApplyEngine._tickConsents();
  t('a second pass does not untick it', box.checked === true, box.checked); }
{ const { w, box, links } = load(false);
  w.JGApplyEngine._tickConsents();
  t('no drawn box: the input itself is ticked', box.checked === true, box.checked);
  t('...and the link is still not opened', links() === 0); }
console.log('\n'+PASS+' passed, '+FAIL+' failed'); process.exit(FAIL?1:0);
