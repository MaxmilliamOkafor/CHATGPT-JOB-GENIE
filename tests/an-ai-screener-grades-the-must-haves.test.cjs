// AN AI SCREENER GRADES THE MUST-HAVES, AND SO DOES JOB GENIE.
//
// Workday HiredScore gives an A or B only when every basic qualification
// is met; Pinpoint, Ashby and Civisoft grade each requirement on its own
// and quote the CV line that proves it, from the work history. A fit
// percentage alone let a nursing posting through at 54% for a software
// engineer, and a flat higher bar would have dropped the real matches. So
// the must-haves are counted the way the screener counts them ("one of
// Java, Ruby, Go or Scala" is one requirement), Autopilot sends only what
// would grade A or B, and the tailored CV is graded with the line quoted.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
require(path.join(DIR, 'keyword-taxonomy.js'));
require(path.join(DIR, 'jd-requirements.js'));
const M = require(path.join(DIR, 'job-match.js'));
require(path.join(DIR, 'recruiter-audit.js'));
const RA = global.RecruiterAudit;
const jd = (f) => fs.readFileSync(path.join(DIR, 'tests', 'fixtures', f), 'utf8');

const CV = [
  'Maxmilliam Okafor', 'Software Engineer',
  'PROFESSIONAL EXPERIENCE',
  'Meta January 2023 - Present', 'Software Engineer',
  '- Cut response times for the ads delivery platform by running downstream calls in parallel, serving billions of requests daily.',
  'Citigroup August 2017 - March 2021', 'Data Analyst',
  '- Rebuilt the credit risk reporting suite in SQL and Python, replacing four sources with one set of figures.',
  'TECHNICAL SKILLS', 'Programming: Python, Java, TypeScript, SQL',
  'EDUCATION', 'BSc Computer Science', 'University of Derby',
].join('\n');

// ---- the must-haves, as the screener counts them
const stripe = M.score(jd('jds/stripe_backend.txt'), CV);
t('"at least one of Java, Ruby, Go or Scala" is one must-have, met by any of them',
  stripe.must.missing.every((m) => !/Ruby|Scala/.test(m)) && stripe.grade !== 'D', JSON.stringify(stripe.must));
t('a line in the company pitch is not a basic qualification',
  !stripe.must.missing.some((m) => /Reliability|Idempotency|Payments/.test(m)), JSON.stringify(stripe.must));
const nurse = M.score(jd('jd-nurse.txt'), CV);
t('a posting in another field grades D even when its fit percentage passes', nurse.grade === 'D', nurse.score + '% ' + nurse.grade);
t('soft traits and spoken languages are never counted as must-haves',
  !M.mustHaves([{ label: 'English', status: 'required', section: 'required' }, { label: 'Attention to Detail', status: 'required', section: 'required', category: 'Soft Skills' }]).length, 'counted');
t('grades follow HiredScore: all must-haves A or B, most C, few D',
  M.gradeOf(4, 4, 2, 1) === 'A' && M.gradeOf(4, 4, 4, 1) === 'B' && M.gradeOf(4, 3, 0, 0) === 'C' && M.gradeOf(4, 1, 0, 0) === 'D' && M.gradeOf(0, 0, 0, 0) === null, 'wrong grades');

// ---- the tailored CV, graded with the line it would quote
const sc = M.screenCv(jd('jds/stripe_backend.txt'), CV);
const java = sc.rows.find((r) => /Java/.test(r.requirement));
t('a must-have only in the skills list is Partial, not Met', java && java.status === 'partial', JSON.stringify(java));
const sql = sc.rows.find((r) => r.requirement === 'SQL');
t('a must-have shown in a work bullet is Met, with that bullet quoted', sql && sql.status === 'met' && /credit risk/.test(sql.line), JSON.stringify(sql));
t('a Partial must-have keeps the CV below an A or B', sc.grade === 'C' || sc.grade === 'D', sc.grade);

// ---- Autopilot sends only what would grade A or B
const ap = fs.readFileSync(path.join(DIR, 'autopilot.js'), 'utf8');
t('Autopilot holds back C and D jobs and lists the must-haves they asked for most',
  /x\.grade !== 'C' && x\.grade !== 'D'/.test(ap) && /missingMost/.test(ap) && /weakNote/.test(ap), 'no gate');
const popup = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
t('the tailoring is sent the screener criteria to prove', /screenerCriteria:/.test(popup) && /JM\.mustHaves\(reqs\)/.test(popup), 'not sent');
t('the tailored CV shows its AI screener grade', /'screener-grade'/.test(popup) && /JM\.screenCv\(jd, this\.generatedDocuments\.cv\)/.test(popup), 'not shown');
t('the popup loads the grader', /<script src="job-match\.js"><\/script>/.test(fs.readFileSync(path.join(DIR, 'popup.html'), 'utf8')), 'not loaded');

// ---- the degree, in the words the ad uses
const asked = RA.degreeInAdWords(CV, "Bachelor's degree in Computer Science or a related field");
t('"BSc" is written out when the ad asks for a bachelor\'s', /Bachelor of Science \(BSc\) in Computer Science/.test(asked.text), asked.text.split('\n').slice(-2).join(' | '));
t('...and left alone when the ad asks for no degree', RA.degreeInAdWords(CV, '5 years in IT support').text === CV, 'changed');
const twice = RA.degreeInAdWords(asked.text, "Bachelor's degree");
t('...and never written out twice', twice.text === asked.text && !twice.expanded.length, twice.text);
t('...only inside the education section', !/Bachelor/.test(RA.degreeInAdWords('SKILLS\nBA in hand\nEDUCATION\nMSc AI', "bachelor's").text.split('\n')[1]), 'outside');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
