// HEADINGS STRAIGHT UNDER A PARAGRAPH ARE READ, AND THE RUN IS NOT REFUSED.
//
// Reported on "Team Leader, SRE": the card said "requirements exceeds
// maximum of 50 items", and behind it the keyword list had lost the job's
// own stack. The page's text had no blank line before "The position" or
// "What you bring", a heading was only recognised after a blank line, and
// the whole requirements list was read as part of "About Remote" and
// dropped: Kubernetes, AWS, PostgreSQL and Terraform, gone.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
require(path.join(DIR, 'keyword-taxonomy.js'));
const J = require(path.join(DIR, 'jd-requirements.js'));

const page = `About Remote
Remote is solving global remote organizations' biggest challenge: employing anyone anywhere compliantly.
The position
This is a 60% IC / 40% people leadership role. You'll lead the SRE team that owns Kubernetes, AWS, PostgreSQL and the observability stack.
What you bring

Deep hands-on experience with Kubernetes and AWS (EKS, RDS, IAM, VPC)
Infrastructure as Code with Terraform; GitOps with Argo CD or Flux
Running PostgreSQL in production: replication, backups, upgrades and performance tuning
Experience with Prometheus
Remote Compensation Philosophy
Remote's Total Rewards philosophy is to ensure fair, unbiased compensation and fair equity pay.`;

const kept = J.filterAgainstPosting(['Kubernetes', 'AWS', 'PostgreSQL', 'Terraform', 'People Leadership', 'Prometheus', 'Compensation'], page).kept;
for (const k of ['Kubernetes', 'AWS', 'PostgreSQL', 'Terraform', 'People Leadership', 'Prometheus']) t(k + ' is kept from the requirements under "What you bring"', kept.includes(k), kept.join(', '));
t('"Remote Compensation Philosophy" is pay, not a skill', !kept.includes('Compensation'), 'kept');
t('"Experience with Prometheus" is a requirement, not a heading', J.segment(page).some((s) => /Experience with Prometheus/.test(s.text)), 'swallowed as a heading');

const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
t('every keyword is sent, not a fixed 50', /let reqLimit = 200;/.test(pop) && /requirements: ATSTailor\.topRequirements\(keywords, reqLimit\)/.test(pop), 'capped');
t('when the server names a smaller limit, the run is resent with it instead of stopping', /requirements exceeds maximum of \(\\d\+\) items/.test(pop) && /reqLimit = parseInt\(m\[1\], 10\);/.test(pop), 'stops');

console.log(`\n${PASS} passed, ${FAIL} failed`);
if (FAIL) process.exit(1);
