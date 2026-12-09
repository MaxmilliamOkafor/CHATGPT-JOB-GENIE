// THE LEAD ACCOUNTANT LETTER.
//
// A real letter and CV for "Lead Accountant - Order to Cash" at New Relic:
//   "At August, I gave risk and finance..." (a date read as the employer),
//   "New Relic does not accept unsolicited headhunter and agency resumes...
//    That is the work I want to be part of" (the ad's small print as a fact),
//   "...by leading the incident review. Hold primary on-call..." (no "I"),
//   "That is what drew me to the Lead Accountant role" after a result,
//   "I would bring hands-on Compliance, Encryption and Leadership" (skills
//    from the keyword list, not from the work),
// and in the CV "in React and TypeScript old tool was slow" (a sentence cut
// in half) and "New Relic" listed as a skill.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
global.window = global;
require(path.join(__dirname, '..', 'plain-wording.js'));
const CP = require(path.join(__dirname, '..', 'cv-polish.js'));

const CV = ['Maxmilliam Okafor', 'Lead Accountant', '', 'PROFESSIONAL EXPERIENCE', 'Meta', 'January 2023 - Present', 'Software Engineer',
  '•  Resolved a production failure that had recurred monthly for over a year by leading the incident review.',
  'Citigroup', 'August 2017 - March 2021', 'Data Analyst',
  '•  Replaced a 40-tab Excel pack with Power BI and Tableau dashboards, cutting month-end reporting from nine working days to three, using SQL.',
  '•  Gave risk and finance a single agreed set of daily exposure figures by rebuilding the credit risk reporting suite in SQL and Python.',
  '', 'TECHNICAL SKILLS', 'Programming: Python, SQL', 'Domain & Tools: New Relic, NetSuite, Billing', 'Professional: Leadership, Compliance'].join('\n');
const JD = 'Lead Accountant, Order to Cash. SQL, Python, NetSuite, billing, compliance, leadership. New Relic does not accept unsolicited headhunter and agency resumes and will not pay fees to any third-party agency.';
const LETTER = ['Maxmilliam Okafor', '', 'Dear Hiring Team,', '',
  "At Meta, I resolved a production failure that had recurred monthly for over a year by leading the incident review. Hold primary on-call for two critical services and authored the team's incident response documentation. That is what drew me to the Lead Accountant role at New Relic.", '',
  'New Relic does not accept unsolicited headhunter and agency resumes and will not pay fees to any third-party agency or company that does not have a signed agreement with New Relic. That is the work I want to be part of as your Lead Accountant.', '',
  'I am available for a call about the Lead Accountant role whenever suits you.', '', 'Sincerely,', '', 'Maxmilliam Okafor'].join('\n');
const o = { name: 'Maxmilliam Okafor', company: 'New Relic', jobTitle: 'Lead Accountant - Order to Cash', jobDescription: JD, cvText: CV, usStyle: true };
const out = CP.letterFloor(CP.polishLetter(LETTER, o), o);
const body = out.split('Dear Hiring Team,')[1];

t('the letter opens by naming the job', /^\s*I am applying for the Lead Accountant role at New Relic\. At Meta, I resolved/.test(body), body.slice(0, 160));
t('"That is what drew me to" is gone', !/That is what drew me to/.test(out), out);
t('a bullet sentence gets its "I"', /I hold primary on-call for two critical services/.test(out), out);
t('the ad\'s small print never appears', !/unsolicited|headhunter|third-party agency|signed agreement/.test(out), out);
t('...nor the line that pointed at it', !/That is the work I want to be part of/.test(out), out);
t('a date is never read as an employer', !/At August\b|At January\b/.test(out), out);
// 4 Nov: a letter that already tells your work at Meta is not given more
// CV bullets to read out; it gets only the line on what you would bring.
t('no further CV bullet is pasted in', !/At Citigroup, I/.test(out), out);
t('what you would bring is what your bullets show, not soft skills or keywords', /I would bring hands-on (?:Python and SQL|SQL and Python)/.test(out) && !/Leadership|Compliance|NetSuite|Billing/.test(body.split('would bring')[1] || ''), (out.match(/would bring[^.]*\./) || [''])[0]);
t('...under the short job title', /For the Lead Accountant role at New Relic/.test(out), (out.match(/For the [^,]*,/) || [''])[0]);

const cv = CP.polishCv(CV, { company: 'New Relic', profileText: 'Python SQL Power BI Tableau '.repeat(20) }).text;
t('the employer is not one of your skills', !/New Relic/.test(cv.split('TECHNICAL SKILLS')[1]), cv.split('TECHNICAL SKILLS')[1]);
t('...unless your profile names it', /New Relic/.test(CP.polishCv(CV, { company: 'New Relic', profileText: 'Monitoring with New Relic and Datadog. '.repeat(10) }).text.split('TECHNICAL SKILLS')[1]), 'dropped');
const b = 'Rebuilt the internal campaign diagnostics tool in React, TypeScript and GraphQL. The old tool was slow enough that sales engineers raised tickets instead of using it.';
t('a tool name and the next sentence are never cut together', CP.dropUnnamedTools(b, 'React TypeScript', []) === 'Rebuilt the internal campaign diagnostics tool in React and TypeScript. The old tool was slow enough that sales engineers raised tickets instead of using it.', CP.dropUnnamedTools(b, 'React TypeScript', []));
t('...and a list that ends the sentence still works', CP.dropUnnamedTools('Built it in Python, Node.js and Fortran.', 'Python Node.js', []) === 'Built it in Python and Node.js.', CP.dropUnnamedTools('Built it in Python, Node.js and Fortran.', 'Python Node.js', []));
const fs = require('fs');
t('the popup reads your bullets where the website saves them', /p\.professional_experience \|\| p\.work_experience/.test(fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8')), 'old field');
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
