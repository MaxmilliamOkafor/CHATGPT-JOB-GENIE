// 4 Dec 2026, live Virtu Financial on Greenhouse: "rate your proficiency
// 1-10" got the salary "60,000"; the scripting-languages checkboxes were left
// blank; the summary read "across Python and Vulnerability".
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + (x || ''))); };
global.window = global;
require('../keyword-taxonomy.js');
const A = require('../autofill-core.js');
const P = require('../cv-polish.js');
const prof = { expected_salary: '60000', skills: 'Python, Bash, Terraform', first_name: 'Max' };
const q = 'On a scale of 1-10, how would you rate your proficiency in Unix/Linux and Windows operating systems (please rate each separately)?';
const ans = A.answerFor(q, prof);
t('a 1-10 self-rating never gets the salary', !/60/.test(String(ans || '')), ans);
t('a salary question still gets the salary', /60/.test(String(A.answerFor('What are your salary expectations?', prof) || '')));
// A day rate is your yearly figure over 220 working days, to the nearest 10 (8 Dec 2026): 60,000 -> 270.
t('a day rate is still pay, as a day rate', String(A.answerFor('What is your expected day rate?', prof) || '') === '270', A.answerFor('What is your expected day rate?', prof));
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'autofill-core.js'), 'utf8');
t('a "which tools do you have experience with" checkbox list is answered from the profile', /WHICH SCRIPTING LANGUAGES DO YOU HAVE EXPERIENCE WITH/.test(src) && /_toolEvidence\(profile\)/.test(src));
const line = (l) => P.polishCv('Max\nEngineer\n\nPROFESSIONAL SUMMARY\n' + l + '\n\nSKILLS\nProgramming: Python', {}).text.split('\n')[4];
const s1 = line('Software Engineer with 9+ years of experience across Python and Vulnerability, at Meta and Citi. Led work.');
t('a cut-off word leaves the summary', !/Vulnerability/.test(s1) && /9\+ years of experience at Meta/.test(s1), s1);
const s2 = line('Engineer with 9+ years of experience across AWS, Terraform and Incident Response, at Meta. Led work.');
t('real names stay in the summary', /AWS, Terraform and Incident Response/.test(s2), s2);
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
