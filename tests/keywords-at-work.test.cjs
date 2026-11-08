// THE POSTING'S KEYWORDS AT WORK, NOT JUST LISTED (8 Nov), from Max's
// tailoring brief:
//   1. every MUST keyword the work shows is inside a work bullet too,
//      in the bullet that tells that story in the profile;
//   2. no keyword more than three times;
//   3. the projects that show what the posting asks for come first;
//   4. the letter says once where you are, your right to work in the
//      job's country and your notice, from the profile only.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
global.window = global;
const quiet = console.log; console.log = () => {};
const P = require(path.join(__dirname, '..', 'cv-polish.js'));
console.log = quiet;

const CV = [
  'Maxmilliam Okafor', 'Solutions Architect', 'Dublin, Ireland | max@example.com',
  'PROFESSIONAL SUMMARY', 'Solutions architect and ML engineer with AWS and Python delivery across retail and finance.',
  'PROFESSIONAL EXPERIENCE',
  'Accenture', 'Solutions Architect | London, United Kingdom', 'April 2021 - July 2022',
  '•  Reduced environment provisioning from a multi-week request to a single automated pipeline run.',
  "•  Architected a UK retailer's migration from a legacy application to 47 AWS microservices, all delivered within 11 months.",
  '•  Established monitoring and alerting with formal reliability targets (Prometheus, Grafana, Datadog).',
  'Meta', 'Software Engineer | Dublin, Ireland', 'January 2023 - Present',
  '•  Cut response times on backend services by running downstream calls in parallel (Python, Go, Kubernetes).',
  '•  Rebuilt the overnight reporting run in PySpark (Python, Kubernetes).',
  '•  Shipped the feature store migration (Python, Kubernetes).',
  'PROJECTS', '',
  'DriftGuard', 'Python, Evidently, Prometheus', '- Watches a deployed model for data and concept drift.', 'Code: https://github.com/x/driftguard', '',
  'SignalDesk', 'Python, LangChain, RAG, LLMs', '- Streams financial news through an LLM with inline source citations.', 'Code: https://github.com/x/signaldesk', '',
  'LedgerLens', 'Python, SQL', '- Scores ledger anomalies for risk teams.', '',
  'TECHNICAL SKILLS', 'Cloud & DevOps: AWS, Kubernetes, Terraform', 'Programming: Python, Go, SQL', 'Domain: Kubernetes, RAG',
  'EDUCATION', 'MSc Artificial Intelligence'].join('\n');

const PROFILE = JSON.stringify([
  { company: 'Accenture', bullets: ['Reduced environment provisioning from a multi-week request to a single automated pipeline run by authoring the Terraform modules.',
    'Established monitoring and alerting with formal reliability targets using Prometheus, Grafana and Datadog.'] },
  { company: 'Meta', bullets: ['Cut response times on backend services by running downstream calls in parallel in Python and Go.'] },
]) + ' Skills: AWS Kubernetes Terraform Python Go SQL Snowflake LangChain RAG '.repeat(3);

test('1. a MUST keyword your work shows goes into the bullet that tells that story', () => {
  const out = P.keywordsAtWork(CV, { must: ['Terraform', 'Snowflake', 'Stakeholder Management'], asked: ['Terraform'], profileText: PROFILE }).text;
  assert.match(out, /•  Reduced environment provisioning from a multi-week request to a single automated pipeline run \(Terraform\)\./);
  assert.ok(!/, using [A-Z]/.test(out), 'never a ", using X." tail');
  // Listed but in no story of yours: never put in a bullet.
  assert.ok(!/•[^\n]*Snowflake/.test(out), out);
  // A soft skill is not bolted onto a bullet.
  assert.ok(!/•[^\n]*Stakeholder/.test(out));
  // Already in a bullet: left alone; and running twice changes nothing.
  assert.equal(P.keywordsAtWork(out, { must: ['Terraform'], asked: ['Terraform'], profileText: PROFILE }).text, out);
});

test('1. a bullet ending in a tool list gets the keyword in its list', () => {
  const cv = CV.replace('(Prometheus, Grafana, Datadog).', '(Prometheus and Grafana).');
  const profile = PROFILE.replace('using Prometheus, Grafana and Datadog', 'using Prometheus, Grafana and Datadog');
  const out = P.keywordsAtWork(cv, { must: ['Datadog'], asked: ['Datadog'], profileText: profile }).text;
  assert.match(out, /\(Prometheus, Grafana, Datadog\)\./);
  // A bracket that is not a tool list is never added to.
  const pct = 'PROFESSIONAL EXPERIENCE\nAcme\nEngineer | Dublin\n2020 - 2022\n•  Reduced environment provisioning from a multi-week request to a single automated pipeline run (40%).\nEDUCATION';
  const o2 = P.keywordsAtWork(pct, { must: ['Terraform'], asked: [], profileText: PROFILE }).text;
  assert.ok(!/\(40%, Terraform\)/.test(o2), o2);
});

