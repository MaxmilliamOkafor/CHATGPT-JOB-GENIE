// 27 December 2026. Fin is "now part of Salesforce" and its notices say "at
// Salesforce, we believe in equality". Salesforce stood in Skills, and the
// popup said the job "relies on Salesforce". Asked for as a tool, it stays.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ROOT = process.env.JG_DIR || path.join(__dirname, '..');
global.window = global;
for (const f of ['keyword-taxonomy.js', 'aiapply-engine.js', 'jd-requirements.js', 'letter-story.js', 'cv-polish.js', 'real-work.js']) require(path.join(ROOT, f));
const P = globalThis.CvPolish, W = globalThis.RealWork;
const ad = (n) => fs.readFileSync(path.join(__dirname, 'fixtures', 'ads-27dec', n + '.txt'), 'utf8');
const page = 'Sam Lee\nEngineer\n\nTECHNICAL SKILLS\nTools: Python, SQL, AWS, Docker\nJob skills: SaaS, Salesforce, Automation, Scalability\n\nEDUCATION\nMSc';
const PROFILE = { professional_experience: [{ company: 'Acme', title: 'Engineer', start_date: '2018-01', bullets: ['Built Python and SQL services on AWS for customers across three regions, with Docker and Kubernetes.', 'Ran machine learning models in production and cut response times for every team that used them.', 'Wrote the Terraform modules the whole department deploys with, and reviewed code every week.'] }] };

for (const n of ['icmls', 'icsec']) {
  test(n + ': the owner is not in Skills', () => { const out = P.skillsForThisAd(page, ad(n), ''); assert.doesNotMatch(out, /Salesforce/); assert.match(out, /SaaS, Automation, Scalability/); });
  test(n + ': the job check does not say the job relies on it', () => { const c = W.read(ad(n), PROFILE, { company: 'Intercom' }, ''); assert.ok(c); assert.ok(!c.missing.includes('Salesforce'), c.missing.join()); });
}
test('your own Salesforce work keeps it', () => assert.match(P.skillsForThisAd(page, ad('icsec'), '["Salesforce"]'), /Salesforce/));
test('an ad that asks for the product keeps it', () => {
  for (const x of ['Experience with Salesforce is a plus.', 'Tools: HubSpot, Salesforce, Jira', 'You will administer Salesforce for the team.', 'Build on Salesforce CRM.'])
    assert.match(P.skillsForThisAd(page, 'Fin, now part of Salesforce, helps teams.\n' + x, ''), /Salesforce/, x);
});
test('no owner named: nothing changes', () => assert.equal(P.skillsForThisAd(page, 'You will be part of Agile teams using Salesforce.', ''), page));
