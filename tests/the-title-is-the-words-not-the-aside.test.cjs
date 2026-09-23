// THE TITLE IS THE WORDS, NOT WHAT THE RECRUITER BOLTED ON.
//
// "Starlink Global Operations Manager (Country Launch)" went into the
// headline, the summary ("...to the Starlink Global Operations Manager
// (Country Launch) role") and the letter's Re: line, which reads as
// pasted from the advert. Bracketed asides, emoji and symbols go; the
// role's own words stay. And the summary's closing line survives the
// two-line cap instead of being the sentence it cuts.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
global.window = global;
require(path.join(__dirname, '..', 'recruiter-audit.js'));
const RA = global.RecruiterAudit;
const N = RA.normaliseJobTitle;

console.log('TITLES');
for (const [raw, want] of [
  ['Starlink Global Operations Manager (Country Launch)', 'Starlink Global Operations Manager'],
  ['Customer Advocacy & Customer Marketing Graduated Internship (12 months)', 'Customer Advocacy & Customer Marketing Graduated Internship'],
  ['Senior Engineer (m/f/d)', 'Senior Engineer'],
  ['★ Growth Manager \u{1F680}', 'Growth Manager'],
  ['C++ Engineer [Hybrid]', 'C++ Engineer'],
  ['Software Engineer, C#/.NET', 'Software Engineer, C#/.NET'],
  ['Data Analyst - Credit Risk', 'Data Analyst - Credit Risk'],
]) t('  ' + JSON.stringify(raw) + ' -> ' + JSON.stringify(want), N(raw) === want, JSON.stringify(N(raw)));

console.log('\nTHE DOCUMENTS');
const CV = ['Maxmilliam Okafor', 'Starlink Global Operations Manager (Country Launch)',
  'Dublin, IE  |  +353 87 426 1508  |  maxokafordev@gmail.com', '', 'PROFESSIONAL SUMMARY',
  'Background in software engineering. Replaced a 40 tab Excel reporting pack with a Power BI and Tableau suite; rebuilt the credit risk reporting suite in SQL and Python for a £2.6bn consumer lending portfolio. Interested in applying this experience to the Starlink Global Operations Manager (Country Launch) role.',
  '', 'PROFESSIONAL EXPERIENCE', 'Citigroup', 'Data Analyst', 'August 2017 - March 2021', '•  Built reports.'].join('\n');
const CL = ['Maxmilliam Okafor', 'Re: Application for Starlink Global Operations Manager (Country Launch)', '',
  'Dear Hiring Manager,', 'I applied for the Starlink Global Operations Manager (Country Launch) role.', 'Sincerely,', 'Maxmilliam Okafor'].join('\n');
const r = RA.runRecruiterAudit({ cvText: CV, coverLetterText: CL, jdText: 'Operations.', jdTitle: 'Starlink Global Operations Manager (Country Launch)',
  jdCompany: 'SpaceX', candidateName: 'Maxmilliam Okafor' });
t('  no "(Country Launch)" anywhere in the CV', !/Country Launch/.test(r.cvText), r.cvText.split('\n').slice(0, 7).join('\n'));
t('  ...or in the letter', !/Country Launch/.test(r.coverLetterText), r.coverLetterText);
t('  the headline is the clean title', r.cvText.split('\n')[1] === 'Starlink Global Operations Manager', r.cvText.split('\n')[1]);
const summary = r.cvText.split('\n')[r.cvText.split('\n').indexOf('PROFESSIONAL SUMMARY') + 1];
t('  the summary still closes on the role', /Interested in applying this experience to the Starlink Global Operations Manager role\.$/.test(summary), summary);
t('  ...within the length the summary is allowed', summary.length <= 300, summary.length);

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
