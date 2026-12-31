// SITE QUIRKS PROVED ON REAL FORMS, AND THE "I'M NOT A ROBOT" BOX.
//
// Paylocity ticks "Fill out application with my resume" by default: the
// upload then runs its own CV parser over the fields Job Genie fills, so it
// is unticked before the CV goes in. Paylocity also refuses a phone with
// spaces. The robot box is ticked only with your setting on, through the
// debugger permission you grant once, and never as a picture puzzle.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');

// ---- Paylocity: the phone goes without spaces, only there
global.window = global;
global.location = { hostname: 'example.com', href: 'https://example.com/' };
require(path.join(DIR, 'autofill-core.js'));
const C = global.AutofillCore;
const P = { phone: '+353 87 426 1508', first_name: 'Max' };
t('a phone keeps its spaces on other sites', C.answerFor('Mobile phone', P, {}) === '+353 87 426 1508', C.answerFor('Mobile phone', P, {}));
t('on Paylocity it goes without them', C.answerFor('Mobile phone', P, { compactPhone: true }) === '+353874261508', C.answerFor('Mobile phone', P, { compactPhone: true }));
t('...and only Paylocity sets that', /paylocity\\\.com\$\/i\.test\(location\.hostname\)\) o\.compactPhone = true/.test(read('autofill-core.js')), 'host rule missing');

let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) {}
if (JSDOM) {
  const dom = new JSDOM('<!doctype html><body>'
    + '<input type="checkbox" id="useAttachedResumeToFillOutApplication" checked><label for="useAttachedResumeToFillOutApplication">Fill out application with my resume</label>'
    + '<input type="checkbox" id="terms" checked><label for="terms">I agree to the terms</label>'
    + '</body>', { runScripts: 'outside-only' });
  dom.window.eval(read('document-attachments.js'));
  const A = dom.window.JobGenieAttachments;
  const d = dom.window.document;
  t('the attach step knows the parse switch', typeof A.declineResumeParsing === 'function', Object.keys(A).join(','));
  A.declineResumeParsing(d);
  t('Paylocity\'s "Fill out application with my resume" is unticked', d.getElementById('useAttachedResumeToFillOutApplication').checked === false, 'still ticked');
  t('...and nothing else is touched', d.getElementById('terms').checked === true, 'terms unticked');

  const dom2 = new JSDOM('<!doctype html><body><input type="checkbox" id="alerts" checked><label for="alerts">Send me job alerts by email</label>'
    + '<input type="checkbox" id="x" checked><label for="x">Autofill the application from my resume</label></body>', { runScripts: 'outside-only' });
  dom2.window.eval(read('document-attachments.js'));
  dom2.window.JobGenieAttachments.declineResumeParsing(dom2.window.document);
  t('the same parser switch on another site is unticked too', dom2.window.document.getElementById('x').checked === false, 'still ticked');
  t('...but an unrelated box is left alone', dom2.window.document.getElementById('alerts').checked === true, 'unticked job alerts');
} else console.log('  SKIP  page checks (jsdom not installed)');
t('it is unticked before the CV goes in', /async function replace\(\{[^)]*\}\) \{\s*(?:if \(optimHireRun[^\n]+\n\s*)?if \(kind === 'cv'\) \{ try \{ declineResumeParsing\(doc\); \} catch \(e\) \{\} \}/.test(read('document-attachments.js')), 'order');

// ---- the robot box
const man = JSON.parse(read('manifest.json'));
// Chrome refuses "debugger" as an optional permission: listed there, it is
// silently dropped and every request for it is refused (13 Nov: the switch
// would not turn on). So it is a normal permission, and the switch decides.
t('the debugger permission is a normal one, never optional', (man.permissions || []).includes('debugger') && !(man.optional_permissions || []).includes('debugger'), JSON.stringify(man.permissions));
const ui = read('apply-for-me-ui.js');
t('Settings has the switch, off until you turn it on', /cap\.id = 'jgCaptchaTick'/.test(ui) && /jg_captcha_tick === true/.test(ui), 'switch missing');
t('...which turns on without asking Chrome for anything', !/permissions\.request/.test(ui) && /chrome\.storage\.local\.set\(\{ jg_captcha_tick: cap\.checked \}\)/.test(ui), 'still requests');
const drv = read('apply-driver.js');
t('the tick needs the switch on', /return st\[K_CAPTCHA\] === true;/.test(drv) && !/permissions\.contains/.test(drv), 'gate');
t('...is only made when Job Genie is about to submit, at most twice a run, once a page',
  /tickCaptcha: tickOn && wantSubmit && !submitted && !before && captchaTicks < 2/.test(drv) && /captchaTried: captchaTried\.has\(p\.signature\)/.test(drv), 'limits');
t('...and the debugger is detached straight after the click', /finally \{\s*try \{ await debuggerCall\(chrome\.debugger\.detach/.test(drv), 'detach');
const eng = read('apply-engine.js');
const at = eng.indexOf("if (!needs && !k.written.some((w) => w.required) && k.captcha && k.finalPage && o.tickCaptcha && !o.captchaTried)");
t('the box is ticked only when everything else on the final page is done', at > 0 && at < eng.indexOf('const clean = '), 'order');
t('a picture puzzle stops the run for you', /if \(captchaPuzzle\(\)\) return \{ state: 'needs-you'/.test(eng), 'puzzle');
t('Submit still waits for a box that is not ticked', /const clean = !needs && !k\.written\.some\(\(w\) => w\.required\) && !k\.captcha && k\.finalPage;/.test(eng), 'guard');

console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
