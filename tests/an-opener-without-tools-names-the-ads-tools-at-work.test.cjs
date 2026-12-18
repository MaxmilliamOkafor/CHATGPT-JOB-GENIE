// AN OPENER WITHOUT TOOLS NAMES THE AD'S TOOLS AT WORK (18 Dec 2026, 3.13.49).
//
// Since 3.13.48 the opener built from the roles carries no default tools.
// Lovable's 916fd94 then writes ", working with <ad tools the bullets prove>"
// into such an opener on the website; the extension left it bare, so the two
// CVs differed and the extension's missed the ad's tools in its first line.
global.window = global;
const R = process.env.JG_ROOT || require('path').join(__dirname, '..');
require(R + '/keyword-taxonomy.js'); require(R + '/aiapply-engine.js'); require(R + '/cv-polish.js');
const fs = require('fs'); const path = require('path');
const FX = path.join(__dirname, 'fixtures');
let pass = 0, fail = 0;
const t = (name, ok, info) => { if (ok) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name + (info ? '\n         >> ' + info : '')); } };
const summary = (cv) => { const L = cv.split('\n'); return L[L.findIndex((l) => /^PROFESSIONAL SUMMARY$/.test(l.trim())) + 1] || ''; };
const ad = (f) => fs.readFileSync(path.join(FX, 'jds', f), 'utf8');
const live = (f) => fs.readFileSync(path.join(FX, 'live-18dec', f), 'utf8');
const fit = (cv, a, jobTitle, company) => global.CvPolish.jobscanFit(cv, { posting: ad(a), jobTitle, company, address: 'Lucan' }).text;

console.log('\nMONZO: AN OPENER WITH NO TOOLS GETS THE AD TOOLS HIS BULLETS PROVE');
{
  const base = live('monzo-cv-from-extension.txt');
  const bare = base.replace(/, working with [^.]+\./, '.');
  t('fixture opener really has no tools', bare !== base && !/working with/.test(summary(bare).split('. ')[0]));
  const s = summary(fit(bare, 'monzo-senior-data-scientist.txt', 'Senior Data Scientist', 'Monzo'));
  t('opener now says "working with SQL and Python"', /^[^.]*years of experience at [^.]*, working with SQL and Python\./.test(s), s.slice(0, 220));
}
console.log('\nTINES: NO AD TOOL AT WORK, THE OPENER STAYS WITHOUT TOOLS');
{
  const s = summary(fit(live('tines-cv-from-extension-3.13.46.txt'), 'tines-csm-ii-emea.txt', 'Customer Success Manager II - EMEA', 'Tines'));
  t('no "working with" in the opener', !/working with/.test(s.split('. ')[0]), s.slice(0, 220));
}
console.log('\nAN OPENER THAT ALREADY NAMES TOOLS IS NOT GIVEN A SECOND LIST');
{
  const s = summary(fit(live('monzo-cv-from-extension.txt'), 'monzo-senior-data-scientist.txt', 'Senior Data Scientist', 'Monzo'));
  t('one "working with" only', (s.match(/working with/g) || []).length === 1, s.slice(0, 220));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
