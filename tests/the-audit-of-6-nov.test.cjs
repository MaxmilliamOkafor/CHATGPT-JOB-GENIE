// FOUND IN THE 6 NOV AUDIT, running the real final pass on the GitLab CV:
//   "Information", "IP" and "June 2025" came back on a Core Competencies
//   line after the clean-up took them off: they were still requirements.
//   "GitLab" counted as a missing requirement (98%), though the employer's
//   name is never written onto a CV as a skill.
//   "I would bring hands-on Python and Terraform" stayed after both were named.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = path.join(__dirname, '..');
global.window = global;
const quiet = console.log; console.log = () => {};
for (const f of ['keyword-taxonomy.js', 'dynamic-score.js']) require(path.join(DIR, f));
const P = require(path.join(DIR, 'cv-polish.js'));
console.log = quiet;
const sb = { window: { addEventListener() {}, DynamicScore: global.DynamicScore, KeywordTaxonomy: global.KeywordTaxonomy }, KeywordTaxonomy: global.KeywordTaxonomy, DynamicScore: global.DynamicScore, CvPolish: P,
  document: { addEventListener() {}, getElementById: () => null }, console: { log() {}, warn() {}, error() {} } };
vm.runInNewContext(fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8') + '\nthis.P = ATSTailor;', sb);
const A = sb.P;
const popup = Object.create(A.prototype);
popup.currentJob = { company: 'GitLab' };
const kept = A.requirementsOnly(['Python', 'June 2025', 'IP', 'Information', 'Programming', 'Okta', 'GitLab']);
t('dates and words that name no skill are not requirements', !kept.some((x) => /June 2025|^IP$|^Information$|^Programming$/.test(x)), JSON.stringify(kept));
popup.calculateMatchScore('x', { all: [] });
const kept2 = A.requirementsOnly(['Python', 'GitLab', 'Okta']);
t('the employer\'s own name is not a requirement', JSON.stringify(kept2) === '["Python","Okta"]', JSON.stringify(kept2));
t('...so a CV with every real requirement reads 100%', popup.calculateMatchScore('Skills: Python, Okta', { all: ['Python', 'Okta', 'GitLab', 'June 2025'] }).matchScore === 100);
const L = ['Dear Hiring Team,', 'At Meta, I rebuilt the service in Python. At Accenture, I wrote the Terraform modules.',
  'For the Security Engineer role at GitLab, I would bring hands-on Python and Terraform from that work.', 'Kind regards,', 'Max'].join('\n');
const r = P.polishLetter(L, {});
const out = typeof r === 'string' ? r : r.text;
t('"I would bring hands-on X" goes when the letter already named X', !/I would bring hands-on/.test(out), out);
const L2 = L.replace('Python and Terraform from', 'Okta and Jamf from');
const r2 = P.polishLetter(L2, {});
t('...and stays when it names something new', /I would bring hands-on Okta and Jamf/.test(typeof r2 === 'string' ? r2 : r2.text));
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
if (FAIL) process.exit(1);
