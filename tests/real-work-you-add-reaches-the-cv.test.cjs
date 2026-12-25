const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), W = require(path.join(R, 'real-work.js')); global.PostingGates = require(path.join(R, 'posting-gates.js')) || global.PostingGates;
const profile = () => ({ country: 'Ireland', certifications: [], professional_experience: [
  { company: 'Acme', title: 'Software Engineer', start_date: '2021-01', end_date: 'Present', bullets: ['Built Python services on AWS and Kubernetes, serving 2 million users with on-call cover and monitoring in Grafana.', 'Rebuilt the Airflow pipeline in SQL, cutting the overnight run from 6 hours to one.'] },
  { company: 'Globex', title: 'Data Analyst', start_date: '2018-01', end_date: '2020-12', bullets: ['Automated the risk reports in Python and Tableau, used daily by the finance team.'] }] });
const LINE = 'Acme: Used GitHub Copilot to write unit tests, halving review time for the team.';
const pad = ' We are a friendly company with an office and a good canteen for everybody who joins us.'.repeat(5);
const ad = 'You will write Python on AWS.\nYou run Kubernetes.\nYou work with SQL.\nExperience with GitHub Copilot or Claude Code.\nPayments knowledge.\nPayments again.' + pad;

test('the check says what the jobs prove, what they do not, and what a new line fixes', () => {
  const a = W.read(ad, profile(), { company: 'X' });
  assert.deepEqual(a.proved.sort(), ['AWS', 'Kubernetes', 'Python', 'SQL']);
  assert.deepEqual(a.missing, ['payments or billing', 'AI coding tools']);
  const b = W.read(ad, profile(), { company: 'X' }, LINE);
  assert.ok(b.proved.includes('AI coding tools') && b.share > a.share);
});
test('a line joins only the job it names, only for an ad that asks, and never changes the saved profile', () => {
  const p = profile(), n = W.addTo(p, LINE, ad);
  assert.equal(n.professional_experience[0].bullets.length, 3); assert.equal(n.professional_experience[1].bullets.length, 1);
  assert.equal(p.professional_experience[0].bullets.length, 2);
  assert.equal(W.addTo(p, LINE, 'A job about cooking.'), p);
  assert.equal(W.addTo(p, 'Initech: Used GitHub Copilot to write many unit tests.', ad).professional_experience[0].bullets.length, 2);
  assert.equal(W.addTo(n, LINE, ad).professional_experience[0].bullets.length, 3);
});
test('a line the tailoring lost goes back under its job, once, and no bullet is removed', () => {
  const cv = 'JANE\n\nPROFESSIONAL EXPERIENCE\nAcme\tDublin, Ireland\nSoftware Engineer\nJanuary 2021 - Present\n- Built services.\n- Rebuilt pipelines.\n\nGlobex\tCork\nData Analyst\n2018\n- Automated reports.\n\nEDUCATION\nBSc';
  const out = W.ensure(cv, LINE, ad);
  assert.match(out, /- Built services\.\n- Used GitHub Copilot to write unit tests, halving review time for the team\.\n- Rebuilt pipelines\./);
  assert.equal(W.ensure(out, LINE, ad), out);
  assert.equal(W.ensure(cv, '', ad), cv);
});
test('years, certificates and where you live are said; a nice-to-have is not', () => {
  const s = (t) => W.blockers(t, profile(), { location: 'Dublin' }, 2026.9);
  assert.match(s('8+ years of experience in a customer-facing role as a solutions architect.')[0], /8\+ years/);
  assert.match(s('Required: Salesforce Certified Administrator certification.')[0], /Salesforce certificate/);
  assert.deepEqual(s('5+ years of software experience.'), []);
  assert.deepEqual(s('AWS certification is a plus. 12+ years of experience is a bonus.'), []);
  assert.deepEqual(s('Our company has 20 years of history.'), []);
});
test('one of several alternatives is enough', () => {
  assert.ok(!W.read(ad + '\nYou know a cloud such as AWS, Azure or GCP.', profile(), {}).missing.includes('Azure'));
});
test('both tailoring paths and the popup use it', () => {
  const P = fs.readFileSync(path.join(R, 'popup.js'), 'utf8'), C = fs.readFileSync(path.join(R, 'content.js'), 'utf8');
  for (const s of [P, C]) { assert.match(s, /RealWork\.addTo\(p/); assert.match(s, /RealWork\.ensure\(/); }
  assert.match(P, /withoutSecrets\(savedProfile\)/);
  assert.ok(fs.readFileSync(path.join(R, 'manifest.json'), 'utf8').includes('"real-work.js"'));
  assert.ok(fs.readFileSync(path.join(R, 'popup.html'), 'utf8').includes('src="real-work.js"'));
});
