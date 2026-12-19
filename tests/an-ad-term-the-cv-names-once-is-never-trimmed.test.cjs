// AN AD TERM THE CV NAMES ONCE IS NEVER TRIMMED, AND "BRINGS" NAMES NOUNS (18 Dec 2026, 3.13.52).
//
// 3.13.51 kept more Meta bullets (newest role keeps the most) and so cut the
// Prometheus/Grafana/Datadog bullet on Samsara's "AI Engineer, Customer
// Success" ad: the CV lost "Monitoring", which the ad asks for (39 -> 38 of
// 44 terms). A bullet holding the CV's only mention of an ad term now goes
// last. The summary's "Brings ..." sentence also read "Brings leadership,
// prioritize and ownership" (OpenAI) and "Brings GTM" (Vercel): verbs are
// dropped and GTM reads "go-to-market (GTM) experience". Dataiku's opener read
// "Fullstack Software Engineer and Fullstack Engineer" (one role, two spellings),
// and "Brings ... to the Customer Success Manager - French Speaking role" kept
// the ad's tag: the opener takes the body's spelling, the role drops the tag.
global.window = global;
const R = process.env.JG_ROOT || require('path').join(__dirname, '..');
require(R + '/keyword-taxonomy.js'); require(R + '/aiapply-engine.js'); require(R + '/cv-polish.js');
const fs = require('fs'); const path = require('path');
const F = path.join(__dirname, '..', 'website', 'tests', 'fixtures');
let pass = 0, fail = 0;
const t = (name, ok, info) => { if (ok) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name + (info ? '\n         >> ' + info : '')); } };
const rd = (p) => fs.readFileSync(path.join(F, p), 'utf8');
const fit = (input, jd, title, co) => global.CvPolish.jobscanFit(rd('live-18dec/' + input + '.txt'), { posting: rd('jds/' + jd + '.txt'), jobTitle: title, company: co, address: '21 Mount Andrew Crescent, Lucan' }).text;
const summary = (cv) => { const L = cv.split('\n'); return L[L.findIndex((l) => /^PROFESSIONAL SUMMARY$/.test(l.trim())) + 1] || ''; };
const roleCounts = (cv) => { const out = []; let sec = '', cur = null; cv.split('\n').forEach((l) => { const s = l.trim(); if (/^[A-Z][A-Z &]+$/.test(s)) { sec = s; return; } if (!/EXPERIENCE/.test(sec)) return; const bul = /^\s*[-•*]\s/.test(l); if (!bul && /(?:19|20)\d{2}/.test(s) && s.length < 60) { cur = { n: 0 }; out.push(cur); } else if (bul && cur) cur.n++; }); return out.map((x) => x.n); };
const cases = [
  ['samsara-ai-cs-input-3.13.52', 'samsara-ai-engineer-customer-success', 'AI Engineer, Customer Success', 'Samsara', 'samsara-ai-cs'],
  ['openai-architect-input-3.13.52', 'openai-applied-ai-architect-digital-natives', 'Applied AI Architect, Digital Natives', 'OpenAI', 'openai-architect'],
  ['vercel-input-3.13.50', 'vercel-senior-deal-desk-emea', 'Senior Deal Desk Analyst, EMEA', 'Vercel', 'vercel'],
  ['dataiku-fullstack-input-3.13.52', 'dataiku-fullstack-software-engineer', 'Fullstack Software Engineer - Core Engineering', 'Dataiku', 'dataiku-fullstack'],
  ['tines-cv-from-extension', 'tines-csm-ii-emea', 'Customer Success Manager II - EMEA', 'Tines', 'tines'],
];
for (const [input, jd, title, co, exp] of cases) {
  const cv = fit(input, jd, title, co);
  // 3.13.58: the Brings sentence names where he did it; unchanged cases keep 3.13.53.
  // 3.13.59 (Terzo): only jobs' bullets back "working with"; the employer's pitch and EEO lines add no skills.
  const ver = ['3.13.59', '3.13.58'].find((v) => fs.existsSync(path.join(F, 'live-18dec/' + exp + '-expected-' + v + '.txt'))) || '3.13.53';
  const want = rd('live-18dec/' + exp + '-expected-' + ver + '.txt');
  t(co + ': the whole CV equals ' + exp + '-expected-' + ver + '.txt', cv === want, cv.split('\n').find((l, n) => l !== want.split('\n')[n]));
  const s = summary(cv);
  const b = (/Brings ([^.]+) to the /.exec(s) || [])[1] || '';
  t(co + ': "Brings" names no verb (' + b + ')', !/\b(?:prioriti[sz]e|troubleshoot|educate|resolve|negotiate)\b/i.test(b));
  t(co + ': "Brings" never names a bare GTM or go-to-market', !/(?:^|, | and )(?:GTM|go-to-market)(?=,| and |$)/i.test(b));
  const n = roleCounts(cv);
  t(co + ': the newest role keeps the most bullets (' + n.join('/') + ')', n[0] >= Math.max(...n.slice(1)));
  t(co + ': under 1,000 words', cv.split(/\s+/).filter(Boolean).length <= 1000);
}
{
  const cv = fit('samsara-ai-cs-input-3.13.52', 'samsara-ai-engineer-customer-success', 'AI Engineer, Customer Success', 'Samsara');
  t('Samsara: the monitoring bullet (the CV\'s only "monitoring") survives the trim', /^\s*[-•*]\s+Set up monitoring and alerting in Prometheus/m.test(cv));
  t('Samsara: "monitoring" is on the CV', /\bmonitoring\b/i.test(cv));
}
{
  const cv = fit('vercel-input-3.13.50', 'vercel-senior-deal-desk-emea', 'Senior Deal Desk Analyst, EMEA', 'Vercel');
  // 3.13.53: "Brings" names only what the experience shows. Max's roles never
  // say go-to-market, so the sentence no longer claims it (Skills still lists GTM).
  t('Vercel: "Brings" claims no go-to-market the experience never shows', !/Brings[^.]*(?:go-to-market|GTM)/i.test(summary(cv)));
  t('Vercel: Skills still lists GTM', /\bGTM\b/.test(cv.split(/\nSKILLS|\nTECHNICAL SKILLS/i).slice(1).join('')) || /\bGTM\b/.test(cv));
}
{
  // One role in two spellings is one role, and "Brings ... to the <role> role" drops the team or region tag.
  const cv = fit('dataiku-fullstack-input-3.13.52', 'dataiku-fullstack-software-engineer', 'Fullstack Software Engineer - Core Engineering', 'Dataiku');
  const s = summary(cv);
  t('Dataiku: the opener never names the role twice (' + s.split(' with ')[0] + ')', !/Fullstack Software Engineer and Fullstack Engineer/.test(s) && /^Fullstack Engineer with /.test(s));
  t('Dataiku: "to the Fullstack Software Engineer role"', /to the Fullstack Software Engineer role\./.test(s));
  const ti = summary(fit('tines-cv-from-extension', 'tines-csm-ii-emea', 'Customer Success Manager II - EMEA', 'Tines'));
  // 3.13.58: no bullet shows customer success work, so no "Brings" sentence;
  // when one is written it names the role without its territory.
  t('Tines: never "the Customer Success Manager II - EMEA role", never an unbacked "Brings Customer Success"', !/EMEA role/.test(ti) && !/Brings Customer Success/.test(ti), ti);
  t('Tines: the headline still holds the full title', /^Customer Success Manager II - EMEA$/m.test(fit('tines-cv-from-extension', 'tines-csm-ii-emea', 'Customer Success Manager II - EMEA', 'Tines')));
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
