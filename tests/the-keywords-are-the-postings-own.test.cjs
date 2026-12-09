// THE KEYWORDS ARE THE POSTING'S OWN (9 Nov). Four ordinary postings were
// read for their requirements. They gave back "6+", "FP", "Hiring",
// "Shipping", "Leadership" and the employer's own name as skills, called
// "SOX controls" a security requirement, and missed what an accountant,
// an analyst and an ML engineer are actually asked for. Every one of
// those went to the CV. Read through the same sweep the popup runs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const DIR = path.join(__dirname, '..');
global.window = global;
for (const f of ['keyword-taxonomy.js', 'keyword-exclusions.js', 'jd-requirements.js']) require(path.join(DIR, f));
const P = require(path.join(DIR, 'cv-polish.js'));
const T = global.KeywordTaxonomy;
const src = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
const lift = (a, b) => { const i = src.indexOf(a); return src.slice(i, src.indexOf(b, i + a.length)); };
global.ATSTailor = { dropExcluded: (l) => (Array.isArray(l) ? l : []) };
const self = eval('({' + lift('  sweepKnownRequirements(jobDescription, keywords) {', '  extractKeywordsOptimized(jobDescription) {').replace(/^  /, '') + '})');
const log = console.log;
const read = (jd) => { console.log = () => {}; try { return self.sweepKnownRequirements(jd, { all: [], highPriority: [], mediumPriority: [], lowPriority: [] }).all; } finally { console.log = log; } };
const has = (list, x) => list.some((k) => k.toLowerCase() === x.toLowerCase());

const ACCOUNTANT = `Lead Accountant - New Relic - Dublin
New Relic is hiring a Lead Accountant to own month-end close for our EMEA entities.
Responsibilities:
* Own the month-end close process, including journal entries, accruals and balance sheet reconciliations
* Prepare financial statements under US GAAP and support the external audit
* Maintain SOX controls and drive process improvements
* Partner with FP&A, Tax and Treasury
Requirements:
* Qualified accountant (ACA, ACCA, CPA or equivalent) with 6+ years of experience
* Strong knowledge of US GAAP and IFRS
* Advanced Excel skills; experience with NetSuite or another ERP
* Excellent attention to detail and stakeholder management
Benefits: Flexible time off, health insurance, employee stock purchase plan, wellbeing allowance.`;
const ANALYST = `We are a fast-growing health-tech scale-up based in London, looking for a Senior Data Analyst to join our Commercial Insights team on a 12 month fixed-term contract. Reporting to the Head of Analytics, you will turn messy operational data into clear recommendations for our leadership team. You'll spend your days writing SQL against our Snowflake warehouse, building dashboards in Tableau and Looker, and partnering with product managers to design A/B tests. You should be comfortable with Python (pandas) for ad-hoc analysis and have a solid grounding in statistics. Experience with dbt is a plus, as is exposure to healthcare data and GDPR. We offer 25 days holiday, private medical insurance, a generous pension and a hybrid working pattern of three days a week in our Shoreditch office.`;
const ML = `Machine Learning Engineer, Recommendations. You will train and deploy ranking and retrieval models that serve 200 million users. What we need: strong Python; deep learning with PyTorch or TensorFlow; experience shipping models to production (feature stores, model serving, monitoring); solid software engineering fundamentals (testing, code review, CI/CD); familiarity with Spark or Flink for large-scale data processing; experience with experimentation and A/B testing. Bonus: LLMs, retrieval-augmented generation (RAG), vector databases, Kubernetes, MLflow. Visa sponsorship available. Compensation: $180,000 - $240,000 plus equity.`;

const acc = read(ACCOUNTANT), ana = read(ANALYST), ml = read(ML);

test('an accountant posting gives no junk', () => {
  for (const junk of ['6+', 'FP', 'A', 'Hiring', 'New Relic', 'GAAP', 'SOX IT Controls', 'Tax', 'Treasury']) assert.ok(!has(acc, junk), junk + ' in ' + JSON.stringify(acc));
});

test('and the work an accountant is asked for', () => {
  for (const want of ['Month-End Close', 'Journal Entries', 'Accruals', 'Financial Statements', 'US GAAP', 'IFRS', 'SOX', 'NetSuite', 'Excel']) assert.ok(has(acc, want), want + ' missing from ' + JSON.stringify(acc));
});

