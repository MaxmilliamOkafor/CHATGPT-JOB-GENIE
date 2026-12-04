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
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
