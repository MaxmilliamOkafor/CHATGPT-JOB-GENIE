// AN ATS CHECKER'S VERDICT ON A LUMOS CV (25 Nov).
//
// A CV made for Lumos Fiber's IT Security Analyst posting scored 78 on an
// ATS checker: "written as a software engineer/data analyst narrative
// rather than a security narrative". What it marked down, and what the
// CV now does instead:
//   - HSA, FSA, T-Mobile and the Employee Assistance Program came from the
//     posting's benefits ("We have:" under "Benefits & Perks:" was read as
//     a new section) and reached Skills. They are not requirements.
//   - "Authored (Documentation) the..." and "GitHub (version control)
//     Actions": a posting's word after the opening verb, or inside a name.
//   - The same two bullets under both Citi roles.
//   - "Deliver..." and "Hold..." among "Cut", "Rebuilt" in one role.
//   - A summary about a credit-risk suite, with the security architecture
//     and ISO 27001 work further down; "power bi" in lower case.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
global.window = global;
require(path.join(DIR, 'keyword-taxonomy.js'));
require(path.join(DIR, 'jd-requirements.js'));
require(path.join(DIR, 'cv-polish.js'));
const JD = fs.readFileSync(path.join(__dirname, 'fixtures', 'lumos-it-security-posting.txt'), 'utf8');
const CV = fs.readFileSync(path.join(__dirname, 'fixtures', 'lumos-it-security-cv.txt'), 'utf8');

const RAW = ['Python', 'PowerShell', 'PHP', 'Active Directory', 'LDAP', 'Microsoft 365', 'SharePoint', 'Git', 'GitHub', 'Version Control',
  'Secrets Management', 'SNMP', 'Runbooks', 'Documentation', 'Automation', 'Security Testing', 'Vulnerability Management', 'Compliance',
  'Risk Management', 'Offboarding', 'Splunk', 'Workato', 'Freshservice', 'Power BI', 'SAST', 'DAST', 'Ownership',
  'FSA', 'HSA', 'T-Mobile', 'Employee Assistance Program (EAP)'];
const f = JDRequirements.filterAgainstPosting(RAW, JD);
for (const perk of ['FSA', 'HSA', 'T-Mobile', 'Employee Assistance Program (EAP)']) t('a benefit is not a requirement: ' + perk, !f.kept.includes(perk), JSON.stringify(f.kept));
t('the company pitch ("take ownership of your work") asks for nothing', !f.kept.includes('Ownership'), JSON.stringify(f.kept));
for (const need of ['Python', 'PowerShell', 'Active Directory', 'LDAP', 'Splunk', 'Workato', 'SAST', 'Vulnerability Management', 'Runbooks']) {
  t('a requirement stays: ' + need, f.kept.includes(need), JSON.stringify(f.dropped));
}
const S = JDRequirements.segment(JD);
const sec = (re) => (S.find((s) => re.test(s.text)) || {}).section;
t('"We have:" keeps the benefits section going', sec(/Health Savings Accounts/) === 'benefits' && sec(/T-Mobile wireless/) === 'benefits', sec(/Health Savings/) + ' ' + sec(/T-Mobile wireless/));
t('"Why Lumos:" is the company, not the job', sec(/joint venture with T-Mobile/) === 'company', sec(/joint venture/));
t('"Why this role exists" is still the job', JDRequirements.classifyHeading('Why this role exists') === 'responsibility', JDRequirements.classifyHeading('Why this role exists'));

const profileText = CV.replace(/FSA, HSA, T-Mobile, |Employee Assistance Program \(EAP\)/g, '');
const out = CvPolish.polishCv(CV, { asked: f.kept, profileText }).text;
const skills = out.slice(out.indexOf('TECHNICAL SKILLS'));
t('no benefits in Skills', !/\b(?:FSA|HSA|T-Mobile|Employee Assistance)\b/.test(skills), skills);
t('no "Core Competencies" row of benefits', !/Core Competencies/.test(skills), skills);
t('no posting word after the opening verb', !/^• \w+ \(/m.test(out), out);
t('no posting word inside a name ("GitHub (...) Actions")', !/GitHub \([^)]*\) Actions/.test(out), out);
// Every bullet is kept (25 Nov): a copy with no own bullet to swap in stays.
const times = (s, re) => (s.match(re) || []).length;
t('no bullet is taken away', times(out, /Replaced a 40 tab Excel reporting pack/g) === times(CV, /Replaced a 40 tab Excel reporting pack/g) && times(out, /Trained 24 analysts/g) === times(CV, /Trained 24 analysts/g), out);
t('the older Citi role keeps its own bullet', /Junior Analyst[^\n]*\n(?:• [^\n]*\n)*• Built the weekly variance report/.test(out), out);
t('one tense in the Meta role', /• Delivered ranking/.test(out) && /• Held primary on-call/.test(out), out);
const summary = out.slice(out.indexOf('PROFESSIONAL SUMMARY'), out.indexOf('PROFESSIONAL EXPERIENCE'));
t('the summary leads with the security work', /security architecture/.test(summary) && /ISO 27001/.test(summary), summary);
t('...not the credit-risk suite', !/credit risk/.test(summary), summary);
t('...says Power BI as it is written', !/power bi/.test(summary) && /Power BI/.test(summary), summary);
t('...keeps its close', /Bringing this experience to the IT Security Analyst role\.$/.test(summary.trim()), summary);
t('...and the blank line before Experience', /\n\nPROFESSIONAL EXPERIENCE/.test(out), out.slice(0, 600));

// A summary already about the job is left alone.
const onJob = CV.replace(/Rebuilt the credit risk reporting suite[^.]*\./, 'Led a security review of access control and encryption for an ISO 27001 audit, closing every risk management finding.');
const kept = CvPolish.polishCv(onJob, { asked: f.kept }).text;
t('a summary already on the job is kept', /Led a security review of access control/.test(kept), kept.slice(0, 500));
// Present tense stays where a role is written in it.
const presentCv = CV.replace(/• Cut response times/, '• Run downstream calls in parallel').replace(/• Rebuilt the PySpark/, '• Maintain the PySpark');
const present = CvPolish.polishCv(presentCv, { asked: f.kept }).text;
t('a role written mostly in the present stays in the present', /• Deliver ranking/.test(present) && /• Hold primary on-call/.test(present), present.slice(0, 1400));
// Every distinct bullet survives; only the copies went.
for (const lead of ['Cut response times', 'Rebuilt the PySpark', 'Authored the Terraform', 'Replaced Jenkins', 'Led the security architecture', 'Built the weekly variance']) {
  t('a distinct bullet stays: ' + lead, out.includes('• ' + lead), out);
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
