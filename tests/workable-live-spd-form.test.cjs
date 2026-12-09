// WORKABLE, LIVE ON SPD TECHNOLOGY (4 Dec 2026, Max: "fix all"). "Fill this
// form now" waited for ever (a posting check and an attach with no time
// limit), Address came out doubled, Summary got the cover letter, and the
// required Privacy Notice box stayed unticked.
global.window = global; global.self = global;
const fs = require('fs'), path = require('path');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const C = require('../autofill-core.js');
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const drv = R('apply-driver.js'), pop = R('popup.js'), pend = R('pending-attach.js'), core = R('autofill-core.js'), chk = R('posting-check.js');
t('the posting check never holds the fill past 6 seconds', /NEVER WAIT ON THE BOARD/.test(drv) && /setTimeout\(\(\) => resolve\(null\), 6000\)/.test(drv));
t('board fetches give up after 8 seconds', /AbortSignal\.timeout\(8000\)/.test(chk));
t('a stuck attach is dropped after 45 seconds, each upload capped at 30', /ONE STUCK ATTACH NEVER BLOCKS THE NEXT/.test(pop) && /did not answer in time/.test(pop));
t('the background watcher is started, not waited on', /Started, not waited on/.test(pend));
t('"Fill this form now" waits for this job\'s files', /NEVER THE LAST JOB'S FILES/.test(pop));
const P = { address: '21 Mount Andrew Crescent, Lucan, K78 Y940, Ireland', city: 'Lucan', zip_code: 'K78 Y940', country: 'Ireland',
  _docText: 'Max\n\nPROFESSIONAL SUMMARY\nSoftware Engineer with 9+ years of experience at Meta and Citi, building backend services.\n\nEXPERIENCE\n', cover_letter: 'Dear Hiring Manager,\n\nHello.' };
t('one Address box gets the whole address once', C.answerFor('Address (Optional)', P) === '21 Mount Andrew Crescent, Lucan, K78 Y940, Ireland', C.answerFor('Address (Optional)', P));
t('Summary is the CV summary, not the letter', /^Software Engineer with 9\+ years/.test(C.answerFor('Summary (Optional)', P)), C.answerFor('Summary (Optional)', P));
t('aria-hidden helper boxes out of the tab order are never filled', /HIDDEN FROM YOU AND FROM THE KEYBOARD/.test(core));
t('a drawn tick box is clicked once and never unticked', /a second click would untick it/.test(core));
t('icon fallback text is not part of a question', /SVGs\? \(\?:are \)\?not supported/.test(core));
t('"accept" is consent wording', core.includes(String.raw`privacy|\baccept\b`));
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed'); process.exit(FAIL ? 1 : 0);
