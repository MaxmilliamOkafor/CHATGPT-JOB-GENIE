// THE SUMMARY NAMES THE JOB'S OWN WORK, NOT ITS HIRING AI (18 Dec 2026, 3.13.45).
//
// Toast's Backend Software Engineer II ad (Dublin, Kotlin/Java/AWS) says
// "AI" eight times, but only about Toast's own AI use: "How Toast Uses AI
// in its Hiring Process", "AI at Toast", "use AI tooling in your daily
// work". 3.13.44 read it as an AI job: the summary kept the dementia AI
// proof and, with only AWS in his bullets, fell back to "working with
// Python, SQL and Tableau", three tools the ad never names. Now:
// - lines about the employer's AI use or AI tooling do not make an AI job;
// - the proof is the bullet closest to the ad's own work (Meta backend);
// - one ad tool his bullets prove beats three the ad never names, and a
//   tool only the Skills rows show (put there for the ad) is never named;
// - "Brings" never lists a hyphenated adjective ("cross-functional").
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
const base = fs.readFileSync(path.join(FX, 'max-tailor-base-cv.txt'), 'utf8');
const jd = (n) => fs.readFileSync(path.join(FX, 'jds', n + '.txt'), 'utf8');
const build = (ad, title, company) => {
  let cv = base.replace(/^(.*\n)(.*)\n/, '$1' + title + '\n');
  if (P.adPhrases) cv = P.adPhrases(cv, { posting: ad, company }).text;
  if (P.headlineTools) cv = P.headlineTools(cv, { posting: ad, company }).text;
  return P.jobscanFit(cv, { posting: ad, jobTitle: title, company, address: '21 Mount Andrew Crescent, Lucan' }).text;
};
const summary = (cv) => cv.split('\n').find((l) => /years? of experience/.test(l)) || '';

console.log('\nA BACKEND AD THAT TALKS ABOUT ITS HIRING AI');
{
  const s = summary(build(jd('toast-backend-swe-funds-management'), 'Backend Software Engineer II, Funds Management', 'Toast'));
  t('  the proof is not the dementia AI work', !/dementia/i.test(s), s);
  t('  the proof is backend work', /backend services/i.test(s), s);
  t('  "working with" names no tool the ad never names', !/Python, SQL and Tableau/.test(s), s);
  t('  "working with" names AWS, the ad tool his bullets show', /working with AWS\b/.test(s), s);
  t('  never a tool he does not hold (Kotlin, DynamoDB)', !/Kotlin|DynamoDB/.test(s), s);
}

console.log('\nAN AI AD STILL LEADS WITH THE AI WORK');
{
  const s = summary(build(jd('openai-applied-ai-architect'), 'Applied AI Architect', 'OpenAI'));
  t('  the dementia AI and NLP proof stays', /dementia|AI and NLP/i.test(s), s);
}

console.log('\nBRINGS LISTS NOUNS ONLY');
{
  for (const [f, title, co] of [['asana-solutions-architect', 'Solutions Architect', 'Asana'], ['toast-backend-swe-funds-management', 'Backend Software Engineer II, Funds Management', 'Toast']]) {
    const s = summary(build(jd(f), title, co));
    const b = (/Brings ([^.]*) to the/.exec(s) || [])[1] || '';
    t('  ' + co + ': no hyphenated adjective in "Brings"', !/\b[a-z]+-(?:functional|facing|oriented|driven)\b/i.test(b), b);
  }
}
console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
