// 30 Dec 2026, Customer Success Manager: the summary's example was Terraform modules
// (with a loose "(multi-account/landing zones)"), not the pre-sales bids. Made-up person.
const test = require('node:test'), assert = require('node:assert'), path = require('path');
global.window = global;
for (const f of ['keyword-taxonomy.js', 'aiapply-engine.js', 'jd-requirements.js', 'cv-polish.js']) require(path.join(__dirname, '..', f));
const CV = (t) => `JANE DOE
${t}

PROFESSIONAL SUMMARY
Software Engineer with 9+ years of experience at Acme and Globex, working with SQL.

PROFESSIONAL EXPERIENCE
Software Engineer | Acme, Inc.  01/2023 – Present
- Build and own Python and SQL backend services for the ads delivery platform.
Solutions Architect | Globex plc  04/2021 – 07/2022
- Authored the Terraform modules and Helm charts the client continues to operate, reducing environment provisioning from a multi-week request to a single automated pipeline run (multi-account/landing zones).
- Acted as technical lead on 5 pre-sales bids, authoring the architecture sections and presenting proposed solutions to client CTOs.
- Moved a retail client to AWS microservices on Kubernetes, delivering 47 services in 11 months.

SKILLS
Tools & technologies: Python, AWS, SQL, Kubernetes, Terraform`;
const AD = 'Own onboarding, adoption and renewals for cloud customers. Stakeholder management and solution design workshops with each client. Knowledge of cloud, security and data platforms, Kubernetes, Terraform modules and environment provisioning.';
const sum = (t, ad) => { const o = globalThis.CvPolish.recruiterRead(CV(t), 'Dear Hooli team,\n\nHello.', ad || AD, CV(t), 'Hooli').cv.split('\n'); return o[o.findIndex((x) => /SUMMARY/.test(x)) + 1]; };
for (const t of ['Customer Success Manager', 'Client Success Manager', 'Technical Account Manager', 'Partnerships Manager']) {
  test(t + ' leads with the pre-sales bids', () => assert.match(sum(t), /At Globex, acted as technical lead on 5 pre-sales bids/));
}
test('even when the ad shares no word with them', () => assert.match(sum('Customer Success Manager', 'Renewals and adoption. Python, SQL and AWS.'), /pre-sales bids/));
test('a coding job keeps an engineering example', () => assert.doesNotMatch(sum('Platform Engineer'), /pre-sales bids/));
test('no loose bracket ends the example', () => assert.doesNotMatch(sum('Platform Engineer'), /landing zones/));
