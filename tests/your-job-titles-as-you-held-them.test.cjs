// A model "improving" a CV upgrades titles ("AI Product Manager" became
// "Senior Product Manager"). Each title goes back to the profile's own.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const log = console.log; console.log = () => {};
const R = require('../recruiter-audit.js');
console.log = log;
const exp = [{ company: 'Meta', title: 'Software Engineer', dates: 'January 2023 - Present' },
  { company: 'SolimHealth', title: 'AI Product Manager', dates: 'August 2022 - December 2022' },
  { company: 'Citigroup', title: 'Analyst', dates: '2018 - 2020' }, { company: 'Citigroup', title: 'Sr. Risk Analyst', dates: '2020 - 2022' }];
const cv = ['PROFESSIONAL EXPERIENCE', 'Meta\tJanuary 2023 - Present', 'Senior Software Engineer\tDublin, Ireland', '•  Built x.',
  'SolimHealth\tAugust 2022 - December 2022', 'Senior Product Manager (Contract)\tDallas, Texas', '•  y',
  'Citigroup\t2020 - 2022', 'Senior Risk Analyst\tLondon', '•  z', 'Citigroup\t2018 - 2020', 'Lead Analyst\tLondon', '',
  'EDUCATION', 'Meta University', 'Senior Thing'].join('\n');
const r = R.lockRoleTitles(cv, exp);
const L = r.text.split('\n');
t('an added "Senior" comes off', L[2] === 'Software Engineer\tDublin, Ireland', L[2]);
t('a reworded title goes back, the (Contract) label and the place stay', L[5] === 'AI Product Manager (Contract)\tDallas, Texas', L[5]);
t('"Senior" for your "Sr." is not a change', L[8] === 'Senior Risk Analyst\tLondon');
t('two roles at one employer: the years pick which', L[11] === 'Analyst\tLondon', L[11]);
t('nothing outside the experience section is touched', L[15] === 'Senior Thing');
t('each change is reported', r.restored.length === 3);
t('no profile, no change', R.lockRoleTitles(cv, []).text === cv);
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
