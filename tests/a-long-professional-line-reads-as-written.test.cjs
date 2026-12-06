// The Corpay CV's skills had one "Professional:" line of 27 items:
// "Salesforce CRM" and "Salesforce", "CRM", "Application Support" and
// "Providing Application Support", a bare "Mindset". Every requirement
// and soft skill stays on the page; what says nothing twice goes, and a
// line still over a dozen becomes a domain line and a professional one.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const P = require('../cv-polish.js');
const head = 'MAXMILLIAM OKAFOR\nApplication Support Specialist\nDublin, Ireland | m@x.com\n\nTECHNICAL SKILLS\nProgramming: Python, Java, SQL\n';
const pro = 'Professional: SLA, Payments, Customer Success, Escalation Management, Innovation, Operational Efficiency, Policy, Problem Solving, Attention to Detail, Ownership (Accountability), Commercial Awareness, Prioritisation, Time Management, Application Support, Service Desk, Salesforce CRM, Providing Application Support, Customer-Focused Mindset, CRM, Customer Onboarding, Technical Awareness, Organisational Skills, Mindset, Multi-Tasking, Salesforce, Innovative Mindset, Compliance';
const out = P.polishCv(head + pro + '\nLanguages: English (fluent)\nPROJECTS\nX', {}).text;
const line = (label) => (out.split('\n').find((l) => l.startsWith(label + ': ')) || '').slice(label.length + 2).split(', ').filter(Boolean);
const dom = line('Domain & Tools'), prof = line('Professional');
const all = dom.concat(prof);
t('a word inside a longer item goes, the longer one stays', !all.includes('CRM') && !all.includes('Salesforce') && all.includes('Salesforce CRM'), all);
t('"Providing Application Support" is "Application Support", once', all.filter((x) => /Application Support/.test(x)).length === 1 && all.includes('Application Support'));
t('a bare "Mindset" goes', !all.includes('Mindset'));
t('every other item is still there', ['SLA', 'Payments', 'Customer Success', 'Escalation Management', 'Innovation', 'Operational Efficiency', 'Policy', 'Problem Solving', 'Attention to Detail', 'Ownership (Accountability)', 'Commercial Awareness', 'Prioritisation', 'Time Management', 'Service Desk', 'Customer-Focused Mindset', 'Customer Onboarding', 'Technical Awareness', 'Organisational Skills', 'Multi-Tasking', 'Innovative Mindset', 'Compliance'].every((x) => all.includes(x)), all);
t('...and every keyword is still on the page', ['crm', 'salesforce', 'application support', 'mindset'].every((k) => out.toLowerCase().includes(k)));
t('split in two: domain and tools first', dom.length >= 3 && prof.length >= 3 && out.indexOf('Domain & Tools:') < out.indexOf('Professional:'));
t('...the soft skills on the professional line', ['Problem Solving', 'Time Management', 'Attention to Detail'].every((x) => prof.includes(x)) && ['SLA', 'Salesforce CRM', 'Service Desk'].every((x) => dom.includes(x)));
t('...neither line over a dozen', dom.length <= 12 && prof.length <= 12, [dom.length, prof.length]);
t('the other lines are untouched', out.includes('Programming: Python, Java, SQL') && out.includes('Languages: English (fluent)'));
const short = P.polishCv(head + 'Professional: Stakeholder Management, Communication, Jira\nPROJECTS\nX', {}).text;
t('a short line is left as it is', short.includes('Professional: Stakeholder Management, Communication, Jira') && !/Domain/.test(short));
const dup = P.polishCv(head + 'Professional: SQL, Reporting, Problem Solving\nPROJECTS\nX', {}).text;
t('an item already on another skills line goes from this one', /Professional: Reporting, Problem Solving/.test(dup), dup);
t('the PDF\'s skills list is tidied the same way', JSON.stringify(P.mergeSkillItems(['Salesforce', 'Salesforce CRM', 'CRM', 'Mindset', 'Python'], [])) === '["Salesforce CRM","Python"]'
  && /CvPolish\.mergeSkillItems\(structuredCv\.skills, \[\]\)/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'popup.js'), 'utf8')));
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
