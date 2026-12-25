// "I don't like how you start with the job role because some role names
// could be new"; "9+ years drop it down to maybe 7+" (25 Dec 2026).
// Made-up person.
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
// Without a Skills section there is nothing to list: the opener is repaired.
const cv = (opener) => cv0(opener).split('\n\nSKILLS')[0];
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
// The summary as a whole (25 Dec 2026): "Developer might be better ... you
// can end with the job title".
const full = cv0('Growth Ninja with 9+ years of experience at Acme and Globex, working with SQL.').replace('Tools & technologies: Python', 'Tools & technologies: Java, Terraform, Python')
  + '\n\nEDUCATION\nMaster of Science (MSc) in Artificial Intelligence | Trinity College Dublin\t2021\nBachelor of Science (BSc) in Computing | University of Cork 2020';
const PROF = 'Jane Doe. Python, Go, AWS, SQL, Java, data structures.';
const w = (ad = AD + ' Java. Terraform.', c = full) => P.recruiterRead(c, letter, ad, PROF, 'Hooli').cv;
const W = sum({ cv: w() });
// "Best X: data, cloud and AI - do that". Each field only when shown.
test('it opens on Developer and what that word leaves out, then years and employers', () => assert.match(W, /^Developer with a strong background in cloud and AI, and 7\+ years at Acme and Globex\. Skilled in /));
test('the job\'s own field comes first', () => {
  const c = (t) => sum({ cv: w(AD, full.replace('Growth Ninja\n', t + '\n').replace('- Mentored', '- Rebuilt client reports in Power BI for pre-sales.\n- Mentored')) });
  assert.match(c('Data Analyst'), /in data, cloud and AI, and/); assert.match(c('Machine Learning Engineer'), /in AI, data and cloud, and/);
  assert.match(c('Backend Engineer'), /in cloud, data and AI, and/); assert.match(c('Account Executive'), /in cloud, data and client consulting, and/);
});
test('the degree is the credential, short, near the end', () => assert.match(W, /\. MSc in AI, Trinity College Dublin\. Aiming/));
test('the result is one point, and the bullet keeps all of it', () => {
  const b = 'Replaced Jenkins with ArgoCD across 4 delivery teams and introduced Go-based deployment tooling, taking the client from a release every 2 weeks to daily deployment.';
  const c = w('DevOps. CI/CD, deployment, Jenkins, ArgoCD, Go, AWS.', full.replace(/- Moved a retail[^\n]*/, '- ' + b).replace(/- Mentored[^\n]*/, '- Ran services on AWS and Kubernetes.'));
  assert.match(sum({ cv: c }), /At Globex, replaced Jenkins with ArgoCD across 4 delivery teams, taking the client from a release every 2 weeks to daily deployment\./);
  assert.ok(c.includes('- ' + b));
});
test('a stray sentence is never taken for an employer', () => {
  const c = full.replace('- Mentored', 'Automated the daily regulatory data feed using Airflow and a database after 3 late submissions in one year, and it met every deadline.\n- Mentored');
  assert.ok(!/At Automated|at Automated/.test(sum({ cv: w(AD, c) })), sum({ cv: w(AD, c) }));
});
test('it is short', () => assert.ok(W.split(' ').length <= 75, W));
test('a spoken language only when the ad asks for it', () => {
  const c = full + '\n\nLANGUAGES\nEnglish (Native), German (Advanced), French (Native)';
  assert.match(sum({ cv: w(AD + ' Fluent German required.', c) }), /Speaks German \(advanced\)\./); assert.ok(!/Speaks/.test(sum({ cv: w(AD, c) })));
});
test('the longest jobs are named, not a short contract', () => {
  const c = full.replace('Solutions Architect |', 'Data Analyst | Tiny Ltd  08/2022 – 12/2022\n- Built reports in SQL.\nEngineer | Umbrella  01/2015 – 12/2019\n- Built tools in Python.\nSolutions Architect |');
  assert.match(sum({ cv: w(AD, c) }), /at Acme, Umbrella and Globex\./);
});
test('it ends on the job, as the headline prints it', () => assert.match(W, /Aiming to apply this expertise to the Growth Ninja role at Hooli\.$/));
test('it names only tools the work shows', () => {
  assert.match(W, /Skilled in [^.]*Python[^.]*AWS/); assert.ok(!/Java|Terraform/.test(W), W);
});
test('one result with its figure', () => assert.match(W, /At Globex, moved a retail client .* 47 services in 11 months\./));
test('"Salesforce" is not a sales job', () => assert.ok(!/pre-sales/.test(sum({ cv: w(AD + ' Salesforce.', full.replace('- Mentored', '- Led technical pre-sales bids.\n- Mentored')) }))));
test('made twice, it is the same', () => assert.equal(w(undefined, w()), w()));
test('someone who never wrote code is not a Developer', () => assert.match(sum({ cv: w(AD, full.replace('Software Engineer |', 'Data Analyst |').replace('Solutions Architect |', 'Accountant |')) }), /^Data Analyst with a strong background in /));
test('every bullet stays word for word', () => { const b = (t) => t.split('\n').filter((x) => /^- /.test(x)).join('\n'); assert.equal(b(r.cv), b(cv('x'))); });
test('the letter gives the first result, not the whole bullet', () => assert.match(r.letter, /delivering 47 services in 11 months\.$/));
test('ad wording nobody would call a skill is left out', () => { assert.ok(!/Business orchestration|Public cloud/.test(w())); assert.match(w(), /Data structures/); });
test('a second pass changes nothing', () => { const q = P.recruiterRead(r.cv, r.letter, AD, 'Jane Doe. Python, Go, AWS, SQL, data structures.'); assert.equal(q.cv, r.cv); assert.equal(q.letter, r.letter); });

