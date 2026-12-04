// A MANAGEMENT CV OPENS EACH ROLE WITH THE PEOPLE.
//
// An Engineering Manager, Observability CV had "Mentored two junior
// engineers and an intern" fourth at Meta and the mentoring at Accenture
// last. On a people-management title, the first people bullet in each
// role moves to the top of that same role. One bullet, never across
// roles, and nothing at all on any other title.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };

const path = require('path');
global.window = global;
require(path.join(__dirname, '..', 'recruiter-audit.js'));
const RA = global.RecruiterAudit;

const META = [
  'Built and owned backend services in Python and C++ for the ads delivery platform.',
  'Rewrote the internal campaign diagnostics tool in React and TypeScript.',
  'Held primary on-call responsibility for two critical services.',
  'Mentored two junior engineers and an intern who converted to a permanent role.',
  'Delivered ranking model improvements in Python and PyTorch.',
];
const ACC = [
  'Architected a UK retail client\'s migration to AWS microservices on EKS.',
  'Authored Terraform modules and Helm charts for the client.',
  'Chaired the architecture review board across three client accounts and mentored four consultants.',
];
const CITI = [
  'Replaced a 40-tab Excel reporting pack with a Power BI and Tableau suite.',
  'Rebuilt the credit risk reporting suite in SQL and Python.',
];
const CV = ['Maxmilliam Okafor', '', 'PROFESSIONAL EXPERIENCE',
  'Meta', 'Software Engineer', 'January 2023 - Present', ...META.map((b) => '•  ' + b), '',
  'Accenture', 'Solutions Architect', 'March 2021 - July 2022', ...ACC.map((b) => '•  ' + b), '',
  'Citigroup', 'Data Analyst', 'August 2017 - March 2021', ...CITI.map((b) => '•  ' + b), '',
  'EDUCATION', 'Imperial College London'].join('\n');

const roleBullets = (text, company) => {
  const l = text.split('\n');
  let i = l.indexOf(company) + 1;
  while (i < l.length && !/^•/.test(l[i])) i++;
  const out = [];
  while (i < l.length && /^•/.test(l[i])) out.push(l[i++].replace(/^•\s*/, ''));
  return out;
};

console.log('ENGINEERING MANAGER');
{
  const r = RA.leadWithLeadership(CV, 'Engineering Manager, Observability');
  const meta = roleBullets(r.text, 'Meta');
  t('  Meta opens with the mentoring bullet', meta[0] === META[3], meta[0]);
  t('  ...and the rest keep their own order',
    JSON.stringify(meta.slice(1)) === JSON.stringify([META[0], META[1], META[2], META[4]]), JSON.stringify(meta));
  const acc = roleBullets(r.text, 'Accenture');
  t('  Accenture opens with the review board and mentoring', acc[0] === ACC[2], acc[0]);
  const citi = roleBullets(r.text, 'Citigroup');
  t('  a role with no people bullet is untouched', JSON.stringify(citi) === JSON.stringify(CITI), JSON.stringify(citi));
  t('  no bullet crosses into another role',
    meta.length === META.length && acc.length === ACC.length && citi.length === CITI.length, r.text);
  t('  the marker stays with the position', r.text.split('\n').filter((l) => /^•  /.test(l)).length === 10, r.text);
  t('  two roles moved', r.moved === 2, r.moved);
  const again = RA.leadWithLeadership(r.text, 'Engineering Manager, Observability');
  t('  running it twice changes nothing', again.moved === 0 && again.text === r.text, again.moved);
}

console.log('\nEVERY OTHER TITLE IS LEFT IN YOUR ORDER');
for (const title of ['Software Engineer', 'Customer Advocacy & Customer Marketing Graduated Internship',
  'Product Manager', 'Project Manager', 'Data Analyst', '']) {
  const r = RA.leadWithLeadership(CV, title);
  t('  ' + JSON.stringify(title), r.moved === 0 && r.text === CV, r.moved);
}

console.log('\nOTHER PEOPLE-MANAGEMENT TITLES');
for (const title of ['Head of Engineering', 'Director of Data', 'Team Lead, Payments', 'Engineering Lead']) {
  t('  ' + title, RA.leadWithLeadership(CV, title).moved === 2, 'did not apply');
}

console.log('\nTHE FULL AUDIT CAN SWITCH IT OFF');
{
  const r = RA.runRecruiterAudit({ cvText: CV, coverLetterText: '', jdText: 'We need a manager.',
    jdTitle: 'Engineering Manager', candidateName: 'Maxmilliam Okafor', flags: { leadershipFirst: false } });
  t('  flag off -> Meta order unchanged', roleBullets(r.cvText, 'Meta')[0] !== META[3], roleBullets(r.cvText, 'Meta')[0]);
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
