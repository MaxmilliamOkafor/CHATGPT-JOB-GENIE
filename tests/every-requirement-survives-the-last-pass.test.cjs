// UNDER 100% AFTER EVERY REQUIREMENT HAD BEEN ADDED (5 Nov).
//
// The coverage top-up puts every requirement the posting asks for on the
// skills section. The CV clean-up (cv-polish.js) runs after it, as the
// very last pass before the file, and two of its rules took requirements
// back off:
//   - "only skills your profile shows" dropped a posting's tool or
//     domain term the profile never names;
//   - a concept on a tool line ("Front End" on "Frameworks:") was moved to the
//     Domain line, and deleted when the CV had no Domain line.
// So the gauge read under 100% with every requirement already placed.
// Held here for any posting: what the posting asks for stays, what it
// never asked for and nothing shows still goes.
let PASS = 0, FAIL = 0;
const t = (n, c, x) => { c ? PASS++ : FAIL++; console.log((c ? '  PASS  ' : '  FAIL  ') + n + (c ? '' : '\n           >> ' + x)); };
const fs = require('fs'), path = require('path'), vm = require('vm');
const DIR = path.join(__dirname, '..');
global.window = global;
const quiet = console.log; console.log = () => {};
for (const f of ['keyword-taxonomy.js', 'dynamic-score.js', 'jd-requirements.js', 'recruiter-audit.js']) require(path.join(DIR, f));
const P = require(path.join(DIR, 'cv-polish.js'));
console.log = quiet;

const PROFILE = ('Software engineer at Meta building ads services in Python and SQL on AWS. '
  + 'Led the incident review and mentored two engineers. Built dashboards in React. ').repeat(4);
const CV = ['Max Okafor', 'Platform Engineer', 'Dublin | max@example.com', '', 'PROFESSIONAL EXPERIENCE',
  'Meta\tJanuary 2023 - Present', 'Software Engineer\tDublin',
  '•  Built ads services in Python and SQL on AWS, cutting response times by 30%.', '',
  'TECHNICAL SKILLS', 'Programming: Python, SQL, Terraform', 'Cloud & DevOps: AWS, Kubernetes, Intune',
  'Professional: Leadership, Mentoring', '', 'EDUCATION', 'BSc Computer Science'].join('\n');

console.log('A TERM THE POSTING ASKS FOR STAYS ON THE SKILLS SECTION');
{
  const out = P.polishCv(CV, { profileText: PROFILE, asked: ['Terraform', 'Kubernetes', 'Python', 'AWS'] }).text;
  t('Terraform, which the posting asks for, stays', /Terraform/.test(out), out);
  t('Kubernetes, which the posting asks for, stays', /Kubernetes/.test(out), out);
  t('Intune, which it never asked for and nothing shows, still goes', !/Intune/.test(out), out);
  t('soft skills stay', /Leadership/.test(out) && /Mentoring/.test(out), out);
}

console.log('\nWITH NO POSTING LIST, THE OLD RULE HOLDS');
{
  const out = P.polishCv(CV, { profileText: PROFILE }).text;
  t('an unshown tool still goes', !/Intune/.test(out), out);
}

console.log('\nA CONCEPT ON A TOOL LINE IS MOVED, NEVER DELETED');
{
  const noHome = ['Max Okafor', 'Platform Engineer', 'Dublin | max@example.com', '', 'PROFESSIONAL EXPERIENCE',
    'Meta\tJanuary 2023 - Present', 'Software Engineer\tDublin', '•  Built ads services in Python.', '',
    'TECHNICAL SKILLS', 'Programming: Python, TypeScript', 'Frameworks: React, Node.js, Front End', '', 'EDUCATION', 'BSc'].join('\n');
  const out = P.polishCv(noHome, {}).text;
  t('Front End stays on the CV when there is no Domain line', /Front End/.test(out), out);
  const withHome = noHome.replace('Frameworks: React, Node.js, Front End', 'Frameworks: React, Node.js, Front End\nDomain: Security');
  const out2 = P.polishCv(withHome, {}).text;
  t('...and moves to the Domain line when there is one', /Domain:[^\n]*Front End/.test(out2) && !/Frameworks:[^\n]*Front End/.test(out2), out2);
}

console.log('\nTHE POPUP PUTS BACK WHAT THE LAST PASS TOOK OUT');
{
  const src = fs.readFileSync(path.join(DIR, 'popup.js'), 'utf8');
  const prep = src.slice(src.indexOf('  prepareDocumentText() {'), src.indexOf('  prepareDocumentText() {') + 9000);
  t('the requirement list is handed to the clean-up', /polishCv\(g\.cv, \{[^}]*\basked\b/.test(prep));
  t('and anything still missing after it goes back on the skills section',
    /calculateMatchScore\(g\.cv, \{ all: asked \}\)[\s\S]{0,300}fastKeywordInjection\(g\.cv/.test(prep));

  // The real methods, on a CV whose last pass removes a requirement.
  const sandbox = {
    window: { addEventListener() {}, DynamicScore: global.DynamicScore, KeywordTaxonomy: global.KeywordTaxonomy },
    KeywordTaxonomy: global.KeywordTaxonomy, DynamicScore: global.DynamicScore,
    document: { addEventListener() {}, getElementById: () => null },
    console: { log() {}, warn() {}, error() {} },
  };
  vm.runInNewContext(src + '\nthis.P = ATSTailor;', sandbox);
  const popup = Object.create(sandbox.P.prototype);
  const keywords = { highPriority: ['Terraform', 'Kubernetes', 'Python'], mediumPriority: [], lowPriority: [], all: ['Terraform', 'Kubernetes', 'Python'] };
  const stripped = CV.replace('Programming: Python, SQL, Terraform', 'Programming: Python, SQL').replace(', Kubernetes', '');
  const before = popup.calculateMatchScore(stripped, keywords);
  t('a CV missing two requirements reads under 100%', before.matchScore < 100, JSON.stringify(before));
  const back = popup.fastKeywordInjection(stripped, keywords, before.missingKeywords);
  const after = popup.calculateMatchScore(back.tailoredCV, keywords);
  t('after the restore it reads 100%', after.matchScore === 100 && after.missingKeywords.length === 0, JSON.stringify(after) + '\n' + back.tailoredCV);
}

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
if (FAIL) process.exit(1);
