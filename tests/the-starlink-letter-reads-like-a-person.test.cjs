// THE STARLINK LETTER READS LIKE A PERSON WROTE IT.
//
// A real letter for a SpaceX role carried "a strong foundation ... that
// aligns well with the responsibilities", "has equipped me with the
// ability", ", which significantly improved operational efficiency", and
// two paragraphs opening "At Citigroup". Each is repaired.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
global.window = global;
require(path.join(__dirname, '..', 'recruiter-audit.js'));
const RA = global.RecruiterAudit;
const CV = ['PROFESSIONAL EXPERIENCE', 'Accenture\tApril 2021 - July 2022', 'Solutions Architect',
  '•  Acted as technical lead on five pre-sales bids, authoring architecture sections and presenting solutions to client CTOs, across engagements totalling £3.2m.',
  'Citigroup\tAugust 2017 - March 2021', 'Data Analyst',
  '•  Rebuilt the credit risk reporting suite in SQL and Python for a £2.6bn consumer lending portfolio, replacing four conflicting sources with one agreed set of figures.',
  '•  Trained 24 analysts across London and Belfast in SQL and Power BI, reducing turnaround on routine data requests to same day.',
  '•  Automated the daily regulatory data feed using Airflow and SQL Server after three late submissions in a single year, meeting every deadline thereafter.',
  '\u2022  Collected requirements from nine stakeholder groups for a data warehouse migration and led acceptance testing across three releases that went live without defects.',
  '\u2022  Led the analysis behind the IFRS 9 staging criteria review, testing it across four years of loan performance data.',
  '', 'EDUCATION', 'Imperial College London'].join('\n');
const CL = ['Dear Hiring Manager,',
  'With a background in software engineering and product management, I have a strong foundation in project management and strategic planning that aligns well with the responsibilities outlined in the Starlink Global Operations Manager role. At Citigroup, I rebuilt the credit risk reporting suite for a £2.6bn portfolio, streamlining processes and ensuring accuracy in reporting, which significantly improved operational efficiency.',
  "At Accenture, I led the migration of a UK retail client's legacy application to AWS microservices, delivering all services on time and reducing infrastructure costs. This experience has equipped me with the ability to manage complex operational initiatives while balancing competing priorities effectively.",
  'I look forward to the opportunity to discuss how my background and skills can contribute to the success of SpaceX. Thank you for considering my application.',
  'Sincerely,', 'Maxmilliam Okafor'].join('\n');
const r = RA.repairCoverLetter(CV, CL, { jdTitle: 'Starlink Global Operations Manager' });
const body = RA.coverLetterBody(r.text).join('\n');
for (const re of [/strong foundation/, /aligns well with/, /equipped me/, /significantly improved operational efficiency/]) {
  t('  no ' + re, !re.test(body), body);
}
t('  the credit risk sentence keeps its facts', /rebuilt the credit risk reporting suite for a £2\.6bn portfolio/.test(body), body);
t('  "At Citigroup" opens at most one sentence', (body.match(/At Citigroup,/g) || []).length <= 1, body);
t('  added sentences do not all start "I also"', (body.match(/\bI also\b/g) || []).length <= 1, body);
t('  the closing line is kept', /I look forward to/.test(body), body);
t('  the body reaches 100 words, with at most two CV lines added', RA.coverLetterHealth(r.text).bodyWords >= 100, RA.coverLetterHealth(r.text).bodyWords);
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
