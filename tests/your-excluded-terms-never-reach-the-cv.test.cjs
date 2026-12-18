// YOUR EXCLUDED TERMS NEVER REACH THE CV (18 Dec 2026, 3.13.53).
//
// Max excluded "Hiring" on the website (Settings > Excluded terms), which
// covers Recruiting, Recruitment and Talent Acquisition. Four of the five
// live CVs of 18 Dec (Dataiku x2, GoCardless, Algolia) still carried
// "Recruitment" on the Skills rows, taken from the ads' equal-opportunity
// text, and a second run named it in the summary ("Brings AI applications,
// APIs and recruitment"). The last step never asked for the exclusions, and
// the page's auto-tailoring never loaded them.
global.window = global;
const fs = require('fs'); const path = require('path');
const R = process.env.JG_ROOT || path.join(__dirname, '..');
for (const f of ['keyword-taxonomy.js', 'aiapply-engine.js', 'cv-polish.js', 'aiapply-format.js']) require(path.join(R, f));
const C = global.CvPolish;
let pass = 0, fail = 0;
const t = (name, ok) => { if (ok) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name); } };
const fx = path.join(__dirname, 'fixtures');
const HIRING = [{ id: 'hiring', term: 'Hiring', covers: ['Hiring', 'Recruiting', 'Recruitment', 'Talent Acquisition'], at: '2026-09-16T00:00:00Z' }];
const cases = [
  ['dataiku-genai-engine-cv-3.13.52.txt', 'dataiku-genai-engineer.txt', 'GenAI Engineer', 'Dataiku'],
  ['dataiku-fullstack-cv-3.13.52.txt', 'dataiku-fullstack-software-engineer.txt', 'Fullstack Software Engineer - Core Engineering', 'Dataiku'],
  ['gocardless-dsm-cv-3.13.52.txt', 'gocardless-data-science-manager.txt', 'Data Science Manager', 'GoCardless'],
  ['algolia-se-cv-3.13.52.txt', 'algolia-solutions-engineer.txt', 'Solutions Engineer', 'Algolia'],
];
for (const [cvF, jdF, title, co] of cases) {
  const cv = fs.readFileSync(path.join(fx, 'live-18dec', cvF), 'utf8');
  const jd = fs.readFileSync(path.join(fx, 'jds', jdF), 'utf8');
  const o = { posting: jd, jobTitle: title, company: co, address: '21 Mount Andrew Crescent, Lucan', excluded: HIRING };
  const once = C.jobscanFit(cv, o).text;
  const twice = C.jobscanFit(once, o).text;
  t(co + ' ' + title + ': no "Recruitment" left on the CV', !/recruit/i.test(once));
  t(co + ' ' + title + ': nor after a second run', !/recruit/i.test(twice));
  const skillsOf = (x) => { const L = x.split('\n'); const at = L.findIndex((l) => /^(?:TECHNICAL SKILLS|SKILLS)$/.test(l.trim())); let n = 0; for (let k = at + 1; at >= 0 && k < L.length && !/^[A-Z][A-Z &/-]{3,}$/.test(L[k].trim()); k++) n += (L[k].match(/,/g) || []).length; return n; };
  t(co + ' ' + title + ': the rest of the Skills rows stay', skillsOf(once) >= skillsOf(cv) - 1);
}
// Without exclusions nothing is taken away: the same CV keeps its own words.
{
  const cv = fs.readFileSync(path.join(fx, 'live-18dec', 'algolia-se-cv-3.13.52.txt'), 'utf8');
  const jd = fs.readFileSync(path.join(fx, 'jds', 'algolia-solutions-engineer.txt'), 'utf8');
  const out = C.jobscanFit(cv, { posting: jd, jobTitle: 'Solutions Engineer', company: 'Algolia', address: '21 Mount Andrew Crescent, Lucan' }).text;
  t('no exclusions: "Recruitment" on his Skills row is not removed', /Recruitment/.test(out));
}
// The extension's own store is asked when no list is passed.
{
  const store = global.KeywordExclusions;
  global.KeywordExclusions = { isExcluded: (x) => /^(?:recruitment|recruiting|hiring)$/i.test(String(x).trim()) };
  const cv = fs.readFileSync(path.join(fx, 'live-18dec', 'gocardless-dsm-cv-3.13.52.txt'), 'utf8');
  const jd = fs.readFileSync(path.join(fx, 'jds', 'gocardless-data-science-manager.txt'), 'utf8');
  const out = C.jobscanFit(cv, { posting: jd, jobTitle: 'Data Science Manager', company: 'GoCardless', address: '21 Mount Andrew Crescent, Lucan' }).text;
  t('the extension\'s exclusion store is honoured too', !/recruit/i.test(out));
  global.KeywordExclusions = store;
}
// Every place that runs the last step hands it the exclusions.
const content = fs.readFileSync(path.join(R, 'content.js'), 'utf8');
const popup = fs.readFileSync(path.join(R, 'popup.js'), 'utf8');
t('the page loads the exclusions before the last step', /KeywordExclusions\.load\(\{ force: true \}\);[\s\S]{0,400}CvPolish\.jobscanFit\(cvTextOut, \{[^}]*excluded:/.test(content));
t('the popup hands them over on both paths', (popup.match(/CvPolish\.jobscanFit\(g\.cv, \{[^}]*excluded: Array\.isArray\(p[f]?\.excluded_keywords\)/g) || []).length === 2);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
