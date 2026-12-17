// THE AD'S HARD AND SOFT SKILLS GO IN WITHOUT PROOF (Max, 17 Dec 2026).
//
// Jobscan on 2K's Sr. Data Analyst still listed code review, Databricks,
// Mathematics, Economics, "able to prioritize" and creativity as missing
// after 3.13.34, because Job Genie only added an ad's skill word when the
// CV's work proved it. Max has those skills; his CV never wrote them down.
// His rule: "make exceptions for Jobscan Soft and Hard skills". A skill
// the ad names goes on the Skills section, in the ad's wording, with no
// proof. Bullets, figures, employers and dates are untouched.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
global.window = global;
require(path.join(__dirname, '..', 'keyword-taxonomy.js'));
const P = require(path.join(__dirname, '..', 'cv-polish.js'));
const ad = [
  'What Will Make You A Great Fit',
  'At 2K we push the boundaries of creativity, authenticity and innovation.',
  'You will carry out experiments and experimentation for senior stakeholders, able to prioritize across competing demands.',
  'Set team standards for documentation, code review and reproducibility. Work with data engineering to prioritize bugs.',
  'Bachelor’s degree in Mathematics, Statistics, Economics, Computer Science, or another quantitative discipline.',
  'Experience with cloud data warehouses (e.g., Databricks, Snowflake, Redshift) and version control (Git).',
].join('\n');
const cv = [
  'Maxmilliam Okafor', 'Sr. Data Analyst',
  'Dublin, Ireland  |  +353 87 426 1508  |  maxokafordev@gmail.com',
  '', 'PROFESSIONAL EXPERIENCE', 'Meta\tDublin, Ireland', 'Software Engineer', 'Jan 2023 - Present',
  '- Delivered ranking model enhancements in Python during live testing.',
  '- Kept every change in GitHub.',
  '', 'TECHNICAL SKILLS', 'Tools & technologies: Python, SQL, Tableau', 'Methods & professional skills: Experiments, Prioritize',
  '', 'EDUCATION', 'BSc Computer Science, University of Derby',
].join('\n');
const r = P.adPhrases(cv, { posting: ad });
for (const w of ['Code review', 'Mathematics', 'Economics', 'Creativity', 'Databricks', 'Snowflake', 'Redshift'])
  t('added with no proof in the CV: ' + w, r.added.includes(w), r.added.join(' | '));
t('tools go on the tools row', /^Tools & technologies: Python, SQL, Tableau, Databricks, Snowflake, Redshift$/m.test(r.text), r.text);
t('"Prioritize" becomes the ad\'s "Able to prioritize"', /Methods & professional skills: Experiments, Able to prioritize,/.test(r.text), r.text);
t('"Experiments" stays (no second form "Experimentation")', !/Experimentation/.test(r.text), r.text);
t('a heading word is not a tool ("What Will Make You")', !r.added.includes('Make'), r.added.join(' | '));
t('Computer Science already in Education: not added again', !r.added.includes('Computer Science'), r.added.join(' | '));
const body = (x) => x.split('\n').filter((l) => !/^(?:Tools & technologies|Methods & professional skills):/.test(l)).join('\n');
t('bullets, header and education unchanged', body(r.text) === body(cv), r.text);
t('run twice: nothing more added', P.adPhrases(r.text, { posting: ad }).text === r.text, P.adPhrases(r.text, { posting: ad }).added.join(' | '));
t('no posting: CV unchanged', P.adPhrases(cv, { posting: '' }).text === cv, '');
t('the old proof rule still exists on request', !P.adPhrases(cv, { posting: ad, needProof: true }).added.includes('Databricks'), '');
// Fresh job ads (Intercom, Stripe, Samsara; 17 Dec 2026).
const intercom = [
  'Intercom, now part of Salesforce, is on a mission to help businesses provide perfect customer experiences.',
  'What you will need: strong collaboration with product and design. Experience with Snowflake, Redshift and Looker.',
  'When you join Salesforce, you will be limitless. Salesforce is an equal opportunity employer.',
].join('\n');
const ri = P.adPhrases(cv, { posting: intercom, company: 'Intercom' });
t('the employer named in the ad ("now part of Salesforce") is not a skill', !ri.added.includes('Salesforce'), ri.added.join(' | '));
t('"experience with Snowflake, Redshift" still adds the tools', ri.added.includes('Snowflake') && ri.added.includes('Redshift') && ri.added.includes('Looker'), ri.added.join(' | '));
const stripe = 'We store data in Apache Pinot and Trino. Experience with ETL and REST APIs. Strong statistical analysis and statistics.';
const rs = P.adPhrases(cv, { posting: stripe });
t('"Apache" from "Apache Pinot" is not a skill', !rs.added.includes('Apache'), rs.added.join(' | '));
t('ETL keeps its capitals (not "Etl")', rs.added.includes('ETL') && !/\bEtl\b/.test(rs.text), rs.added.join(' | '));
t('REST from "REST APIs" goes in', rs.added.includes('REST'), rs.added.join(' | '));
t('one of "Statistical analysis" / "Statistics", never both', !(rs.added.includes('Statistical analysis') && rs.added.includes('Statistics')), rs.added.join(' | '));
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
