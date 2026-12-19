// THE LAST STEP GIVES THE SAME CV HOWEVER MANY TIMES IT RUNS (18 Dec 2026, 3.13.53).
//
// The hosted service runs the Jobscan step, and the popup and the page run it
// again. Each pass raised a count the last had settled and rebuilt "Brings
// ..." from different words: the live Dataiku CV went from "Brings
// collaboration" to "Brings AI applications, APIs and recruitment" on a second
// run, and something else on a third. 44 of 46 test ads changed on a second
// run. It now runs to its own fixed point, and "Brings" names only what his
// roles show (the ad's extra skills stay on the Skills rows, 17 Dec rule).
global.window = global;
const fs = require('fs'); const path = require('path');
const R = process.env.JG_ROOT || path.join(__dirname, '..');
for (const f of ['keyword-taxonomy.js', 'aiapply-engine.js', 'cv-polish.js', 'aiapply-format.js']) require(path.join(R, f));
const C = global.CvPolish;
let pass = 0, fail = 0;
const t = (name, ok) => { if (ok) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name); } };
const fx = path.join(__dirname, 'fixtures');
const cases = [
  ['dataiku-genai-engine-cv-3.13.52.txt', 'dataiku-genai-engineer.txt', 'GenAI Engineer', 'Dataiku'],
  ['dataiku-fullstack-cv-3.13.52.txt', 'dataiku-fullstack-software-engineer.txt', 'Fullstack Software Engineer - Core Engineering', 'Dataiku'],
  ['gocardless-dsm-cv-3.13.52.txt', 'gocardless-data-science-manager.txt', 'Data Science Manager', 'GoCardless'],
  ['algolia-se-cv-3.13.52.txt', 'algolia-solutions-engineer.txt', 'Solutions Engineer', 'Algolia'],
  ['smartsheet-csm-french-cv-3.13.52.txt', 'smartsheet-csm-french-speaking.txt', 'Customer Success Manager - French Speaking', 'Smartsheet'],
  ['dataiku-genai-engine-cv-3.13.52.txt', 'stripe-backend-core-technology.txt', 'Backend Engineer, Core Technology', 'Stripe'],
  ['tines-cv-from-extension.txt', 'tines-csm-ii-emea.txt', 'Customer Success Manager II - EMEA', 'Tines'],
  ['monzo-cv-from-extension.txt', 'monzo-senior-data-scientist.txt', 'Senior Data Scientist', 'Monzo'],
  ['contentful-cv-from-extension.txt', 'contentful-demo-engineer.txt', 'Demo Engineer', 'Contentful'],
];
// 3.13.58: "Brings <words> experience from <employers>[ to the <title> role]."
const bringsOf = (cv) => ((cv.match(/Brings ([^\n.]*?)(?: experience from [^\n.]*?)?(?: to the [^\n]*? role)?\./) || [])[1] || '');
const bodyOf = (cv) => {
  const L = cv.split('\n'); let sec = ''; const out = [];
  for (const l of L) { if (/^[A-Z][A-Z &/-]{3,}$/.test(l.trim())) { sec = l.trim(); continue; } if (!/SKILLS|SUMMARY|PROFILE|LANGUAGES|CERTIFICATIONS/.test(sec)) out.push(l); }
  return out.join('\n').toLowerCase();
};
const WAYS = /^(?:collaboration|ownership|leadership|coaching|mentoring|mentorship|communication|creativity|problem solving|teamwork|customer success)$/i;
for (const [cvF, jdF, title, co] of cases) {
  const cv = fs.readFileSync(path.join(fx, 'live-18dec', cvF), 'utf8');
  const jd = fs.readFileSync(path.join(fx, 'jds', jdF), 'utf8');
  const o = { posting: jd, jobTitle: title, company: co, address: '21 Mount Andrew Crescent, Lucan' };
  const a = C.jobscanFit(cv, o).text; const b = C.jobscanFit(a, o).text; const c = C.jobscanFit(b, o).text;
  t(co + ' ' + title + ': a second run changes nothing', a === b);
  t(co + ' ' + title + ': nor a third', b === c);
  const words = bringsOf(a).replace(/ and /g, ', ').split(/\s*,\s*/).filter(Boolean);
  const body = bodyOf(a);
  t(co + ' ' + title + ': "Brings" names only what his roles show (' + (bringsOf(a) || 'none') + ')',
    words.every((w) => WAYS.test(w) || /go-to-market \(GTM\) experience/i.test(w) || body.includes(w.toLowerCase())));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
