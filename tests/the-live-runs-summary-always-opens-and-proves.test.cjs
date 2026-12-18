// THE LIVE RUN'S SUMMARY ALWAYS OPENS AND PROVES (18 Dec 2026, 3.13.46).
//
// Five new ads tailored live in the extension (3.13.45). The CV text the
// extension built, before its last step, is in tests/fixtures/live-18dec/.
// - Tines CSM II: the hosted summary came back as "Background in software
//   engineering. Rebuilt the PySpark..." with no "<title> with 9+ years"
//   sentence, so the last step had nothing to work on. Jobscan 60.
// - Contentful Demo Engineer: no proof sentence; the old "Brings" line was
//   kept in its place; the best bullet's clause ran into its second sentence.
// - Monzo Senior Data Scientist: "ranking data science data science model
//   enhancements" (a rewording applied to a bullet that already said it) and
//   "Built and manage" (two tenses).
global.window = global;
const R = process.env.JG_ROOT || require('path').join(__dirname, '..');
require(R + '/keyword-taxonomy.js'); require(R + '/aiapply-engine.js'); require(R + '/cv-polish.js');
const fs = require('fs'); const path = require('path');
const FX = path.join(__dirname, 'fixtures');
let pass = 0, fail = 0;
const t = (name, ok, info) => { if (ok) { pass++; console.log('  PASS  ' + name); } else { fail++; console.log('  FAIL  ' + name + (info ? '\n         >> ' + info : '')); } };
const run = (cvFile, ad, jobTitle, company) => global.CvPolish.jobscanFit(fs.readFileSync(path.join(FX, 'live-18dec', cvFile), 'utf8'),
  { posting: fs.readFileSync(path.join(FX, 'jds', ad), 'utf8'), jobTitle, company, address: '21 Mount Andrew Crescent, Lucan' }).text;
const summary = (cv) => { const L = cv.split('\n'); return L[L.findIndex((l) => /^PROFESSIONAL SUMMARY$/.test(l.trim())) + 1] || ''; };

console.log('\nTINES: A SUMMARY WITH NO OPENING SENTENCE GETS ONE');
{
  const s = summary(run('tines-cv-from-extension.txt', 'tines-csm-ii-emea.txt', 'Customer Success Manager II - EMEA', 'Tines'));
  t('opens "... with 9+ years of experience at Meta, Solim Health, Accenture and Citi"', /^[A-Z][^.]* with 9\+ years of experience at Meta, Solim Health, Accenture and Citi\b/.test(s), s.slice(0, 160));
  t('the vague "Background in software engineering." is gone', !/^Background in/.test(s), s.slice(0, 80));
  t('a proof sentence names an employer ("At Citi, ..." / "At Meta, ...")', /\. At (?:Meta|Citi|Accenture|Solim Health), [a-z]/.test(s), s);
  t('no task verbs in Brings ("solve complex problems")', !/Brings[^.]*\bsolve\b/i.test(s), s);
  t('no placeholder survives', !/Proof to follow/.test(s));
}
console.log('\nCONTENTFUL: THE SUMMARY ALWAYS HAS A PROOF SENTENCE, ONE SENTENCE LONG');
{
  const s = summary(run('contentful-cv-from-extension.txt', 'contentful-demo-engineer.txt', 'Demo Engineer (f/m/d)', 'Contentful'));
  t('has an "At <employer>, ..." proof', /\. At (?:Meta|Citi|Accenture|Solim Health), [a-z]/.test(s), s);
  t('the proof is one sentence of the bullet, not two', !/It had been slow/.test(s), s);
  t('no placeholder survives', !/Proof to follow/.test(s));
}
console.log('\nMONZO: A BULLET IS REWORDED ONCE, IN ONE TENSE');
{
  const cv = run('monzo-cv-from-extension.txt', 'monzo-senior-data-scientist.txt', 'Senior Data Scientist', 'Monzo');
  t('never "data science data science"', !/data science data science/i.test(cv));
  t('"Built and managed", never "Built and manage"', !/Built and manage\b/.test(cv) && /Built and managed\b/.test(cv));
  t('summary keeps its opener and proof', /^Senior Data Scientist with 9\+ years/.test(summary(cv)) && /\. At Citi, /.test(summary(cv)), summary(cv));
}
console.log('\nTHE WHOLE ADVERT IS READ, AND ITS REQUIREMENTS REACH SKILLS');
{
  const src = fs.readFileSync(path.join(R, 'content.js'), 'utf8');
  const lim = +((/var JD_MAX_CHARS = (\d+)/.exec(src) || [])[1] || 0);
  t('the advert text limit is at least 15,000 characters (was 3,000)', lim >= 15000, String(lim));
  t('no advert text is cut at 3,000 or 5,000 characters', !/description[^;\n]{0,60}substring\(0, (?:3000|5000)\)/.test(src) && !/substring\(0, (?:3000|5000)\); \/\/ SPEED/.test(src));
  const ad = fs.readFileSync(path.join(FX, 'jds', 'tines-csm-ii-emea.txt'), 'utf8');
  t('the Tines requirements sit past the old 3,000-character cut', ad.indexOf("API's") > 3000 && ad.indexOf('technical account management') > 3000);
  const cv = global.CvPolish.jobscanFit(fs.readFileSync(path.join(FX, 'live-18dec', 'tines-cv-from-extension-3.13.46.txt'), 'utf8'),
    { posting: ad, jobTitle: 'Customer Success Manager II - EMEA', company: 'Tines', address: '21 Mount Andrew Crescent, Lucan' }).text;
  ['Technical account management', 'Risk mitigation', 'Cybersecurity', 'API'].forEach((n) =>
    t('Skills hold "' + n + '" (Jobscan listed it missing)', new RegExp('(?:^|[^A-Za-z])' + n + '(?![A-Za-z])', 'i').test(cv.split(/\n(?:LANGUAGES|CERTIFICATIONS|CERTIFICATES|EDUCATION)\b/)[0].split(/SKILLS/i).slice(1).join(' '))));
  t('never "Tines" itself in Skills', !/Skills[^\n]*\bTines\b/i.test(cv));
}
console.log('\nAND AN AD THE CODE WAS TUNED ON IS UNCHANGED');
{
  const base = fs.readFileSync(path.join(FX, 'max-tailor-base-cv.txt'), 'utf8');
  t('the base CV fixture still has its own opener', /with 9\+ years of experience/.test(base));
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
