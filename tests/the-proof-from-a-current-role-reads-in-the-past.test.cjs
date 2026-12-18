// THE PROOF FROM A CURRENT ROLE READS IN THE PAST (18 Dec 2026, 3.13.52).
//
// Live run on Dataiku "GenAI Engineer" (popup button, engine CV): the summary
// opened "with 9+ years of experience in data pipelines," and its proof quoted
// the present-tense Meta bullet as "At Meta, build and own ...". A proof
// reads in the past after "At <employer>,"; an engine opener that names a
// field instead of his employers is rebuilt; and an AI job takes his AI and
// NLP work as the proof, as the website already does.
global.window = global;
const fs = require('fs'); const path = require('path');
const R = process.env.JG_ROOT || path.join(__dirname, '..');
for (const f of ['keyword-taxonomy.js', 'aiapply-engine.js', 'cv-polish.js', 'aiapply-format.js']) require(path.join(R, f));
const C = global.CvPolish;
let pass = 0, fail = 0;
const t = (name, ok) => { if (ok) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name); } };
const fx = path.join(__dirname, 'fixtures');
const cv0 = fs.readFileSync(path.join(fx, 'live-18dec', 'dataiku-genai-engine-cv-3.13.52.txt'), 'utf8');
const run = (cv0, jdFile, jobTitle, company) => {
  const jd = fs.readFileSync(path.join(fx, 'jds', jdFile), 'utf8');
  let cv = C.adPhrases(cv0, { posting: jd, company }).text;
  cv = C.jobscanFit(cv, { posting: jd, jobTitle, address: '21 Mount Andrew Crescent, Lucan', company }).text;
  return { cv, sum: cv.split('\n').find((l) => /\d\+ years/.test(l)) || '' };
};
// A backend job: the Meta bullet is the proof, in the past tense.
const be = run(cv0, 'stripe-backend-core-technology.txt', 'Backend Engineer, Core Technology', 'Stripe');
t('backend job: the proof is the Meta bullet', /At Meta, /.test(be.sum));
t('backend job: the proof is in the past tense', /At Meta, built and owned Python and C\+\+ backend services/.test(be.sum));
t('backend job: no present-tense proof is left', !/At \w+, (?:build|design|develop|deliver|drive|create|write|ship|mentor|own|manage|lead|run)\b/.test(be.sum));
t('backend job: the bullet itself is untouched', be.cv.split('\n').some((l) => /Build and own Python and C\+\+/.test(l)));
for (const [verbs, want] of [['Build and own', 'built and owned'], ['Design and deliver', 'designed and delivered'], ['Lead', 'led'], ['Manage', 'managed']]) {
  const r = run(cv0.replace(/Build and own Python and C\+\+/g, verbs + ' Python and C++'), 'stripe-backend-core-technology.txt', 'Backend Engineer, Core Technology', 'Stripe');
  t('backend job: ' + verbs + ' -> ' + want, r.sum.includes('At Meta, ' + want + ' Python'));
}
// An AI job (Dataiku GenAI Engineer, live 18 Dec): the engine's opener "with
// 9+ years of experience in data pipelines" is rebuilt from his employers and
// the AI work is the proof, as on the website.
const dk = run(cv0, 'dataiku-genai-engineer.txt', 'GenAI Engineer', 'Dataiku');
t('AI job: the opener names his employers, not a field', /^Generative AI Engineer with 9\+ years of experience at Meta, Solim Health, Accenture and Citi\b/.test(dk.sum));
t('AI job: no "experience in data pipelines,"', !/experience in data pipelines/.test(dk.sum));
t('AI job: the proof is his AI and NLP work', /At Solim Health, designed and delivered AI and natural language processing \(NLP\) systems/.test(dk.sum));
t('AI job: the backend bullet is not the proof', !/At Meta, built and owned/.test(dk.sum));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
