// THE SUMMARY AND HEADLINE CLAIM ONLY WHAT THE CV SHOWS (18 Dec 2026, 3.13.52).
//
// Live runs on 5 new ads:
// - GoCardless "Data Science Manager": the keyword step handed back
//   "cross Functional" (no hyphen) and the summary ended "Brings cross
//   Functional to the Data Science Manager role." An adjective is never the
//   noun the Brings sentence names, hyphenated or not.
// - Smartsheet "Customer Success Manager - French Speaking": the headline keeps
//   a spoken-language tag only when the CV's LANGUAGES section lists it.
global.window = global;
const fs = require('fs'); const path = require('path');
const R = process.env.JG_ROOT || path.join(__dirname, '..');
for (const f of ['keyword-taxonomy.js', 'aiapply-engine.js', 'cv-polish.js', 'aiapply-format.js']) require(path.join(R, f));
const C = global.CvPolish;
let pass = 0, fail = 0;
const t = (name, ok) => { if (ok) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name); } };
// (1) The Brings filter, read from the source.
const src = fs.readFileSync(path.join(R, 'cv-polish.js'), 'utf8');
const at = src.indexOf('const all = need().filter(');
const line = src.slice(at, src.indexOf('.map((x) => x.t);', at));
const res = [...line.matchAll(/!\/(\^[^\n]*?\$)\/i\.test\(x\.t\)/g)].map((m) => new RegExp(m[1], 'i'));
const kept = (term) => res.every((re) => !re.test(term));
for (const term of ['cross Functional', 'cross functional', 'Cross-functional', 'data driven', 'customer facing', 'detail oriented'])
  t('"' + term + '" never follows "Brings"', !kept(term));
for (const term of ['payment intelligence', 'machine learning', 'data visualization', 'ML models', 'Customer Success', 'collaboration', 'fintech'])
  t('"' + term + '" can still follow "Brings"', kept(term));
// (2) The headline's language tag.
const cv = fs.readFileSync(path.join(__dirname, 'fixtures', 'live-18dec', 'smartsheet-csm-french-cv-3.13.52.txt'), 'utf8');
const jd = fs.readFileSync(path.join(__dirname, 'fixtures', 'jds', 'smartsheet-csm-french-speaking.txt'), 'utf8');
const head = (c) => C.jobscanFit(c, { posting: jd, jobTitle: 'Customer Success Manager - French Speaking', address: '21 Mount Andrew Crescent, Lucan', company: 'Smartsheet' }).text.split('\n')[1].trim();
t('French on the CV: the headline keeps "- French Speaking"', head(cv) === 'Customer Success Manager - French Speaking');
t('no French on the CV: the headline drops it', head(cv.replace('French (Native), ', '')) === 'Customer Success Manager');
t('no LANGUAGES section: the headline drops it', head(cv.replace(/\nLANGUAGES\n[^\n]*/, '')) === 'Customer Success Manager');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