test('"our leadership team" is not Leadership, and a skill beside GDPR is still read', () => {
  assert.ok(!has(ana, 'Leadership'), JSON.stringify(ana));
  for (const want of ['SQL', 'Snowflake', 'Tableau', 'Looker', 'Python', 'pandas', 'Statistics', 'dbt', 'Dashboards']) assert.ok(has(ana, want), want + ' missing from ' + JSON.stringify(ana));
  assert.ok(ana.some((k) => /^A\/B Test/i.test(k)), JSON.stringify(ana));
});

test('"shipping models to production" is not Shipping, and the ML stack is read', () => {
  assert.ok(!has(ml, 'Shipping'), JSON.stringify(ml));
  for (const want of ['Python', 'PyTorch', 'TensorFlow', 'Feature Stores', 'Model Serving', 'Spark', 'Flink', 'RAG', 'Vector Databases', 'MLflow', 'Kubernetes', 'CI/CD']) assert.ok(has(ml, want), want + ' missing from ' + JSON.stringify(ml));
});

test('the same words are still requirements where the posting means them', () => {
  const J = global.JDRequirements;
  assert.equal(J.resolve('Hiring', 'Experience in technical hiring and running interview loops'), 'Hiring');
  assert.equal(J.resolve('Hiring', 'Acme is hiring a Data Engineer'), null);
  assert.equal(J.resolve('Leadership', 'Proven leadership skills and experience managing a team of five'), 'Leadership');
  assert.equal(J.resolve('Leadership', 'Present findings to our senior leadership team'), null);
  assert.equal(J.resolve('Shipping', 'Manage shipping and receiving with our freight carriers'), 'Shipping');
  // A privacy notice is still legal text; a requirement naming GDPR is not.
  assert.equal(J.classifyProse('We process your personal data in line with GDPR.'), 'legal');
  assert.notEqual(J.classifyProse('Experience with dbt is a plus, as is exposure to healthcare data and GDPR.'), 'legal');
});

test('an employer the posting also asks for by name stays', () => {
  const k = read('Datadog is hiring a Site Reliability Engineer.\nRequirements:\n* Experience with Datadog, Kubernetes and Terraform\n* Strong Python');
  assert.ok(has(k, 'Datadog'), JSON.stringify(k));
});

test('each new requirement has a place beside its peers', () => {
  for (const x of ['Month-End Close', 'Journal Entries', 'Accruals', 'IFRS', 'US GAAP', 'SOX']) assert.equal(T.categoryOf(x), 'Analytics & Reporting', x);
  for (const x of ['MLflow', 'Model Serving', 'Vector Databases', 'Feature Stores']) assert.equal(T.categoryOf(x), 'Machine Learning', x);
  assert.equal(T.categoryOf('Flink'), 'Data Engineering');
  assert.equal(T.categoryOf('ERP'), 'Tools & Platforms');
});

test('a qualification you do not hold is never listed as a skill', () => {
  for (const q of ['ACA', 'ACCA', 'CPA', 'AAT', 'CIMA']) assert.ok(P.CREDENTIAL.test(q), q);
  assert.ok(!P.CREDENTIAL.test('Excel'));
});

const CV = ['Maxmilliam Okafor', 'Lead Accountant', '', 'PROFESSIONAL EXPERIENCE', 'Citi \tJune 2017 - March 2021', 'Analyst \tLondon, United Kingdom',
  '•  Cut monthly close reporting from 5 days to 2 by automating reconciliations in SQL and Excel.', '',
  'SKILLS', 'Finance: Reconciliation, Financial Reporting, Month-End Close, Audit, IFRS, US GAAP, Accruals, Journal Entries',
  'Tools: Excel, SQL', 'Soft Skills: Attention to Detail', 'Tools & Platforms: NetSuite, ERP', 'Analytics & Reporting: SOX', 'Languages: English'].join('\n');
const ASKED = ['Month-End Close', 'Audit', 'IFRS', 'US GAAP', 'Accruals', 'Journal Entries', 'SOX', 'NetSuite', 'ERP', 'Excel', 'Attention to Detail', 'Reconciliation'];
const OPTS = { keep: ASKED, asked: ASKED, profileText: 'Analyst at Citi: month-end close reporting, reconciliations, SQL and Excel.' + ' '.repeat(220) };
const polished = P.polishCv(CV, OPTS);

test('"Lead Accountant" stays a whole title under your name', () => {
  assert.equal(polished.text.split('\n')[1], 'Lead Accountant');
});

