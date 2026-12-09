// THE NAPHORA FULL STACK ENGINEER CV AND LETTER (5 Nov). Each fault as a
// rule for any posting:
//   Letter: "At Software Engineer, I cut response times..." and "At AI
//           Product Manager, I developed..." named a job title where the
//           employer goes.
//   CV:     the summary led with "moved four delivery teams to daily
//           deployment" and "replaced a 40-tab Excel pack with Power BI"
//           (an architect's and an analyst's results) on an engineering
//           application, over the current engineering role.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
const quiet = console.log; console.log = () => {};
for (const f of ['keyword-taxonomy.js', 'jd-requirements.js', 'recruiter-audit.js']) require(path.join(DIR, f));
const P = require(path.join(DIR, 'cv-polish.js'));
console.log = quiet;
const RA = global.RecruiterAudit;

const CV = ['Max Okafor', 'Full Stack Engineer', 'Dublin, Ireland  |  max@example.com', 'PROFESSIONAL SUMMARY', 'Engineer.',
  'PROFESSIONAL EXPERIENCE',
  'Meta \tJanuary 2023 - Present', 'Software Engineer \tDublin, Ireland',
  "•  Cut response times on backend services for Meta's ads delivery platform by running downstream calls in parallel rather than in sequence (Python, Node.js and C++).",
  '•  Brought the overnight impression reporting run down from six hours to under one by rebuilding the PySpark and Presto pipeline.',
  'SolimHealth \tAugust 2022 - December 2022', 'AI Product Manager \tDallas, Texas',
  '•  Developed the clinician dashboard in React and TypeScript, including a TensorFlow.js avatar that runs cognitive screenings in the browser.',
  'Accenture \tApril 2021 - July 2022', 'Solutions Architect \tLondon, United Kingdom',
  '•  Moved four delivery teams from fortnightly releases to daily deployment by replacing Jenkins with GitHub Actions and ArgoCD.',
  'Citigroup \tAugust 2017 - March 2021', 'Data Analyst \tLondon, United Kingdom',
  '•  Replaced a 40-tab Excel pack with Power BI and Tableau dashboards, cutting month-end reporting from nine working days to three.',
  'TECHNICAL SKILLS', 'Programming: Python, TypeScript, Go, SQL', 'EDUCATION', 'BSc Computer Science'].join('\n');

console.log('A LETTER NAMES THE EMPLOYER, NEVER A JOB TITLE');
{
  const letter = ['Dear Hiring Team,', 'I am applying for the Full Stack Engineer role at Naphora.',
    "At Software Engineer, I cut response times on backend services for Meta's ads delivery platform by running downstream calls in parallel (Python, C++). At AI Product Manager, I developed the clinician dashboard in React and TypeScript, including a TensorFlow.js avatar.",
    'Kind regards,', 'Max Okafor'].join('\n');
  const r = P.polishLetter(letter, { cvText: CV, company: 'Naphora', jobTitle: 'Full Stack Engineer' });
  const out = typeof r === 'string' ? r : r.text;
  t('"At Software Engineer" becomes the employer the CV puts that work under', /At Meta, I cut response times/.test(out), out);
  t('"At AI Product Manager" becomes SolimHealth', /At SolimHealth, I developed the clinician dashboard/.test(out), out);
  t('no job title is left where an employer goes', !/At (?:Software Engineer|AI Product Manager),/.test(out), out);
  const unknown = letter.replace(/At AI Product Manager, I developed[^.]*\./, 'At Product Manager, I ran the weekly planning meetings for the team.');
  const r2 = P.polishLetter(unknown, { cvText: CV, company: 'Naphora', jobTitle: 'Full Stack Engineer' });
  const out2 = typeof r2 === 'string' ? r2 : r2.text;
  t('with no matching work on the CV it says "In my <title> role"', /In my Product Manager role, I ran/.test(out2), out2);
  const r3 = P.polishLetter(letter.replace('At Software Engineer', 'At Meta'), { cvText: CV });
  t('a real employer is left alone', /At Meta, I cut/.test(typeof r3 === 'string' ? r3 : r3.text), r3);
}

console.log('\nTHE SUMMARY LEADS WITH RECENT WORK IN A RELATED ROLE');
{
  const eng = RA.repairSummary(CV, { jdTitle: 'Full Stack Engineer (AI Generation Platform)', jobKeywords: { all: ['Python', 'TypeScript', 'React', 'Data Pipelines', 'Delivery', 'Backend'] } });
  const sum = eng.text.split('\n')[4];
  t('an engineering posting gets the current engineering result', /impression reporting run/.test(sum), sum);
  t('...not the analyst\'s Excel pack', !/Excel/.test(sum), sum);
  t('the title has no place name after a tab', /^Software Engineer working across/.test(sum), sum);
  const ana = RA.repairSummary(CV, { jdTitle: 'Senior Data Analyst', jobKeywords: { all: ['SQL', 'Power BI', 'Tableau'] } });
  const sum2 = ana.text.split('\n')[4];
  t('an analyst posting still gets the analyst\'s result', /Excel pack with Power BI/.test(sum2), sum2);
}

console.log('\nTHE WEBSITE READS A SWAPPED ROLE THE RIGHT WAY ROUND');
{
  const src = fs.readFileSync(path.join(DIR, 'supabase/functions/tailor-application/letterSlots.ts'), 'utf8');
  t('employerAndTitle swaps a job title saved as the company', /export function employerAndTitle/.test(src) && /ROLE_WORD\.test\(company\) && !ROLE_WORD\.test\(title\)/.test(src));
  t('the letter lines take their employer from it', /const \{ company \} = employerAndTitle\(e\);/.test(src));
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
if (FAIL) process.exit(1);
