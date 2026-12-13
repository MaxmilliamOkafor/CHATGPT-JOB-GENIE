// THE WORKDAY ACCOUNT STEP IS NOT THE FORM.
//
// McKesson Workday (13 Dec 2026): the step bar ("Create Account/Sign In",
// My Information, My Experience...) is drawn before the password boxes.
// Read in that moment, the page was a wizard page: it was filled as part of
// the application and the run stopped with "2 required fields to fill:
// Password (needs your answer), Verify New Password (needs your answer)".
// McKesson's step reads "current step 1 of 6Create Account/Sign In".
// Now the account step is never a wizard page, and the run waits for its
// boxes (at most 18 s, without using up its steps) and then signs in.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const DIR = path.join(__dirname, '..');
const src = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');

const bar = (active, first) => '<ol data-automation-id="progressBar">' + [first || 'Create Account/Sign In', 'My Information', 'My Experience', 'Review']
  .map((s, i) => '<li data-automation-id="' + (s === active ? 'progressBarActiveStep' : 'progressBarInactiveStep') + '"><label aria-live="polite">current step ' + (i + 1) + ' of 4</label><label>' + s + '</label></li>').join('') + '</ol>';
function load(html) {
  const dom = new JSDOM('<body>' + html + '</body>', { url: 'https://mckesson.wd3.myworkdayjobs.com/en-US/External_Careers/job/Cork/X_JR0156682/apply/applyManually', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  // Laid out as on screen: jsdom has no layout of its own.
  w.HTMLElement.prototype.getBoundingClientRect = function () { return { width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 }; };
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  for (const f of ['workday-engine.js', 'workday-steps.js']) { try { w.eval(src(f)); } catch (e) { return { err: f + ': ' + e.message }; } }
  return { W: w.JGWorkday };
}

const drawing = load(bar('Create Account/Sign In'));
if (drawing.err || !drawing.W) t('the Workday engine loads', false, drawing.err || 'no JGWorkday');
else {
  const W = drawing.W;
  if (typeof W.onAccountStep !== 'function') W.onAccountStep = () => false;
  t('the step bar alone, on Create Account/Sign In: the account step', W.onAccountStep() === true, W.activeStepName());
  t('...and not a wizard page to fill', W.isWizard() === false, 'wizard');
  const info0 = load(bar('My Information') + '<div data-automation-id="formField-firstName"><input data-automation-id="legalNameSection_firstName"></div>').W;
  const info = info0;
  t('My Information is a wizard page', info.isWizard() === true && !(info.onAccountStep && info.onAccountStep()), info.activeStepName());
  const de = load(bar('Konto erstellen/Anmelden', 'Konto erstellen/Anmelden')).W;
  t('the German step name counts too', !!(de.onAccountStep && de.onAccountStep()), de.activeStepName());
}
const eng = src('apply-engine.js');
t('the engine waits on the account step instead of filling it',
  /W\.onAccountStep && W\.onAccountStep\(\) && c\.kind !== 'auth'[^\n]*\n\s*return \{ state: 'opening', label: 'Workday account step' \}/.test(eng), 'missing');
t('...and a sign-in with no password box yet is waited for, never pressed',
  /if \(!pws0\.length && WD && WD\.onAccountStep && WD\.onAccountStep\(\) && !\/forgot\|reset\/i\.test\(heads\)\) \{\n\s*return \{ state: 'opening', label: 'Workday account step' \};/.test(eng), 'missing');
const drv = src('apply-driver.js');
t('the driver waits for it at most 12 times 1.5 s', /if \(\+\+accountWaits > 12\)/.test(drv) && /await sleep\(1500\);/.test(drv), 'missing');
t('...without using up the run\'s steps', /r\.label === 'Workday account step'\) \{\n[^\n]*\n\s*steps\.pop\(\); n--;/.test(drv), 'uses steps');
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
