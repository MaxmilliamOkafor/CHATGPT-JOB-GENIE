// SALARY ANSWERS WITHOUT A CURRENCY CODE.
//
// Asked for: Current Salary and Expected Salary filled without "GBP".
// The profile may say "GBP 75,000" or "75,000 GBP"; the form gets 75,000.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
global.window = global;
const C = require(require('path').join(__dirname, '..', 'autofill-core.js'));
const P = { current_salary: 'GBP 60,000', expected_salary: '75,000 GBP' };
for (const [label, want] of [['Current Salary', '60,000'], ['Current Compensation', '60,000'], ['Expected Salary', '75,000'], ['Expected Compensation', '75,000'], ['What are your salary expectations?', '75,000']]) {
  t(label + ' -> ' + want, C.answerFor(label, P, {}) === want, JSON.stringify(C.answerFor(label, P, {})));
}
t('a salary dropdown still picks the range holding it', C.chooseOption('Expected annual salary', ['Under £50,000', '£50,000 - £70,000', '£70,000 - £90,000'], P, C.answerFor('Expected annual salary', P, {})) === '£70,000 - £90,000', 'wrong range');
console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
