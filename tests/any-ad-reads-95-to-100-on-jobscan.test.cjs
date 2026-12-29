// 95-100% ON JOBSCAN FOR ANY AD (17 Dec 2026).
//
// Max: "I want everytime 95 - 100% always for Jobscan". With the ad's hard
// and soft skills already on Skills, what kept CVs at 74-86% was how Jobscan
// reads the rest. Max then chose: the ad's words as often as the ad uses
// them (summary and bullets), the summary title and the length as I
// recommend. jobscanFit therefore:
//  - opens the summary with the ad's title when one of his roles backs it
//    (Data Analyst, Solutions Engineer...), else with the closest role he
//    held ("Customer-facing Solutions Architect...") - never a job he never did;
//  - rewords bullets honestly so the ad's main words appear about as often
//    as in the ad (machine learning work is AI work), no new bullet, no
//    new number;
//  - stays under 1,000 words by dropping the bullets that say least about
//    the ad, oldest role first; every role keeps bullets, Projects stays;
//  - adds the town from the profile address (Jobscan's address check
//    failed "Dublin, Ireland" and passed "Lucan, Co. Dublin, Ireland");
//  - never leaves "a AI".
// Jobscan on 8 fresh ads with this build: Samsara Sr Data Engineer 100,
// GitLab Data Scientist 86->100, Stripe Backend 95->100, Intercom Principal
// PM 86->100, Intercom Director Solutions Engineering 79->100, Intercom CSM
// 74->100, Intercom ML Scientist 100, Stripe Insights & Analytics 55->100.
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
const cv = fs.readFileSync(path.join(FX, 'abbyy-live-cv.txt'), 'utf8');
const words = (s) => s.split(/\s+/).filter(Boolean).length;
const count = (s, re) => (s.match(re) || []).length;
const bullets = (s) => s.split('\n').filter((l) => /^\s*[-•]\s+/.test(l));

t('jobscanFit is exported', typeof P.jobscanFit === 'function', typeof P.jobscanFit);
const fit = (ad, title) => (typeof P.jobscanFit === 'function' ? P.jobscanFit(cv, { posting: ad, jobTitle: title, company: 'Acme', address: '21 Mount Andrew Crescent, Lucan' }) : { text: cv, changes: [] });

// A customer success ad: a job he never held, AI named over and over.
const csAd = ['Customer Success Manager, Scale',
  'We are an AI-first customer service company. You will drive AI adoption across our customer base.',
  'Help customers succeed with AI: run AI onboarding, AI playbooks and AI health checks for SaaS customers.',
  'Work in close collaboration with Sales, Support and Product; collaboration is how we win.',
  'Use data and analytics to find risk early, share analytics with customers, and present AI results.',
  'You bring 4+ years in Customer Success, a love of AI, strong collaboration and written communication.',
  'Customer Success here means outcomes: AI resolution rates, AI adoption and renewals. AI is the product.'].join('\n');
const cs = fit(csAd, 'Customer Success Manager, Scale');
const csSum = (cs.text.split('\n').find((l, n, a) => n > 0 && /^PROFESSIONAL SUMMARY$/.test(a[n - 1].trim())) || '');
t('a job he never held does not open the summary', !/^Customer Success Manager with/i.test(csSum), csSum.slice(0, 80));
t('the summary opens with the closest role he held', /^Customer-facing Solutions Architect/.test(csSum), csSum.slice(0, 80));
t('the summary keeps his years', /9\+ years/.test(csSum), csSum.slice(0, 120));
t('"AI" appears more often than in the base CV', count(cs.text, /\bAI\b/g) > count(cv, /\bAI\b/g), count(cs.text, /\bAI\b/g) + ' vs ' + count(cv, /\bAI\b/g));
t('collaboration appears more often', count(cs.text, /collaborat/gi) > count(cv, /collaborat/gi), count(cs.text, /collaborat/gi));
t('under 1,000 words', words(cs.text) < 1000, words(cs.text));
t('never "a AI"', !/\b[Aa] AI\b/.test(cs.text), (cs.text.match(/.{20}\b[Aa] AI\b.{20}/) || [''])[0]);
t('the address stays the city, never the postal town (Max, 29 Dec 2026)', ((h) => /Dublin, Ireland/.test(h) && !/Lucan/.test(h))(cs.text.split('\n').slice(0, 4).join(' ')), cs.text.split('\n').slice(2, 3)[0]);
t('Projects stays', /\nPROJECTS\n/.test(cs.text), 'no PROJECTS');
t('Education stays', /\nEDUCATION\n/.test(cs.text), 'no EDUCATION');

