// PRIMARK, SMARTRECRUITERS, 13 DEC 2026. The tailoring service answered
// with a CV and an empty cover letter. Job Genie's own letter builder only
// ran over a letter it was given, so the job had no letter, nothing went
// in the cover field, and the follow-up stopped: "no tailored cover letter
// was generated for this job".
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..');
const pop = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
t('the letter is built when the service sent none', /if \(g\.cv\) \{[\s\S]{0,400}AiApplyFormat\.letter\(g\.coverLetter \|\| ''/.test(pop), 'still needs a letter first');
const F = require(path.join(DIR, 'aiapply-format.js'));
const cv = ['Maxmilliam Okafor', 'Solution Architect', '', 'PROFESSIONAL EXPERIENCE', 'Accenture\tLondon, United Kingdom', 'Solutions Architect', 'April 2021 - July 2022',
  '- Led the security architecture for a regulated financial services client, covering access control and encryption.',
  '- Built a UK retail client\'s move from a legacy application to AWS microservices on EKS, delivering 47 services in 11 months.', '',
  'Meta\tDublin, Ireland', 'Software Engineer', 'January 2023 - Present', '- Build and own Python backend services for Meta\'s ads delivery platform.', ''].join('\n');
const r = F.letter('', { cv, jobTitle: 'Solution Architect', company: 'Primark', jobDescription: 'Define solution designs, security, AWS, architecture governance.', name: 'Maxmilliam Okafor' });
t('...from the CV alone, addressed to the employer', r.rebuilt && /^Dear Primark team,/m.test(r.text), r.text);
t('...with the CV\'s own work in it, nothing made up', /47 services in 11 months/.test(r.text), r.text);
t('...and signed', /Maxmilliam Okafor\s*$/.test(r.text.trim()), r.text);
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
