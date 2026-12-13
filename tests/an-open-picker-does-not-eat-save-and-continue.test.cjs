// AN OPEN PICKER DOES NOT EAT SAVE AND CONTINUE.
//
// McKesson Workday, My Information (13 Dec 2026): every field was filled,
// but with Country Phone Code's list still open, Job Genie's press on Save
// and Continue only closed the list. The page did not move, no error was
// shown, and the run stopped with "the page did not move on after Save and
// Continue". Open lists are now closed first, and a press that moved
// nothing, with no error, is made once more.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const DIR = path.join(__dirname, '..');
const src = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');

const STEPS = ['My Information', 'My Experience', 'Review'];
function page(listCloses) {
  const dom = new JSDOM('<body><ol data-automation-id="progressBar">' + STEPS.map((s, i) => '<li data-automation-id="' + (i === 0 ? 'progressBarActiveStep' : 'progressBarInactiveStep') + '"><label>current step ' + (i + 1) + ' of 3</label><label>' + s + '</label></li>').join('') + '</ol>'
    + '<input id="phone" data-automation-id="countryPhoneCode"><footer><button data-automation-id="pageFooterNextButton">Save and Continue</button></footer></body>',
    { url: 'https://mckesson.wd3.myworkdayjobs.com/en-US/External_Careers/job/Cork/X_JR0156682/apply', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, doc = w.document;
  w.HTMLElement.prototype.getBoundingClientRect = function () { return { width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 }; };
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  doc.elementFromPoint = () => doc.querySelector('[data-automation-id="pageFooterNextButton"]');
  let open = true, presses = 0;
  doc.getElementById('phone').focus();
  if (listCloses === 'escape') doc.addEventListener('keydown', (e) => { if (e.key === 'Escape') open = false; }, true);
  doc.querySelector('[data-automation-id="pageFooterNextButton"]').addEventListener('click', () => {
    presses++;
    if (open) { open = false; return; }   // the press only closes the list
    const lis = doc.querySelectorAll('[data-automation-id^="progressBar"] li, ol li');
    lis[0].setAttribute('data-automation-id', 'progressBarInactiveStep');
    lis[1].setAttribute('data-automation-id', 'progressBarActiveStep');
  });
  for (const f of ['workday-engine.js', 'workday-steps.js']) w.eval(src(f));
  return { W: w.JGWorkday, presses: () => presses };
}

(async () => {
  const a = page('click');
  t('the Workday engine offers its Save and Continue', typeof a.W.clickNext === 'function', 'no clickNext');
  if (typeof a.W.clickNext === 'function') {
    const r = await a.W.clickNext();
    t('a list that only a click closes: the page moves on', r.moved === true, JSON.stringify(r));
    t('...pressed twice, not more', a.presses() === 2, a.presses());
    const b = page('escape');
    const r2 = await b.W.clickNext();
    t('a list that Escape closes: moves on with one press', r2.moved === true && b.presses() === 1, JSON.stringify(r2) + ' ' + b.presses());
  }
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
