// AFTER SUBMIT ON WORKABLE, AND WORKDAY'S "REQUEST A VERIFICATION EMAIL".
//
// From LazyApply's 7 Dec 2026 run (8 Dec 2026):
// - Workable opens a "Verify you are human" box (Cloudflare Turnstile in a
//   div#turnstile-container-*) under the form after Submit and greys Submit
//   out, with no error text. 14 applications sat there unsent. The run now
//   sees it, brings the tab forward and waits 90 s for your tick.
// - After about 40 applications in an hour Workable answers "Something went
//   wrong. Please try again later". Nothing was sent: Submit once more after
//   20 s, then Workable jobs wait 45 minutes.
// - Workday's "Verify your account before you sign in or request a
//   verification email" sends nothing until the link is pressed: it is
//   pressed once per site in 30 minutes before the inbox is read.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const engine = fs.readFileSync(path.join(DIR, 'apply-engine.js'), 'utf8');
const driver = fs.readFileSync(path.join(DIR, 'apply-driver.js'), 'utf8');

t('the driver waits 90 s for the human tick and brings the tab forward', /r\.code === 'human-check' && !humanWaited/.test(driver) && /drawAttention: true/.test(driver) && /Date\.now\(\) \+ 90000/.test(driver), 'wait missing');
t('a refusal presses Submit once more after 20 s', /r\.state === 'site-refused'/.test(driver) && /await sleep\(20000\);\s*submitted = false;/.test(driver), 'retry missing');
t('a second refusal holds Workable for 45 minutes', /WK_HOLD_MS = 45 \* 60000/.test(driver) && /\[K_WK_HOLD\]: Date\.now\(\) \+ WK_HOLD_MS/.test(driver), 'hold missing');
t('a held Workable job is left untried, before anything is filled', driver.indexOf("code: 'workable-hold'") > 0 && driver.indexOf("code: 'workable-hold'") < driver.indexOf('const { account, known } = await loadAccount();'), 'order');
t('a confirmed Workable application ends the hold', /if \(isWorkableUrl\(here\)\) \{ try \{ await chrome\.storage\.local\.remove\(K_WK_HOLD\)/.test(driver), 'clear');
const steps = fs.readFileSync(path.join(DIR, 'workday-steps.js'), 'utf8');
t('Workday: a banner over a filled form presses Save and Continue once instead of reloading', /jg_wd_retry_next\|/.test(steps) && steps.indexOf('jg_wd_retry_next') < steps.indexOf("const key = 'jg_wd_reload|'"), 'retry next');
t('...never a second Submit', /const nextBtn = nextBtn0 && !isSubmitButton\(nextBtn0\)/.test(steps), 'submit guard');
t('Workday: two error pages at one site in 30 minutes hold its jobs 30 minutes', /WD_HOLD_MS = 30 \* 60000/.test(driver) && /if \(e\.fails\.length >= 2\) e\.until = Date\.now\(\) \+ WD_HOLD_MS/.test(driver) && /code: 'workday-hold'/.test(driver), 'hold');
t('Submit is still pressed in one place only', (engine.match(/realClick\(submit\)/g) || []).length === 1, 'presses');

let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) {}
if (!JSDOM) { console.log('  SKIP  page checks (jsdom not installed)'); finish(); }
else {
  const page = (url, html, prep) => {
    const dom = new JSDOM('<!doctype html><body>' + html + '</body>', { url, runScripts: 'outside-only', pretendToBeVisual: true });
    const w = dom.window;
    Object.defineProperty(w.HTMLElement.prototype, 'innerText', { get() { return this.textContent; }, configurable: true });
    w.Element.prototype.getBoundingClientRect = function () {
      const h = Number(this.getAttribute('data-h') || 30);
      return { width: Number(this.getAttribute('data-w') || 300), height: h, top: 0, left: 10, right: 310, bottom: h };
    };
    if (prep) prep(w);
    w.eval(engine);
    return w;
  };
  const FORM = '<form><label for="fn">First name</label><input id="fn" value="Max"><button type="submit">Submit application</button></form>';
  const BOX_OPEN = '<div id="turnstile-container-a1b2" data-w="621" data-h="70"></div>';
  const BOX_SHUT = '<div id="turnstile-container-a1b2" hidden data-w="0" data-h="0"></div>';
  const WK = 'https://apply.workable.com/onodrim/j/ABC123/apply/';

  let w = page(WK, FORM + BOX_OPEN);
  t('Workable\'s open Turnstile container is seen', w.JGApplyEngine.humanCheck() === true, 'not seen');
  w = page(WK, FORM + BOX_SHUT);
  t('...but not while it is still hidden', w.JGApplyEngine.humanCheck() === false, 'false alarm');

  (async () => {
    w = page(WK, FORM + BOX_OPEN);
    let r = await w.JGApplyEngine.step({ afterSubmit: true });
    t('after Submit the run stops on the human check', r.state === 'needs-you' && r.code === 'human-check', JSON.stringify(r));
    t('...and says what to tick', /Verify you are human/.test(r.reason || ''), r.reason);

    w = page(WK, FORM + '<div role="alert">Something went wrong. Please try again later.</div>');
    w.sessionStorage.setItem('jg_submit_pressed', String(Date.now() - 1000));
    w.sessionStorage.setItem('jg_refused_before', '0');
    r = await w.JGApplyEngine.step({ afterSubmit: true });
    t('"Please try again later" after Submit is a refusal', r.state === 'site-refused', JSON.stringify(r));

    w = page(WK, FORM + '<div role="alert">Something went wrong. Please try again later.</div>');
    w.sessionStorage.setItem('jg_submit_pressed', String(Date.now() - 1000));
    w.sessionStorage.setItem('jg_refused_before', '1');
    r = await w.JGApplyEngine.step({ afterSubmit: true });
    t('the old message from the first try is not read as a new refusal straight away', r.state !== 'site-refused', JSON.stringify(r));

    w = page('https://boards.greenhouse.io/acme/jobs/1', FORM + '<div role="alert">Please try again later.</div>');
    r = await w.JGApplyEngine.step({ afterSubmit: true });
    t('the refusal rule is Workable\'s only', r.state !== 'site-refused', JSON.stringify(r));

    const WD = 'https://deutschebank.wd3.myworkdayjobs.com/en-US/careers/login';
    const wdStub = (win) => { win.JGWorkday = { isWorkday: () => true }; };
    w = page(WD, '<p>Verify your account before you sign in or request a verification email.</p><button data-w="200">Request a verification email</button>', wdStub);
    let clicked = 0;
    w.document.querySelector('button').addEventListener('click', () => clicked++);
    const asked = w.JGApplyEngine.requestVerificationEmail();
    await new Promise((res) => setTimeout(res, 120));
    t('Workday\'s "Request a verification email" is pressed', /verification email/i.test(asked) && clicked >= 1, asked + ' / ' + clicked);
    t('...once in 30 minutes', w.JGApplyEngine.requestVerificationEmail() === '', 'pressed twice');

    w = page('https://boards.greenhouse.io/acme/jobs/1', '<p>We sent a code.</p><button data-w="200">Resend verification code</button>');
    t('a code page off Workday is left alone (a resend there voids the first code)', w.JGApplyEngine.requestVerificationEmail() === '', 'pressed');
    finish();
  })().catch((e) => { t('page checks ran', false, e && e.stack); finish(); });
}
function finish() { console.log(`\n${PASS} passed, ${FAIL} failed`); process.exit(FAIL ? 1 : 0); }
