// A PASSWORD LIST IS NOT A REFUSAL, AND THE SITE ANSWERS FIRST.
//
// McKesson Workday (Senior Data Platform Engineer, 13 Dec 2026): Apply for
// me pressed Create Account, looked again 0.6 s later while Workday was
// still answering, saw the page's standing "Password Requirements: A
// special character, A minimum of 8 characters..." and stopped with "This
// site does not accept your saved job-site password". Workday then showed
// that the account already existed and opened Sign In, with nobody to sign
// in. Now only errors the page shows count, and after Create Account or
// Sign In the run waits for the page to answer.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const DIR = path.join(__dirname, '..');
const eng = fs.readFileSync(path.join(DIR, 'apply-engine.js'), 'utf8');
const drv = fs.readFileSync(path.join(DIR, 'apply-driver.js'), 'utf8');

const fn = (src, name) => {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) return '';
  let d = 0;
  for (let k = src.indexOf('{', i); k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); }
  return '';
};
const shown = fn(eng, 'shownErrorText');
t('the engine reads the errors the page shows', !!shown, 'shownErrorText missing');

const RULE = /[^.\n]*(?:password (?:must|should|needs to)|must (?:contain|include|be at least)|at least \d+ characters|password (?:requirements|policy|is too (?:weak|short))|does not meet)[^.\n]*/i;
const errorsOn = (html) => {
  const dom = new JSDOM('<body>' + html + '</body>');
  const w = dom.window;
  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const visible = () => true;
  const deepAll = (sel) => Array.from(w.document.querySelectorAll(sel));
  return new Function('document', 'norm', 'visible', 'deepAll', shown + '\nreturn shownErrorText();')(w.document, norm, visible, deepAll);
};
const LIST = '<h2>Create Account</h2><div>Password Requirements:<ul><li>A special character</li><li>A minimum of 8 characters</li><li>A lowercase character</li></ul></div>'
  + '<input data-automation-id="password" type="password"><input data-automation-id="verifyPassword" type="password">';
t('the standing McKesson list is no error', !RULE.test(errorsOn(LIST)), JSON.stringify(errorsOn(LIST)));
t('...though the old whole-page read took it for one', RULE.test('Create Account\nPassword Requirements:\nA special character'), 'regex changed');
const REFUSED = LIST + '<div data-automation-id="errorMessage">Password does not meet requirements.</div>';
t('a real refusal is still caught', RULE.test(errorsOn(REFUSED)), JSON.stringify(errorsOn(REFUSED)));
const INVALID = '<input type="password" aria-invalid="true" aria-describedby="e1"><p id="e1">Password must contain a number</p>';
t('a field marked invalid gives its own note', /must contain a number/.test(errorsOn(INVALID)), JSON.stringify(errorsOn(INVALID)));
t('the password-rules check uses only shown errors', /const rule = \(shownErrorText\(\)\.match\(/.test(eng) && !/const rule = \(text\.match\(/.test(eng), 'still reads the whole page');

// The driver waits for the answer.
t('after Create Account or Sign In the run waits for the page to answer',
  /r\.did === 'create-account' \|\| r\.did === 'sign-in'\) await pageAnswered\(tabId, AUTH_ANSWER_MS\)/.test(drv), 'no wait');
t('...for up to 10 seconds', /const AUTH_ANSWER_MS = 10000;/.test(drv), 'missing');
t('...until the page has changed and held still', /now !== first && now === last/.test(fn(drv, 'pageAnswered')), 'missing');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
