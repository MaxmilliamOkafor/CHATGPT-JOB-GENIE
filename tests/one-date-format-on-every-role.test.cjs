// ONE DATE FORMAT ON EVERY ROLE.
//
// Greenhouse Talent Matching reads start and end dates out of the
// employment history, and HiredScore checks "meets years of relevant
// experience" from them. A profile typed in over time gives "01/2023" on
// one role and "Aug 2017" on another; that mix used to earn a warning and
// nothing else. Now every date on a role or education line is written
// "January 2023". Bullets are left alone, and no date changes value.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
require(path.join(DIR, 'keyword-taxonomy.js'));
require(path.join(DIR, 'recruiter-audit.js'));
const RA = global.RecruiterAudit;

const cv = ['PROFESSIONAL EXPERIENCE',
  'Meta 01/2023 - Present', 'Software Engineer',
  '- Rebuilt the 2010-12 cohort report and the 03/2021 release flags.',
  'Citigroup Aug 2017 - March 2021', 'Data Analyst',
  'Accenture 2021-04 - 2022-07', 'Solutions Architect',
  'EDUCATION', 'BSc Computer Science 2014 - 2017'].join('\n');
const u = RA.unifyDateFormats(cv);
t('"01/2023" becomes "January 2023"', /Meta January 2023 - Present/.test(u.text), u.text);
t('"Aug 2017" becomes "August 2017"', /Citigroup August 2017 - March 2021/.test(u.text), u.text);
t('"2021-04 - 2022-07" becomes "April 2021 - July 2022"', /Accenture April 2021 - July 2022/.test(u.text), u.text);
t('a bullet is never touched', u.text.indexOf('- Rebuilt the 2010-12 cohort report and the 03/2021 release flags.') !== -1, u.text);
t('a year-only range is left as it is', /BSc Computer Science 2014 - 2017/.test(u.text), u.text);
const clean = 'Meta January 2023 - Present\nCitigroup August 2017 - March 2021';
t('a CV already in one format is not changed', RA.unifyDateFormats(clean).text === clean && RA.unifyDateFormats(clean).changed === 0, 'changed');
t('the audit no longer only warns: it fixes and reports it', /unifyDateFormats\(outCV\)/.test(require('fs').readFileSync(path.join(DIR, 'recruiter-audit.js'), 'utf8')), 'not run');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
