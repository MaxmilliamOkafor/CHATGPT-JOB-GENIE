// WORKDAY QUESTIONS FROM THE 9 DEC 2026 RUN.
//
// Reported in a LazyApply run on Workday and checked in Job Genie:
//  - "earliest possible start date if you were offered the position" and
//    "...availability to start this new position" got the job title;
//  - "Role Description" got the job title;
//  - "Are you also a citizen of another country?" (NGC) was left empty;
//  - "Enter today's date" typed into a text box was left empty (Marsh).
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
global.window = global;
const C = require(path.join(__dirname, '..', 'autofill-core.js'));
const P = { first_name: 'Maxmilliam', last_name: 'Okafor', citizenship: 'Irish', country: 'Ireland', notice_period: '1 month',
  professional_experience: [{ company: 'Meta', title: 'Senior Software Engineer', dates: 'Jan 2023 - Present' }] };
const a = (q, p) => C.answerFor(q, p || P, {});
t('a start question naming the position is not the title', a('What would be your earliest possible start date if you were offered the position?') === '1 month', a('What would be your earliest possible start date if you were offered the position?'));
t('...nor "start this new position"', a('When is your earliest availability to start this new position?') === '1 month', a('When is your earliest availability to start this new position?'));
t('"Role Description" is not the title', a('Role Description') !== 'Senior Software Engineer', a('Role Description'));
t('"Current job title" still is', a('Current job title') === 'Senior Software Engineer', a('Current job title'));
t('"Position" still is', a('Position') === 'Senior Software Engineer', a('Position'));
t('citizen of another country: No', a('Are you also a citizen of another country?') === 'No', a('Are you also a citizen of another country?'));
t('citizen of more than one country: No', a('Are you a citizen of more than one country?') === 'No');
t('dual citizenship: No', a('Do you hold dual citizenship?') === 'No');
t('...Yes when the profile names a second one', a('Do you hold dual citizenship?', { ...P, additional_citizenship: 'Nigerian' }) === 'Yes');
const d = new Date(), today = String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
t('"Enter today\'s date" is today, day first', a("Enter today's date") === today, a("Enter today's date"));
t('"Date signed" is today', a('Date signed') === today);
t('"Date of birth" is not today', a('Date of birth') !== today);
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