test('a skill line of one joins its peers, and "Tools" is one line', () => {
  const skills = polished.text.slice(polished.text.indexOf('SKILLS'));
  assert.match(skills, /^Finance: .*\bSOX$/m);
  assert.match(skills, /^Tools: Excel, SQL, NetSuite, ERP$/m);
  assert.ok(!/^Tools & Platforms:|^Analytics & Reporting:/m.test(skills), skills);
  assert.match(skills, /^Soft Skills: Attention to Detail$/m);
  assert.match(skills, /^Languages: English$/m);
});

test('every requirement is still on the CV, and a second run changes nothing', () => {
  for (const a of ASKED) assert.ok(polished.text.includes(a), a);
  assert.equal(P.polishCv(polished.text, OPTS).text, polished.text);
});

// IN THE BULLET THAT SHOWS IT, NOT ONLY IN SKILLS.
const run = (cv, asked, profile) => {
  const o = { keep: asked, asked, profileText: profile + ' '.repeat(220) };
  const a = P.polishCv(cv, o);
  return { text: a.text, changes: a.changes, again: P.polishCv(a.text, o).text };
};
const bulletsOf = (text) => text.split('\n').filter((l) => /^\s*•/.test(l)).join('\n');

test("the same work under another name takes the posting's name, in the bullet", () => {
  const r = run(['Max Okafor', 'Lead Accountant', '', 'PROFESSIONAL EXPERIENCE', 'Citi \tJune 2017 - March 2021', 'Analyst \tLondon, United Kingdom',
    '•  Cut monthly close reporting from 5 days to 2 by automating reconciliations in SQL and Excel.',
    '•  Prepared financial reporting packs for risk and finance teams covering 14 legal entities.', '',
    'SKILLS', 'Finance: Reconciliation, Financial Reporting, Month-End Close, IFRS', 'Tools: Excel, SQL'].join('\n'),
  ['Month-End Close', 'Reconciliation', 'Financial Reporting', 'IFRS', 'Journal Entries', 'Excel', 'ACA'], 'Analyst at Citi: monthly close reporting, reconciliations, SQL, Excel.');
  const b = bulletsOf(r.text);
  assert.match(b, /Cut month-end close reporting from 5 days to 2/);
  // Nothing the bullets do not show: no journals, no IFRS, no qualification.
  assert.ok(!/journal|IFRS|ACA/i.test(b), b);
  // "reconciliations" already says Reconciliation.
  assert.ok(!/\(reconciliation\)/i.test(b), b);
  assert.equal(r.again, r.text);
});

test("work that is an instance of the requirement gets the posting's word beside it", () => {
  const r = run(['Max Okafor', 'Data Analyst', '', 'PROFESSIONAL EXPERIENCE', 'Meta \tJanuary 2023 - Present', 'Analyst \tDublin, Ireland',
    '•  Lifted ads revenue 2.1% in a four-week live test of new bid features across 40 markets.',
    '•  Cut report preparation from 3 days to 1 by rewriting the SQL behind the weekly pack.', '',
    'SKILLS', 'Analytics: SQL, A/B Testing, Tableau'].join('\n'),
  ['SQL', 'A/B Testing', 'Tableau'], 'Analyst at Meta: live tests of bid features, SQL reporting.');
  const b = bulletsOf(r.text);
  assert.match(b, /four-week live test \(A\/B testing\) of new bid features/);
  // Tableau is in no bullet's work, so it stays in Skills only.
  assert.ok(!/Tableau/.test(b), b);
  assert.match(r.text, /Analytics: SQL, A\/B Testing, Tableau/);
  assert.equal(r.again, r.text);
});

test('one per bullet and six per CV, however many are asked', () => {
  const r = run(['Max Okafor', 'ML Engineer', '', 'PROFESSIONAL EXPERIENCE', 'Meta \tJanuary 2023 - Present', 'Engineer \tDublin, Ireland',
    '•  Lifted ads revenue 2.1% in a four-week live test with ranking model features built in PyTorch from bid history.', '',
    'SKILLS', 'Data & ML: PyTorch, Deep Learning, A/B Testing, Machine Learning'].join('\n'),
  ['PyTorch', 'Deep Learning', 'A/B Testing', 'Machine Learning'], 'Engineer at Meta: PyTorch ranking models, live tests.');
  const b = bulletsOf(r.text);
  assert.equal((b.match(/\((?:deep learning|machine learning|A\/B testing)\)/gi) || []).length, 1, b);
  assert.equal(r.again, r.text);
});
