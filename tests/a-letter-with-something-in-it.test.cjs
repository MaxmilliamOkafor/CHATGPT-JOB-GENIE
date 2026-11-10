// The Desktop Support letter (19 Oct 2026) came out at seventy words: an
// opening, the employer's own marketing line and "I am available for a
// call". A letter is read for proof and for what you would bring, so
// when the clean-up leaves it short, both are added from the CV, never
// invented. And one-item skill lines and "...through effective
// communication" tails are gone from the CV.
let PASS = 0, FAIL = 0;
const t = (name, ok, info) => { if (ok) PASS++; else { FAIL++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const P = require('../cv-polish.js');
const cv = ['MAX OKAFOR', 'Desktop Support', 'Dublin | m@x.com', '', 'PROFESSIONAL EXPERIENCE', 'Meta\tJanuary 2023 - Present', 'Software Engineer',
  '• Rewrote the internal campaign diagnostics tool in React, clearing a backlog of tickets raised by sales engineers through effective communication.',
  '• Mentored two junior engineers.', '', 'Citigroup\tAugust 2017 - March 2021', 'Data Analyst',
  '• Rebuilt the credit risk reporting suite in SQL and Python for a £2.6bn portfolio.', '', 'TECHNICAL SKILLS',
  'Programming: Python, SQL', 'Cloud & DevOps: AWS, Azure', 'Risk & Compliance: HIPAA', 'Professional: Training', '', 'EDUCATION', 'BSc Computer Science'].join('\n');
const out = P.polishCv(cv, {}).text;
t('one-item skill lines join one Professional line', /Professional: Training, HIPAA/.test(out) && !/Risk & Compliance:/.test(out), out);
t('"...through effective communication" goes from a bullet', !/through effective communication/.test(out) && /clearing a backlog of tickets raised by sales engineers\./.test(out));
const letter = ['Max Okafor', '', 'Dear Hiring Team,', '', 'I am applying for the Desktop Support role at Capstone.', '', 'I am available for a call whenever suits you.', '', 'Kind regards,', 'Max Okafor'].join('\n');
const jd = 'Desktop support: tickets, troubleshooting, onboarding, SQL and Python helpful.';
const f = P.letterFloor(letter, { cvText: out, jobTitle: 'Desktop Support', company: 'Capstone', jobDescription: jd });
t('a short letter gets a proof paragraph from the CV', /At Meta, I rewrote the internal campaign diagnostics tool/.test(f) && /At Citigroup, I rebuilt the credit risk reporting suite/.test(f), f);
// The proof above already names SQL and Python, so "I would bring hands-on
// Python and SQL" said nothing new: the next clean-up run took it out, and
// the letter previewed was not the letter downloaded (9 Nov). It is no
// longer added after a proof that names the same tools.
t('...and no "I would bring" line naming only what the proof just named', !/I would bring hands-on/.test(f), f);
{
  const told = letter.replace('I am applying for the Desktop Support role at Capstone.', 'I am applying for the Desktop Support role at Capstone. At Meta, I mentored two junior engineers.');
  const f2 = P.letterFloor(told, { cvText: out, jobTitle: 'Desktop Support', company: 'Capstone', jobDescription: jd });
  t('...what you would bring is said when the letter has not named it, only skills the CV shows',
    /I would bring hands-on Python and SQL/.test(f2) && !/troubleshooting/i.test((f2.split('I would bring')[1] || '').split('\n')[0]), f2);
  t('...and it is added once, however many runs', (P.letterFloor(f2, { cvText: out, jobTitle: 'Desktop Support', company: 'Capstone', jobDescription: jd }).match(/I would bring hands-on/g) || []).length === 1);
}
t('...before the closing line', f.indexOf('At Meta') < f.indexOf('whenever suits you'));
const long = letter.replace('I am applying for the Desktop Support role at Capstone.', 'At Meta I rebuilt reporting pipelines, cut costs and trained colleagues on new tooling. '.repeat(12));
t('a letter with enough in it is left alone', P.letterFloor(long, { cvText: out, jobDescription: jd }) === long);
t('nothing in a CV, nothing added', P.letterFloor(letter, { cvText: '', jobDescription: jd }) === letter);
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);
