// THE DATAKIND IT OPERATIONS & SECURITY LEAD CV, LETTER AND FORM (5 Nov).
// Each fault as a rule for any posting:
//   CV:     the posting's requirements only on the Skills line, while the
//           bullets showed the same work in other words ("on EKS",
//           "across access control"); "CompTIA Security+" listed as a
//           skill, which reads as holding it; "DataKind At DataKind".
//   Letter: "At Software Engineer", "In my AI Product Manager role",
//           "In my Meta role".
//   Form:   "If you were referred by a DataKinder..., please let us know
//           their name" answered "LinkedIn".
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
const quiet = console.log; console.log = () => {};
for (const f of ['keyword-taxonomy.js', 'dynamic-score.js', 'jd-requirements.js', 'recruiter-audit.js']) require(path.join(DIR, f));
const P = require(path.join(DIR, 'cv-polish.js'));
const core = require(path.join(DIR, 'autofill-core.js'));
console.log = quiet;

const EXP = ['PROFESSIONAL EXPERIENCE',
  'Meta \tJanuary 2023 - Present', 'Software Engineer \tDublin, Ireland',
  '•  Resolved a production failure that had recurred monthly for over a year by leading the incident review and creating documentation for incident response procedures.',
  '•  Brought the overnight impression reporting run down from six hours to under one by rebuilding the PySpark and Presto pipeline.',
  'SolimHealth \tAugust 2022 - December 2022', 'AI Product Manager \tDallas, Texas',
  '•  Developed the clinician dashboard in React and TypeScript, including a TensorFlow.js avatar.',
  'Accenture \tApril 2021 - July 2022', 'Solutions Architect \tLondon, United Kingdom',
  "•  Architected a UK retailer's migration from a legacy application to 47 AWS microservices on EKS, all delivered within 11 months.",
  "•  Closed all but three gaps found in a regulated financial services client's ISO 27001 pre-audit, across access control, credential rotation and encryption.",
  '•  Established monitoring and alerting with formal reliability targets (Prometheus, Grafana, Datadog).'];
const CV = ['Max Okafor', 'IT Operations & Security Lead', 'Dublin | max@example.com', 'PROFESSIONAL SUMMARY', 'Background in software engineering.']
  .concat(EXP, ['TECHNICAL SKILLS', 'Cloud & DevOps: AWS, Kubernetes, Terraform',
    'Domain: Identity and Access Management, CompTIA Security+, DataKind At DataKind, MDM, Help Desk', 'EDUCATION', 'BSc']).join('\n');
const PROFILE = EXP.join('\n') + ' Python SQL '.repeat(30);
const ASKED = ['Kubernetes', 'Identity and Access Management', 'Apache Spark', 'Observability', 'CompTIA Security+', 'MDM', 'Help Desk', 'Incident Response'];

console.log('THE POSTING\'S WORD BESIDE YOUR OWN, IN THE BULLET');
{
  const out = P.polishCv(CV, { asked: ASKED, profileText: PROFILE, company: 'DataKind' }).text;
  t('"on EKS" carries Kubernetes', /on EKS \(Kubernetes\)/.test(out), out);
  t('"across access control" carries Identity and Access Management', /access control \(Identity and Access Management\)/.test(out), out);
  t('"the PySpark and Presto pipeline" carries Apache Spark', /PySpark \(Apache Spark\)/.test(out), out);
  t('a term a bullet already says is not added again', (out.match(/incident response/gi) || []).length === 1, out);
  t('a tool list in brackets is left as it is', /\(Prometheus, Grafana, Datadog\)\./.test(out), out);
  t('work you have not done never enters a bullet', !/•[^\n]*(?:MDM|Help Desk)/.test(out), out);
  t('it still sits on the Skills section', /(?:Domain|Security & IT):[^\n]*MDM/.test(out), out);
  t('polishing twice changes nothing', P.polishCv(out, { asked: ASKED, profileText: PROFILE, company: 'DataKind' }).text === out);
  const five = ['PROFESSIONAL EXPERIENCE', 'Acme \t2020 - 2022', '•  Ran EKS, PySpark, access control, Terraform and PyTorch work across the estate for the client.', 'EDUCATION'];
  const one = P.postingWordBesideYours(five, ['Kubernetes', 'Apache Spark', 'Identity and Access Management'], []);
  t('one addition per bullet at most', (one.join('\n').match(/ \(/g) || []).length === 1, one.join('\n'));
}

console.log('\nA CERTIFICATION YOU DO NOT HOLD, OR THE EMPLOYER, IS NEVER A SKILL');
{
  const out = P.polishCv(CV, { asked: ASKED, profileText: PROFILE, company: 'DataKind' }).text;
  t('CompTIA Security+ comes off, though the posting asked for it', !/CompTIA/.test(out), out);
  t('"DataKind At DataKind" comes off', !/DataKind At DataKind/.test(out), out);
  const held = P.polishCv(CV, { asked: ASKED, profileText: PROFILE + ' Certifications: CompTIA Security+', company: 'DataKind' }).text;
  t('a certification your profile names stays', /CompTIA Security\+/.test(held), held);
  for (const c of ['CISSP', 'AWS Certified Solutions Architect', 'PMP', 'ITIL Foundation', 'Security clearance', 'CompTIA A+'])
    t('"' + c + '" is a credential', P.CREDENTIAL.test(c));
  for (const s of ['Kubernetes', 'Security', 'Compliance', 'ISO 27001', 'Access Management', 'ITIL'])
    t('"' + s + '" is a skill', !P.CREDENTIAL.test(s));
}

console.log('\nTHE LETTER NAMES THE EMPLOYER');
{
  const letter = ['Dear Hiring Team,', 'I am applying for the IT Operations & Security Lead role at DataKind.',
    'At Software Engineer, I resolved a production failure that had recurred monthly for over a year. In my AI Product Manager role, I defined the HIPAA and patient data requirements, covering audit logging. In my Meta role, I brought the overnight impression reporting run down from six hours to under one.',
    'Kind regards,', 'Max Okafor'].join('\n');
  const r = P.polishLetter(letter, { cvText: CV, company: 'DataKind', jobTitle: 'IT Operations & Security Lead' });
  const out = typeof r === 'string' ? r : r.text;
  t('"At Software Engineer" is Meta', /At Meta, I resolved/.test(out), out);
  t('a title with no matching CV line takes the employer its heading sits under', /At SolimHealth, I defined the HIPAA/.test(out), out);
  t('"In my Meta role" is "At Meta" (or "I also" after it)', !/In my Meta role/.test(out) && /(?:At Meta, I|I also) brought/.test(out), out);
}

console.log('\nA REFERRER\'S NAME IS NOT WHERE YOU SAW THE JOB');
{
  const q = 'If you were referred by a DataKinder (our staff, partners, or volunteers), please let us know their name.';
  t('not referred: N/A, never "LinkedIn"', core.answerFor(q, { first_name: 'Max', how_heard: 'LinkedIn' }) === 'N/A', core.answerFor(q, { how_heard: 'LinkedIn' }));
  t('"Who referred you?" is the same', core.answerFor('Who referred you?', { how_heard: 'LinkedIn' }) === 'N/A');
  t('referred: the name you saved', core.answerFor(q, { was_referred: 'Yes', referrer_name: 'Jane Doe' }) === 'Jane Doe');
  t('"Were you referred by an employee?" is No', core.answerFor('Were you referred by an employee?', {}) === 'No');
  t('"How did you hear about us?" still gets your source', core.answerFor('How did you hear about us?', { how_heard: 'LinkedIn' }) === 'LinkedIn');
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
if (FAIL) process.exit(1);
