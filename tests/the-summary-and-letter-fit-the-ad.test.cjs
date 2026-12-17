// THE SUMMARY AND THE LETTER FIT THE AD (17 Dec 2026, 3.13.43).
//
// Max: "improve them", on the 15 first-scan CVs of 3.13.42. Read side by
// side, every summary said "working with Python, SQL and Tableau" and led
// with the dementia product, whether the job was a Customer Success
// Manager at Stripe or a Data Analytics Engineer at Coinbase; Figma's
// headline carried "(London, United Kingdom)" and Datadog's "- Dublin";
// GitLab's opener read "Backend Engineer and Intermediate Backend
// Engineer"; Skills held "Data modeling" beside "Data Modelling" and
// "Verbal Communication" beside "Written and verbal communication skills";
// "Brings snowflake, dbt" put tools in lower case; and 10 of the 15
// letters ran under 180 words (132 at the shortest).
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const path = require('path');
const fs = require('fs');
global.window = global;
const R = process.env.JG_ROOT || path.join(__dirname, '..');
require(path.join(R, 'keyword-taxonomy.js'));
try { require(path.join(R, 'aiapply-engine.js')); } catch (e) {}
const P = require(path.join(R, 'cv-polish.js'));
const A = require(path.join(R, 'aiapply-format.js'));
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
const summary = (cv) => { const L = cv.split('\n'); const i = L.findIndex((l) => /^PROFESSIONAL SUMMARY$/.test(l.trim())); return L[i + 1] || ''; };
const headline = (cv) => cv.split('\n')[1] || '';
const methods = (cv) => (cv.split('\n').find((l) => /^Methods[^:]*:/.test(l)) || '').replace(/^[^:]*:\s*/, '').split(/\s*,\s*/).filter(Boolean);

