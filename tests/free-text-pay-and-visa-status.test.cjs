// Free-text answers left wrong in runs (8 Dec 2026): salary max box, explain-pay text, visa status.
const AC = require(require('path').join(__dirname, '..', 'autofill-core.js'));
const assert = require('assert');
const p = { expected_salary: '60000', _jobLocation: 'Dublin, Ireland', first_name: 'Max', city: 'Lucan', country: 'Ireland', citizenship: 'Irish' };
const A = (q, x) => AC.answerFor(q, Object.assign({}, p, x || {}));
assert.strictEqual(A('Minimum salary expectation'), '60000');
assert.strictEqual(A('Maximum salary expectation'), '66000');
assert.strictEqual(A('Salary range - to'), '66000');
assert.strictEqual(A('Expected salary'), '60000');
assert.strictEqual(A('Please explain your salary expectations'), 'My expectation is 60,000 EUR gross per year, depending on the full package. I am happy to discuss it.');
assert.strictEqual(A('Maximum salary expectation', { _jobLocation: 'London, UK' }), '55000');
assert.strictEqual(A('What is your visa status?'), 'Irish citizen: free to work in the EU and the UK. No visa sponsorship needed there.');
assert.strictEqual(A('Do you require visa sponsorship?'), 'No');
assert.notStrictEqual(A('What is your visa status?', { citizenship: '' }), 'Irish citizen: free to work in the EU and the UK. No visa sponsorship needed there.');
console.log('free-text-pay-and-visa-status: 9 passed');
