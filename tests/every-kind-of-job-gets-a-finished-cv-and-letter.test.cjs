// NOT ONLY VIRTU (4 Dec 2026, Max: "also test other JD to make sure fix
// actually works"). The same CV, put through the last passes against six
// real postings of other kinds: SRE (Elastic), Staff Data Engineer
// (Twilio), ML Scientist, Forward Deployed PM and Cloud Security (Fin),
// Delivery Solutions Architect (Databricks).
global.window = global; global.self = global;
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..') + '/';
require(R + 'keyword-taxonomy.js'); require(R + 'jd-requirements.js');
require(R + 'cv-polish.js'); require(R + 'aiapply-format.js');
const P = global.CvPolish, F = global.AiApplyFormat, J = global.JDRequirements;
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + String(x).slice(0, 400))); };
const cv = fs.readFileSync(R + 'tests/fixtures-virtu-cv.txt', 'utf8');
const exp = JSON.parse(fs.readFileSync(R + 'tests/fixtures-virtu-experience.json', 'utf8'));
const LEAD = {
  sre: /on-call responsibility/, data: /PySpark and Presto pipeline/, ml: /ranking model improvements in Python and PyTorch/,
  pm: /./, sa: /./, cloudsec: /on-call responsibility/,
};
const OPEN = {
  sre: /centres on Kubernetes, reliability and incident response/, data: /centres on data pipelines/,
  ml: /centres on machine learning/, pm: /centres on AI,/, // 3.13.59: LLMs are only in a side project, not in his jobs
  sa: /centres on machine learning, Python and SQL/,
  cloudsec: /centres on security/,
};
for (const k of Object.keys(LEAD)) {
  const jd = fs.readFileSync(R + `tests/fixtures-jd-${k}.txt`, 'utf8');
  const meta = JSON.parse(fs.readFileSync(R + `tests/fixtures-jd-${k}.json`, 'utf8'));
  const asked = (J.extract(jd).requirements || []).map((r) => r.label).filter(Boolean).slice(0, 25);
  const out = P.recruiterFinish(cv, { keep: asked, jobDescription: jd, experience: exp, jobTitle: meta.title });
  const lines = out.split('\n');
  const sum = lines[lines.indexOf('PROFESSIONAL SUMMARY') + 1];
  console.log(k + ' — ' + meta.title);
  t('  summary has no "across X, at"', !/across \w+, at/.test(sum), sum);
  t('  summary never ends on a fragment', !/\b(?:stakeholder|and|or|covering)\.$/.test(sum), sum);
  t('  summary does not repeat a bullet', !lines.filter((l) => /^- /.test(l)).some((b) => sum.indexOf(b.slice(2, 60)) !== -1), sum);
  const roles = out.split(/\n(?=[^\n]+\t[^\n]+\n[^\n]+\n[A-Z][a-z]+ \d{4})/).slice(1);
  t('  no role without bullets', roles.length >= 4 && roles.every((r) => /\n- /.test(r)), roles.map((r) => r.split('\n')[1]).join(' | '));
  t('  CV fits on 2 pages', (F.buildCv(out).match(/\/Type\s*\/Page\b/g) || []).length === 2, 'pages');
  const L = F.letter(fs.readFileSync(R + 'tests/fixtures-virtu-letter.txt', 'utf8').replace(/Virtu Financial/g, meta.company).replace(/Information Security Engineer/g, meta.title), { cv: out, jobTitle: meta.title, company: meta.company, jobDescription: jd, name: 'Maxmilliam Okafor' }).text;
  t('  letter opens on what the job is', OPEN[k].test(L), L.split('\n\n').find((p) => /applying/.test(p)));
  t('  letter leads with the proof that fits', LEAD[k].test(L.split('\n\n').find((p) => /current role|^As an? .+ at |^At /.test(p)) || ''), L);
  t('  no company-blurb "AI" or office tool in a non-AI opener', /machine learning|scientist|product manager/i.test(meta.title) || !/centres on[^.]*\b(?:AI|excel|reliability and security)\b/.test(L), L);
  t('  "advertiser bid history" is not sales work', k !== 'ml' || /PyTorch/.test(L), L);
  t('  at least 180 words', L.split(/\s+/).length >= 180, L.split(/\s+/).length);
}
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