test('2. no keyword more than three times; prose, the first bullet and the skills mention stay', () => {
  const out = P.keywordsAtWork(CV, { must: [], asked: ['Kubernetes', 'Python'], profileText: PROFILE }).text;
  const count = (t) => (out.match(new RegExp('\\b' + t + '\\b', 'g')) || []).length;
  assert.ok(count('Kubernetes') <= 3, out);
  assert.match(out, /Cloud & DevOps: AWS, Kubernetes, Terraform/);
  assert.match(out, /in parallel \(Python, Go, Kubernetes\)/, 'the first bullet keeps it');
  assert.match(out, /Domain: RAG/, 'the second skills row loses the repeat');
  // A sentence is never cut: Python in the summary stays.
  assert.match(out, /with AWS and Python delivery/);
  assert.ok(!/\(\)/.test(out) && !/ \./.test(out), 'no empty brackets or stray spaces');
});

test('3. the projects that show what the posting asks for come first', () => {
  const out = P.keywordsAtWork(CV, { must: [], asked: ['RAG', 'LLMs', 'LangChain'], profileText: PROFILE }).text;
  const order = ['SignalDesk', 'DriftGuard', 'LedgerLens'].map((n) => out.indexOf('\n' + n + '\n'));
  assert.ok(order[0] < order[1] && order[1] < order[2], out.slice(out.indexOf('PROJECTS'), out.indexOf('TECHNICAL SKILLS')));
  // Each project keeps its own lines, and the section its blank lines.
  assert.match(out, /SignalDesk\nPython, LangChain, RAG, (?:Large Language Models \(LLMs\)|LLMs)\n- Streams financial news[^\n]*\nCode: https:\/\/github\.com\/x\/signaldesk\n\nDriftGuard/);
  // A fintech posting: LedgerLens first.
  const fin = P.keywordsAtWork(CV, { must: [], asked: ['SQL'], profileText: PROFILE }).text;
  assert.ok(fin.indexOf('\nLedgerLens\n') < fin.indexOf('\nDriftGuard\n'));
  // Nothing matches: the order you chose stays.
  assert.equal(P.keywordsAtWork(CV, { must: [], asked: ['Salesforce'], profileText: PROFILE }).text, CV);
});

const LETTER = ['Dear Hiring Team,', '', 'At Accenture, I reduced environment provisioning to a single pipeline run.', '', 'I am available for a call whenever suits you.', '', 'Kind regards,', 'Maxmilliam Okafor'].join('\n');
const authIEnotUS = (q) => (/sponsorship/i.test(q) ? (/United States/.test(q) ? 'Yes' : 'No') : (/United States/.test(q) ? 'No' : 'Yes'));

