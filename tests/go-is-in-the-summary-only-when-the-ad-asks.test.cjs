// Toast, DOCOsoft and Zinc, 27 Dec 2026: "with Python, TypeScript, Go, ..."
// on three ads that never name Go. It is one piece of deployment tooling on
// the CV: in its bullet and in Skills, and in the summary only when asked.
// Made-up person.
global.window = global;
const path = require('path'), R = path.join(__dirname, '..');
for (const f of ['keyword-taxonomy.js', 'aiapply-engine.js', 'jd-requirements.js', 'cv-polish.js']) require(path.join(R, f));
const test = require('node:test'), assert = require('node:assert');
const P = globalThis.CvPolish;
const CV = `JANE DOE
Platform Engineer

PROFESSIONAL SUMMARY
Software Engineer with 7+ years of experience at Acme and Globex, working with Python.

PROFESSIONAL EXPERIENCE
Software Engineer | Acme, Inc.  01/2023 – Present
- Build and own Python and C++ backend services for the ads delivery platform, serving billions of requests daily.
- Rewrote the internal diagnostics tool in React, TypeScript and GraphQL for the sales engineers who use it.
Solutions Architect | Globex plc  04/2021 – 07/2022
- Replaced Jenkins with ArgoCD across 4 delivery teams and introduced Go-based deployment tooling, taking the client from a release every 2 weeks to daily deployment.
- Moved a retail client to AWS microservices on Kubernetes, delivering 47 services in 11 months.

SKILLS
Tools & technologies: Python, TypeScript, Go, C++, AWS, Kubernetes, React, GraphQL, ArgoCD, Jenkins`;
const BASE = 'You run backend software services on Kubernetes and AWS, with monitoring and CI/CD. Python is a plus. ';
const run = (extra) => P.recruiterRead(CV, '', BASE + extra, 'Jane Doe. ' + CV).cv;
const sum = (cv) => cv.split('\n')[4];

test('an ad that never names Go: not in the summary, still in the bullet and in Skills', () => {
  const cv = run('');
  assert.match(sum(cv), /, with Python, /);
  assert.doesNotMatch(sum(cv), /\bGo\b/);
  assert.match(cv, /introduced Go-based deployment tooling/);
  assert.match(cv, /^Tools[^\n]*\bGo\b/m);
});
for (const t of ['Work with the Go-to-Market team.', 'Sales and Go To Market.', 'Go-Live support.', 'Press go on everything.', 'We go above and beyond.', 'Go/No-Go decisions.', 'Go for it.'])
  test('not the language: ' + t, () => assert.doesNotMatch(sum(run(t)), /\bGo\b/));
for (const t of ['Python, Go and SQL.', 'Golang.', 'Services written in Go.', 'Java or Go.', 'Go microservices.', '\n- Go\n'])
  test('the ad asks for it: ' + JSON.stringify(t), () => assert.match(sum(run(t)), /\bGo\b/));
