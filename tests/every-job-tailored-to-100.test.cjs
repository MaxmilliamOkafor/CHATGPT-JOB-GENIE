// EVERY JOB TAILORED TO 100% (4 Dec 2026). Max: "each needs to be fully
// tailored to each JD 100%". A real requirement the profile does not show
// (Okta, SentinelOne) stays on the skills section through every later pass.
// Junk, the employer's name and a certificate you do not hold never go on.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + (x || ''))); };
const fs = require('fs'), path = require('path');
global.window = global;
for (const f of ['keyword-taxonomy.js', 'cv-polish.js']) require(path.join(__dirname, '..', f));
const P = global.CvPolish;
const PROFILE = 'Software engineer. Python, AWS, Terraform, Kubernetes, incident response, on-call for two critical services, security architecture, access control. '.repeat(3);
const CV = 'Max Okafor\n\nPROFESSIONAL EXPERIENCE\nMeta\n- Ran incident response on AWS with Terraform.\n\nSKILLS\nCloud: AWS, Terraform, Okta, SentinelOne\nSecurity: SIEM, EDR, roleOur, CISSP\n\nEDUCATION\nMSc AI';
const asked = ['AWS', 'Terraform', 'Okta', 'SentinelOne', 'SIEM', 'EDR'];
const ob = P.onlyBackedSkills(CV, { profileText: PROFILE, company: 'Paddle', keep: asked });
for (const k of ['Okta', 'SentinelOne', 'SIEM', 'EDR']) t(k + ' the posting asks for stays on the skills section', ob.text.includes(k), ob.text);
t('a glued word read off the page is still dropped', !ob.text.includes('roleOur'), ob.text);
t('a certificate the profile does not show is still dropped', !ob.text.includes('CISSP'), ob.text);
const sr = P.skillsARecruiterReads(CV, { profileText: PROFILE, keep: asked });
t('the recruiter clean-up keeps the named tools the posting asks for', sr.includes('Okta') && sr.includes('SentinelOne'), sr);
const src = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
const prep = src.slice(src.indexOf('  prepareDocumentText() {'), src.indexOf('\n  buildDocxArtifact() {'));
t('the popup no longer narrows the requirements to what the profile backs', !/asked = asked\.filter\(\(t\) => CvPolish\.backedByProfile\(t, profileText, co\)\)/.test(prep));
t('the last passes are told what the posting asks for', /skillsARecruiterReads\(g\.cv, \{[^}]*keep: asked/.test(prep) && /onlyBackedSkills\(g\.cv, \{[^}]*keep: asked/.test(prep));
t('What changed names what was added that your profile does not show', /not in your profile yet/.test(src));

// 4 Dec, live Paddle run: EDR written in full, and Automation, were removed by the last passes.
{
  const P = require('../cv-polish.js');
  const cv2 = 'Max\n\nSKILLS\nSecurity: Endpoint Detection and Response (EDR), Automation, Okta\n\nEDUCATION\nMSc';
  const ob = P.onlyBackedSkills(cv2, { profileText: 'Python AWS Terraform '.repeat(20), company: 'Paddle', keep: ['EDR', 'Automation', 'Okta'] });
  t('EDR written in full is the EDR the posting asked for', /Endpoint Detection and Response \(EDR\)/.test(ob.text), ob.text);
  const rr = P.skillsARecruiterReads(cv2, { profileText: 'Python AWS Terraform '.repeat(20), keep: ['EDR', 'Automation', 'Okta'] });
  t('a single word the posting asks for (Automation) stays', /Automation/.test(rr), rr);
  const rr2 = P.skillsARecruiterReads(cv2, { profileText: 'Python AWS Terraform '.repeat(20), keep: [] });
  t('...and goes when the posting does not ask for it', !/Automation/.test(rr2), rr2);
}

// 4 Dec, live MongoDB run: Analytical never reached the CV; the summary read
// "across AWS, Cross-functional and stakeholder"; the title "AnalyticsDublin".
{
  const P = require('../cv-polish.js');
  const cv3 = 'Max\n\nSKILLS\nProgramming: Python\nProfessional: Leadership\n\nEDUCATION\nMSc';
  const up = P.topUpSkills(cv3, ['Analytical', 'Snowflake', 'roleOur', 'CISSP certification'], { company: 'MongoDB' });
  t('a soft requirement goes on the Professional line', /Professional: Leadership, Analytical/.test(up.text), up.text);
  t('a tool goes on Core Competencies inside the Skills section', /Core Competencies: Snowflake\n\nEDUCATION/.test(up.text), up.text);
  t('junk and certificates are never topped up', !/roleOur|CISSP/.test(up.text), up.text);
  const pol = P.polishCv('Max\n\nPROFESSIONAL SUMMARY\nAI Product Manager with 9+ years of experience across AWS, Cross-functional and stakeholder, at Meta and Citi. Owned the roadmap.\n', {}).text;
  t('the summary keeps only real names in its strengths list', /9\+ years of experience at Meta/.test(pol) && !/Cross-functional/.test(pol), pol);
  t('a place run onto the title is cut', P.cleanJobTitle('Senior Director, Product AnalyticsDublin', 'Dublin, Ireland') === 'Senior Director, Product Analytics', P.cleanJobTitle('Senior Director, Product AnalyticsDublin', 'Dublin, Ireland'));
  t('...and a normal title is left alone', P.cleanJobTitle('Staff Security Engineer', 'Dublin') === 'Staff Security Engineer');
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'popup.js'), 'utf8');
  t('the popup tops up the Skills section after every other pass', src.indexOf('CvPolish.topUpSkills(g.cv') > src.indexOf('CvPolish.onlyBackedSkills(g.cv'));
}
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
