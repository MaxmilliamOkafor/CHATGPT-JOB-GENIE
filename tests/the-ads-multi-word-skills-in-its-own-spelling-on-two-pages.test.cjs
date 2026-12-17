// THE AD'S MULTI-WORD SKILLS, IN ITS OWN SPELLING, ON TWO PAGES (17 Dec 2026).
//
// GitLab Data Scientist on Jobscan: 59% (3.13.34), 70% (3.13.36), 86% here.
// Samsara Senior Data Engineer: 68% -> 79% -> 100%.
//  - multi-word hard skills an ad names go on Skills (Max's Jobscan
//    exception): Exploratory data analysis, Business intelligence,
//    Statistical modeling, Feature engineering, Data science, Go-to-market;
//  - the ad's spelling stays on its skill row: "Organizational skills",
//    "Decision making" (the rest of the CV stays UK English);
//  - a long Skills list flows as comma-separated lines, so the CV keeps two
//    A4 pages and no skill is cut off mid-word.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
global.window = global;
const R = path.join(__dirname, '..');
require(path.join(R, 'keyword-taxonomy.js'));
try { require(path.join(R, 'aiapply-engine.js')); } catch (e) {}
const P = require(path.join(R, 'cv-polish.js'));
const F = require(path.join(R, 'aiapply-format.js'));

const roles = [];
for (let i = 0; i < 4; i++) roles.push('Company ' + i + '\tDublin, Ireland', 'Analyst', 'Jan 201' + i + ' - Dec 201' + i,
  '- Built Python and SQL reporting for the risk and finance teams, used daily by forty analysts across three regions.',
  '- Rebuilt the monthly data pack in Tableau, cutting preparation from three days to four hours for the reporting team.',
  '- Ran the data analysis behind the credit staging review across four years of loan performance data for the board.', '');
const cv = ['Max Okafor', 'Data Scientist', 'Dublin, Ireland  |  +353 87 000 0000  |  max@example.com', '',
  'PROFESSIONAL SUMMARY', 'Analyst with 9+ years of experience working with Python, SQL and Tableau, organising data for finance teams.', '',
  'PROFESSIONAL EXPERIENCE', ...roles,
  'EDUCATION', 'Imperial College London', 'MSc Artificial Intelligence', '2020', '',
  'SKILLS', 'Tools & technologies: Python, SQL, Tableau, Java, TypeScript, C++, Node.js, React, AWS, Azure, Kubernetes, Docker, Terraform, Jenkins, Airflow, PyTorch, Power BI, Looker, Pandas, NumPy',
  'Methods & professional skills: Verbal Communication, Data quality, Experiments, Statistics, Dashboards, Written and verbal communication skills, Analytical, Leadership, Mentoring, Coaching'].join('\n');
const ad = ['Data Scientist', 'You will do exploratory data analysis, statistical modeling and feature engineering in Python and SQL.',
  'Experience in business intelligence and data science for go-to-market and finance reporting teams.',
  'We value decision making, organizational skills and being trustworthy.',
  'We are an equal opportunity employer and offer great benefits, including business intelligence training.'].join('\n');

const r = P.adPhrases(cv, { posting: ad, company: 'Acme' });
const added = (r.added || []).map((x) => x.toLowerCase());
for (const w of ['exploratory data analysis', 'business intelligence', 'statistical modeling', 'feature engineering', 'data science', 'go-to-market', 'finance reporting', 'trustworthy'])
  t('the ad\'s skill goes in: ' + w, added.includes(w), (r.added || []).join(' | '));
t('decision making in the ad\'s words', /Decision making/.test(r.text), (r.added || []).join(' | '));

const uk = F.ukSpell('Organised the reporting team.\nMethods & professional skills: Organizational skills, Statistical modeling, Prioritize');
t('the ad\'s skill row keeps the ad\'s spelling', /Organizational skills, Statistical modeling, Prioritize/.test(uk), uk);
t('the rest of the CV stays UK English', /^Organised/.test(F.ukSpell('Organized the reporting team.\nMethods & professional skills: Organizational skills')), F.ukSpell('Organized the reporting team.'));

let pdf = F.buildCv(r.text);
const s = typeof pdf === 'string' ? pdf : Buffer.from(pdf).toString('latin1');
const pages = (s.match(/\/Type\s*\/Page\b/g) || []).length;
t('the CV with every ad skill stays two pages', pages > 0 && pages <= 2, pages + ' pages');
t('no skill is cut short in the PDF', /Written and verbal communication skills/.test(s), 'long skill truncated');

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
