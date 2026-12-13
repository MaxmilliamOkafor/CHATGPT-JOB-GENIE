// A SIGN-IN ERROR PAST A LONG NOTICE IS READ.
//
// McKesson Workday (13 Dec 2026): the folded cookie notice is 8,000
// characters of page text before the form. The account step read only the
// first 4,000, so "You may have entered the wrong email address or password
// or your account might be locked" (at character 8,197) was never seen:
// Sign In was pressed 4 times, "Forgot your password?" never, and the run
// stopped with "The account step did not move on after 4 tries". The
// errors the page shows are now read on their own as well.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const eng = fs.readFileSync(path.join(__dirname, '..', 'apply-engine.js'), 'utf8');
const fn = (src, name) => {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) return '';
  let d = 0;
  for (let k = src.indexOf('{', i); k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); }
  return '';
};
const auth = fn(eng, 'authStep');
const line = (auth.match(/const text = [^\n]*;/) || [''])[0];
t('the account step reads the shown errors as well as the page start', /shownErrorText\(\)/.test(line) && /bodyText\(4000\)/.test(line), line);

const NOTICE = 'Cookies are small text files that are created when you visit a website and are stored on your device. '.repeat(85);
const PAGE = '<div data-automation-id="legalNotice">' + NOTICE + '</div><form><h2>Sign In</h2>'
  + '<div data-automation-id="errorMessage" role="alert"><span role="img" aria-label="Error"></span>You may have entered the wrong email address or password or your account might be locked.</div>'
  + '<input data-automation-id="email"><input type="password" data-automation-id="password"></form>';
const w = new JSDOM('<body>' + PAGE + '</body>').window;
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const shown = new Function('document', 'norm', 'visible', 'deepAll', fn(eng, 'shownErrorText') + '\nreturn shownErrorText();')(
  w.document, norm, () => true, (sel) => Array.from(w.document.querySelectorAll(sel)));
const body = w.document.body.textContent;
const WRONG = /wrong (email|password)|incorrect (email|password)|invalid (email|password|credentials)|might be locked|locked out|account (is |has been )?locked/i;
t('McKesson\'s error is past the first 4,000 characters', body.indexOf('wrong email') > 4000 && !WRONG.test(body.slice(0, 4000)), String(body.indexOf('wrong email')));
t('...and the shown errors carry it', WRONG.test(shown), JSON.stringify(shown));
t('the wrong-password check reads that text', /if \(\/wrong \(email\|password\)[^\n]*\.test\(text\)/.test(auth), 'reads something else');

// The page's own words: the notice is left out of what is read.
const a = eng.indexOf('const NOTICE_SEL'), b = eng.indexOf('function visible(');
t('the page text leaves cookie and legal notices out', a > 0 && b > a, 'missing');
if (a > 0 && b > a) {
  const w2 = new JSDOM('<body><div data-automation-id="legalNotice"><p>' + NOTICE + '</p></div><main><h2>Application Submitted</h2><p>Thank you for applying.</p></main></body>', { pretendToBeVisual: true }).window;
  for (const el of [w2.HTMLElement.prototype]) Object.defineProperty(el, 'innerText', { get() { return this.textContent; } });
  const bt = new Function('document', eng.slice(a, b) + '\nreturn bodyText;')(w2.document);
  t('...so "Application Submitted" is in the first 5,000 characters', /Application Submitted/.test(bt(5000)), bt(5000).slice(0, 120));
  t('...where it was not before', !/Application Submitted/.test(w2.document.body.textContent.slice(0, 5000)), 'test page too short');
}
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
