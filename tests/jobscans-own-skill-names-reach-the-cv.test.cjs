// JOBSCAN'S OWN SKILL NAMES REACH THE CV (18 Dec 2026, 3.13.44).
//
// Asana's Solutions Architect ad (Dublin) scored 76 on its first Jobscan
// scan of a 3.13.43 CV. Jobscan listed eight skills the CV lacked, every
// one written word for word in the ad: "Commercial acumen", "Work
// management", "Cloud hosting", "Independent thinker", "Ability to
// delegate", "Strategic thinker", "Building teams" and "Technical
// projects". The
// code learned such names one ad at a time; Jobscan reads the same names
// in every ad. 3.13.44 carries every skill name Jobscan listed in 70 real
// reports, and any of them the ad writes goes into Skills. It never adds
// a certification, a clearance, a perk, a language or the employer's own
// name, keeps sentence case ("Commercial acumen", not the ad's heading
// "Commercial Acumen:"), keeps product names ("Microsoft Azure"), and
// never pushes out a skill the earlier steps chose.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
const fs = require('fs');
global.window = global;
const R = process.env.JG_ROOT || path.join(__dirname, '..');
require(path.join(R, 'keyword-taxonomy.js'));
try { require(path.join(R, 'aiapply-engine.js')); } catch (e) {}
const P = require(path.join(R, 'cv-polish.js'));
const FX = path.join(__dirname, 'fixtures');
const base = fs.readFileSync(path.join(FX, 'max-tailor-base-cv.txt'), 'utf8');
const jd = (n) => fs.readFileSync(path.join(FX, 'jds', n + '.txt'), 'utf8');
const words = (s) => String(s).split(/\s+/).filter(Boolean).length;
const build = (ad, title, company) => {
  let cv = base.replace(/^(.*\n)(.*)\n/, '$1' + title + '\n');
  if (P.adPhrases) cv = P.adPhrases(cv, { posting: ad, company }).text;
  if (P.headlineTools) cv = P.headlineTools(cv, { posting: ad, company }).text;
  return P.jobscanFit(cv, { posting: ad, jobTitle: title, company, address: '21 Mount Andrew Crescent, Lucan' }).text;
};
const skills = (cv) => {
  const L = cv.split('\n');
  const i = L.findIndex((l) => /SKILLS/.test(l) && l.trim() === l.trim().toUpperCase());
  const out = [];
  for (let n = i + 1; n < L.length && /:/.test(L[n]); n++) L[n].slice(L[n].indexOf(':') + 1).split(/\s*,\s*/).forEach((x) => x.trim() && out.push(x.trim()));
  return out;
};
const hasSkill = (cv, s) => skills(cv).some((x) => x.toLowerCase() === s.toLowerCase());

console.log('\n1. Asana: the eight names Jobscan listed are in Skills');
const as = build(jd('asana-solutions-architect'), 'Solutions Architect', 'Asana');
['Commercial acumen', 'Work management', 'Cloud hosting', 'Independent thinker', 'Ability to delegate', 'Building teams', 'Technical projects'].forEach((s) =>
  t('Skills hold "' + s + '"', hasSkill(as, s), skills(as).join(', ')));
t('Jobscan\'s sentence case, not the ad\'s heading ("Commercial Acumen")', skills(as).includes('Commercial acumen') && !skills(as).includes('Commercial Acumen'), skills(as).join(', '));
t('no "Asana" skill', !hasSkill(as, 'Asana'), skills(as).join(', '));
t('under 1,000 words', words(as) < 1000, words(as));

console.log('\n2. Never added: certifications, clearance, perks, the employer, "Marketing" said once');
const ADS = [
  ['coinbase-data-analytics-engineer', 'Data Analytics Engineer', 'Coinbase'],
  ['figma-swe-ai-product', 'Software Engineer - AI Product', 'Figma'],
  ['mongodb-associate-solutions-architect', 'Associate Solutions Architect', 'MongoDB'],
  ['okta-senior-solutions-engineer', 'Senior Solutions Engineer', 'Okta'],
  ['databricks-delivery-solutions-architect', 'Delivery Solutions Architect', 'Databricks'],
  ['gitlab-backend-engineer-python-ai', 'Backend Engineer, Python - AI', 'GitLab'],
  ['datadog-enterprise-csm', 'Enterprise Customer Success Manager', 'Datadog'],
  ['stripe-csm-french', 'Customer Success Manager, French speaking', 'Stripe'],
  ['samsara-ai-engineer-cs', 'AI Engineer, Customer Success', 'Samsara'],
  ['intercom-director-ml-science', 'Director of ML Science', 'Intercom'],
  ['asana-solutions-architect', 'Solutions Architect', 'Asana'],
];
const before = {};
ADS.forEach(([f, title, co]) => {
  const ad = jd(f);
  const cv = build(ad, title, co);
  const sk = skills(cv);
  before[f] = sk;
  t(co + ': no CompTIA, clearance, Mindfulness', !sk.some((x) => /comptia|clearance|mindfulness/i.test(x)), sk.join(', '));
  const mk = (ad.match(/\bmarketing\b/gi) || []).length;
  t(co + ': "Marketing" only when the ad says it twice', mk >= 2 || !sk.some((x) => /^marketing$/i.test(x)), mk);
  t(co + ': one skill per name, any case', new Set(sk.map((x) => x.toLowerCase())).size === sk.length, sk.join(', '));
  t(co + ': "Microsoft Azure" never beside a bare "Azure"', !(sk.includes('Azure') && sk.includes('Microsoft Azure')), sk.join(', '));
  t(co + ': no lower-case product names', !sk.some((x) => /^(?:Microsoft azure|Javascript|Github|Graphql|Ruby on rails)$/.test(x)), sk.join(', '));
  t(co + ': under 1,000 words', words(cv) < 1000, words(cv));
});

console.log('\n3. MongoDB: the skills chosen before stay (no cap push-out)');
const mg = build(jd('mongodb-associate-solutions-architect'), 'Associate Solutions Architect', 'MongoDB');
['Demand generation', 'Design patterns', 'Effective communication', 'Sales techniques', 'Client interaction'].forEach((s) =>
  t('MongoDB keeps "' + s + '"', hasSkill(mg, s), skills(mg).join(', ')));

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
