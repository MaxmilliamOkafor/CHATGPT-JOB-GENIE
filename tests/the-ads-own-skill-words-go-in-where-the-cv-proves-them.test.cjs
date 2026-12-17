// THE AD'S OWN SKILL WORDS GO IN WHERE THE CV PROVES THEM.
//
// Jobscan, 17 Dec 2026: Job Genie's tailored CV for 2K's Sr. Data Analyst
// scored 60%. The header had no city ("We did not find an address") and
// the ad's skill words (version control, data quality, experiments,
// statistics, written and verbal communication, analytical, able to
// prioritize) were missing although the CV showed the work behind them.
// With both fixed the same CV scored 81%. Nothing the CV cannot back is
// added: code review, Databricks, Mathematics, Economics stay out.
// Since Max's Jobscan exception (17 Dec 2026) the proof rule runs only
// when a caller asks for it (needProof); see
// the-ads-hard-and-soft-skills-go-in-without-proof.test.cjs.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
const P = require(path.join(__dirname, '..', 'cv-polish.js'));
const R = require(path.join(__dirname, '..', 'recruiter-audit.js'));
const ad = 'We are seeking a Senior Data Analyst. Experience with version control and code review. Champion data quality. Carry out experiments. ' +
  'A degree in Statistics, Mathematics or Economics. Databricks a plus. Excellent written and verbal communication skills. Analytical and able to prioritize. Leadership and the ability to mentor and coach.';
const cv = [
  'Maxmilliam Okafor', 'Sr. Data Analyst',
  '+353 87 426 1508  |  maxokafordev@gmail.com  |  linkedin.com/in/maxokafor',
  '', 'PROFESSIONAL EXPERIENCE', 'Meta\tDublin, Ireland', 'Software Engineer', 'Jan 2023 - Present',
  '- Delivered ranking model enhancements in Python, achieving a revenue increase during live testing.',
  '- Mentored two junior engineers and authored the design documents for cross team changes.',
  '- Raised test coverage with pytest and kept every change in GitHub.',
  'Citi\tLondon, United Kingdom', 'Data Analyst', 'May 2019 - Mar 2021',
  '- Led the analysis behind the IFRS 9 staging criteria review and validated every figure against the ledger.',
  '- Presented the findings to the risk committee and met every deadline.',
  '', 'TECHNICAL SKILLS', 'Tools & technologies: Python, SQL, Tableau', '', 'EDUCATION', 'BSc Computer Science',
].join('\n');
const r = P.adPhrases(cv, { posting: ad, needProof: true });
const want = ['Version control (Git)', 'Data quality', 'Experiments', 'Statistics', 'Written and verbal communication skills', 'Analytical', 'Able to prioritize', 'Leadership', 'Mentoring', 'Coaching'];
for (const w of want) t('added: ' + w, r.added.includes(w), r.added.join(' | '));
for (const w of ['Code review', 'Databricks', 'Mathematics', 'Economics']) t('not backed, not added: ' + w, !r.added.some((a) => a.toLowerCase() === w.toLowerCase()), r.added.join(' | '));
t('they sit in Skills, under its own line', /^Methods & professional skills: Version control \(Git\)/m.test(r.text) && r.text.indexOf('Methods &') < r.text.indexOf('EDUCATION'), r.text);
t('nothing else in the CV changes', r.text.replace(/\nMethods & professional skills:[^\n]*/, '') === cv, '');
const lonely = P.adPhrases(cv.replace(/GitHub/g, 'the repo'), { posting: ad, needProof: true });
t('no Git in the work: no "version control"', !lonely.added.some((a) => /version control/i.test(a)), lonely.added.join(' | '));
t('a Skills list alone proves nothing', !P.adPhrases(cv.replace('Python, SQL, Tableau', 'Python, SQL, Tableau, Databricks, Code review').replace(/GitHub/g, 'the repo'), { posting: ad, needProof: true }).added.some((a) => /version control/i.test(a)), '');
t('no posting: CV unchanged', P.adPhrases(cv, { posting: '', needProof: true }).text === cv, '');
t('run twice: added once', P.adPhrases(r.text, { posting: ad, needProof: true }).added.length === 0, P.adPhrases(r.text, { posting: ad, needProof: true }).added.join(' | '));
// The header with no city gets yours.
const loc = R.ensureTruthfulLocation(cv, 'Dublin, Ireland', 'Dublin, Ireland', 'Ireland', {});
t('a header with no city gets yours first', loc.text.split('\n')[2].startsWith('Dublin, Ireland  |  +353'), loc.text.split('\n')[2]);
const far = R.ensureTruthfulLocation(cv, 'Dublin, Ireland', 'London, United Kingdom', 'Ireland', {});
t('a job elsewhere still gets the relocation note', /Dublin, Ireland\s+\|\s+Relocating to London/.test(far.text.split('\n')[2]), far.text.split('\n')[2]);
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
