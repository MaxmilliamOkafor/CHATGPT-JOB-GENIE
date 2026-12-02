// EVERY SKILL UNDER ITS OWN HEADING, AND NO HEADING OF ONE.
//
// Two CVs from the same day shipped "Communication: Excel", "Frontend:
// Accessibility", "Specialised Technology: Digital Twins", "Tools &
// Platforms: Salesforce", "Analytics & Reporting: KPI", and Mimir, Loki,
// Tempo and Pyroscope filed under Core Competencies. Nothing is removed:
// items are moved to a line that already exists.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const path = require('path');
global.window = global;
require(path.join(__dirname, '..', 'keyword-taxonomy.js'));
require(path.join(__dirname, '..', 'recruiter-audit.js'));
const RA = global.RecruiterAudit;

const LANG = 'Languages & Citizenship: English (fluent), French (fluent) - EU Citizen';
const CUSTOMER = ['TECHNICAL SKILLS', LANG,
  'Programming: Python, Java, TypeScript, C++, SQL',
  'Cloud & DevOps: AWS, Azure, Kubernetes, Docker, Terraform',
  'Project Management: Technical Leadership, Team Building, Mentoring, Agile/Scrum, SaaS, Frontend, Innovation',
  'Communication: Excel',
  'Core Competencies: Data Management, Customer Relationship Building, PowerPoint, GDrive, Social Media, Prioritisation',
  'Tools & Platforms: Salesforce',
  'Specialised Technology: Digital Twins',
  'Frontend: Accessibility',
  'PROJECTS'].join('\n');
const OBS = ['TECHNICAL SKILLS', LANG,
  'Programming: Python, Java, Go',
  'Cloud & DevOps: AWS, Kubernetes, Terraform, Observability, OpenTelemetry, Scalability',
  'Tools: Airflow, Kafka, Jenkins, GitHub Actions, Grafana',
  'Soft Skills: Mentoring, Decision Making, Collaboration, Empathy',
  'Core Competencies: Fleet Management, Instrumentation, Mimir, Loki, Tempo, Pyroscope, Psychological Safety',
  'Domain Expertise: Continuous Improvement, GTM, Compensation, Innovation',
  'Analytics & Reporting: KPI',
  'Tools & Platforms: Salesforce',
  'PROJECTS'].join('\n');

const lineOf = (text, label) => (text.split('\n').find((l) => l.startsWith(label + ':')) || '');
const itemsOf = (text) => text.split('\n').filter((l) => /^[A-Z][^:]{1,40}:/.test(l) && !l.startsWith('Languages'))
  .flatMap((l) => l.split(':').slice(1).join(':').split(/,\s*/).map((x) => x.trim()));

for (const [name, cv] of [['CUSTOMER ADVOCACY', CUSTOMER], ['OBSERVABILITY', OBS]]) {
  const r = RA.regroupSkills(cv);
  console.log('\n' + name);
  const labels = r.text.split('\n').filter((l) => /^[A-Z][^:]{1,40}:/.test(l));
  const singles = labels.filter((l) => !/^(Languages|Programming)/.test(l)
    && l.split(':').slice(1).join(':').split(',').length === 1);
  t('  no one-item heading left', singles.length === 0, JSON.stringify(singles));
  const before = itemsOf(cv).sort(), after = itemsOf(r.text).sort();
  t('  every item is still on the page', JSON.stringify(before) === JSON.stringify(after),
    JSON.stringify(before.filter((x) => after.indexOf(x) === -1)));
  t('  the citizenship line is untouched', r.text.includes(LANG), r.text);
  t('  ...and the section still ends where it did', r.text.trim().endsWith('PROJECTS'), r.text);
}

console.log('\nTHE SPECIFIC FAULTS');
{
  const c = RA.regroupSkills(CUSTOMER).text;
  t('  no "Communication: Excel"', !/^Communication:/m.test(c), lineOf(c, 'Communication'));
  t('  Excel, PowerPoint and GDrive sit with the tools',
    /Excel/.test(lineOf(c, 'Tools & Platforms')) && /PowerPoint/.test(lineOf(c, 'Tools & Platforms'))
      && /GDrive/.test(lineOf(c, 'Tools & Platforms')), lineOf(c, 'Tools & Platforms'));
  t('  ...and not among the competencies', !/PowerPoint|GDrive/.test(lineOf(c, 'Core Competencies')),
    lineOf(c, 'Core Competencies'));
  t('  Frontend is out of Project Management', !/Frontend/.test(lineOf(c, 'Project Management')),
    lineOf(c, 'Project Management'));

  const o = RA.regroupSkills(OBS).text;
  t('  Mimir, Loki, Tempo, Pyroscope sit with the tools',
    ['Mimir', 'Loki', 'Tempo', 'Pyroscope'].every((x) => lineOf(o, 'Tools').includes(x)), lineOf(o, 'Tools'));
  t('  a KPI is not filed as a tool', !/KPI/.test(lineOf(o, 'Tools')), lineOf(o, 'Tools'));
  t('  OpenTelemetry stays under Cloud & DevOps', /OpenTelemetry/.test(lineOf(o, 'Cloud & DevOps')),
    lineOf(o, 'Cloud & DevOps'));
  t('  the soft skills line is left as it is',
    lineOf(o, 'Soft Skills') === 'Soft Skills: Mentoring, Decision Making, Collaboration, Empathy',
    lineOf(o, 'Soft Skills'));
}

console.log('\nA CLEAN SECTION IS NOT TOUCHED');
{
  const clean = ['TECHNICAL SKILLS', 'Programming: Python', 'Cloud & DevOps: AWS, Docker',
    'Tools & Platforms: Jira, Excel', 'PROJECTS'].join('\n');
  const r = RA.regroupSkills(clean);
  t('  nothing moved', r.moved === 0 && r.text === clean, r.text);
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
