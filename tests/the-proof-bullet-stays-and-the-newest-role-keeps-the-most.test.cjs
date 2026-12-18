// THE PROOF BULLET STAYS AND THE NEWEST ROLE KEEPS THE MOST (18 Dec 2026, 3.13.51).
//
// 3.13.50 quoted "acted as technical lead on five pre-sales bids ... to client
// CTOs" in the Vercel and PagerDuty summaries, then the word trim cut that very
// bullet, so the summary claimed work the CV no longer showed. On Asana the
// trim left Meta (newest) 4 bullets and Accenture 6, against Max's rule that
// the newest role keeps the most. The website (92e46b5, 7c7e359) already did
// both; 3.13.51 writes the same whole CV as the website on all nine fixtures.
global.window = global;
const R = process.env.JG_ROOT || require('path').join(__dirname, '..');
require(R + '/keyword-taxonomy.js'); require(R + '/aiapply-engine.js'); require(R + '/cv-polish.js');
const fs = require('fs'); const path = require('path');
const F = path.join(__dirname, '..', 'website', 'tests', 'fixtures');
let pass = 0, fail = 0;
const t = (name, ok, info) => { if (ok) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name + (info ? '\n         >> ' + info : '')); } };
const fit = (input, jd, title, co) => global.CvPolish.jobscanFit(fs.readFileSync(path.join(F, 'live-18dec', input + '.txt'), 'utf8'), { posting: fs.readFileSync(path.join(F, 'jds', jd + '.txt'), 'utf8'), jobTitle: title, company: co, address: '21 Mount Andrew Crescent, Lucan' }).text;
const roleCounts = (cv) => { const out = []; let sec = '', cur = null; cv.split('\n').forEach((l) => { const s = l.trim(); if (/^[A-Z][A-Z &]+$/.test(s)) { sec = s; return; } if (!/EXPERIENCE/.test(sec)) return; const bul = /^\s*[-•*]\s/.test(l); if (!bul && /(?:19|20)\d{2}/.test(s) && s.length < 60) { cur = { n: 0 }; out.push(cur); } else if (bul && cur) cur.n++; }); return out.map((x) => x.n); };
const bulletsOf = (cv) => cv.split('\n').filter((l) => /^\s*[-•*]\s/.test(l)).join('\n');
const cases = [
  ['vercel-input-3.13.50', 'vercel-senior-deal-desk-emea', 'Senior Deal Desk Analyst, EMEA', 'Vercel'],
  ['pagerduty-input-3.13.50', 'pagerduty-principal-csm', 'Principal Customer Success Manager', 'PagerDuty'],
  ['asana-input-3.13.50', 'asana-solutions-architect', 'Solutions Architect', 'Asana'],
  ['stripe-backend-input-3.13.50', 'stripe-backend-core-technology', 'Backend Engineer, Core Technology', 'Stripe'],
  ['anthropic-input-3.13.50', 'anthropic-applied-ai-architect', 'Applied AI Architect, Industries', 'Anthropic'],
  ['tines-cv-from-extension', 'tines-csm-ii-emea', 'Customer Success Manager II - EMEA', 'Tines'],
  ['monzo-cv-from-extension', 'monzo-senior-data-scientist', 'Senior Data Scientist', 'Monzo'],
  ['contentful-cv-from-extension', 'contentful-demo-engineer', 'Demo Engineer (f/m/d)', 'Contentful'],
];
for (const [input, jd, title, co] of cases) {
  const cv = fit(input, jd, title, co);
  const sum = (cv.split('\n')[cv.split('\n').findIndex((l) => /^PROFESSIONAL SUMMARY$/.test(l.trim())) + 1] || '');
  if (/pre-sales bids/.test(sum)) t(co + ': the pre-sales bullet the summary quotes is still in the CV', /^\s*[-•*]\s+Acted as technical lead on (?:5|five) pre-sales bids/m.test(bulletsOf(cv)));
  const n = roleCounts(cv);
  t(co + ': the newest role keeps the most bullets (' + n.join('/') + ')', n.length > 1 && n[0] >= Math.max(...n.slice(1)));
  t(co + ': under 1,000 words', cv.split(/\s+/).filter(Boolean).length <= 1000);
}
// "working with" names tools only: a bare AI, a soft word or a field goes.
{
  const base = fs.readFileSync(path.join(F, 'live-18dec', 'monzo-cv-from-extension.txt'), 'utf8').replace(/, working with [^.]+\./, ', working with AI, Training and Cross-functional.');
  const cv = global.CvPolish.jobscanFit(base, { posting: fs.readFileSync(path.join(F, 'jds', 'monzo-senior-data-scientist.txt'), 'utf8'), jobTitle: 'Senior Data Scientist', company: 'Monzo', address: '21 Mount Andrew Crescent, Lucan' }).text;
  const sum = cv.split('\n')[cv.split('\n').findIndex((l) => /^PROFESSIONAL SUMMARY$/.test(l.trim())) + 1] || '';
  t('working with never names AI, Training or Cross-functional', !/working with [^.]*\b(?:AI|Training|Cross-functional)\b/.test(sum), sum.slice(0, 200));
}
console.log(pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
