// The Salesforce CV and letter of 25 Dec 2026, with a made-up person.
global.window = global;
const path = require('path'), R = path.join(__dirname, '..');
for (const f of ['keyword-taxonomy.js', 'aiapply-engine.js', 'jd-requirements.js', 'cv-polish.js']) require(path.join(R, f));
const test = require('node:test'), assert = require('node:assert');
const posting = `Salesforce is the #1 AI CRM, where humans with agents drive customer success together.
The Senior Software Engineer role is part of our Orchestration-as-a-Service team.
Requirements
Strong backend experience writing REST APIs
Proficiency in at least one object-oriented language such as Go or Java
Experience with Kubernetes, Docker, Agile development and excellent oral and written communication skills
Experience using SQL and/or NoSQL datastores (e.g. PostgreSQL, Microsoft SQL Server)`;
const cv = `JANE DOE
Software Engineering SMTS

PROFESSIONAL SUMMARY
Software Engineering SMTS with 9+ years of experience at Acme, working with SQL and Go. At Acme, built Python services.

PROFESSIONAL EXPERIENCE
Solutions Architect | Acme
- Replaced Jenkins with ArgoCD across 4 teams and introduced Go-based deployment tooling.
- Rebuilt the reporting suite in SQL and Python for a lending portfolio.

SKILLS
Tools & technologies: Java, Kubernetes, Docker, Microsoft SQL Server, Python, Microservices, Agile, Agile/Scrum, CRM, PostgreSQL
Methods & professional skills: Written communication skills, Customer success, Oral and written communication skills, Agile development`;
const letter = `Jane Doe

Dear Salesforce team,

I am applying for the Software Engineering SMTS role at Salesforce because it centres on backend, the work I have been doing in my recent roles.

At Acme, I moved a client to AWS microservices on EKS.

Sincerely,
Jane Doe`;
const profileText = 'Jane Doe. Java, Kubernetes, Docker, Python, Go, SQL, Agile, microservices, PostgreSQL, Microsoft SQL Server, written communication. '.repeat(3);
const run = (c = cv) => CvPolish.lastChecks(c, letter, { posting, company: 'Salesforce', profileText });
const skills = (r) => r.cv.split('\n').filter((l) => /^(?:Tools|Methods)/.test(l)).join(', ').split(/: |, /);
const r = run();
test('Agile and communication are listed once each way the ad says it', () => {
  const s = skills(r); assert.ok(!s.includes('Agile')); assert.ok(s.includes('Agile development'));
  assert.ok(!s.includes('Written communication skills')); assert.ok(s.includes('Oral and written communication skills'));
});
test('the company\'s slogan is not a skill', () => { const s = skills(r); assert.ok(!s.includes('CRM')); assert.ok(!s.includes('Customer success')); });
test('Go and SQL, asked for and shown at work, are on Skills', () => { const s = skills(r); assert.ok(s.includes('Go')); assert.ok(s.includes('SQL')); });
test('nothing without a bullet is added', () => { const s = skills(run(cv.replace('Go-based', 'new').replace(', working with SQL and Go', ''))); assert.ok(!s.includes('Go')); });
test('the summary says the job; the headline keeps the ad\'s title', () => { assert.match(r.cv, /\nSoftware Engineer with 7\+ years/); assert.match(r.cv, /^Software Engineering SMTS$/m); });
test('the letter reads as a sentence', () => { assert.match(r.letter, /centres on backend engineering, the work/); assert.match(r.letter, /AWS microservices/); });
test('no bullet is lost, and a second run changes nothing', () => {
  assert.equal((r.cv.match(/^- /gm) || []).length, 2);
  const again = CvPolish.lastChecks(r.cv, r.letter, { posting, company: 'Salesforce', profileText });
  assert.equal(again.cv, r.cv); assert.equal(again.letter, r.letter);
});
