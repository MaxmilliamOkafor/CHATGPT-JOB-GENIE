// THE CV A DATA RECRUITER READS (Capco, Data Engineer, Informatica IDMC,
// 2 Nov). The CV came back with the posting's duties stitched in front of
// two real bullets, a skills section of "Python, SQL" over bullets naming
// PySpark, Presto, Airflow and Kafka, and "Informatica IDMC" under the
// name though nothing showed it. The letter said "solutions of financial
// services".
const { test } = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
require('../keyword-taxonomy.js');
const P = require('../cv-polish.js');

const CV = ['Maxmilliam Okafor', 'Data Engineer Informatica Intelligent Data Management Cloud (IDMC) & ETL Development',
  'Dublin, Ireland  |  +353 087 426 1508  |  maxokafordev@gmail.com', '',
  'PROFESSIONAL SUMMARY', 'Background in data analysis. Bringing this experience to the Data Engineer Informatica IDMC & ETL Development role.',
  'PROFESSIONAL EXPERIENCE', 'Meta \tJanuary 2023 - Present', 'Software Engineer \tDublin, Ireland',
  '•  Brought the overnight impression reporting run down from six hours to under one by rebuilding the PySpark and Presto pipeline.',
  '•  Resolved a production failure by leading the incident review, communicating findings effectively and authoring the incident response documentation.',
  'Accenture \tApril 2021 - July 2022', 'Solutions Architect \tLondon, United Kingdom',
  '•  Worked with cross-functional teams to design, implement, test and support reliable, scalable data engineering solutions, closing all but three gaps found in an ISO 27001 pre-audit.',
  'Citigroup \tAugust 2017 - March 2021', 'Data Analyst \tLondon, United Kingdom',
  '•  Built and optimized data transformation workflows, ensuring efficient data processing, reliable integration and consistent data quality across platforms by replacing a 40-tab Excel pack with Power BI and Tableau dashboards.',
  '•  Led AI and NLP work on the regulatory data feed, automating it end to end (Airflow, SQL Server).',
  'TECHNICAL SKILLS', 'Programming: Python, SQL', 'Cloud & DevOps: AWS, Azure', 'Data & ML: ETL, AI, Data Pipeline (Data Pipelines)',
  'Languages: English (fluent)', 'EDUCATION', 'BSc Computer Science'].join('\n');
const profileText = 'Skills: Python, SQL, AWS, Azure, ETL, AI. Software engineer and data analyst across Meta, Accenture and Citigroup. '.repeat(3);
const out = P.polishCv(CV, { profileText, company: 'Capco' }).text;
const line = (re) => out.split('\n').find((l) => re.test(l)) || '';

test('the posting\'s duties come off the front of real work', () => {
  assert.match(out, /•  Closed all but three gaps found in an ISO 27001 pre-audit\./);
  assert.match(out, /•  Replaced a 40-tab Excel pack with Power BI and Tableau dashboards\./);
  assert.match(out, /leading the incident review and authoring/);
  assert.doesNotMatch(out, /cross-functional teams to design|ensuring efficient data processing|communicating findings effectively/);
});

test('...but a real "worked with" bullet keeps its work', () => {
  const b = P.claimPadding('Worked with product teams to launch self-serve onboarding, cutting churn by 20%.');
  assert.match(b, /^Worked with product teams to launch/);
});

test('the skills section names the tools the bullets used', () => {
  for (const t of ['PySpark', 'Presto', 'Airflow', 'SQL Server', 'NLP']) assert.match(line(/^Data & ML:/), new RegExp(t), t + '\n' + out);
  assert.match(line(/^Data & ML:/), /Data Pipeline(?! \()/);
  assert.doesNotMatch(line(/^Data & ML:/), /Led AI|Excel/);
});

test('the headline keeps the role, not a platform nothing shows', () => {
  assert.equal(out.split('\n')[1], 'Data Engineer');
  // The summary still names the posting.
  assert.match(out, /Data Engineer Informatica IDMC & ETL Development role/);
  // A headline the work backs stays whole.
  const kept = P.polishCv(CV.replace(/Data Engineer Informatica[^\n]*\n/, 'Data Engineer, PySpark & Airflow\n'), { profileText, company: 'Capco' }).text;
  assert.equal(kept.split('\n')[1], 'Data Engineer, PySpark & Airflow');
});

test('the letter builds for a sector, not of it', () => {
  const letter = ['Maxmilliam Okafor', 'maxokafordev@gmail.com', '', 'Dear Hiring Team,', '',
    'Capco builds data pipelines and integration solutions of financial services. I built the same pipelines for risk reporting at Citigroup.', '', 'Kind regards,', 'Maxmilliam Okafor'].join('\n');
  assert.match(P.polishLetter(letter, { company: 'Capco' }), /integration solutions for financial services/);
});
