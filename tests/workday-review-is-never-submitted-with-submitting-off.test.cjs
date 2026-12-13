// WORKDAY'S REVIEW IS NEVER SUBMITTED WITH SUBMITTING OFF.
//
// McKesson Workday (Senior Data Platform Engineer, 13 Dec 2026), with
// "Submit for me" off: the active step read "current step 5 of 5Review", a
// screen-reader count before the name, so "^review" never matched. Review
// was filled as a questions page and its footer button, Submit, was pressed
// as if it were Save and Continue. McKesson confirmed the application. Now
// the count is left out of the step name, and Save and Continue is never
// pressed on a Submit button: only the Review branch submits, and only with
// submitting on.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const DIR = path.join(__dirname, '..');
const src = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
const STEPS = ['My Information', 'My Experience', 'Application Questions', 'Voluntary Disclosures', 'Review'];

function page(active, body, footer) {
  const bar = '<ol data-automation-id="progressBar">' + STEPS.map((s, i) => '<li data-automation-id="' + (s === active ? 'progressBarActiveStep' : 'progressBarInactiveStep') + '"><label aria-live="polite">' + (s === active ? 'current step ' : 'step ') + (i + 1) + ' of 5</label><label>' + s + '</label></li>').join('') + '</ol>';
  const dom = new JSDOM('<body>' + bar + body
    // Jobright's boxes, visible, as in Max's browser.
    + '<div id="ua-drawer"><input type="text" id="ua-url" placeholder="Paste job URL..."></div>'
    + '<footer>' + footer + '</footer></body>',
    { url: 'https://mckesson.wd3.myworkdayjobs.com/en-US/External_Careers/job/Cork/X_JR0156682/apply', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window, doc = w.document;
  w.HTMLElement.prototype.getBoundingClientRect = function () { return { width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20 }; };
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.parentNode; } });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  doc.elementFromPoint = () => null;
  const clicks = [];
  doc.addEventListener('click', (e) => { const a = e.target.getAttribute && e.target.getAttribute('data-automation-id'); if (a) clicks.push(a + ':' + e.target.textContent); }, true);
  for (const f of ['workday-engine.js', 'workday-steps.js']) w.eval(src(f));
  return { W: w.JGWorkday, clicks };
}
const SUBMIT = '<button data-automation-id="pageFooterBackButton">Back</button><button data-automation-id="pageFooterNextButton">Submit</button>';

(async () => {
  const rv = page('Review', '<h2>Review</h2><div>Maxmilliam Okafor</div><div>Meta</div>', SUBMIT);
  t('McKesson\'s step name is read without the screen-reader count', rv.W.activeStepName() === 'Review', JSON.stringify(rv.W.activeStepName()));
  t('...so Review is Review', rv.W.pageKind() === 'review', rv.W.pageKind());
  const r = await rv.W.clickNext();
  t('Save and Continue never presses a Submit button', rv.clicks.length === 0 && r.moved === false, JSON.stringify(rv.clicks));
  const vd = page('Voluntary Disclosures', '<h2>Voluntary Disclosures</h2>', '<button data-automation-id="pageFooterNextButton">Save and Continue</button>');
  t('Voluntary Disclosures is still its own step', vd.W.pageKind() === 'voluntaryDisclosures', vd.W.pageKind());
  const steps = src('workday-steps.js');
  t('a last page found by its Submit button is ready, submitted only with submitting on',
    /if \(last && isSubmitButton\(last\)[\s\S]{0,400}o\.submit === true[\s\S]{0,400}state: 'ready'/.test(steps), 'missing');
  console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
  process.exit(FAIL ? 1 : 0);
})();
