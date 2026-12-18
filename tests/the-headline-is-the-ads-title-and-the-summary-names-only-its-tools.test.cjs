// THE HEADLINE IS THE AD'S TITLE AND THE SUMMARY NAMES ONLY ITS TOOLS
// (18 Dec 2026, 3.13.48).
//
// From the 18 Dec live run and the website check after Lovable's bb42f83:
// - Tines "Customer Success Manager II - EMEA": the headline lost "- EMEA"
//   (EMEA was treated as a place), and Jobscan reported the job title missing.
//   The summary said "working with Python, SQL and Tableau": the ad names none.
// - Monzo: "working with Data Science, SQL and Python" (a field, not a tool),
//   and the headline read "Senior Data Scientist – SQL & Python" while the
//   website writes the title alone.
// - "Brings experiments and data-driven to the ... role": a hyphenated
//   adjective is no noun.
global.window = global;
const R = process.env.JG_ROOT || require('path').join(__dirname, '..');
require(R + '/keyword-taxonomy.js'); require(R + '/aiapply-engine.js'); require(R + '/cv-polish.js');
const fs = require('fs'); const path = require('path');
const FX = path.join(__dirname, 'fixtures');
let pass = 0, fail = 0;
const t = (name, ok, info) => { if (ok) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name + (info ? '\n         >> ' + info : '')); } };
const run = (cv, ad, jobTitle, company) => global.CvPolish.jobscanFit(cv, { posting: fs.readFileSync(path.join(FX, 'jds', ad), 'utf8'), jobTitle, company, address: '21 Mount Andrew Crescent, Lucan' }).text;
const live = (f) => fs.readFileSync(path.join(FX, 'live-18dec', f), 'utf8');
const summary = (cv) => { const L = cv.split('\n'); return L[L.findIndex((l) => /^PROFESSIONAL SUMMARY$/.test(l.trim())) + 1] || ''; };
const headline = (cv) => cv.split('\n').filter((l) => l.trim())[1].trim();

console.log('\nTINES: THE TERRITORY STAYS IN THE TITLE; NO TOOLS THE AD NEVER NAMES');
{
  const cv = run(live('tines-cv-from-extension-3.13.46.txt'), 'tines-csm-ii-emea.txt', 'Customer Success Manager II - EMEA', 'Tines');
  t('headline is "Customer Success Manager II - EMEA"', headline(cv) === 'Customer Success Manager II - EMEA', headline(cv));
  const s = summary(cv);
  t('summary never says "working with Python, SQL and Tableau"', !/working with Python, SQL and Tableau/.test(s), s.slice(0, 200));
  t('summary names no tool the ad never names', !/\b(?:Tableau|Python)\b/.test(s.split('. ')[0]), s.split('. ')[0]);
  t('summary still opens with title, years and employers', /^[A-Z][^.]* with 9\+ years of experience at Meta, Solim Health, Accenture and Citi\./.test(s), s.slice(0, 160));
  const cv2 = run(live('tines-cv-from-extension.txt'), 'tines-csm-ii-emea.txt', 'Customer Success Manager II - EMEA', 'Tines');
  t('the seeded opener has no default tools either', !/working with Python, SQL and Tableau/.test(summary(cv2)), summary(cv2).slice(0, 200));
}
console.log('\nA CITY OR WORK MODE STILL LEAVES THE TITLE');
{
  const cv = run(live('tines-cv-from-extension-3.13.46.txt').replace('Customer Success Manager II', 'Customer Success Manager II - Dublin'), 'tines-csm-ii-emea.txt', 'Customer Success Manager II - Dublin', 'Tines');
  t('"- Dublin" goes', headline(cv) === 'Customer Success Manager II', headline(cv));
}
console.log('\nMONZO: TOOLS, NOT FIELDS; THE HEADLINE IS THE TITLE ALONE');
{
  const cv = run(live('monzo-cv-from-extension.txt'), 'monzo-senior-data-scientist.txt', 'Senior Data Scientist', 'Monzo');
  t('headline is "Senior Data Scientist" (no "– SQL & Python")', headline(cv) === 'Senior Data Scientist', headline(cv));
  t('never "working with Data Science"', !/working with Data Science/i.test(summary(cv)), summary(cv).slice(0, 200));
  t('still "working with SQL and Python"', /working with SQL and Python\./.test(summary(cv)), summary(cv).slice(0, 200));
}
console.log('\nCONTENTFUL: THE TITLE WITHOUT ITS GENDER TAG AND WITHOUT TOOLS');
{
  const cv = run(live('contentful-cv-from-extension.txt'), 'contentful-demo-engineer.txt', 'Demo Engineer (f/m/d)', 'Contentful');
  t('headline is "Demo Engineer"', headline(cv) === 'Demo Engineer', headline(cv));
}
console.log('\nNO HYPHENATED ADJECTIVE IN "BRINGS"');
{
  const ad = fs.readFileSync(path.join(FX, 'jds', 'monzo-senior-data-scientist.txt'), 'utf8') + '\nWe are data-driven. Data-driven decisions. Be data-driven in everything, data-driven always.\n';
  const cv = global.CvPolish.jobscanFit(live('monzo-cv-from-extension.txt').replace(/data-driven/gi, 'evidence-led'), { posting: ad, jobTitle: 'Senior Data Scientist', company: 'Monzo', address: 'Lucan' }).text;
  t('"Brings" never lists "data-driven"', !/Brings[^.]*data-driven/i.test(summary(cv)), summary(cv));
}
console.log('\nTHE EXTENSION NO LONGER APPENDS TOOLS TO THE HEADLINE');
{
  for (const f of ['content.js', 'popup.js']) {
    const src = fs.readFileSync(path.join(R, f), 'utf8');
    t(f + ' never calls headlineTools', !/CvPolish\.headlineTools\(/.test(src));
  }
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