const ADS = [
  ['coinbase-data-analytics-engineer', 'Data Analytics Engineer', 'Coinbase'],
  ['figma-swe-ai-product', 'Software Engineer - AI Product (London, United Kingdom)', 'Figma'],
  ['squarespace-senior-swe-business-systems', 'Senior Software Engineer, Business Systems', 'Squarespace'],
  ['airtable-senior-solutions-consultant', 'Senior Solutions Consultant', 'Airtable'],
  ['mongodb-associate-solutions-architect', 'Associate Solutions Architect', 'MongoDB'],
  ['reddit-full-stack-swe-signals', 'Full-Stack Software Engineer, Signals', 'Reddit'],
  ['affirm-ml-engineer-ii', 'Machine Learning Engineer II (ROA + LTV ML)', 'Affirm'],
  ['databricks-delivery-solutions-architect', 'Delivery Solutions Architect', 'Databricks'],
  ['robinhood-swe-trust-safety', 'Software Engineer, Trust & Safety', 'Robinhood'],
  ['okta-senior-solutions-engineer', 'Senior Solutions Engineer, UK&I', 'Okta'],
  ['intercom-director-ml-science', 'Director of ML Science', 'Intercom'],
  ['gitlab-backend-engineer-python-ai', 'Backend Engineer (Python),AI Engineering: Agent Foundations', 'GitLab'],
  ['datadog-enterprise-csm', 'Enterprise Customer Success Manager - Dublin', 'Datadog'],
  ['samsara-ai-engineer-cs', 'AI Engineer, Customer Success', 'Samsara'],
  ['stripe-csm-french', 'Customer Success Manager (French-speaking)', 'Stripe'],
].filter(([f]) => fs.existsSync(path.join(FX, 'jds', f + '.txt')));
const out = {};
for (const [f, title, co] of ADS) {
  const ad = jd(f);
  const cv = build(ad, title, co);
  out[f] = cv;
  const L = A.letter('', { cv, jobTitle: title, company: co, jobDescription: ad }).text;
  t(co + ': the letter runs at least 180 words', words(L) >= 180, words(L) + ' words');
  t(co + ': the letter stays under 260 words', words(L) <= 260, words(L) + ' words');
  // "I also" follows its own employer only.
  const sents = L.replace(/\n+/g, ' ').split(/(?<=\.)\s+/);
  const cos = ['Meta', 'Solim Health', 'Accenture', 'Citi'];
  let last = '', bad = '';
  for (const s of sents) {
    const named = cos.filter((c) => s.includes(c));
    if (/^I also\b/.test(s) && named.length === 0 && !last) bad = s;
    if (named.length) last = named[named.length - 1];
  }
  t(co + ': "I also" never opens the letter\'s proof without an employer before it', !bad, bad);
  const m = methods(cv).map((x) => x.toLowerCase().replace(/elling\b/, 'eling'));
  t(co + ': no skill twice in two spellings', m.length === new Set(m).size, m.filter((x, k) => m.indexOf(x) !== k).join(', '));
  t(co + ': the headline names no place', !/\((?:[^)]*,|[^)]*\b(?:london|remote|dublin)\b)[^)]*\)|\s-\s+Dublin\b/i.test(headline(cv)), headline(cv));
  t(co + ': "Brings" names no tool in lower case', !/Brings [^.]*\b(?:snowflake|dbt|python|tableau|kubernetes)\b/.test(summary(cv)), summary(cv));
  t(co + ': the opener never names one title inside the other', !/\b(\w+ Engineer) and (?:Intermediate|Senior|Junior|Associate|Lead|Staff) \1\b/.test(summary(cv)), summary(cv));
  t(co + ': still 990 words or under', words(cv) <= 990, words(cv));
}
const S = (f) => summary(out[f] || '');
if (out['coinbase-data-analytics-engineer']) {
  t('Coinbase: the summary names Airflow, a tool the ad asks for and his Citi work used', /working with [^.]*Airflow/.test(S('coinbase-data-analytics-engineer')), S('coinbase-data-analytics-engineer'));
  t('Coinbase: no tool after "Brings" (snowflake, dbt stay on Skills)', !/Brings [^.]*(?:snowflake|dbt)/i.test(S('coinbase-data-analytics-engineer')), S('coinbase-data-analytics-engineer'));
}
if (out['stripe-csm-french']) t('Stripe CSM: the summary leads with client work, not the dementia product', !/dementia/.test(S('stripe-csm-french')) && /At (?:Accenture|Citi|Meta),/.test(S('stripe-csm-french')), S('stripe-csm-french'));
if (out['affirm-ml-engineer-ii']) t('Affirm ML: an AI ad keeps the AI and NLP proof', /AI and NLP/.test(S('affirm-ml-engineer-ii')), S('affirm-ml-engineer-ii'));
if (out['gitlab-backend-engineer-python-ai']) t('GitLab: the headline spaces its comma', /\(Python\), AI/.test(headline(out['gitlab-backend-engineer-python-ai'])), headline(out['gitlab-backend-engineer-python-ai']));
if (out['figma-swe-ai-product']) t('Figma: "(London, United Kingdom)" is gone from the headline', !/London/.test(headline(out['figma-swe-ai-product'])), headline(out['figma-swe-ai-product']));
if (out['datadog-enterprise-csm']) t('Datadog: "- Dublin" is gone from the headline and the summary', !/- Dublin/.test(headline(out['datadog-enterprise-csm']) + S('datadog-enterprise-csm')), headline(out['datadog-enterprise-csm']));
// One tense per bullet.
t('"Built and own" reads "Built and owned"', !Object.values(out).some((cv) => /^- Built and own\b/m.test(cv)), 'a bullet mixes tenses');
// Methods: an item held whole inside a longer one goes.
{
  const cv = base.replace(/^(Methods[^:]*:\s*)(.*)$/m, '$1Verbal Communication, Written and verbal communication skills, Data modeling, Data Modelling, $2');
  const ad = jd('stripe-csm-french');
  const r = P.jobscanFit(cv, { posting: ad, jobTitle: 'Customer Success Manager', company: 'Stripe' }).text;
  const m = methods(r);
  t('"Verbal Communication" goes when "Written and verbal communication skills" is there', !m.includes('Verbal Communication') && m.some((x) => /Written and verbal/.test(x)), m.join(', '));
  t('"Data modeling" and "Data Modelling": one stays', m.filter((x) => /^data model/i.test(x)).length === 1, m.join(', '));
}
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
