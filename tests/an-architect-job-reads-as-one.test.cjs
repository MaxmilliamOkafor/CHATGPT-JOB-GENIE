// An architect job opens on the architect title held and leads with architecture
// (GE Vernova "Delivery Solution Architect", 29 Dec 2026). Made-up person.
global.window = global;
const path = require('path'), R = path.join(__dirname, '..');
for (const f of ['keyword-taxonomy.js', 'aiapply-engine.js', 'jd-requirements.js', 'cv-polish.js']) require(path.join(R, f));
const test = require('node:test'), assert = require('node:assert');
const P = globalThis.CvPolish;
const AD = 'You run critical services on Kubernetes and AWS. 5+ years of software experience. Python, Go and SQL. Microservices, deployment.';
const cv0 = (opener) => `JANE DOE
Growth Ninja

PROFESSIONAL SUMMARY
${opener} At Acme, built and owned Python and C++ backend services for the ads delivery platform, serving billions of requests daily.

PROFESSIONAL EXPERIENCE
Software Engineer | Acme, Inc.  01/2023 – Present
- Build and own Python and C++ backend services for the ads delivery platform, serving billions of requests daily, and cut response times by running calls in parallel.
- Mentored 2 junior engineers and an intern.
Solutions Architect | Globex plc  04/2021 – 07/2022
- Moved a retail client to AWS microservices on Kubernetes, delivering 47 services in 11 months and cutting annual infrastructure cost through right-sizing and reserved instances.

SKILLS
Tools & technologies: Python, Go, AWS, SQL, Kubernetes
Methods & professional skills: Business orchestration, Public cloud, Data structures`;

const E = cv0('Growth Ninja with 9+ years of experience at Acme and Globex, working with SQL.').replace('- Moved a retail client', '- Wrote the architecture sections of 5 pre-sales bids.\n- Moved a retail client');
const AD2 = AD + ' CI/CD, Kubernetes and AWS.';
const as = (title, c = E) => P.recruiterRead(c.replace('Growth Ninja\n', title + '\n'), 'Dear Hooli team,\n\nHello.', AD2, 'Jane Doe. Python, Go, AWS, SQL, Kubernetes, data structures.', 'Hooli').cv.split('\n')[4];
test('an architect job reads the architect title held', () => assert.match(as('Delivery Solution Architect'), /^Solutions Architect with /));
test('another job still opens on Developer', () => assert.match(as('Backend Engineer'), /^Developer with /));
test('a title never held is not claimed', () => assert.match(as('Delivery Solution Architect', E.replace('Solutions Architect |', 'Cloud Engineer |')), /^Developer with /));
const open = (title) => P.letterRead('Dear Hooli team,\n\nI am applying for the ' + title + ' role at Hooli because it centres on Kubernetes and AWS, the work I have been doing in my recent roles.\n\nAt Globex, I moved a retail client.', E, AD2).letter;
test('its letter leads with architecture, where that was done', () => assert.match(open('Delivery Solution Architect'), /It centres on solution architecture, Kubernetes and AWS, the work I did at Globex\./));
test('an engineer\'s letter names no architecture', () => assert.ok(!/architecture/.test(open('Backend Engineer'))));
