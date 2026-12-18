// THE PROOF SENTENCE IS THE WORK THE JOB IS ABOUT (18 Dec 2026, 3.13.50).
//
// The summary's second sentence proves the headline with one bullet. It was
// ranked only by words copied from the ad, so "technical lead on five
// pre-sales bids ... presenting proposed solutions to client CTOs" never won
// on a deal desk, CSM or solutions architect ad (no ad says "bids"), and the
// dementia detection project led Vercel, PagerDuty and Asana CVs. Now the
// ad's themes count in Max's own words, number words count as figures, a
// short clause keeps its "-ing" clause, and AI that is only the product a
// customer job sells no longer locks in the AI proof.
global.window = global;
const R = process.env.JG_ROOT || require('path').join(__dirname, '..');
require(R + '/keyword-taxonomy.js'); require(R + '/aiapply-engine.js'); require(R + '/cv-polish.js');
const C = global.CvPolish; const fs = require('fs'); const path = require('path');
const FX = path.join(__dirname, 'fixtures');
const base = fs.readFileSync(path.join(FX, 'max-tailor-base-cv.txt'), 'utf8');
let pass = 0, fail = 0;
const t = (name, ok, info) => { if (ok) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name + (info ? '\n         >> ' + info : '')); } };
const proof = (jd, title, company) => {
  const ad = fs.readFileSync(path.join(FX, 'jds', jd + '.txt'), 'utf8');
  let cv = base.replace(/^(.*\n)(.*)\n/, '$1' + title + '\n');
  cv = C.adPhrases(cv, { posting: ad, company }).text;
  cv = C.jobscanFit(cv, { posting: ad, jobTitle: title, address: '21 Mount Andrew Crescent, Lucan', company }).text;
  const L = cv.split('\n'); const s = L[L.findIndex((l) => /^PROFESSIONAL SUMMARY$/.test(l.trim())) + 1] || '';
  return { s, p: s.split(/(?<=\.)\s+/)[1] || '' };
};
const client = /pre-sales bids, authoring the architecture sections and presenting proposed solutions to client CTOs\./;
for (const [jd, title, co] of [
  ['vercel-senior-deal-desk-emea', 'Senior Deal Desk Analyst, EMEA', 'Vercel'],
  ['pagerduty-principal-csm', 'Principal Customer Success Manager', 'PagerDuty'],
  ['asana-solutions-architect', 'Solutions Architect', 'Asana'],
  ['datadog-deal-desk-analyst', 'Senior Deal Desk Analyst - Dublin', 'Datadog'],
  ['okta-senior-solutions-engineer', 'Senior Solutions Engineer, UK&I', 'Okta'],
]) {
  const r = proof(jd, title, co);
  t(co + ' ' + title + ': the proof is the pre-sales client work, said in full', client.test(r.p) && /^At Accenture, acted as technical lead/.test(r.p), r.p);
  t(co + ' ' + title + ': no dementia project in the summary', !/dementia/i.test(r.s), r.s);
}
// Backend jobs keep the backend proof, now with its figure.
for (const [jd, title, co] of [['stripe-backend-core-technology', 'Backend Engineer, Core Technology', 'Stripe'], ['toast-backend-swe-funds-management', 'Backend Software Engineer II, Funds Management', 'Toast']]) {
  const r = proof(jd, title, co);
  t(co + ': backend proof keeps "serving billions of requests daily"', /backend services for Meta's ads delivery platform, serving billions of requests daily\./.test(r.p), r.p);
}
// An AI job keeps the AI proof; data jobs are not pulled to client work.
{ const r = proof('anthropic-applied-ai-architect', 'Applied AI Architect, Industries', 'Anthropic'); t('Anthropic Applied AI Architect keeps the AI proof', /dementia/.test(r.p), r.p); }
for (const [jd, title, co] of [['monzo-senior-data-scientist', 'Senior Data Scientist', 'Monzo'], ['samsara-senior-data-engineer', 'Senior Data Engineer', 'Samsara']]) {
  const r = proof(jd, title, co);
  t(co + ' ' + title + ': no pre-sales or stakeholder-groups proof on a data job', r.p && !/pre-sales|stakeholder groups/.test(r.p), r.p);
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
