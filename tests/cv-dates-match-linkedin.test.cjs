// Max, 8 Dec 2026: "dates got to match my LinkedIn". Every role on the
// tailored CV must keep the exact start and end month LinkedIn shows, in the
// same order, in the text and in the PDF, and the years of experience must
// follow from August 2017 (his first Citi role on LinkedIn).
// LinkedIn (linkedin.com/in/maxokafor), read 8 Dec 2026:
//   Meta, Software Engineer            Jan 2023 - Present
//   Solim Health, AI Product Manager   Aug 2022 - Dec 2022 (Contract)
//   Accenture, Solutions Architect     Apr 2021 - Jul 2022
//   Citi, Data Analyst                 May 2019 - Mar 2021
//   Citi, Junior Analyst               Aug 2017 - Apr 2019
const fs = require('fs'), path = require('path');
const A = require(path.join(__dirname, '..', 'aiapply-format.js'));
global.AiApplyFormat = A; try { require(path.join(__dirname, '..', 'aiapply-engine.js')); } catch (e) {}
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) { PASS++; console.log('  ok    ' + name); } else { FAIL++; console.log('  FAIL  ' + name + (info !== undefined ? '\n           >> ' + info : '')); } };
const rd = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const JD = rd('fixtures-appian-asc-jd.txt'), CV = rd('fixtures-appian-tailored-cv.txt'), BASE = rd('fixtures-appian-base-cv-excerpt.txt');
const S = A.summary(CV, { jobDescription: JD, jobTitle: 'Associate Solutions Consultant', now: new Date(2026, 11, 8), baseCv: BASE }).text;
const pdf = typeof A.buildCv(S) === 'string' ? A.buildCv(S) : Buffer.from(A.buildCv(S)).toString('binary');
const LI = [
  ['Meta', 'January 2023 - Present'],
  ['Solim Health', 'August 2022 - December 2022'],
  ['Accenture', 'April 2021 - July 2022'],
  ['Citi', 'May 2019 - March 2021'],
  ['Citi', 'August 2017 - April 2019'],
];
let at = -1, pat = -1;
for (const [co, d] of LI) {
  const i = S.indexOf(d, at + 1);
  t(co + ' keeps ' + d + ' in the text, in LinkedIn order', i > at, S.slice(0, 600));
  if (i > at) at = i;
  // LinkedIn's months, printed as 01/2023 - Present: one date format for
  // ATS checkers ("May" reads as a full month name; Atom, 17 Dec 2026).
  const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const sh = d.replace(/([A-Z][a-z]{2})[a-z]* (\d{4})/g, (m0, mo, y) => String(MO.indexOf(mo) + 1).padStart(2, '0') + '/' + y);
  const jj = pdf.indexOf('(' + sh.replace(' - ', ' \x96 ') + ') Tj', pat + 1);
  t(co + ' shows LinkedIn\'s months as ' + sh + ' in the PDF, in order', jj > pat, (pdf.match(/\(\d\d\/20\d\d[^)]*\) Tj/g) || []).join(' '));
  if (jj > pat) pat = jj;
}
const dates = S.match(/\b(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4} - (?:Present|(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4})/g) || [];
t('no extra or changed date range appears', dates.length === LI.length && dates.every((d, k) => d === LI[k][1]), dates.join(' | '));
const yrs = (S.match(/(\d+)\+? years/) || [])[1];
t('years of experience follow from August 2017 (9+ in Dec 2026)', !yrs || +yrs === 9, yrs);
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed'); process.exit(FAIL ? 1 : 0);