// Every role keeps bullets; no new bullet; no new number.
const roleBullets = (s) => {
  const out = []; let cur = null; let inExp = false;
  s.split('\n').forEach((l) => {
    if (/^PROFESSIONAL EXPERIENCE$/.test(l.trim())) { inExp = true; return; }
    if (inExp && /^[A-Z][A-Z &]{3,}$/.test(l.trim())) inExp = false;
    if (!inExp) return;
    if (/^\S.*\t/.test(l)) { cur = { role: l.split('\t')[0], n: 0 }; out.push(cur); }
    else if (cur && /^\s*[-•]\s+/.test(l)) cur.n++;
  });
  return out;
};
const before = roleBullets(cv), after = roleBullets(cs.text);
t('every role is still there', after.length === before.length, after.length + ' vs ' + before.length);
t('every role keeps at least one bullet', after.every((r) => r.n >= 1), JSON.stringify(after));
t('the newest role keeps the most bullets', after.length && after[0].n >= Math.max(...after.map((r) => r.n)), JSON.stringify(after));
// A reworded bullet keeps most of its words ("Worked with" -> "Collaborated with").
const ws = (l) => l.toLowerCase().replace(/[^a-z ]+/g, ' ').split(/\s+/).filter((w) => w.length > 3);
const old = bullets(cv).map((l) => new Set(ws(l)));
const newB = bullets(cs.text).filter((l) => { const w = ws(l); return !old.some((o) => w.filter((x) => o.has(x)).length >= 0.7 * w.length); });
t('no new bullet', newB.length === 0, newB.slice(0, 2).join(' | '));
const nums = (s) => new Set((s.match(/\d[\d,.]*\+?%?/g) || []).map((x) => x.replace(/[.,]$/, '')));
const bn = nums(cv);
// A number word written as a numeral ("two" -> "2") is the same fact (17 Dec 2026).
const NW = { two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12', fifteen: '15', twenty: '20', thirty: '30', forty: '40', fifty: '50' };
(cv.toLowerCase().match(/\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty)\b/g) || []).forEach((w) => { bn.add(NW[w]); bn.add(NW[w] + '.5'); });
const extra = [...nums(cs.text)].filter((x) => !bn.has(x));
t('no new number', extra.length === 0, extra.join(', '));

// A data analyst ad: a role he held opens the summary.
const daAd = ['Data Analyst', 'Join our analytics team as a Data Analyst.',
  'You will build dashboards, run data analysis in SQL and Python, and own analytics for finance.',
  'Strong data analysis and statistics; experience with Tableau or Power BI; data quality mindset.',
  'Analytics is core: you will partner on analytics with product, run A/B tests and present data analysis.',
  'Excellent written and verbal communication skills and collaboration with stakeholders.'].join('\n');
const da = fit(daAd, 'Data Analyst');
const daSum = (da.text.split('\n').find((l, n, a) => n > 0 && /^PROFESSIONAL SUMMARY$/.test(a[n - 1].trim())) || '');
t('a role he held opens the summary with the ad\'s title', /^Data Analyst with 9\+ years/.test(daSum), daSum.slice(0, 80));
t('data analyst CV under 1,000 words', words(da.text) < 1000, words(da.text));
t('no keyword list longer than five in the summary', !/Brings (?:[^,.]+, ){5,}/.test(daSum), daSum);

// A short or empty ad changes nothing.
t('no ad, no change', P.jobscanFit ? P.jobscanFit(cv, { posting: '' }).text === cv : false, 'changed');
t('a CV under 1,000 words is not cut for length alone', (() => {
  if (!P.jobscanFit) return false;
  const small = fs.readFileSync(path.join(FX, 'dell-live-cv.txt'), 'utf8');
  return bullets(P.jobscanFit(small, { posting: daAd, jobTitle: 'Data Analyst' }).text).length === bullets(small).length;
})(), 'bullets dropped');

console.log(`\n  ${PASS} passed, ${FAIL} failed`);
process.exitCode = FAIL ? 1 : 0;
