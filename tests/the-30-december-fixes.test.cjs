// 30 Dec 2026: a sales job's CV, "How did you hear about us?" and a letter box by another name. Made-up person.
global.window = global;
const path = require('path'), fs = require('fs'), R = path.join(__dirname, '..');
for (const f of ['keyword-taxonomy.js', 'aiapply-engine.js', 'jd-requirements.js', 'cv-polish.js']) require(path.join(R, f));
const core = require(path.join(R, 'autofill-core.js'));
const test = require('node:test'), assert = require('node:assert');
const AD = 'Own strategic accounts and executive relationships. Pre-sales workshops, solution design and stakeholder management. AWS, Kubernetes and SQL. 5+ years with clients. Sales.';
const cv = (title, held) => `JANE DOE
${title}

PROFESSIONAL SUMMARY
Software Engineer with 9+ years of experience at Acme and Globex, working with SQL. At Acme, built Python services.

PROFESSIONAL EXPERIENCE
Software Engineer | Acme, Inc.  01/2023 – Present
- Build and own Python and SQL backend services for the ads delivery platform, serving billions of requests daily.
${held} | Globex plc  04/2021 – 07/2022
- Wrote the architecture sections of 5 pre-sales bids for retail clients.
- Moved a retail client to AWS microservices on Kubernetes, delivering 47 services in 11 months.

SKILLS
Tools & technologies: Python, AWS, SQL, Kubernetes`;
const open = (title, held = 'Solutions Architect') => globalThis.CvPolish.recruiterRead(cv(title, held), 'Dear Hooli team,\n\nHello.', AD, 'Jane Doe. Python, AWS, SQL, Kubernetes.', 'Hooli').cv.split('\n')[4];
for (const t of ['Major Account Manager, Federal', 'Sales Engineer', 'Customer Success Manager'])
  test(t + ' opens on the client-facing title held', () => assert.match(open(t), /^Solutions Architect with a strong background in client consulting(?:,| and) cloud/));
for (const t of ['Backend Engineer', 'Software Engineer, Sales Systems', 'Accountant'])
  test(t + ' still opens on Developer', () => assert.match(open(t), /^Developer with /));
test('a title never held is not claimed', () => assert.match(open('Account Manager', 'Cloud Engineer'), /^Developer with /));

const Q = 'How did you hear about us?', O = ['Glassdoor', 'Indeed', 'LinkedIn', 'Company Website', 'Other'];
const pick = (o, P = {}) => core.chooseOption(Q, o, {}, '') && core.chooseOption(Q, o, P, '');
test('no job site is named that you did not come from', () => { assert.equal(pick(O), 'Company Website'); assert.equal(pick(['Glassdoor', 'Indeed', 'Other']), 'Other'); });
test('a plain "Job Board" is still taken', () => assert.equal(pick(['Glassdoor', 'Job Board', 'Other']), 'Job Board'));
test('the site in the address is the answer', () => { global.location = { href: 'https://jobs.test/1?utm_source=Indeed' }; try { assert.equal(pick(O), 'Indeed'); } finally { delete global.location; } });

const src = fs.readFileSync(path.join(R, 'content.js'), 'utf8');
const LETTER = eval(/const LETTER_WORDS = (\/.*\/i);/.exec(src)[1]);
test('a letter by another name is a letter', () => {
  for (const t of ['Would you like to upload your letter of motivation?*', 'Motivationsschreiben', 'Lettre de motivation', 'Cover letter']) assert.ok(LETTER.test(t), t);
  for (const t of ['Upload a file (5MB max)*', 'Resume/CV', 'What is your motivation to join us?']) assert.ok(!LETTER.test(t), t);
});