// Four live ads, 25 Dec 2026 (GitLab, Figma, Palantir, Ramp).
const forJob = (head, ad, extra) => sum({ cv: w(ad, full.replace(/Growth Ninja/g, head).replace('- Mentored', extra + '\n- Mentored')) });
test('an AI job is shown by AI work, not by a dashboard', () => {
  const t = forJob('AI Engineer', AD + ' Reporting, dashboards, reporting and forecasting.', '- Built the reporting dashboards in Power BI and Python, cutting month-end reporting from 9 days to 3.\n- Delivered AI model improvements in Python and PyTorch, which held across a 4-week live test.');
  assert.match(t, /Skilled in machine learning/); assert.match(t, /PyTorch, which held/);
});
test('a security job is shown by security work', () => {
  const t = forJob('Software Engineer, Security', AD + ' You care about security.', '- Led the security architecture for a regulated client, covering access control and encryption, and closed all but 3 audit gaps.');
  assert.match(t, /Skilled in security architecture/); assert.match(t, /led the security architecture/);
});
test('working with product managers is not product management', () => {
  const ad = AD + ' Work with product managers on the product roadmap and product strategy.', x = '- Product manager for a clinical tool built in Python.';
  assert.ok(!/product management/.test(forJob('Software Engineer', ad, x))); 
});

// "machine learning and reporting dashboards" (25 Dec 2026).
test('an AI job names a second AI skill before its reporting, when the ad asks for one', () => {
  const x = '- Built the reporting dashboards in Power BI and Python.\n- Rebuilt the PySpark data pipeline in Airflow, cutting the run from 6 hours to 1.\n- Delivered AI model improvements in Python and PyTorch, which held across a 4-week live test.';
  assert.match(forJob('AI Engineer', AD + ' Data engineering. Reporting, dashboards, reporting and forecasting.', x), /Skilled in machine learning and data pipelines/);
  assert.ok(!/data pipelines/.test(forJob('AI Engineer', AD + ' Reporting, dashboards, reporting and forecasting.', x).split('. ')[1]));
});
test('the letter close names what the employer does, only as the ad says it', () => {
  const w = P.whatTheyDo;
  assert.equal(w('About Ramp Ramp is building the smart infrastructure for finance teams, embedded in the flow.', 'Ramp'), 'as Ramp builds the smart infrastructure for finance teams');
  assert.equal(w('Figma is growing our team of creatives and builders on a mission to make design accessible to all.', 'Figma'), 'as Figma works to make design accessible to all');
  assert.equal(w('Palantir builds the world’s leading software for data-driven decisions and operations.', 'Palantir'), 'as Palantir builds software for data-driven decisions and operations');
  for (const t of ['Cloudflare provides reasonable accommodations to qualified individuals with disabilities.', 'Our mission is to provide a highly available, secure and fast network.', 'New Relic develops and distributes encryption software that complies with U.S. law.', 'We need a developer.', '']) assert.equal(w(t, t.split(' provides')[0].slice(0, 9) || 'Acme'), '');
});
