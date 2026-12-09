// RATING FROM EVIDENCE + FULL QUESTION (4 Dec 2026, Max's screenshot:
// the card still stopped on Virtu's "rate your proficiency in Unix/Linux
// and Window" -- cut at 80 characters, and never answered).
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + (x || ''))); };
global.window = global; require('../autofill-core.js'); const C = global.AutofillCore;
const prof = { skills: ['Linux', 'Windows Server', 'Python', 'Kubernetes'], base_cv: 'Administered Unix and Linux hosts' };
const a = (q) => C.answerFor(q, prof);
t('Virtu rating answered 8', a('On a scale of 1-10, how would you rate your proficiency in Unix/Linux and Windows?') === '8', a('On a scale of 1-10, how would you rate your proficiency in Unix/Linux and Windows?'));
t('rating phrased after the tool', a('How would you rate your experience with Kubernetes on a scale of 1-10?') === '8');
t('out of 5 scale', a('How would you rate your knowledge of Kubernetes (1-5)?') === '4');
t('a tool you do not have is left for you', a('How would you rate your knowledge of Rust (1-10)?') === '');
t('a rating naming nothing is left for you', a('Rate yourself 1-10') === '');
t('never a salary', !/,/.test(a('On a scale of 1-10, how would you rate your proficiency in Unix/Linux and Windows?')));
const v = require('fs').readFileSync(require('path').join(__dirname, '..', 'application-validator.js'), 'utf8');
t('missing-field labels are not cut at 80 characters', !/slice\(0, 80\)/.test(v));
console.log(`\n${PASS} passed, ${FAIL} failed`); process.exit(FAIL ? 1 : 0);