test('4. where you are, your right to work in the job\'s country and your notice, once', () => {
  const out = P.availabilityLine(LETTER, { city: 'Dublin', jobCountry: 'Ireland', notice: '1 month', authorisedFor: authIEnotUS });
  assert.match(out, /I am based in Dublin, need no sponsorship to work in Ireland, and can start on one month's notice\. I am available for a call whenever suits you\./);
  assert.equal(P.availabilityLine(out, { city: 'Dublin', jobCountry: 'Ireland', notice: '1 month', authorisedFor: authIEnotUS }), out, 'once');
  // A US job you cannot work in: no right-to-work claim, the rest stays.
  const us = P.availabilityLine(LETTER, { city: 'Dublin', jobCountry: 'United States', notice: '1 month', authorisedFor: authIEnotUS });
  assert.match(us, /I am based in Dublin and can start on one month's notice\./);
  assert.ok(!/sponsorship/.test(us));
  // Nothing on the profile: nothing said.
  assert.equal(P.availabilityLine(LETTER, { city: 'Dublin' }), LETTER);
  // The letter already says it: left alone.
  const has = LETTER.replace('I am available', 'I can start with a one month notice period. I am available');
  assert.equal(P.availabilityLine(has, { city: 'Dublin', jobCountry: 'Ireland', notice: '1 month', authorisedFor: authIEnotUS }), has);
  assert.equal(P.noticePhrase('2 weeks'), "can start on two weeks' notice");
  assert.equal(P.noticePhrase('Immediately'), 'can start immediately');
  assert.ok(!/[–—]/.test(out));
});

test('wired into the last pass, after the requirement restore', () => {
  const pop = require('fs').readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
  const at = pop.indexOf('CvPolish.keywordsAtWork(g.cv');
  assert.ok(at > pop.indexOf('requirement restore skipped') && at < pop.indexOf('CvPolish.polishLetter(g.coverLetter'));
  assert.ok(/highPriority/.test(pop.slice(at - 400, at)));
  assert.ok(pop.indexOf('CvPolish.availabilityLine(g.coverLetter') > pop.indexOf('CvPolish.needThenProof(g.coverLetter'));
});

// ACRONYM AND FULL FORM, ONCE EACH; "ANY ONE OF" LISTS (8 Nov).
test('an acronym and its full form appear once each, only for terms the CV already names', () => {
  const jd = 'You will build a Proof of Concept (POC) on RAG with LLMs. Experience with AWS.';
  const cv = ['PROFESSIONAL SUMMARY', 'Built RAG pipelines and a POC with AWS for Meta.', 'TECHNICAL SKILLS', 'AI: RAG, LLMs', 'PROFESSIONAL EXPERIENCE', 'Meta', '• Built a RAG service (Python, RAG).'].join('\n');
  const out = P.keywordsAtWork(cv, { must: [], asked: ['RAG', 'Proof of Concept', 'LLMs', 'AWS', 'Snowflake', 'AI'], jobDescription: jd }).text;
  assert.match(out, /Built Retrieval-Augmented Generation \(RAG\) pipelines and a Proof of Concept \(POC\) with AWS for Meta\./);
  assert.match(out, /AI: RAG, Large Language Models \(LLMs\)/, 'a skills item, never the row label');
  assert.ok(!/Amazon Web Services/.test(out), 'AWS alone in the posting: no spelled-out form');
  assert.ok(!/Snowflake/.test(out), 'never a term the CV does not name');
  assert.ok(!/Artificial Intelligence/.test(out));
  assert.equal(P.keywordsAtWork(out, { must: [], asked: ['RAG', 'Proof of Concept', 'LLMs'], jobDescription: jd }).text, out, 'once');
  assert.deepEqual(P.pairsInPosting('Total Cost of Ownership (TCO) and KYC (Know Your Customer).'), [['TCO', 'Total Cost of Ownership'], ['KYC', 'Know Your Customer']]);
});

test('"AWS, Azure or GCP" is one requirement; "Python, Java and Scala" is three', () => {
  const terms = ['AWS', 'Azure', 'GCP', 'Python', 'SQL', 'Kubernetes', 'Docker', 'Terraform', 'Pulumi', 'Java', 'Go', 'Rust', 'Scala'];
  const g = (jd) => JSON.stringify(P.anyOneOf(jd, terms));
  assert.equal(g('Experience with AWS, Azure or GCP.'), '[["AWS","Azure","GCP"]]');
  assert.equal(g('Cloud: AWS/Azure/GCP.'), '[["AWS","Azure","GCP"]]');
  assert.equal(g('Terraform and/or Pulumi.'), '[["Terraform","Pulumi"]]');
  assert.equal(g('Java, Go, or Rust is a plus.'), '[["Java","Go","Rust"]]');
  assert.equal(g('Python, Java and Scala.'), '[]');
  assert.equal(g('Kubernetes/Docker experience.'), '[]', 'two slashed tools usually means both');
  assert.equal(g('Strong Python and SQL.'), '[]');
  const met = P.metByAlternative([['AWS', 'Azure', 'GCP']], (t) => t === 'AWS');
  assert.deepEqual([...met].sort(), ['azure', 'gcp']);
  assert.equal(P.metByAlternative([['AWS', 'Azure', 'GCP']], () => false).size, 0, 'none held: all stay asked');
});

test('the gauge and the last pass use the "any one of" groups', () => {
  const pop = require('fs').readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');
  const calc = pop.slice(pop.indexOf('  calculateMatchScore(cvText, keywords) {'), pop.indexOf('  _anyOneOfGroups(asked) {'));
  assert.ok(/CvPolish\.metByAlternative\(groups/.test(calc) && /missing = missing\.filter/.test(calc));
  const prep = pop.slice(pop.indexOf('  prepareDocumentText() {'), pop.indexOf('CvPolish.polishCv(g.cv'));
  assert.ok(/metByAlternative\(this\._anyOneOfGroups\(asked\), profileHas\)/.test(prep), 'only your profile meets a group');
  assert.ok(/jobDescription: jdText/.test(pop));
});
