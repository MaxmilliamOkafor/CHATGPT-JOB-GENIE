// "I don't like how you start with the job role because some role names
// could be new"; "9+ years drop it down to maybe 7+" (25 Dec 2026).
// Made-up person.
global.window = global;
const path = require('path'), R = path.join(__dirname, '..');
for (const f of ['keyword-taxonomy.js', 'aiapply-engine.js', 'jd-requirements.js', 'cv-polish.js']) require(path.join(R, f));
const test = require('node:test'), assert = require('node:assert');
const P = globalThis.CvPolish;
const AD = 'You run critical services on Kubernetes and AWS. 5+ years of software experience. Python, Go and SQL. Microservices, deployment.';
const cv = (opener) => `JANE DOE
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
const letter = 'Dear Acme team,\n\nI bring 9+ years of experience.\n\nPreviously, at Globex, I moved a retail client to AWS microservices on Kubernetes, delivering 47 services in 11 months and cutting annual infrastructure cost through right-sizing and reserved instances.';
const go = (o, ad = AD) => P.recruiterRead(cv(o), letter, ad, 'Jane Doe. Python, Go, AWS, SQL, data structures.');
const sum = (r) => r.cv.split('\n')[4];
const r = go('Growth Ninja with 9+ years of experience at Acme and Globex, working with SQL.');
test('an unheard-of title becomes the job held; the headline keeps the ad\'s', () => { assert.match(sum(r), /^Software Engineer with/); assert.equal(r.cv.split('\n')[1], 'Growth Ninja'); });
test('a title everyone knows stays', () => { for (const t of ['Data Analyst', 'Account Executive', 'Customer-facing Solutions Architect and Software Engineer', 'Site Reliability Engineer']) assert.ok(sum(go(t + ' with 7+ years of experience at Acme, working with SQL.')).startsWith(t + ' with'), t); });
test('a rank never held is not claimed', () => assert.match(sum(go('Senior/Staff Software Engineer with 9+ years of experience at Acme, working with SQL.')), /^Software Engineer with/));
test('9+ years reads 7+, in the CV and the letter', () => { assert.match(sum(r), /with 7\+ years/); assert.match(r.letter, /7\+ years/); });
test('...but never below what the ad asks for, and never raised', () => {
  assert.match(sum(go('Data Analyst with 9+ years of experience at Acme.', AD + ' At least 8+ years of experience.')), /with 8\+ years/);
  assert.match(sum(go('Data Analyst with 9+ years of experience at Acme.', '12+ years of experience.')), /with 9\+ years/);
  assert.match(sum(go('Data Analyst with 4+ years of experience at Acme.')), /with 4\+ years/);
  assert.equal(P.yearsAsked('Founded 14 years ago. 401k vests over 4 years.'), 0);
});
test('the proof is not the first bullet again', () => { assert.ok(!/ads delivery/.test(sum(r)), sum(r)); assert.match(sum(r), /At Globex, moved a retail client .* 47 services in 11 months\.$/); });
test('up to four of the ad\'s tools that the bullets show', () => { const m = /working with ([^.]+)\./.exec(sum(r))[1]; assert.match(m, /^SQL, Python, AWS and Kubernetes$/); });
test('every bullet stays word for word', () => { const b = (t) => t.split('\n').filter((x) => /^- /.test(x)).join('\n'); assert.equal(b(r.cv), b(cv('x'))); });
test('the letter gives the first result, not the whole bullet', () => assert.match(r.letter, /delivering 47 services in 11 months\.$/));
test('ad wording nobody would call a skill is left out', () => { assert.ok(!/Business orchestration|Public cloud/.test(r.cv)); assert.match(r.cv, /Data structures/); });
test('a second pass changes nothing', () => { const q = P.recruiterRead(r.cv, r.letter, AD, 'Jane Doe. Python.'); assert.equal(q.cv, r.cv); assert.equal(q.letter, r.letter); });
