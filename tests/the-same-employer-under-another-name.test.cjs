// "Have you ever worked for Citibank?" was No for a CV that says "Citigroup
// Inc", and Yes for "Citizens Bank" on one that says "Citi" (28 Dec 2026).
global.window = global;
const A = require('../autofill-core.js');
let PASS = 0, FAIL = 0;
const eq = (n, got, want) => { const c = got === want; c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : ' >> ' + JSON.stringify(got))); };
for (const cos of [['Meta', 'Accenture', 'Citi'], ['Meta Platforms Inc', 'Accenture plc', 'Citigroup Inc']]) {
  const P = { country: 'Ireland', professional_experience: cos.map((company) => ({ company, title: 'Engineer' })) };
  const ask = (q) => A.chooseOption(q, ['Yes', 'No'], P, A.answerFor(q, P, {}));
  for (const q of ['Have you ever worked for Citi?', 'Have you previously been employed by Citigroup?', 'Have you ever worked for Citibank?', 'Have you ever worked for Meta?', 'Have you ever worked for Accenture Ltd or any of its affiliates?']) eq(cos[2] + ': ' + q, ask(q), 'Yes');
  for (const q of ['Have you ever worked for Citizens Bank?', 'Have you ever worked for Stripe?']) eq(cos[2] + ': ' + q, ask(q), 'No');
}
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
