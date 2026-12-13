// A "THANK YOU FOR APPLYING" ABOVE SAVE AND CONTINUE IS NOT A CONFIRMATION.
//
// McKesson Workday (Senior Data Platform Engineer, 13 Dec 2026): the
// Voluntary Disclosures step, two steps before Submit, ends its terms with
// "Thank you for applying to McKesson!" above "Save and Continue". Apply for
// me stopped there with "This page already shows an application as
// received", and the follow-up watcher reads the same words. A page whose
// form still goes on (Next, Save and Continue, Submit) is never the
// confirmation; Workday's real confirmation page still is.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const DIR = path.join(__dirname, '..');
const AC = require(path.join(DIR, 'application-confirmed.js'));

const TERMS = 'Terms and Conditions By submitting your application, you agree to provide McKesson with accurate and complete information. Thank you for applying to McKesson! Yes, I have read and consent to the terms and conditions*';
const vd = new JSDOM('<body><ol data-automation-id="progressBar"><li data-automation-id="progressBarActiveStep">Voluntary Disclosures</li></ol><h2>Voluntary Disclosures</h2><p>' + TERMS + '</p>'
  + '<button data-automation-id="pageFooterBackButton">Back</button><button data-automation-id="pageFooterNextButton">Save and Continue</button></body>').window.document;
const vdPlain = new JSDOM('<body><p>' + TERMS + '</p><button>Back</button><button>Save and Continue</button></body>').window.document;
const done = new JSDOM('<body><h2>Application Submitted</h2><p>Thank you for applying to McKesson!</p><a href="/userHome">Candidate Home</a><button>Continue</button></body>').window.document;

t('McKesson\'s terms text reads as a confirmation on its own', AC.testStrong(TERMS), 'no match');
t('...but its form goes on (Workday footer Next)', AC.formGoesOn(vd) === true, 'not seen');
t('...and any page with a Save and Continue button', AC.formGoesOn(vdPlain) === true, 'not seen');
const drawing = new JSDOM('<body><ol data-automation-id="progressBar"><li data-automation-id="progressBarActiveStep">Voluntary Disclosures</li></ol><p>' + TERMS + '</p></body>').window.document;
t('...and the step text drawn before its buttons (Workday step bar)', AC.formGoesOn(drawing) === true, 'not seen');
t('the real confirmation page is not a form going on', AC.formGoesOn(done) === false, 'seen as form');
t('a Submit button counts', AC.formGoesOn(new JSDOM('<body><button>Submit Application</button></body>').window.document) === true, 'no');
t('the button words are exported for the follow-up watcher', typeof AC.STEP_BUTTON_SOURCE === 'string' && new RegExp(AC.STEP_BUTTON_SOURCE, 'i').test('Save and Continue'), 'missing');

const eng = fs.readFileSync(path.join(DIR, 'apply-engine.js'), 'utf8');
t('Apply for me checks the form goes on before calling it done', /AC\.formGoesOn && AC\.formGoesOn\(document\)\) return false/.test(eng), 'missing');
const fu = fs.readFileSync(path.join(DIR, 'followup-runner.js'), 'utf8');
t('the follow-up watcher sends nothing while the form goes on', /STEP_BUTTON_SOURCE/.test(fu) && /pageFooterNextButton/.test(fu) && /STEP\.test\(t\)/.test(fu), 'missing');
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
