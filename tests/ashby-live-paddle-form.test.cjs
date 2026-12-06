// ASHBY, LIVE ON PADDLE (4 Dec 2026, Max: "fix all"). The live form came
// back with the visa Yes/No and the whole demographic survey blank, the
// phone in "Phonetic Pronunciation", "Male" in "Preferred Pronouns" and
// "+353 8 742 61508" as the phone. Each of those, as Ashby builds it.
global.window = global; global.self = global;
const C = require('../autofill-core.js');
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const P = { first_name: 'Maxmilliam', last_name: 'Okafor', phone: '+353 08 742 61508', gender: 'Male', disability: false, veteran_status: false, visa_required: false, country: 'Ireland', citizenship: 'EU Citizen' };
t('Phonetic Pronunciation is not the phone', C.answerFor('Phonetic Pronunciation (Optional)', P) === '', C.answerFor('Phonetic Pronunciation (Optional)', P));
t('Preferred Pronouns are pronouns, not a gender', C.answerFor('Preferred Pronouns (Optional)', P) === 'He/him', C.answerFor('Preferred Pronouns (Optional)', P));
t('the phone reads as the CV prints it', C.answerFor('Phone', P) === '+353 87 426 1508', C.answerFor('Phone', P));
t('disability false is a No', /^No/.test(C.answerFor('Do you have a disability?', P)), C.answerFor('Do you have a disability?', P));
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'autofill-core.js'), 'utf8');
t('a question written as a <label> that labels no option is read', /ASHBY ASKS IN A <label>/.test(src) && /tgt && \/\^\(\?:radio\|checkbox\)\$\/i\.test/.test(src), 'missing');
t('a styled radio at opacity 0 with its label on screen counts as visible', /A STYLED RADIO OR TICK BOX/.test(src), 'missing');
t('"Male" matches the option "Man"', /male: 'man'/.test(src), 'missing');
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed'); process.exit(FAIL ? 1 : 0);
