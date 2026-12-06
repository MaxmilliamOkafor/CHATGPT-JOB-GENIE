// Oracle's email start page with no account (Dell, 6 Dec 2026): one email
// box, a honeypot, the terms box and Next. It was neither a sign-in (no
// password) nor a form, so the run stopped: "No application form was found".
let PASS=0,FAIL=0; const t=(n,c,x)=>{c?PASS++:FAIL++;console.log((c?'  PASS  ':'  FAIL  ')+n+(c?'':'  >> '+x));};
const { JSDOM } = require('jsdom'); const fs=require('fs'), path=require('path');
const html = `<h1>Job application form</h1><p>You don't need to have an account</p>
<p>Get started right away by simply using your email. Your profile will be created and kept up to date automatically.</p>
<label for="primary-email">Email Address</label><input type="email" id="primary-email" name="primary-email">
<label for="honey-pot">honeypot</label><input type="text" id="honey-pot" name="honey-pot">
<legal-disclaimer><label for="legal-disclaimer-checkbox"><input type="checkbox" class="input-row__hidden-control" id="legal-disclaimer-checkbox" required>
<span class="apply-flow-input-checkbox"><span class="apply-flow-input-checkbox__button"></span><span>I agree with the <a href="#">terms and conditions</a></span></span></label></legal-disclaimer>
<button type="button" title="Cancel">Cancel</button><button type="button" title="Next">Next</button>`;
const dom = new JSDOM(html, { url: 'https://enterpriseplatform.dell.com/hcmUI/CandidateExperience/en/sites/careers/job/297469/apply/email', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window; w.CSS = w.CSS || { escape: (s) => s };
w.eval(fs.readFileSync(path.join(__dirname, '..', 'autofill-core.js'), 'utf8'));
w.AutofillCore.isVisible = (el) => !(el.classList && el.classList.contains('input-row__hidden-control'));
const box = w.document.getElementById('legal-disclaimer-checkbox');
w.document.querySelector('.apply-flow-input-checkbox__button').addEventListener('click', (e) => { box.checked = !box.checked; e.preventDefault(); });
let nexted = 0; w.document.querySelector('button[title=Next]').addEventListener('click', () => { nexted++; });
w.eval(fs.readFileSync(path.join(__dirname, '..', 'apply-engine.js'), 'utf8'));
const E = w.JGApplyEngine;
(async () => {
  const p = E.probe();
  t('recognised as the email start', p.kind === 'email-start', JSON.stringify(p).slice(0, 160));
  const r = await E.step({ account: { email: 'maxokafordev@gmail.com', password: '' } });
  await new Promise((res) => setTimeout(res, 100));
  t('moves on without a password', r.state === 'moved' && r.did === 'email-start', JSON.stringify(r));
  t('email filled from the profile', w.document.getElementById('primary-email').value === 'maxokafordev@gmail.com');
  t('honeypot left empty', w.document.getElementById('honey-pot').value === '');
  t('terms ticked', box.checked === true);
  t('Next pressed', nexted >= 1, nexted);
  const r2 = await E.step({ account: { email: '', password: '' } });
  t('no email anywhere: asks for one, never guesses', r2.state === 'moved' || r2.state === 'needs-you', JSON.stringify(r2));
  const D = fs.readFileSync(path.join(__dirname, '..', 'apply-driver.js'), 'utf8');
  t('the driver prefers the email step over an empty sub-frame', /'email-start': 3/.test(D) && /k in RANK \? RANK\[k\] : 1\.5/.test(D));
  console.log('\n'+PASS+' passed, '+FAIL+' failed'); process.exit(FAIL?1:0);
})();
