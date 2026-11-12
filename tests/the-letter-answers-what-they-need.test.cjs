// "ISN'T A COVER LETTER MEANT TO SAY WHY I AM A GOOD FIT, AND WHAT THEY ARE
// LOOKING FOR?" (6 Nov). The letter told the work and never said which of
// the posting's needs it answered. The first two proof lines now lead with
// the need they answer, from the posting's own requirements, only where the
// line shows it; never a soft skill; a bare language only after the main needs.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
const quiet = console.log; console.log = () => {};
for (const f of ['keyword-taxonomy.js', 'jd-requirements.js', 'recruiter-audit.js']) require(path.join(DIR, f));
const P = require(path.join(DIR, 'cv-polish.js'));
console.log = quiet;

const L = ['Dear Hiring Team,', 'GitLab keeps a remote company secure. At Citigroup, I enabled the investigations team to clear a two-year backlog by redesigning alert scoring in Python.',
  'At Meta, I resolved a production failure that had recurred monthly for over a year by leading the incident review.',
  'At Accenture, I reduced environment provisioning to a single automated pipeline run, authoring the Terraform modules.',
  'I am available for a call whenever suits you.', 'Kind regards,', 'Max'].join('\n');
const ASKED = ['Security', 'Leadership', 'Infrastructure as Code', 'Incident Response', 'Python', 'Automation'];
const out = P.needThenProof(L, { asked: ASKED });
t('the incident review answers "incident response"', /You need someone strong in incident response\. At Meta, I resolved/.test(out), out);
t('Terraform work answers "infrastructure as code"', /You need someone strong in infrastructure as code\. At Accenture, I reduced/.test(out), out);
t('two at most, and a bare language waits behind the main needs', (out.match(/You need someone strong in/g) || []).length === 2 && !/strong in Python/.test(out), out);
t('never a soft skill', !/strong in leadership/i.test(P.needThenProof(L.replace('leading the incident review', 'leading the team'), { asked: ['Leadership'] })));
t('a need the line does not show is never claimed', P.needThenProof(L, { asked: ['Kubernetes', 'Okta'] }) === L);
t('running it twice changes nothing', P.needThenProof(out, { asked: ASKED }) === out);
t('the popup runs it with the posting\'s requirements', /CvPolish\.needThenProof\(g\.coverLetter, \{ asked, jobDescription: /.test(require('fs').readFileSync(path.join(DIR, 'popup.js'), 'utf8')));
// A letter still opening "I am applying for..." opens with what the role asks for.
const opening = P.needThenProof(L.replace('GitLab keeps a remote company secure.', 'I am applying for the Senior Corporate Security Engineer role at GitLab.'), { asked: ASKED });
t('"I am applying for..." becomes what the role asks for', /The Senior Corporate Security Engineer role at GitLab asks for infrastructure as code and incident response, and I have done both\./.test(opening) && !/I am applying/.test(opening), opening);
t('...and the proof lines follow without a second lead-in', !/You need someone strong in/.test(opening), opening);
t('a need implied only loosely is never claimed', !/escalation management/i.test(P.needThenProof(L, { asked: ['Escalation Management'] })));
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
if (FAIL) process.exit(1);
